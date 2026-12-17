import { CompletionItemTag, MarkupKind } from "vscode-languageserver";
import * as JsonPointer from "@hyperjump/json-pointer";
import * as Pact from "@hyperjump/pact";
import { JsonDocuments } from "../../services/JsonDocuments.ts";
import { JsonDocument } from "../../models/JsonDocument.ts";
import { describeAnnotations, joinDocumentation, supportsMarkdown } from "../annotation-documentation.ts";

import type { CompletionItem, MarkupContent, Position, ServerCapabilities, Range } from "vscode-languageserver";
import type { Node } from "jsonc-parser";
import type { Annotation } from "../../evaluation/Annotation.ts";
import type { JsonSchema } from "../../services/JsonSchema.ts";
import type { Server } from "../../services/Server.ts";

export type CompletionsProvider = {
  getCompletions(jsonDocument: JsonDocument, context: CompletionContext): Promise<CompletionItem[]>;
};

export type CompletionContext = {
  node: Node;
  instanceLocation: string;
  range: Range;
  position: Position;
  supportsMarkdown: boolean;
};

export class Completions {
  private jsonDocuments: JsonDocuments;
  private providers: CompletionsProvider[];
  private supportsMarkdown = false;

  constructor(server: Server, jsonDocuments: JsonDocuments, jsonSchema: JsonSchema, providers: CompletionsProvider[]) {
    this.jsonDocuments = jsonDocuments;
    this.providers = providers;

    server.onInitialize(({ capabilities }) => {
      this.supportsMarkdown = supportsMarkdown(capabilities.textDocument?.completion?.completionItem?.documentationFormat);

      const serverCapabilities: ServerCapabilities = {
        completionProvider: {
          triggerCharacters: [":", "\"", "\n", " "]
        }
      };

      return {
        capabilities: serverCapabilities
      };
    });

    server.onCompletion(async (params) => {
      const jsonDocument = this.jsonDocuments.get(params.textDocument.uri);
      if (!jsonDocument) {
        return [];
      }

      if (params.context?.triggerCharacter === " ") {
        const cursorOffset = jsonDocument.offsetAt(params.position);
        const node = jsonDocument.findNodeAtPosition(params.position);
        if (node?.type === "string" || !/[:,]/.test(jsonDocument.getText()[cursorOffset - 2])) {
          return [];
        }
      }

      const context = getCompletionContext(jsonDocument, params.position, this.supportsMarkdown);
      if (!context) {
        return [];
      }

      const completionItems: CompletionItem[] = [];
      for (const provider of this.providers) {
        completionItems.push(...await provider.getCompletions(jsonDocument, context));
      }

      return completionItems;
    });
  }
}

const getCompletionContext = (jsonDocument: JsonDocument, position: Position, supportsMarkdown: boolean): CompletionContext | undefined => {
  const node = jsonDocument.findNodeAtPosition({ ...position, character: position.character - 1 });
  if (!node) {
    return;
  }

  const cursorOffset = jsonDocument.offsetAt(position);

  let instanceLocation: string;
  let range: Range;

  switch (node.type) {
    case "property":
      if (node.colonOffset === undefined) {
        return;
      }

      // Replace any partially typed value, but leave whitespace after the colon alone
      let startOffset = node.colonOffset + 1;
      while (startOffset < cursorOffset && /\s/.test(jsonDocument.getText()[startOffset])) {
        startOffset++;
      }

      instanceLocation = jsonDocument.getPointerForNode(node);
      range = { start: jsonDocument.positionAt(startOffset), end: position };
      break;

    case "array":
      const index = Pact.pipe(
        node.children!,
        Pact.takeWhile((itemNode) => cursorOffset >= itemNode.offset),
        Pact.count
      );

      instanceLocation = JsonPointer.append(`${index}`, jsonDocument.getPointerForNode(node));
      range = { start: position, end: position };
      break;

    default:
      instanceLocation = jsonDocument.getPointerForNode(node);
      range = jsonDocument.rangeAt(node.offset, node.offset + node.length);
  }

  return { node, instanceLocation, range, position, supportsMarkdown };
};

// Describes a completion with its annotations. It's marked as deprecated if any
// of the deciding ones deprecate it, and its documentation leads with the
// deprecation messages of all of them followed by their titles and
// descriptions, and then any other documentation it's given. The deciding
// annotations are a subset of the annotations. Other deprecated annotations
// supply deprecation messages for suggestions described elsewhere.
export const describeCompletion = (completionItem: CompletionItem, annotations: Annotation[], supportsMarkdown: boolean, deciding = annotations, otherDocumentation: MarkupContent[] = [], otherDeprecatedAnnotations: Annotation[] = []) => {
  const isDeprecated = otherDeprecatedAnnotations.length > 0 || deciding.some((annotation) => annotation.deprecated());
  const deprecated = isDeprecated ? annotations.filter((annotation) => annotation.deprecated()) : [];
  if (isDeprecated) {
    completionItem.tags = [CompletionItemTag.Deprecated];
  }

  const documentation = joinDocumentation([
    ...deprecationMessages([...deprecated, ...otherDeprecatedAnnotations], supportsMarkdown),
    ...describeAnnotations(annotations, supportsMarkdown),
    ...otherDocumentation
  ]);
  if (documentation) {
    completionItem.documentation = documentation;
  }
};

// The deprecation messages of every annotation that deprecates a completion.
// Prefers markdownDeprecationMessage over deprecationMessage.
const deprecationMessages = (deprecated: Annotation[], supportsMarkdown: boolean) => {
  const messages: MarkupContent[] = [];
  for (const annotation of deprecated) {
    const markdownMessage = supportsMarkdown ? annotation.markdownDeprecationMessage() : undefined;
    if (markdownMessage) {
      messages.push({ kind: MarkupKind.Markdown, value: markdownMessage });
      continue;
    }

    const message = annotation.deprecationMessage();
    if (message) {
      messages.push({ kind: MarkupKind.PlainText, value: message });
    }
  }

  return messages;
};
