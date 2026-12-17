import { CompletionItemKind } from "vscode-languageserver";
import * as JsonPointer from "@hyperjump/json-pointer";
import * as Pact from "@hyperjump/pact";
import { LspEvaluationPlugin } from "../../evaluation/LspEvaluationPlugin.ts";
import { describeCompletion } from "./Completions.ts";
import { describeAnnotations, describeEnumValue } from "../annotation-documentation.ts";

import type { CompletionItem } from "vscode-languageserver";
import type { CompletionContext, CompletionsProvider } from "./Completions.ts";
import type { JsonDocument } from "../../models/JsonDocument.ts";
import type { JsonSchema } from "../../services/JsonSchema.ts";

export class PropertyCompletionsProvider implements CompletionsProvider {
  private jsonSchema: JsonSchema;

  constructor(jsonSchema: JsonSchema) {
    this.jsonSchema = jsonSchema;
  }

  async getCompletions(jsonDocument: JsonDocument, context: CompletionContext) {
    if (!jsonDocument.isPropertyKey(context.node) || context.node.parent!.colonOffset !== undefined) {
      return [];
    }

    const objectNode = context.node.parent!.parent!;
    const existingPropertyNames = Pact.pipe(
      objectNode.children!,
      Pact.map((propertyNode) => propertyNode.children![0].value),
      Pact.collectSet
    );

    const instanceLocation = jsonDocument.getPointerForNode(objectNode);

    const completionItems: CompletionItem[] = [];

    try {
      const result = await this.jsonSchema.validate(jsonDocument);
      if (!result) {
        return [];
      }

      const plugin = LspEvaluationPlugin.from(result);

      const propertyNames = new Set(
        plugin.getPropertyCompletions(instanceLocation)
      );

      const nameCompletions = new Map(
        [...plugin.getPropertyNameCompletions(instanceLocation)]
          .filter(({ flags }) => !flags.includes("doNotSuggest"))
          .map((completion) => [completion.name, completion] as const)
      );

      const candidates = [...nameCompletions.keys()]
        .filter((name) => !existingPropertyNames.has(name))
        .map((name) => [name, JsonPointer.append(name, instanceLocation)] as const);

      if (candidates.length > 0) {
        const hypotheticalLocations = new Set(
          candidates.map(([, pointer]) => pointer)
        );

        const probe = new LspEvaluationPlugin(
          new Set([
            ...jsonDocument.collectIncompleteLocations(),
            ...hypotheticalLocations
          ]),
          hypotheticalLocations
        );

        if (await this.jsonSchema.evaluateWith(jsonDocument, probe, result)) {
          for (const [name, pointer] of candidates) {
            if (probe.forbidsValue(pointer)) {
              nameCompletions.delete(name);
              propertyNames.delete(name);
            } else {
              propertyNames.add(name);
            }
          }
        } else {
          // Preserve ordinary properties, without using unchecked name metadata.
          nameCompletions.clear();
        }
      }

      for (const propertyName of propertyNames) {
        if (existingPropertyNames.has(propertyName)) {
          continue;
        }

        const propertyLocation = JsonPointer.append(propertyName, instanceLocation);
        const annotations = plugin.getLocationAnnotations(propertyLocation);
        // A doNotSuggest from one of the parent's anyOf/oneOf alternatives is
        // only a location annotation if every alternative that offers the
        // property has it
        if (annotations.some((annotation) => annotation.doNotSuggest())) {
          continue;
        }

        const completionItem: CompletionItem = {
          label: propertyName,
          kind: CompletionItemKind.Property,
          labelDetails: {
            description: "hyperjump-json-language-server"
          },
          filterText: JSON.stringify(propertyName),
          textEdit: {
            range: context.range,
            newText: `${JSON.stringify(propertyName)}: `
          },
          command: { title: "Suggest", command: "editor.action.triggerSuggest" }
        };

        // A property is deprecated only by the annotations that apply no matter
        // what its value is. It's also described by the ones that only apply if
        // a parent's alternative does.
        const nameCompletion = nameCompletions.get(propertyName);
        const nameDocumentation = nameCompletion
          ? describeEnumValue(
              nameCompletion.annotations,
              nameCompletion.value,
              context.supportsMarkdown
            )
          : [];

        if (nameCompletion && nameDocumentation.length === 0) {
          nameDocumentation.push(
            ...describeAnnotations(
              nameCompletion.annotations,
              context.supportsMarkdown
            )
          );
        }

        const deprecatedNameAnnotations = nameCompletion?.flags.includes("deprecated")
          ? nameCompletion.annotations.filter((annotation) => annotation.deprecated())
          : [];

        describeCompletion(
          completionItem,
          plugin.getDescriptiveAnnotations(propertyLocation),
          context.supportsMarkdown,
          annotations,
          nameDocumentation,
          deprecatedNameAnnotations
        );

        completionItems.push(completionItem);
      }
    } catch {
      // No completions on schema error
    }

    return completionItems;
  }
}
