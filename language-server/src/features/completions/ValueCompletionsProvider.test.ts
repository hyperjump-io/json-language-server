import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { CompletionItem, CompletionItemKind, CompletionItemTag, CompletionRequest, InsertTextFormat, MarkupKind } from "vscode-languageserver";
import { TestClient } from "../../test/TestClient.ts";

describe("Value Completions", () => {
  let client: TestClient;

  beforeEach(async () => {
    client = new TestClient();
    await client.start();
  });

  afterEach(async () => {
    await client.stop();
  });

  test("empty schema", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {}
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: "null" },
      { label: "true" },
      { label: "false" },
      { label: "number", textEdit: { newText: " $0" } },
      { label: `""`, textEdit: { newText: ` "$0"` } },
      { label: "[]", textEdit: { newText: " [$0]" } },
      { label: "{}", textEdit: { newText: " {$0}" } }
    ]);
  });

  test("boolean schema true", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": true
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: "null" },
      { label: "true" },
      { label: "false" },
      { label: "number", textEdit: { newText: " $0" } },
      { label: `""`, textEdit: { newText: ` "$0"` } },
      { label: "[]", textEdit: { newText: " [$0]" } },
      { label: "{}", textEdit: { newText: " {$0}" } }
    ]);
  });

  test("boolean schema false", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": false
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toEqual([]);
  });

  test("enum values with snippet syntax characters are escaped", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", String.raw`{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "enum": ["\\d+", "$HOME", "a}b"] }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: String.raw`"\\d+"`, textEdit: { newText: String.raw` "\\\\d+"` } },
      { label: `"$HOME"`, textEdit: { newText: String.raw` "\$HOME"` } },
      { label: `"a}b"`, textEdit: { newText: String.raw` "a\}b"` } }
    ]);
  });

  test("completions on colon", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    }) as CompletionItem[];

    expect(completions[0].textEdit).toEqual({
      range: {
        start: { line: 2, character: 14 },
        end: { line: 2, character: 14 }
      },
      newText: ` "foo"`
    });
  });

  test("completions on colon with a space", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": 
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    }) as CompletionItem[];

    expect(completions[0].textEdit).toEqual({
      range: {
        start: { line: 2, character: 15 },
        end: { line: 2, character: 15 }
      },
      newText: `"foo"`
    });
  });

  test("completions on a partial value after a colon with a space", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "type": "boolean" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": tr
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 17 }
    }) as CompletionItem[];

    expect(completions[0].textEdit).toEqual({
      range: {
        start: { line: 2, character: 15 },
        end: { line: 2, character: 17 }
      },
      newText: `true`
    });
  });

  test("completions on a partial value directly after a colon", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "type": "boolean" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":tr
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    }) as CompletionItem[];

    expect(completions[0].textEdit).toEqual({
      range: {
        start: { line: 2, character: 14 },
        end: { line: 2, character: 16 }
      },
      newText: ` true`
    });
  });

  test("no completions when the property key has no colon yet", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value"
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toEqual([]);
  });

  test("completions for different properties", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toEqual([]);
  });

  test("completions on open character", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": "
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    }) as CompletionItem[];

    expect(completions[0].textEdit).toEqual({
      range: {
        start: { line: 2, character: 15 },
        end: { line: 2, character: 16 }
      },
      newText: `"foo"`
    });
  });

  test("completions on empty group", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    }) as CompletionItem[];

    expect(completions[0].textEdit).toEqual({
      range: {
        start: { line: 2, character: 15 },
        end: { line: 2, character: 17 }
      },
      newText: `"foo"`
    });
  });

  test("completions on partial group", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": "f"
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 17 }
    }) as CompletionItem[];

    expect(completions[0].textEdit).toEqual({
      range: {
        start: { line: 2, character: 15 },
        end: { line: 2, character: 18 }
      },
      newText: `"foo"`
    });
  });

  test("completion kind", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    }) as CompletionItem[];

    expect(completions[0].kind).toEqual(CompletionItemKind.Value);
  });

  test("completion insertTextFormat", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    }) as CompletionItem[];

    expect(completions[0].insertTextFormat).toEqual(InsertTextFormat.Snippet);
  });

  test("const keyword", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "foo" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"foo"` }
    ]);
  });

  test("enum keyword", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "color": { "enum": ["red", "green", "blue"] }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"green"` },
      { label: `"blue"` }
    ]);
  });

  test("enum with mixed value types", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "color": { "enum": ["red", null, 42] }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `null` },
      { label: `42` },
      { label: `"red"` }
    ]);
  });

  test("type null", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "type": "null" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `null` }
    ]);
  });

  test("type boolean", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "type": "boolean" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `true` },
      { label: `false` }
    ]);
  });

  test("type number", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "type": "number" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    }) as CompletionItem[];

    expect(completions).toMatchObject([
      { label: "number" }
    ]);
  });

  test("type integer", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "type": "integer" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: "integer" }
    ]);
  });

  test("type string", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "type": "string" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: `""` }
    ]);
  });

  test("type array", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "type": "array" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: `[]` }
    ]);
  });

  test("type object", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "type": "object" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: `{}` }
    ]);
  });

  test("array-form type keyword", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "type": ["boolean", "null"] }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `null` },
      { label: `true` },
      { label: `false` }
    ]);
  });

  test("same value contributed multiple times in the same subschema", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "boolean",
          "enum": [true, false]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `true` },
      { label: `false` }
    ]);
  });

  test("narrowing values with allOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            { "type": "boolean" },
            { "enum": [true] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `true` }
    ]);
  });

  test("number and integer narrowing", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "allOf": [
            { "type": "number" },
            { "type": "integer" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: "integer" }
    ]);
  });

  test("integer and number narrowing", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "allOf": [
            { "type": "integer" },
            { "type": "number" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: "integer" }
    ]);
  });

  test("combining values with anyOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            { "type": "boolean" },
            { "enum": [true, false] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `true` },
      { label: `false` }
    ]);
  });

  test("combining number and integer with anyOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "anyOf": [
            { "type": "number" },
            { "type": "integer" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: "number" }
    ]);
  });

  test("anyOf inside a property's own schema unions branches", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "format": {
          "anyOf": [
            { "enum": ["uri", "ipv4", "email", "date"] },
            { "type": "string" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "format":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    });

    expect(completions).toMatchObject([
      { label: `"uri"` },
      { label: `"ipv4"` },
      { label: `"email"` },
      { label: `"date"` },
      { label: `""` }
    ]);
  });

  test("unconstrained anyOf branch offers its value plus every basic type", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "anyOf": [
        {
          "properties": {
            "mode": { "const": "strict" },
            "value": { "enum": ["auto", "off"] }
          }
        },
        {
          "properties": {
            "mode": { "const": "legacy" },
            "value": {}
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: "null" },
      { label: "true" },
      { label: "false" },
      { label: "number" },
      { label: `"auto"` },
      { label: `"off"` },
      { label: `""` },
      { label: "[]" },
      { label: "{}" }
    ]);
  });

  test("combining values with oneOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "oneOf": [
            { "enum": ["a", "b"] },
            { "enum": ["b", "c"] },
            { "enum": ["b", "d"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"c"` },
      { label: `"d"` }
    ]);
  });

  test("combining number and integer with oneOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "oneOf": [
            { "type": "number" },
            { "type": "integer" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: "number" }
    ]);
  });

  test("narrow values contributed in different subschemas with allOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "value": { "const": true }
          }
        },
        {
          "properties": {
            "value": { "type": "boolean" }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `true` }
    ]);
  });

  test("narrow enum values", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "color": { "enum": ["red", "amber", "pink"] }
          }
        },
        {
          "properties": {
            "color": { "enum": ["red", "green", "blue"] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` }
    ]);
  });

  test("allOf returns no completions when enum and type are incompatible", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "color": { "type": "string" }
          }
        },
        {
          "properties": {
            "color": { "enum": [false, 42, null] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toEqual([]);
  });

  test("allOf returns no completions when types are conflicting", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "name": { "type": "string" }
          }
        },
        {
          "properties": {
            "name": { "type": "boolean" }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toEqual([]);
  });

  test("allOf suggests string template when both branches declare the same type", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "name": { "type": "string" }
          }
        },
        {
          "properties": {
            "name": { "type": "string" }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: `""` }
    ]);
  });

  test("allOf intersects common non-scalar enum values", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "foo": { "enum": [{ "a": 1, "b": 2 }] }
          }
        },
        {
          "properties": {
            "foo": { "enum": [{ "b": 2, "a": 1 }] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `{"a":1,"b":2}` }
    ]);
  });

  test("anyOf alternatives whose type doesn't match an object don't contribute completions", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            { "type": "string", "properties": { "a": { "const": 1 } } },
            { "type": "object", "properties": { "a": { "const": 2 } } }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": { "a": }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 21 }
    });

    expect(completions).toMatchObject([
      { label: "2" }
    ]);
  });

  test("oneOf alternatives whose type doesn't match an object don't contribute completions", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "oneOf": [
            { "type": "string", "properties": { "a": { "const": 1 } } },
            { "type": "object", "properties": { "a": { "const": 2 } } }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": { "a": }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 21 }
    });

    expect(completions).toMatchObject([
      { label: "2" }
    ]);
  });

  test("combine values contributed in different subschemas with anyOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "anyOf": [
        {
          "properties": {
            "value": { "const": true }
          }
        },
        {
          "properties": {
            "value": { "type": "boolean" }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `true` },
      { label: `false` }
    ]);
  });

  test("combine values contributed in different subschemas with oneOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "oneOf": [
        {
          "properties": {
            "value": { "enum": ["a", "b"] }
          }
        },
        {
          "properties": {
            "value": { "enum": ["b", "c"] }
          }
        },
        {
          "properties": {
            "value": { "enum": ["b", "d"] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"c"` },
      { label: `"d"` }
    ]);
  });

  test("combine values contributed in different subschemas with anyOf and allOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "value": { "enum": ["a", "c"] }
          }
        },
        {
          "anyOf": [
            {
              "properties": {
                "value": { "enum": ["a", "b"] }
              }
            },
            {
              "properties": {
                "value": { "enum": ["b", "c"] }
              }
            }
          ]
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"c"` }
    ]);
  });

  test("properties with the same name at different levels in the instance value (top)", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "top" },
        "nested": {
          "type": "object",
          "properties": {
            "value": { "enum": ["nested-a", "nested-b"] }
          }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"top"` }
    ]);
  });

  test("properties with the same name at different levels in the instance value (nested)", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "const": "top" },
        "nested": {
          "type": "object",
          "properties": {
            "value": { "enum": ["nested-a", "nested-b"] }
          }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "nested": {
        "value":
      }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"nested-a"` },
      { label: `"nested-b"` }
    ]);
  });

  test("oneOf nested in allOf is intersected with the outer values", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "color": { "enum": ["amber", "blue"] }
          }
        },
        {
          "oneOf": [
            {
              "properties": {
                "color": { "enum": ["red", "blue"] }
              }
            },
            {
              "properties": {
                "color": { "enum": ["green", "yellow"] }
              }
            }
          ]
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"blue"` }
    ]);
  });

  test("allOf nested in anyOf is intersected before the union", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "anyOf": [
        {
          "allOf": [
            {
              "properties": {
                "color": { "enum": ["red", "amber", "pink"] }
              }
            },
            {
              "properties": {
                "color": { "enum": ["red", "green"] }
              }
            }
          ]
        },
        {
          "properties": {
            "color": { "enum": ["black"] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"black"` }
    ]);
  });

  test("allOf narrows oneOf union values to the declared type", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "foo": { "type": "string" }
          }
        },
        {
          "oneOf": [
            {
              "properties": {
                "foo": { "enum": ["red", 42] }
              }
            },
            {
              "properties": {
                "foo": { "enum": ["blue", null] }
              }
            }
          ]
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"blue"` }
    ]);
  });

  test("allOf inside a oneOf branch is intersected before the branch difference", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "oneOf": [
        {
          "allOf": [
            {
              "properties": {
                "color": { "enum": ["red", "amber", "pink"] }
              }
            },
            {
              "properties": {
                "color": { "enum": ["red", "green"] }
              }
            }
          ]
        },
        {
          "properties": {
            "color": { "enum": ["black"] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"black"` }
    ]);
  });

  test("allOf inside a property's own schema intersects the branch values", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "color": {
          "allOf": [
            { "enum": ["red", "blue", "green"] },
            { "enum": ["red", "green"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"green"` }
    ]);
  });

  test("allOf intersects compatible enum and type values from branches", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "color": { "type": "string" }
          }
        },
        {
          "properties": {
            "color": { "enum": ["red", 42, null] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` }
    ]);
  });

  test("not excludes const", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "color": {
          "enum": ["red", "blue", "green"],
          "not": { "const": "red" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"blue"` },
      { label: `"green"` }
    ]);
  });

  test("not excludes enum", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "color": {
          "enum": ["red", "blue", "green"],
          "not": { "enum": ["red"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"blue"` },
      { label: `"green"` }
    ]);
  });

  test("not excludes type", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "values": {
          "enum": ["foo", 42, true],
          "not": { "type": "string" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "values":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    });

    expect(completions).toMatchObject([
      { label: `true` },
      { label: `42` }
    ]);
  });

  test("not excludes multiple types", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "values": {
          "enum": ["foo", 42, true],
          "not": { "type": ["string", "number"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "values":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    });

    expect(completions).toMatchObject([
      { label: `true` }
    ]);
  });

  test("not excludes integer from number", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "values": {
          "type": "number",
          "not": { "type": "integer" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "values":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    });

    expect(completions).toMatchObject([
      { label: `number` }
    ]);
  });

  test("not excludes number from integer", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "values": {
          "type": "integer",
          "not": { "type": "number" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "values":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    });

    expect(completions).toMatchObject([]);
  });

  test("not inside oneOf filters enum values by type and not, then unions", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "oneOf": [
        {
          "properties": {
            "level": {
              "type": "string",
              "enum": ["warn", "debug", 0, 1],
              "not": { "const": "debug" }
            }
          }
        },
        {
          "properties": {
            "level": {
              "enum": ["debug", "trace"],
              "not": { "const": "debug" }
            }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "level":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"warn"` },
      { label: `"trace"` }
    ]);
  });

  test("not excludes a const value from a boolean type", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "color": {
          "type": "boolean",
          "not": { "const": true }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `false` }
    ]);
  });

  test("not inside an allOf branch excludes values from the intersection", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "color": { "enum": ["red", "green", "blue"] }
          }
        },
        {
          "properties": {
            "color": {
              "enum": ["blue", "red"],
              "not": { "const": "blue" }
            }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` }
    ]);
  });

  test("not inside anyOf keeps a value unless every branch excludes it", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "anyOf": [
        {
          "properties": {
            "os": {
              "enum": ["linux", "windows", "mac"],
              "not": { "const": "linux" }
            }
          }
        },
        {
          "properties": {
            "os": {
              "enum": ["linux", "windows"],
              "not": { "const": "windows" }
            }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "os":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 11 }
    });

    expect(completions).toMatchObject([
      { label: `"windows"` },
      { label: `"mac"` },
      { label: `"linux"` }
    ]);
  });

  test("not inside every anyOf branch still excludes the value from a later allOf enum", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            {
              "anyOf": [
                { "not": { "const": "red" } },
                { "not": { "const": "red" } }
              ]
            },
            { "enum": ["red", "blue"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"blue"` }
    ]);
  });

  test("different nots in anyOf branches do not exclude either value from a later allOf enum", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            {
              "anyOf": [
                { "not": { "const": "red" } },
                { "not": { "const": "green" } }
              ]
            },
            { "enum": ["red", "green", "blue"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"green"` },
      { label: `"blue"` }
    ]);
  });

  test("a const literal witnesses a negated type within a union", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            { "not": { "type": "boolean" } },
            { "const": true }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: "null" },
      { label: "true" },
      { label: "number" },
      { label: `""` },
      { label: "[]" },
      { label: "{}" }
    ]);
  });

  test("a not-excluding branch does not un-exclude a value from a later allOf enum", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            {
              "anyOf": [
                { "not": { "const": "red" } },
                { "const": "green" }
              ]
            },
            { "enum": ["red", "green", "blue"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"green"` },
      { label: `"blue"` }
    ]);
  });

  test("a contradiction in one anyOf branch does not exclude the value from a later allOf enum", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            {
              "anyOf": [
                { "not": { "const": "red" } },
                { "allOf": [{ "not": { "const": "green" } }, { "const": "green" }] },
                { "not": { "const": "red" } }
              ]
            },
            { "enum": ["red", "blue"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"blue"` }
    ]);
  });

  test("not inside only one anyOf branch does not exclude the value from a later allOf enum", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "anyOf": [
            {
              "properties": {
                "color": {
                  "enum": ["red", "blue", "green"],
                  "not": { "const": "red" }
                }
              }
            },
            {
              "properties": {
                "color": {
                  "enum": ["red", "blue", "green"],
                  "not": { "const": "blue" }
                }
              }
            }
          ]
        },
        {
          "properties": {
            "color": { "enum": ["red", "blue", "green"] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"blue"` },
      { label: `"green"` },
      { label: `"red"` }
    ]);
  });

  test("not inside a oneOf branch narrows values before the branch difference", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "oneOf": [
        {
          "properties": {
            "color": {
              "enum": ["red", "green", "blue"],
              "not": { "const": "green" }
            }
          }
        },
        {
          "properties": {
            "color": { "enum": ["yellow", "blue"] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"yellow"` }
    ]);
  });

  test("not on a const has no effect on a general type's completion", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "not": { "const": "foo" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 13 }
    });

    expect(completions).toMatchObject([
      { label: `""` }
    ]);
  });

  test("not excludes a type from the property's own type array", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": ["string", "number"],
          "not": { "type": "string" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: "number" }
    ]);
  });

  test("not type inside an allOf branch narrows the type array from another branch", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "allOf": [
        {
          "properties": {
            "value": { "type": ["string", "number", "boolean"] }
          }
        },
        {
          "properties": {
            "value": { "not": { "type": "boolean" } }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: "number" },
      { label: `""` }
    ]);
  });

  test("excluded value is not re-added when intersected with later enum values", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            { "not": { "const": "red" } },
            { "type": "string" },
            { "enum": ["red", "blue"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"blue"` }
    ]);
  });

  test("not excludes the forbidden value instead of requiring it", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "foo": { "enum": ["a", "b", "bad"] }
      },
      "not": {
        "properties": {
          "foo": { "const": "bad" }
        },
        "required": ["foo"]
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("not touching multiple properties does not incorrectly narrow either one", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "a": { "enum": ["x", "y"] },
        "b": { "enum": ["p", "q"] }
      },
      "not": {
        "properties": {
          "a": { "const": "x" },
          "b": { "const": "p" }
        },
        "required": ["a", "b"]
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "a": "x",
      "b":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 10 }
    });

    expect(completions).toMatchObject([
      { label: `"q"` }
    ]);
  });

  test("boolean not schema does not break completions", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "foo": { "enum": ["a", "b"] }
      },
      "not": false
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("then applies when the if condition is met", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "shape": { "const": "circle" }
      },
      "if": {
        "properties": { "shape": { "const": "circle" } }
      },
      "then": {
        "properties": { "radius": { "type": "number" } }
      },
      "else": {
        "properties": { "radius": { "type": "string" } }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "shape": "circle",
      "radius":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 15 }
    });

    expect(completions).toMatchObject([
      { label: "number" }
    ]);
  });

  test("else applies when the if condition isn't met", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "shape": { "const": "square" }
      },
      "if": {
        "properties": { "shape": { "const": "circle" } }
      },
      "then": {
        "properties": { "radius": { "type": "number" } }
      },
      "else": {
        "properties": { "radius": { "type": "string" } }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "shape": "square",
      "radius":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 15 }
    });

    expect(completions).toMatchObject([
      { label: `""` }
    ]);
  });

  test("if must not narrow a real property's value completions", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "color": { "enum": ["red", "blue"] }
      },
      "if": {
        "properties": { "color": { "const": "red" } }
      },
      "then": {
        "properties": { "font": { "const": "bold" } }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"blue"` }
    ]);
  });

  test("dependentSchemas narrows value completion when dependent property is present", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "type": { "enum": ["foo", "bar"] },
        "value": {}
      },
      "dependentSchemas": {
        "type": {
          "properties": {
            "value": { "type": "number" }
          }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "type": "foo",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: "number" }
    ]);
  });

  test("dependentSchemas doesn't narrow value completion when dependent property is absent", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "type": { "enum": ["foo", "bar"] },
        "value": {}
      },
      "dependentSchemas": {
        "type": {
          "properties": {
            "value": { "type": "number" }
          }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: "null" },
      { label: "true" },
      { label: "false" },
      { label: "number" },
      { label: `""` },
      { label: "[]" },
      { label: "{}" }
    ]);
  });

  test("completion works with $ref", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "color": { "$ref": "#/$defs/color" }
      },
      "$defs": {
        "color": {
          "enum": ["red", "green", "blue"]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"green"` },
      { label: `"blue"` }
    ]);
  });

  test("completion works with recursive schemas", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "type": "string" },
        "branch": {
          "type": "array",
          "items": { "$ref": "#" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "branch": [
        {
          "branch":
        }
      ]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 19 }
    });

    expect(completions).toMatchObject([
      { label: "[]" }
    ]);
  });

  test("completion works with $dynamicRef", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/v1",
      "$ref": "main",

      "$defs": {
        "main": {
          "$id": "main",
          "type": "object",
          "properties": {
            "color": { "$dynamicRef": "color" }
          }
        },
        "color": {
          "$dynamicAnchor": "color",
          "enum": ["red", "green", "blue"]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"green"` },
      { label: `"blue"` }
    ]);
  });

  test("completion works with 2020-12 $dynamicRef", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "$ref": "main",

      "$defs": {
        "main": {
          "$id": "main",
          "type": "object",
          "properties": {
            "color": { "$dynamicRef": "#color" }
          },
          "$defs": {
            "color": {
              "$dynamicAnchor": "color",
              "type": "string"
            }
          }
        },
        "color": {
          "$dynamicAnchor": "color",
          "enum": ["red", "green", "blue"]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"green"` },
      { label: `"blue"` }
    ]);
  });

  test("completion works with 2020-12 $dynamicRef when falling back to static behavior", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "$id": "main",
      "type": "object",
      "properties": {
        "color": { "$dynamicRef": "#/$defs/color" }
      },
      "$defs": {
        "color": {
          "enum": ["red", "green", "blue"]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "color":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"` },
      { label: `"green"` },
      { label: `"blue"` }
    ]);
  });

  test("completion works with $recursiveRef", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2019-09/schema",
      "$recursiveAnchor": true,
      "$ref": "#/$defs/tree",
      "properties": {
        "branch": { "maxItems": 3 }
      },
      "$defs": {
        "tree": {
          "$id": "tree",
          "$recursiveAnchor": true,
          "type": "object",
          "properties": {
            "value": { "type": "string" },
            "branch": {
              "type": "array",
              "items": { "$recursiveRef": "#" }
            }
          }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "branch":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    });

    expect(completions).toMatchObject([
      { label: "[]" }
    ]);
  });

  test("additionalProperties: value completion for a property not covered by 'properties'", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "type": "number" }
      },
      "additionalProperties": { "enum": ["a", "b"] }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("additionalProperties: true offers every basic type", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "type": "number" }
      },
      "additionalProperties": true
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `null` },
      { label: `true` },
      { label: `false` },
      { label: "number" },
      { label: `""` },
      { label: "[]" },
      { label: "{}" }
    ]);
  });

  test("additionalProperties: false offers no completions", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": { "type": "number" }
      },
      "additionalProperties": false
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toEqual([]);
  });

  test("patternProperties: value completion for a property matching a pattern", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "patternProperties": {
        "^str_": { "type": "string" },
        "^num_": { "type": "number" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "str_first":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 18 }
    });

    expect(completions).toMatchObject([
      { label: `""` }
    ]);
  });

  test("patternProperties: a property not matching any pattern gets no completions", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "patternProperties": {
        "^str_": { "type": "string" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "other":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toEqual([]);
  });

  test("patternProperties: multiple matching patterns are combined", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "patternProperties": {
        "^str_": { "type": "string" },
        "_foo$": { "enum": ["exact"] }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "str_foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"exact"` }
    ]);
  });

  test("patternProperties: multiple matching patterns narrow each other, not just replace", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "patternProperties": {
        "^a": { "enum": ["a", "b", "c"] },
        "b$": { "enum": ["b", "c", "d"] }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "ab":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 11 }
    });

    expect(completions).toMatchObject([
      { label: `"b"` },
      { label: `"c"` }
    ]);
  });

  test("properties and a matching patternProperties pattern both apply", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "foo": { "const": "a" }
      },
      "patternProperties": {
        "^f": { "enum": ["a", "b"] }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` }
    ]);
  });

  test("unevaluatedProperties: false offers no completions", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            {
              "properties": {
                "known": { "type": "string" }
              }
            }
          ],
          "unevaluatedProperties": false
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "known": "foo",
        "extra":
      }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 16 }
    });

    expect(completions).toEqual([]);
  });

  test("unevaluatedProperties: value completion for a property not covered by 'properties'", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            {
              "properties": {
                "known": { "type": "string" }
              }
            }
          ],
          "unevaluatedProperties": { "enum": ["yes", "no"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "known": "foo",
        "extra":
      }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"yes"` },
      { label: `"no"` }
    ]);
  });

  test("properties takes precedence over unevaluatedProperties for an incomplete property", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            {
              "properties": {
                "known": { "enum": ["a", "b"] }
              }
            }
          ],
          "unevaluatedProperties": { "enum": ["c", "d"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "known":
      }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("additionalProperties takes precedence over unevaluatedProperties", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            {
              "properties": {
                "known": { "type": "string" }
              },
              "additionalProperties": { "enum": ["a", "b"] }
            }
          ],
          "unevaluatedProperties": { "enum": ["c", "d"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "known": "foo",
        "extra":
      }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("anyOf: additionalProperties from multiple branches are combined", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "anyOf": [
        {
          "type": "object",
          "additionalProperties": { "enum": ["a"] }
        },
        {
          "type": "object",
          "additionalProperties": { "enum": ["b"] }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("anyOf: a nested object property declared differently per branch is unioned, not intersected", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "anyOf": [
        {
          "properties": {
            "meta": {
              "type": "object",
              "properties": { "tag": { "const": "one" } }
            }
          }
        },
        {
          "properties": {
            "meta": {
              "type": "object",
              "properties": { "tag": { "const": "two" } }
            }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "meta": {
        "tag":
      }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"one"` },
      { label: `"two"` }
    ]);
  });

  test("oneOf: a nested object property declared differently per branch is combined per-branch, not intersected globally", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "oneOf": [
        {
          "properties": {
            "meta": {
              "type": "object",
              "properties": { "tag": { "const": "one" } }
            }
          }
        },
        {
          "properties": {
            "meta": {
              "type": "object",
              "properties": { "tag": { "const": "two" } }
            }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "meta": {
        "tag":
      }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"one"` },
      { label: `"two"` }
    ]);
  });

  test("anyOf and allOf siblings", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "anyOf": [
        {
          "properties": {
            "value": { "const": "a" }
          }
        },
        {
          "properties": {
            "value": { "const": "b" }
          }
        }
      ],
      "allOf": [
        {
          "properties": {
            "value": { "enum": ["a", "b", "c"] }
          }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("anyOf offers union of types before a discriminant is typed", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "anyOf": [
        {
          "properties": {
            "foo": { "const": "a" },
            "bar": { "type": "null" }
          },
          "required": ["foo"]
        },
        {
          "properties": {
            "foo": { "const": "b" },
            "bar": { "type": "boolean" }
          },
          "required": ["foo"]
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "bar":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `null` },
      { label: `true` },
      { label: `false` }
    ]);
  });

  test("anyOf narrows to the branch matching the discriminant", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "anyOf": [
        {
          "properties": {
            "foo": { "const": "a" },
            "bar": { "enum": ["foo", "bar"] }
          },
          "required": ["foo"]
        },
        {
          "properties": {
            "foo": { "const": "b" },
            "bar": { "enum": ["a", "b"] }
          },
          "required": ["foo"]
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo": "a",
      "bar":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `"foo"` },
      { label: `"bar"` }
    ]);
  });

  test("oneOf narrows to the branch matching the discriminant", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "oneOf": [
        {
          "properties": {
            "foo": { "const": "a" },
            "bar": { "enum": ["foo", "bar"] }
          },
          "required": ["foo"]
        },
        {
          "properties": {
            "foo": { "const": "b" },
            "bar": { "enum": ["a", "b"] }
          },
          "required": ["foo"]
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "foo": "b",
      "bar":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 12 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("additionalProperties narrows when oneOf branches", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "oneOf": [
        {
          "type": "object",
          "properties": {
            "version": { "const": "web" }
          },
          "additionalProperties": { "type": "boolean" }
        },
        {
          "type": "object",
          "properties": {
            "version": { "const": "desktop" }
          },
          "additionalProperties": { "type": "object" }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "version": "web",
      "darkmode":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 17 }
    });

    expect(completions).toMatchObject([
      { label: `true` },
      { label: `false` }
    ]);
  });

  test("additionalProperties offers nothing when both alternative branches are filtered", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "oneOf": [
        {
          "type": "object",
          "properties": {
            "version": { "const": "web" }
          },
          "additionalProperties": { "type": "boolean" }
        },
        {
          "type": "object",
          "properties": {
            "version": { "const": "desktop" }
          },
          "additionalProperties": { "type": "object" }
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "version": "web",
      "rollout": {},
      "darkmode":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 17 }
    });

    expect(completions).toEqual([]);
  });

  test("oneOf keeps a valid branch whose own discriminant is resolved by a nested anyOf", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "oneOf": [
        {
          "properties": {
            "kind": { "const": "A" },
            "x": { "anyOf": [{ "const": "yes" }, { "const": "no" }] },
            "extra": { "const": "onlyA" }
          },
          "required": ["kind"]
        },
        {
          "properties": {
            "kind": { "const": "B" },
            "extra": { "const": "onlyB" }
          },
          "required": ["kind"]
        }
      ]
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "kind": "A",
      "x": "yes",
      "extra":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"onlyA"` }
    ]);
  });

  test("value completion for an item in an empty array", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "const": "a" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": []
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    });

    expect(completions).toMatchObject([
      {
        label: `"a"`,
        textEdit: {
          range: {
            start: { line: 2, character: 16 },
            end: { line: 2, character: 16 }
          },
          newText: `"a"`
        }
      }
    ]);
  });

  test("value completion for an existing array item value", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "const": "a" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": [""]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 17 }
    });

    expect(completions).toMatchObject([
      {
        label: `"a"`,
        textEdit: {
          range: {
            start: { line: 2, character: 16 },
            end: { line: 2, character: 18 }
          },
          newText: `"a"`
        }
      }
    ]);
  });

  test("value completion for a partially typed array item value", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "const": "a" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["f"]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 18 }
    });

    expect(completions).toMatchObject([
      {
        label: `"a"`,
        textEdit: {
          range: {
            start: { line: 2, character: 16 },
            end: { line: 2, character: 19 }
          },
          newText: `"a"`
        }
      }
    ]);
  });

  test("value completion for a new item after a trailing comma", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "const": "a" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a",]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 20 }
    });

    expect(completions).toMatchObject([
      {
        label: `"a"`,
        textEdit: {
          range: {
            start: { line: 2, character: 20 },
            end: { line: 2, character: 20 }
          },
          newText: ` "a"`
        }
      }
    ]);
  });

  test("value completion for a new item after a trailing comma with a space", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "const": "a" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a", ]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 21 }
    });

    expect(completions).toMatchObject([
      {
        label: `"a"`,
        textEdit: {
          range: {
            start: { line: 2, character: 21 },
            end: { line: 2, character: 21 }
          },
          newText: `"a"`
        }
      }
    ]);
  });

  test("value completion for a new item at the beginning of an array", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "const": "a" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": [, "a"]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    });

    expect(completions).toMatchObject([
      {
        label: `"a"`,
        textEdit: {
          range: {
            start: { line: 2, character: 16 },
            end: { line: 2, character: 16 }
          },
          newText: `"a"`
        }
      }
    ]);
  });

  test("value completion for a new item in the middle of an array", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "const": "a" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a",, "a"]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 21 }
    });

    expect(completions).toMatchObject([
      {
        label: `"a"`,
        textEdit: {
          range: {
            start: { line: 2, character: 21 },
            end: { line: 2, character: 21 }
          },
          newText: ` "a"`
        }
      }
    ]);
  });

  test("items: property value completion inside an array item", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "tag": { "enum": ["one", "two"] }
            }
          }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": [
        {
          "tag":
        }
      ]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"one"` },
      { label: `"two"` }
    ]);
  });

  test("items: value completion for a nested array item", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": {
            "type": "array",
            "items": { "enum": ["x", "y"] }
          }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": [[]]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 17 }
    });

    expect(completions).toMatchObject([
      { label: `"x"` },
      { label: `"y"` }
    ]);
  });

  test("prefixItems: value completion for first item", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "prefixItems": [
            { "enum": ["a", "b"] },
            { "enum": ["c", "d"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": []
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("prefixItems: value completion for a subsequent item", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "prefixItems": [
            { "enum": ["a", "b"] },
            { "enum": ["c", "d"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a",]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 20 }
    });

    expect(completions).toMatchObject([
      { label: `"c"` },
      { label: `"d"` }
    ]);
  });

  test("prefixItems takes precedence over items", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "prefixItems": [
            { "enum": ["a", "b"] }
          ],
          "items": { "enum": ["z"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": []
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("prefixItems takes precedence over unevaluatedItems", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "allOf": [
            {
              "prefixItems": [
                { "enum": ["a", "b"] }
              ]
            }
          ],
          "unevaluatedItems": { "enum": ["z"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": []
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("unevaluatedItems applies to items beyond the prefixItems", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "allOf": [
            {
              "prefixItems": [
                { "enum": ["a", "b"] }
              ]
            }
          ],
          "unevaluatedItems": { "enum": ["z"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a",]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 20 }
    });

    expect(completions).toMatchObject([
      { label: `"z"` }
    ]);
  });

  test("items takes precedence over unevaluatedItems", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "allOf": [
            {
              "type": "array",
              "prefixItems": [
                { "enum": ["a", "b"] }
              ],
              "items": { "enum": ["z"] }
            }
          ],
          "unevalutatedItems": false
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a",]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 20 }
    });

    expect(completions).toMatchObject([
      { label: `"z"` }
    ]);
  });

  test("items (draft-07): value completion for an item in an empty array", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "const": "a" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": []
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    });

    expect(completions).toMatchObject([
      {
        label: `"a"`,
        textEdit: {
          range: {
            start: { line: 2, character: 16 },
            end: { line: 2, character: 16 }
          },
          newText: `"a"`
        }
      }
    ]);
  });

  test("items (draft-07): value completion for a new item after a trailing comma", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "const": "a" }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a",]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 20 }
    });

    expect(completions).toMatchObject([
      {
        label: `"a"`,
        textEdit: {
          range: {
            start: { line: 2, character: 20 },
            end: { line: 2, character: 20 }
          },
          newText: ` "a"`
        }
      }
    ]);
  });

  test("items (draft-07): tuple form value completion for first item", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": [
            { "enum": ["a", "b"] },
            { "enum": ["c", "d"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": []
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("items (draft-07): tuple form value completion for a subsequent item", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": [
            { "enum": ["a", "b"] },
            { "enum": ["c", "d"] }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a",]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 20 }
    });

    expect(completions).toMatchObject([
      { label: `"c"` },
      { label: `"d"` }
    ]);
  });

  test("additionalItems (draft-07): value completion for an item beyond the tuple", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": [
            { "enum": ["a", "b"] },
            { "enum": ["c", "d"] }
          ],
          "additionalItems": { "enum": ["z"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a", "b",]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 25 }
    });

    expect(completions).toMatchObject([
      { label: `"z"` }
    ]);
  });

  test("items (draft-07): tuple takes precedence over additionalItems", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": [
            { "enum": ["a", "b"] },
            { "enum": ["c", "d"] }
          ],
          "additionalItems": { "enum": ["z"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": []
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 16 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("additionalItems (draft-07): ignored when items is a single schema", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "items": { "enum": ["a", "b"] },
          "additionalItems": { "enum": ["z"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a",]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 20 }
    });

    expect(completions).toMatchObject([
      { label: `"a"` },
      { label: `"b"` }
    ]);
  });

  test("unevaluatedItems (draft-2019-09): applies to items beyond the tuple", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2019-09/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "array",
          "allOf": [
            {
              "items": [
                { "enum": ["a", "b"] }
              ]
            }
          ],
          "unevaluatedItems": { "enum": ["z"] }
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": ["a",]
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 20 }
    });

    expect(completions).toMatchObject([
      { label: `"z"` }
    ]);
  });

  test("completion is documented with the title and description of the value", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            { "const": "red", "title": "Red", "description": "The warm one" },
            { "const": "blue", "title": "Blue" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"`, documentation: { kind: MarkupKind.Markdown, value: "**Red**\n\nThe warm one" } },
      { label: `"blue"`, documentation: { kind: MarkupKind.Markdown, value: "**Blue**" } }
    ]);
  });

  test("completion is documented with the annotations of a schema applied twice only once", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [{ "$ref": "#/$defs/red" }, { "$ref": "#/$defs/red" }]
        }
      },
      "$defs": {
        "red": { "const": "red", "title": "Red" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"`, documentation: { kind: MarkupKind.Markdown, value: "**Red**" } }
    ]);
  });

  test("completion is not documented with the annotations of its location", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "title": "Color",
          "anyOf": [
            { "const": "red", "title": "Red" },
            { "const": "blue" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"`, documentation: { kind: MarkupKind.Markdown, value: "**Red**" } },
      { label: `"blue"` }
    ]);
    expect((completions as CompletionItem[])[1]).not.toHaveProperty("documentation");
  });

  test("completion is not documented when the value has no title or description", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "title": "Color",
          "enum": ["red", "blue"]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toHaveLength(2);
    for (const completion of completions as CompletionItem[]) {
      expect(completion).not.toHaveProperty("documentation");
    }
  });

  test("completion for a type is documented with the title and description of the type's schema", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            { "type": "string", "title": "Name", "description": "A name" },
            { "type": "number", "title": "Id" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: "number", documentation: { kind: MarkupKind.Markdown, value: "**Id**" } },
      { label: `""`, documentation: { kind: MarkupKind.Markdown, value: "**Name**\n\nA name" } }
    ]);
  });

  test("completion documentation prefers markdownDescription over description", async () => {
    const fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            { "const": "red", "description": "Plain", "markdownDescription": "_Markdown_" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value":
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 14 }
    });

    expect(completions).toMatchObject([
      { label: `"red"`, documentation: { kind: MarkupKind.Markdown, value: "_Markdown_" } }
    ]);
  });

  test("completion returns no completions when the schema can't be loaded", async () => {
    await client.writeDocument("instance.json", `{
      "$schema": "./missing.json",
      "value": 
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    });

    expect(completions).toEqual([]);
  });

  describe("deprecated", () => {
    test("a deprecated anyOf alternative tags its value", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              { "const": "a", "deprecationMessage": "Use b." },
              { "const": "b" }
            ]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: `"a"`, tags: [CompletionItemTag.Deprecated], documentation: { kind: "plaintext", value: "Use b." } },
        { label: `"b"` }
      ]);
      expect(completions[1].tags).toBeUndefined();
    });

    test("documentation leads with the deprecation message followed by the value's title and description", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "title": "Value",
            "anyOf": [
              { "const": "a", "title": "A", "description": "The first", "markdownDeprecationMessage": "Use **b**." },
              { "const": "b", "title": "B" }
            ]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: `"a"`, tags: [CompletionItemTag.Deprecated], documentation: { kind: "markdown", value: "Use **b**.\n\n**A**\n\nThe first" } },
        { label: `"b"`, documentation: { kind: "markdown", value: "**B**" } }
      ]);
    });

    test("values of a deprecated location aren't deprecated themselves", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "enum": ["a", "b"],
            "deprecated": true
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([{ label: `"a"` }, { label: `"b"` }]);
      expect(completions[0].tags).toBeUndefined();
      expect(completions[1].tags).toBeUndefined();
    });

    describe("values reached through applicators", () => {
      const getCompletions = async (valueSchema: string) => {
        const fixtureSchemaUri = await client.writeDocument("schema.json", `{
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "value": ${valueSchema}
          },
          "$defs": {
            "a": { "const": "a", "deprecated": true }
          }
        }`);

        await client.writeDocument("instance.json", `{
          "$schema": "${fixtureSchemaUri}",
          "value":
        }`);
        const uri = await client.openDocument("instance.json");

        return await client.sendRequest(CompletionRequest.type, {
          textDocument: { uri },
          position: { line: 2, character: 18 }
        }) as CompletionItem[];
      };

      test("a deprecated oneOf alternative reached through $ref tags its value", async () => {
        const completions = await getCompletions(`{
          "oneOf": [
            { "$ref": "#/$defs/a" },
            { "const": "b" }
          ]
        }`);

        expect(completions).toMatchObject([
          { label: `"a"`, tags: [CompletionItemTag.Deprecated] },
          { label: `"b"` }
        ]);
        expect(completions[1].tags).toBeUndefined();
      });

      test("a deprecated type alternative tags its type", async () => {
        const completions = await getCompletions(`{
          "anyOf": [
            { "type": "string", "deprecated": true },
            { "type": "boolean" }
          ]
        }`);

        expect(completions).toMatchObject([
          { label: "true" },
          { label: "false" },
          { label: `""`, tags: [CompletionItemTag.Deprecated] }
        ]);
        expect(completions[0].tags).toBeUndefined();
        expect(completions[1].tags).toBeUndefined();
      });

      test("a value deprecated under not isn't deprecated", async () => {
        const completions = await getCompletions(`{
          "enum": ["a", "b"],
          "not": { "const": "b", "deprecated": true }
        }`);

        expect(completions).toMatchObject([{ label: `"a"` }]);
        expect(completions[0].tags).toBeUndefined();
      });

      test("a value deprecated in one alternative of an intersection stays deprecated", async () => {
        const completions = await getCompletions(`{
          "enum": ["a", "b"],
          "anyOf": [
            { "const": "a", "deprecated": true },
            { "const": "b" }
          ]
        }`);

        expect(completions).toMatchObject([
          { label: `"a"`, tags: [CompletionItemTag.Deprecated] },
          { label: `"b"` }
        ]);
        expect(completions[1].tags).toBeUndefined();
      });
    });

    test("a property deprecated in an alternative of its parent doesn't deprecate its values", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "anyOf": [
          { "properties": { "value": { "enum": ["a"], "deprecated": true } } },
          { "properties": { "value": { "enum": ["b"] } } }
        ]
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([{ label: `"a"` }, { label: `"b"` }]);
      expect(completions[0].tags).toBeUndefined();
      expect(completions[1].tags).toBeUndefined();
    });
  });

  describe("enumDescriptions", () => {
    test("each enum value is documented with the description at its position", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "level": {
            "enum": ["debug", "info", "error"],
            "enumDescriptions": ["Log everything", "Log informational messages and above", "Log errors only"]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "level":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      });

      expect(completions).toMatchObject([
        { label: `"debug"`, documentation: { kind: MarkupKind.PlainText, value: "Log everything" } },
        { label: `"info"`, documentation: { kind: MarkupKind.PlainText, value: "Log informational messages and above" } },
        { label: `"error"`, documentation: { kind: MarkupKind.PlainText, value: "Log errors only" } }
      ]);
    });

    test("a value without a description at its position isn't documented and extra descriptions are ignored", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "short": {
            "enum": ["a", "b"],
            "enumDescriptions": ["The a"]
          },
          "long": {
            "enum": ["a"],
            "enumDescriptions": ["The a", "The b"]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "short":
      }`);
      const shortUri = await client.openDocument("instance.json");

      const shortCompletions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri: shortUri },
        position: { line: 2, character: 16 }
      }) as CompletionItem[];

      expect(shortCompletions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.PlainText, value: "The a" } },
        { label: `"b"` }
      ]);
      expect(shortCompletions[1]).not.toHaveProperty("documentation");

      await client.writeDocument("long.json", `{
        "$schema": "${fixtureSchemaUri}",
        "long":
      }`);
      const longUri = await client.openDocument("long.json");

      const longCompletions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri: longUri },
        position: { line: 2, character: 15 }
      });

      expect(longCompletions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.PlainText, value: "The a" } }
      ]);
    });

    test("markdownEnumDescriptions is preferred over enumDescriptions", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "enum": ["a", "b"],
            "enumDescriptions": ["Plain a", "Plain b"],
            "markdownEnumDescriptions": ["_Markdown_ a"]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      });

      expect(completions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.Markdown, value: "_Markdown_ a" } },
        { label: `"b"`, documentation: { kind: MarkupKind.PlainText, value: "Plain b" } }
      ]);
    });

    test("an enum reached through $ref is documented", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": { "$ref": "#/$defs/value" }
        },
        "$defs": {
          "value": {
            "enum": ["a"],
            "enumDescriptions": ["The a"]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      });

      expect(completions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.PlainText, value: "The a" } }
      ]);
    });

    test("the description follows the title and description of an anyOf alternative", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              { "enum": ["a"], "title": "A", "enumDescriptions": ["The a."] },
              { "enum": ["b"] }
            ]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.Markdown, value: "**A**\n\nThe a\\." } },
        { label: `"b"` }
      ]);
      expect(completions[1]).not.toHaveProperty("documentation");
    });

    test("a partially typed value is documented", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "enum": ["a", "b"],
            "enumDescriptions": ["The a", "The b"]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value": "a
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 19 }
      });

      expect(completions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.PlainText, value: "The a" } },
        { label: `"b"`, documentation: { kind: MarkupKind.PlainText, value: "The b" } }
      ]);
    });

    test("descriptions that aren't an array of strings are ignored", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "enum": ["a"],
            "enumDescriptions": ["The a"],
            "markdownEnumDescriptions": "The **a**"
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      });

      expect(completions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.PlainText, value: "The a" } }
      ]);
    });

    test("the deprecation message comes before the description", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "enum": ["a", "b"],
            "enumDescriptions": ["The a", "The b"],
            "anyOf": [
              { "const": "a", "deprecationMessage": "Use b." },
              { "const": "b" }
            ]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      });

      expect(completions).toMatchObject([
        { label: `"a"`, tags: [CompletionItemTag.Deprecated], documentation: { kind: MarkupKind.PlainText, value: "Use b.\n\nThe a" } },
        { label: `"b"`, documentation: { kind: MarkupKind.PlainText, value: "The b" } }
      ]);
    });

    test("enumDescriptions from a dialect that includes the vscode vocabulary", async () => {
      await client.writeDocument("meta-schema.json", `{
        "$id": "https://example.com/dialect/vscode",
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "$vocabulary": {
          "https://json-schema.org/draft/2020-12/vocab/core": true,
          "https://json-schema.org/draft/2020-12/vocab/applicator": true,
          "https://json-schema.org/draft/2020-12/vocab/validation": true,
          "https://microsoft.com/vocab/vscode": true
        },
        "$dynamicAnchor": "meta",
        "allOf": [
          { "$ref": "https://json-schema.org/draft/2020-12/schema" },
          { "$ref": "https://microsoft.com/meta/vscode" }
        ]
      }`);

      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://example.com/dialect/vscode",
        "type": "object",
        "properties": {
          "value": {
            "enum": ["a", "b"],
            "enumDescriptions": ["The a"],
            "markdownEnumDescriptions": ["", "The **b**"]
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      });

      expect(completions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.PlainText, value: "The a" } },
        { label: `"b"`, documentation: { kind: MarkupKind.Markdown, value: "The **b**" } }
      ]);
    });

    test("a schema that applies more than once at a location is described once", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "$ref": "#/$defs/value",
            "anyOf": [{ "$ref": "#/$defs/value" }, { "type": "number" }]
          }
        },
        "$defs": {
          "value": { "enum": ["a"], "enumDescriptions": ["The a"] }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value":
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 16 }
      });

      expect(completions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.PlainText, value: "The a" } }
      ]);
    });

    test("a schema that applies more than once at a location is described once for a partially typed value", async () => {
      const fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "$ref": "#/$defs/value",
            "anyOf": [{ "$ref": "#/$defs/value" }, { "type": "number" }]
          }
        },
        "$defs": {
          "value": { "enum": ["a"], "enumDescriptions": ["The a"] }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value": "a
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 19 }
      });

      expect(completions).toMatchObject([
        { label: `"a"`, documentation: { kind: MarkupKind.PlainText, value: "The a" } }
      ]);
    });
  });
});

