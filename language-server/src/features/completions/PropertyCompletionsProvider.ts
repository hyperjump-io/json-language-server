import { CompletionItemKind } from "vscode-languageserver";
import * as JsonPointer from "@hyperjump/json-pointer";
import * as Pact from "@hyperjump/pact";
import { LspEvaluationPlugin } from "../../evaluation/LspEvaluationPlugin.ts";
import { describeCompletion } from "./Completions.ts";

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

      for (const propertyName of plugin.getPropertyCompletions(instanceLocation)) {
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

        // Use the sort key only if every annotation that has one agrees. VS Code
        // uses the first one it finds, but the order of schemas shouldn't matter.
        const sortTexts = new Set(annotations
          .map((annotation) => annotation.suggestSortText())
          .filter((sortText) => sortText !== undefined));
        if (sortTexts.size === 1) {
          [completionItem.sortText] = sortTexts;
        }

        // A property is deprecated only by the annotations that apply no matter
        // what its value is. It's also described by the ones that only apply if
        // a parent's alternative does.
        describeCompletion(completionItem, plugin.getDescriptiveAnnotations(propertyLocation), context.supportsMarkdown, annotations);

        completionItems.push(completionItem);
      }
    } catch {
      // No completions on schema error
    }

    return completionItems;
  }
}
