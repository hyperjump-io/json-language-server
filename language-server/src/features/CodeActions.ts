import { CodeActionKind } from "vscode-languageserver";
import * as JsonPointer from "@hyperjump/json-pointer";
import { LspEvaluationPlugin } from "../evaluation/LspEvaluationPlugin.ts";
import { MissingPropertiesEvaluationPlugin } from "../evaluation/MissingPropertiesEvaluationPlugin.ts";

import type { CodeAction, CodeActionParams, ServerCapabilities, TextEdit } from "vscode-languageserver";
import type { Node } from "jsonc-parser";
import type { JsonDocument } from "../models/JsonDocument.ts";
import type { JsonDocuments } from "../services/JsonDocuments.ts";
import type { JsonSchema } from "../services/JsonSchema.ts";
import type { Server } from "../services/Server.ts";

export class CodeActions {
  private jsonDocuments: JsonDocuments;
  private jsonSchema: JsonSchema;

  constructor(server: Server, jsonDocuments: JsonDocuments, jsonSchema: JsonSchema) {
    this.jsonDocuments = jsonDocuments;
    this.jsonSchema = jsonSchema;

    jsonSchema.registerPlugin(MissingPropertiesEvaluationPlugin.id, () => new MissingPropertiesEvaluationPlugin());

    server.onInitialize(({ capabilities }) => {
      const serverCapabilities: ServerCapabilities = {};
      // Without this, a client only supports code actions that are commands
      if (capabilities.textDocument?.codeAction?.codeActionLiteralSupport) {
        serverCapabilities.codeActionProvider = { codeActionKinds: [CodeActionKind.QuickFix] };
      }

      return { capabilities: serverCapabilities };
    });

    server.onCodeAction(async (params) => {
      try {
        return await this.getMissingPropertyFixes(params);
      } catch {
        // No code actions on schema error
        return [];
      }
    });
  }

  private async getMissingPropertyFixes({ textDocument, range, context }: CodeActionParams): Promise<CodeAction[]> {
    // It isn't clear what a document with syntax errors is missing. A property
    // that doesn't have a value yet is reported as missing, for example.
    const jsonDocument = this.jsonDocuments.get(textDocument.uri);
    if (!jsonDocument || jsonDocument.getParseErrors().length > 0) {
      return [];
    }

    // The range is for the text before any changes made while waiting
    const version = jsonDocument.version;
    const result = await this.jsonSchema.validate(jsonDocument);
    if (jsonDocument.version !== version || result?.valid !== false) {
      return [];
    }

    const missingPropertiesPlugin = MissingPropertiesEvaluationPlugin.from(result);
    const startOffset = jsonDocument.offsetAt(range.start);
    const endOffset = jsonDocument.offsetAt(range.end);
    const fixableErrors = result.errors.flatMap((error) => {
      const missingProperties = missingPropertiesPlugin.getMissingProperties(error);
      if (missingProperties.length === 0) {
        return [];
      }

      // The last of duplicate properties is validated, but the first is found
      const node = jsonDocument.findNodeAtPointer(decodeURIComponent(error.instanceLocation.slice(1)));
      return node?.type === "object" && node.offset <= startOffset && node.offset + node.length >= endOffset
        ? [{ message: error.message, missingProperties, node }]
        : [];
    });

    if (fixableErrors.length === 0) {
      return [];
    }

    // Only the innermost object is fixed. Otherwise, it wouldn't be clear which
    // object a fix is for. An object can have more than one error.
    const objectNode = fixableErrors.reduce((a, b) => b.node.length < a.node.length ? b : a).node;
    const objectErrors = fixableErrors.filter(({ node }) => node === objectNode);
    const missingProperties = [...new Set(objectErrors.flatMap(({ missingProperties }) => missingProperties))];
    const diagnostics = context.diagnostics.filter(({ range, message }) => {
      return jsonDocument.offsetAt(range.start) === objectNode.offset && objectErrors.some((error) => error.message === message);
    });

    const plugin = LspEvaluationPlugin.from(result);
    const pointer = jsonDocument.getPointerForNode(objectNode);

    const addPropertiesFix = (title: string, propertyNames: string[]): CodeAction => {
      const properties = propertyNames.map((propertyName) => {
        return `${JSON.stringify(propertyName)}: ${emptyValue(plugin, JsonPointer.append(propertyName, pointer))}`;
      });

      return {
        title,
        kind: CodeActionKind.QuickFix,
        diagnostics,
        edit: { changes: { [jsonDocument.uri]: addProperties(jsonDocument, objectNode, properties) } }
      };
    };

    const fixes = missingProperties.map((propertyName) => addPropertiesFix(`Add missing property '${propertyName}'`, [propertyName]));
    if (missingProperties.length > 1) {
      fixes.push(addPropertiesFix("Add all missing properties", missingProperties));
    }

    return fixes;
  }
}

// The JSON for the first of the values the schema lists for a location, or the
// empty value of its type. Other constraints, such as minimum, aren't considered.
const emptyValue = (plugin: LspEvaluationPlugin, pointer: string): string => {
  const [completion, nextCompletion] = plugin.getCompletions(pointer);
  if (!completion) {
    return "null";
  }

  if (completion.kind === "type") {
    return emptyValues[completion.type];
  }

  const isBoolean = completion.value === "true" && nextCompletion?.kind === "value" && nextCompletion.value === "false";
  return isBoolean ? "false" : completion.value;
};

const emptyValues: Record<string, string> = {
  integer: "0",
  number: "0",
  string: `""`,
  array: "[]",
  object: "{}"
};

// Adds properties to the end of an object. The client's formatting options
// aren't available, so they're formatted like the text around them.
const addProperties = (jsonDocument: JsonDocument, objectNode: Node, properties: string[]): TextEdit[] => {
  const text = jsonDocument.getText();

  // Properties are added after everything in the object, including comments
  const braceOffset = objectNode.offset + objectNode.length - 1;
  const endOffset = text.slice(0, braceOffset).trimEnd().length;
  const range = jsonDocument.rangeAt(endOffset, braceOffset);

  const lastProperty = objectNode.children!.at(-1);
  const lastPropertyEnd = lastProperty ? lastProperty.offset + lastProperty.length : braceOffset;
  const hasTrailingComma = jsonDocument.getTrailingCommas()
    .some(({ offset }) => offset >= lastPropertyEnd && offset < braceOffset);
  const comma = lastProperty && !hasTrailingComma ? "," : "";

  const space = text.slice(endOffset, braceOffset);
  const [lineEnd, eol, braceIndent] = /(\r\n|\n|\r)([ \t]*)$/.exec(space) ?? [];
  if (lineEnd === undefined) {
    return [{ range, newText: `${comma} ${properties.join(", ")}${lastProperty ? space : " "}` }];
  }

  const indent = lastProperty
    ? lineIndent(jsonDocument, lastProperty.offset)
    : braceIndent + (/^[ \t]+(?=["{[])/m.exec(text)?.[0] ?? "  ");
  const newText = `${properties.map((property) => `${eol}${indent}${property}`).join(",")}${lineEnd}`;

  // The comma can't go at the end because there could be a line comment there
  return [
    ...(comma ? [{ range: jsonDocument.rangeAt(lastPropertyEnd, lastPropertyEnd), newText: comma }] : []),
    { range, newText }
  ];
};

const lineIndent = (jsonDocument: JsonDocument, offset: number) => {
  const position = jsonDocument.positionAt(offset);
  const textBefore = jsonDocument.getText({ start: { line: position.line, character: 0 }, end: position });
  return /^[ \t]*/.exec(textBefore)![0];
};