describe("Value completions for clients that don't support markdown", () => {
  let client: TestClient;

  beforeEach(async () => {
    client = new TestClient();
    await client.start({
      capabilities: {
        textDocument: {
          completion: {
            completionItem: { documentationFormat: [MarkupKind.PlainText] }
          }
        }
      }
    });
  });

  afterEach(async () => {
    await client.stop();
  });

  test("documentation is plain text without escaping", async () => {
    const schemaUri = await client.writeDocument("schema.json", JSON.stringify({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties: {
        value: {
          anyOf: [
            { const: "red", title: "Red", description: "The *warm* one", markdownDescription: "The **warm** one" },
            { const: "blue" }
          ]
        }
      }
    }));
    await client.writeDocument("instance.json", `{\n  "$schema": "${schemaUri}",\n  "value":\n}`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    }) as CompletionItem[];

    expect(completions).toMatchObject([
      { label: `"red"`, documentation: { kind: MarkupKind.PlainText, value: "Red\n\nThe *warm* one" } },
      { label: `"blue"` }
    ]);
    expect(completions[1]).not.toHaveProperty("documentation");
  });

  test("enumDescriptions is used instead of markdownEnumDescriptions", async () => {
    const schemaUri = await client.writeDocument("schema.json", JSON.stringify({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties: {
        level: {
          enum: ["debug", "error"],
          enumDescriptions: ["Log everything", "Log *errors* only"],
          markdownEnumDescriptions: ["Log _everything_", "Log **errors** only"]
        }
      }
    }));
    await client.writeDocument("instance.json", `{\n  "$schema": "${schemaUri}",\n  "level":\n}`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    }) as CompletionItem[];

    expect(completions).toMatchObject([
      { label: `"debug"`, documentation: { kind: MarkupKind.PlainText, value: "Log everything" } },
      { label: `"error"`, documentation: { kind: MarkupKind.PlainText, value: "Log *errors* only" } }
    ]);
  });
});
