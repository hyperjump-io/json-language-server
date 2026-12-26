import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { HoverRequest, MarkupKind } from "vscode-languageserver";
import { TestClient } from "../test/TestClient.ts";
import { ReadFileRequest } from "../protocol/hyperjump-readFile.ts";

import type { Position } from "vscode-languageserver";

describe("Hover", () => {
  let client: TestClient;
  let fixtureSchemaUri: string;

  beforeEach(async () => {
    client = new TestClient();
    await client.start();
  });

  afterEach(async () => {
    await client.stop();
  });

  // Hovers over an instance with the given properties, which start on line 2
  const hover = async (schema: object, properties: string, position: Position) => {
    fixtureSchemaUri = await client.writeDocument("schema.json", JSON.stringify({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      ...schema
    }));
    await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n${properties}\n}`);
    const uri = await client.openDocument("instance.json");

    return client.sendRequest(HoverRequest.type, { textDocument: { uri }, position });
  };

  const hoverTitles = (...titles: string[]) => ({
    contents: {
      kind: "markdown",
      value: `${titles.map((title) => `**${title}**\n\n`).join("")}---\n\n_hyperjump-json-language-server_`
    }
  });

  test("should return title and description on hover over a property value", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "title": "Full Name",
          "description": "The full name of the person.",
          "type": "string"
        }
      }
    }`);

    const instanceText = `{\n  "$schema": "${fixtureSchemaUri}",\n  "name": "Alice"\n}`;
    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Full Name**

The full name of the person\\.

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should return the description from the matching oneOf branch when a sibling property is invalid", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "oneOf": [
        {
          "properties": {
            "kind": { "const": "a" },
            "name": { "description": "Name for kind a." },
            "age": { "type": "number" }
          }
        },
        {
          "properties": {
            "kind": { "const": "b" },
            "name": { "description": "Name for kind b." },
            "age": { "type": "number" }
          }
        }
      ]
    }`);

    const instanceText = `{\n  "$schema": "${fixtureSchemaUri}",\n  "kind": "a",\n  "name": "Alice",\n  "age": "invalid"\n}`;
    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `Name for kind a\\.

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should return descriptions from a $ref and its sibling on hover over an incomplete property", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "$ref": "#/$defs/name",
          "description": "Sibling description."
        }
      },
      "$defs": {
        "name": { "description": "Referenced description." }
      }
    }`);

    const instanceText = `{\n  "$schema": "${fixtureSchemaUri}",\n  "name":\n}`;
    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 4 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `Referenced description\\.

Sibling description\\.

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should return annotations in the order they appear in the schema on hover over a property value", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "description": "First description.",
          "$ref": "#/$defs/name"
        }
      },
      "$defs": {
        "name": { "description": "Second description." }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name": "foo"
    }`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `First description\\.

Second description\\.

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should return annotations in the order they appear in the schema on hover over an incomplete property", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "description": "First description.",
          "$ref": "#/$defs/name"
        }
      },
      "$defs": {
        "name": { "description": "Second description." }
      }
    }`);

    const instanceText = `{\n  "$schema": "${fixtureSchemaUri}",\n  "name":\n}`;
    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 4 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `First description\\.

Second description\\.

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should return null on hover when no schema is associated", async () => {
    await client.writeDocument("no-schema.json", `{"key": "value"}`);
    const uri = await client.openDocument("no-schema.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 0, character: 8 }
    });

    expect(result).toBeNull();
  });

  test("should return null on hover over a property with no title or description", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "age": { "type": "number" }
      }
    }`);

    await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n  "age": 30\n}`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 8 }
    });

    expect(result).toBeNull();
  });

  test("should return only title when description is absent", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "status": {
          "title": "Status",
          "type": "string"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n  "status": "active"\n}`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Status**

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should return only description when title is absent", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "status": {
          "description": "This is the Status",
          "type": "string"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n  "status": "active"\n}`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 12 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `This is the Status

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should return null on hover in a document with JSON parse errors", async () => {
    await client.writeDocument("bad.json", `{"key": `);
    const uri = await client.openDocument("bad.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 0, character: 4 }
    });

    expect(result).toBeNull();
  });

  test("Hover should drop annotations for failing schemas", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "number",
          "oneOf": [
            {
              "minimum": 50,
              "title": "Big number",
              "description": "i am a big number"
            },
            {
              "maximum": 10,
              "title": "Small number",
              "description": " i am a small number"
            }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": 90
    }`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 15 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Big number**

i am a big number

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("Hover should return all annotations if multiple are applicable at an instanceLocation", async () => {
    fixtureSchemaUri = await client.writeDocument(
      "schema.json",
      `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "number",
          "title": "Number",
          "description": "i am a number",
          "allOf": [
            {
              "minimum": 50,
              "title": "Big number",
              "description": "i am a big number"
            }
          ]
        }
      }
    }`
    );

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": 90
    }`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Number**

i am a number

**Big number**

i am a big number

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should use the annotations of a schema applied twice only once on hover over a property value", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "allOf": [{ "$ref": "#/$defs/name" }, { "$ref": "#/$defs/name" }] }
      },
      "$defs": {
        "name": { "title": "Name", "description": "A name." }
      }
    }`);

    const instanceText = `{\n  "$schema": "${fixtureSchemaUri}",\n  "name": "x"\n}`;
    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Name**

A name\\.

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should use the annotations of a schema applied twice only once on hover over an incomplete property", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "allOf": [{ "$ref": "#/$defs/name" }, { "$ref": "#/$defs/name" }] }
      },
      "$defs": {
        "name": { "title": "Name", "description": "A name." }
      }
    }`);

    const instanceText = `{\n  "$schema": "${fixtureSchemaUri}",\n  "name":\n}`;
    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 4 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Name**

A name\\.

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should use the annotations of a schema applied both conditionally and unconditionally only once", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "allOf": [{ "$ref": "#/$defs/name" }],
          "anyOf": [{ "$ref": "#/$defs/name" }, { "type": "number" }]
        }
      },
      "$defs": {
        "name": { "title": "Name", "description": "A name." }
      }
    }`);

    const instanceText = `{\n  "$schema": "${fixtureSchemaUri}",\n  "name": "x"\n}`;
    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Name**

A name\\.

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should repeat a title that different schemas both have", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "$ref": "#/$defs/name", "title": "Name" }
      },
      "$defs": {
        "name": { "title": "Name", "description": "A name." }
      }
    }`);

    const instanceText = `{\n  "$schema": "${fixtureSchemaUri}",\n  "name": "x"\n}`;
    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Name**

A name\\.

**Name**

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should not duplicate annotations when the referenced schema is edited while the instance stays open", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "age": {
          "title": "Title 1",
          "description": "Age of the user in years.",
          "type": "number"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n  "age": 25\n}`);
    const initialValidation = client.getDiagnostics("instance.json");
    const uri = await client.openDocument("instance.json");

    await initialValidation;

    const secondValidation = client.getDiagnostics("instance.json");
    await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "age": {
          "title": "New Title",
          "description": "Age of the user in years.",
          "type": "number"
        }
      }
    }`);

    await secondValidation;

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**New Title**

Age of the user in years\\.

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("if schema fails as a whole but a sub-schema passes then hover should return annotations for passing sub-schemas", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value1": {
          "type": "number",
          "title": "A Number"
        },
        "value2": {
          "type": "string",
          "title": "A string"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value1": 90,
      "value2": 90
    }`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**A Number**

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("hover with an invalid schema", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "invalid",
      "properties": {
        "value": {
          "type": "invalid",
          "title": "A Number"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": 90
    }`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 1, character: 10 }
    });

    expect(result).toEqual(null);
  });

  test("should return markdownDescription on hover when present", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "title": "Full Name",
          "markdownDescription": "The **full name** of the [person](https://example.com).",
          "type": "string"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name": "Alice"
    }`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Full Name**

The **full name** of the [person](https://example.com).

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should use description when markdownDescription isn't a string", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "description": "Plain text description",
          "markdownDescription": { "en": "The **markdown** description" },
          "type": "string"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name": "Alice"
    }`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `Plain text description

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should prefer markdownDescription over description when both are present", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "title": "Full Name",
          "description": "Plain text description",
          "markdownDescription": "The **markdown** description",
          "type": "string"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name": "Alice"
    }`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `**Full Name**

The **markdown** description

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("should return markdownDescription when hovering over the property key", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "markdownDescription": "Person's *name*",
          "type": "string"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name": "Alice"
    }`);
    const uri = await client.openDocument("instance.json");

    // Hover over "name" key
    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 8 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `Person's *name*

---

_hyperjump-json-language-server_`
      }
    });
  });

  describe("location and value annotations", () => {
    const schema = `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "color": {
          "description": "The color",
          "anyOf": [
            { "const": "red", "description": "Legacy red" },
            { "const": "green" }
          ]
        }
      }
    }`;

    test("hovering a property key shows only the annotations that apply no matter what the value is", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", schema);
      await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n  "color": "red"\n}`);
      const uri = await client.openDocument("instance.json");

      const result = await client.sendRequest(HoverRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 4 }
      });

      expect(result).toEqual({
        contents: {
          kind: "markdown",
          value: `The color

---

_hyperjump-json-language-server_`
        }
      });
    });

    test("hovering a value shows the annotations of the property and then of the value", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", schema);
      await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n  "color": "red"\n}`);
      const uri = await client.openDocument("instance.json");

      const result = await client.sendRequest(HoverRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 12 }
      });

      expect(result).toEqual({
        contents: {
          kind: "markdown",
          value: `The color

Legacy red

---

_hyperjump-json-language-server_`
        }
      });
    });

    test("hovering an incomplete property key shows only the annotations that apply no matter what the value is", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", schema);
      await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n  "color":\n}`);
      const uri = await client.openDocument("instance.json");

      const result = await client.sendRequest(HoverRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 4 }
      });

      expect(result).toEqual({
        contents: {
          kind: "markdown",
          value: `The color

---

_hyperjump-json-language-server_`
        }
      });
    });

    test("hovering a property key shows its own annotations", async () => {
      const result = await hover({
        properties: {
          foo: { title: "Foo" }
        }
      }, `  "foo": 42`, { line: 2, character: 4 });

      expect(result).toEqual(hoverTitles("Foo"));
    });

    test("hovering a property key shows its own annotations even if its value is invalid", async () => {
      const result = await hover({
        properties: {
          foo: { type: "string", title: "Foo" }
        }
      }, `  "foo": 42`, { line: 2, character: 4 });

      expect(result).toEqual(hoverTitles("Foo"));
    });

    test("hovering a property key shows annotations through $ref", async () => {
      const result = await hover({
        properties: {
          foo: { $ref: "#/$defs/foo" }
        },
        $defs: {
          foo: { title: "Foo" }
        }
      }, `  "foo": 42`, { line: 2, character: 4 });

      expect(result).toEqual(hoverTitles("Foo"));
    });

    test("hovering a property key shows annotations through allOf", async () => {
      const result = await hover({
        properties: {
          bar: { allOf: [{ title: "Bar" }] }
        }
      }, `  "bar": 42`, { line: 2, character: 4 });

      expect(result).toEqual(hoverTitles("Bar"));
    });

    test("hovering a property key shows annotations through $dynamicRef", async () => {
      const result = await hover({
        $dynamicAnchor: "foo",
        properties: {
          foo: { $dynamicRef: "#foo" }
        },
        title: "Foo"
      }, `  "foo": {}`, { line: 2, character: 4 });

      expect(result).toEqual(hoverTitles("Foo"));
    });

    test("hovering a property key doesn't show the annotations of an anyOf alternative", async () => {
      const result = await hover({
        properties: {
          color: {
            anyOf: [
              { const: "red", title: "Red" },
              { enum: ["green", "blue"] }
            ]
          }
        }
      }, `  "color": "red"`, { line: 2, character: 4 });

      expect(result).toBeNull();
    });

    test("hovering a value shows the annotations of the anyOf alternative it matches", async () => {
      const result = await hover({
        properties: {
          color: {
            anyOf: [
              { const: "red", title: "Red" },
              { enum: ["green", "blue"] }
            ]
          }
        }
      }, `  "color": "red"`, { line: 2, character: 12 });

      expect(result).toEqual(hoverTitles("Red"));
    });

    test("hovering a value doesn't show the annotations of an anyOf alternative that is discriminated out", async () => {
      const result = await hover({
        properties: {
          color: {
            anyOf: [
              { const: "red", title: "Red" },
              { enum: ["green", "blue"] }
            ]
          }
        }
      }, `  "color": "green"`, { line: 2, character: 12 });

      expect(result).toBeNull();
    });

    test("hovering a property key doesn't show the annotations of a then", async () => {
      const result = await hover({
        properties: {
          foo: {
            if: { type: "string" },
            then: { title: "String foo" }
          }
        }
      }, `  "foo": "a"`, { line: 2, character: 4 });

      expect(result).toBeNull();
    });

    test("hovering a value shows the annotations of a then", async () => {
      const result = await hover({
        properties: {
          foo: {
            if: { type: "string" },
            then: { title: "String foo" }
          }
        }
      }, `  "foo": "a"`, { line: 2, character: 10 });

      expect(result).toEqual(hoverTitles("String foo"));
    });

    test("hovering a property key shows annotations that depend on a sibling", async () => {
      const result = await hover({
        if: {
          properties: { version: { const: 1 } }
        },
        then: {
          properties: { foo: { title: "Foo" } }
        }
      }, `  "version": 1,\n  "foo": 42`, { line: 3, character: 4 });

      expect(result).toEqual(hoverTitles("Foo"));
    });

    test("hovering a property key shows annotations of the property in an alternative of its parent", async () => {
      const result = await hover({
        anyOf: [
          { properties: { kind: { const: "a" }, foo: { title: "Foo" } } },
          { properties: { kind: { const: "b" } } }
        ]
      }, `  "kind": "a",\n  "foo": 42`, { line: 3, character: 4 });

      expect(result).toEqual(hoverTitles("Foo"));
    });

    test("hovering an item shows its annotations", async () => {
      const schema = {
        properties: {
          list: {
            prefixItems: [{ title: "First" }],
            items: { anyOf: [{ const: 1, title: "One" }, { const: 2 }] }
          }
        }
      };
      const properties = `  "list": ["a", 1, 2]`;

      expect(await hover(schema, properties, { line: 2, character: 12 })).toEqual(hoverTitles("First"));
      expect(await hover(schema, properties, { line: 2, character: 16 })).toEqual(hoverTitles("One"));
      expect(await hover(schema, properties, { line: 2, character: 19 })).toBeNull();
    });

    test("hovering an incomplete property key shows annotations through $ref and allOf", async () => {
      const result = await hover({
        properties: {
          foo: { $ref: "#/$defs/foo" }
        },
        $defs: {
          foo: { allOf: [{ title: "Foo" }] }
        }
      }, `  "foo":`, { line: 2, character: 4 });

      expect(result).toEqual(hoverTitles("Foo"));
    });

    test("hovering an incomplete property key doesn't show the annotations of an anyOf alternative", async () => {
      const result = await hover({
        properties: {
          bar: { anyOf: [{ const: "a", title: "A" }, { const: "b" }] }
        }
      }, `  "bar":`, { line: 2, character: 4 });

      expect(result).toBeNull();
    });

    test("hovering a value doesn't show annotations under not", async () => {
      const result = await hover({
        properties: {
          color: {
            not: { const: "green", title: "Green" }
          }
        }
      }, `  "color": "red"`, { line: 2, character: 12 });

      expect(result).toBeNull();
    });
  });

  describe("anyOf/oneOf discrimination", () => {
    const hoverValue = (schema: object, value: string) => hover(schema, `  "foo": ${value}`, { line: 2, character: 9 });

    test("an alternative whose type doesn't match an object is dropped", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { type: "string", title: "String" },
              { type: "object", title: "Object" }
            ]
          }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("Object"));
    });

    test("a type under an alternative's anyOf doesn't drop it", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { title: "A", anyOf: [{ type: "string" }, { required: ["x"] }] },
              { type: "object", title: "B" }
            ]
          }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("A", "B"));
    });

    test("a type under an alternative's $ref or allOf drops it", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { title: "A", $ref: "#/$defs/string" },
              { title: "B", allOf: [{ type: "string" }] },
              { type: "object", title: "C" }
            ]
          }
        },
        $defs: {
          string: { type: "string" }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("C"));
    });

    test("a type under every alternative of an alternative's anyOf drops it", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { title: "A", anyOf: [{ type: "string" }, { type: "number" }] },
              { type: "object", title: "B" }
            ]
          }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("B"));
    });

    test("a type under an alternative's if doesn't drop it", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { title: "A", if: { type: "string" } },
              { type: "object", title: "B" }
            ]
          }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("A", "B"));
    });

    test("a type under a property of an alternative doesn't drop it", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { title: "A", properties: { a: { type: "string" } } },
              { type: "object", title: "B" }
            ]
          }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("A", "B"));
    });

    test("an alternative that reaches a false schema is dropped", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { title: "A", $ref: "#/$defs/never" },
              { title: "B" }
            ]
          }
        },
        $defs: {
          never: false
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("B"));
    });

    test("alternatives aren't dropped if they all fail type", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { type: "string", title: "A" },
              { type: "number", title: "B" }
            ]
          }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("A", "B"));
    });

    test("an object's other failures don't drop alternatives", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { type: "object", required: ["a"], title: "A" },
              { type: "object", required: ["b"], title: "B" }
            ]
          }
        }
      }, `{ "a": 1 }`);

      expect(result).toEqual(hoverTitles("A", "B"));
    });

    test("an alternative with an enum without a value of the instance's type is dropped", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { enum: ["a", "b"], title: "Preset" },
              { type: "object", title: "Custom" }
            ]
          }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("Custom"));
    });

    test("an alternative with an enum with a value of the instance's type isn't dropped", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { enum: ["a", { b: 1 }], title: "A" },
              { type: "object", title: "B" }
            ]
          }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("A", "B"));
    });

    test("an alternative with a const of a different type than the instance is dropped", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { const: 42, title: "A" },
              { type: "array", title: "B" }
            ]
          }
        }
      }, "[]");

      expect(result).toEqual(hoverTitles("B"));
    });

    test("an alternative whose type doesn't match an array is dropped", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { type: "string", title: "String" },
              { type: "array", title: "Array" }
            ]
          }
        }
      }, "[1]");

      expect(result).toEqual(hoverTitles("Array"));
    });

    test("a oneOf alternative whose type doesn't match is dropped", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            oneOf: [
              { type: "string", title: "String" },
              { type: "object", title: "Object" }
            ]
          }
        }
      }, "{}");

      expect(result).toEqual(hoverTitles("Object"));
    });

    test("an alternative whose type doesn't match a primitive is dropped", async () => {
      const result = await hoverValue({
        properties: {
          foo: {
            anyOf: [
              { type: "boolean", title: "Boolean" },
              { enum: ["a", "b"], title: "Enum" }
            ]
          }
        }
      }, `"x"`);

      expect(result).toEqual(hoverTitles("Enum"));
    });
  });

  test("should return markdownDescription from a dialect that includes the vscode vocabulary", async () => {
    await client.writeDocument("meta-schema.json", `{
      "$id": "https://example.com/dialect/vscode",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "$vocabulary": {
        "https://json-schema.org/draft/2020-12/vocab/core": true,
        "https://json-schema.org/draft/2020-12/vocab/applicator": true,
        "https://json-schema.org/draft/2020-12/vocab/validation": true,
        "https://json-schema.org/draft/2020-12/vocab/meta-data": true,
        "https://microsoft.com/vocab/vscode": true
      },
      "$dynamicAnchor": "meta",
      "allOf": [
        { "$ref": "https://json-schema.org/draft/2020-12/schema" },
        { "$ref": "https://microsoft.com/meta/vscode" }
      ]
    }`);

    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://example.com/dialect/vscode",
      "type": "object",
      "properties": {
        "name": {
          "markdownDescription": "The **vocabulary** description",
          "type": "string"
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "name": "Alice"
    }`);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 10 }
    });

    expect(result).toEqual({
      contents: {
        kind: "markdown",
        value: `The **vocabulary** description

---

_hyperjump-json-language-server_`
      }
    });
  });

  test("a validation that finishes after its document closes isn't used for the reopened document", async () => {
    const schemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "name": { "title": "Name" }
      }
    }`);
    await client.writeDocument("test.json", `{ "$schema": "${schemaUri}", "name": "foo" }`);

    // Hold the schema read so the validation is still in flight when the document closes
    const { promise: schemaRequested, resolve: requestSchema } = Promise.withResolvers<void>();
    const { promise: schemaReleased, resolve: releaseSchema } = Promise.withResolvers<void>();
    client.onRequest(ReadFileRequest.type, async ({ uri }) => {
      if (uri === schemaUri) {
        requestSchema();
        await schemaReleased;
      }
      return await readFile(fileURLToPath(uri), "utf8");
    });

    await client.openDocument("test.json");
    await schemaRequested;

    // Wait for the close to be handled so its diagnostics can't be mistaken for the reopened document's
    const closeDiagnostics = client.getDiagnostics("test.json");
    await client.closeDocument("test.json");
    await closeDiagnostics;

    // The reopened document doesn't have a schema, so a hover can only come from the stale validation
    await client.writeDocument("test.json", `{ "name": "foo" }`);
    const reopenDiagnostics = client.getDiagnostics("test.json");
    const uri = await client.openDocument("test.json");
    await reopenDiagnostics;

    // The stale validation is waiting on the same schema, so it finishes before this document is validated
    releaseSchema();
    await client.writeDocument("other.json", `{ "$schema": "${schemaUri}" }`);
    const otherDiagnostics = client.getDiagnostics("other.json");
    await client.openDocument("other.json");
    await otherDiagnostics;

    const result = await client.sendRequest(HoverRequest.type, {
      textDocument: { uri },
      position: { line: 0, character: 4 }
    });

    expect(result).toBeNull();
  });

  describe("annotations from a parent's anyOf/oneOf alternatives", () => {
    const properties = `  "value": {\n    "name": "x"\n  }`;
    const keyPosition = { line: 3, character: 6 };
    const valuePosition = { line: 3, character: 14 };

    test("hovering a property key shows the titles of every alternative", async () => {
      const result = await hover({
        properties: {
          value: {
            anyOf: [
              { properties: { name: { title: "Cat name" } } },
              { properties: { name: { title: "Dog name" } } }
            ]
          }
        }
      }, properties, keyPosition);

      expect(result).toEqual(hoverTitles("Cat name", "Dog name"));
    });

    test("hovering a property key shows identical titles from different alternatives", async () => {
      const result = await hover({
        properties: {
          value: {
            anyOf: [
              { properties: { name: { title: "Name" } } },
              { properties: { name: { title: "Name" } } }
            ]
          }
        }
      }, properties, keyPosition);

      expect(result).toEqual(hoverTitles("Name", "Name"));
    });

    test("hovering a property value shows the titles of every alternative", async () => {
      const result = await hover({
        properties: {
          value: {
            anyOf: [
              { properties: { name: { title: "Cat name" } } },
              { properties: { name: { title: "Dog name" } } }
            ]
          }
        }
      }, properties, valuePosition);

      expect(result).toEqual(hoverTitles("Cat name", "Dog name"));
    });

    test("hovering a property key shows the title of the only alternative that has the property", async () => {
      const result = await hover({
        properties: {
          value: {
            anyOf: [
              { properties: { name: { title: "Name" } } },
              { properties: { age: { type: "integer" } } }
            ]
          }
        }
      }, properties, keyPosition);

      expect(result).toEqual(hoverTitles("Name"));
    });

    test("hovering a property key shows the title of an alternative that deprecates the property when the others don't", async () => {
      const result = await hover({
        properties: {
          value: {
            anyOf: [
              { properties: { name: { title: "Old name", deprecated: true } } },
              { properties: { name: { title: "Dog name" } } }
            ]
          }
        }
      }, properties, keyPosition);

      expect(result).toEqual(hoverTitles("Old name", "Dog name"));
    });

    test("hovering a property key shows a $ref and a sibling title in the only alternative", async () => {
      const result = await hover({
        properties: {
          value: {
            anyOf: [
              { properties: { name: { $ref: "#/$defs/a", title: "B" } } }
            ]
          }
        },
        $defs: {
          a: { title: "A" }
        }
      }, properties, keyPosition);

      expect(result).toEqual(hoverTitles("A", "B"));
    });

    test("a schema with alternatives applied twice contributes its annotations only once", async () => {
      const result = await hover({
        properties: {
          value: {
            allOf: [{ $ref: "#/$defs/v" }, { $ref: "#/$defs/v" }]
          }
        },
        $defs: {
          v: {
            anyOf: [
              { properties: { name: { title: "S", description: "C" } } },
              { properties: { name: { title: "S", description: "D" } } }
            ]
          }
        }
      }, properties, valuePosition);

      expect(result).toEqual({
        contents: {
          kind: "markdown",
          value: `**S**

C

**S**

D

---

_hyperjump-json-language-server_`
        }
      });
    });
  });

  describe("enumDescriptions", () => {
    const schema = {
      properties: {
        level: {
          title: "Level",
          enum: ["debug", "error"],
          enumDescriptions: ["Log everything", "Log errors only"]
        }
      }
    };

    test("hovering an enum value shows the description at its position after the title and description", async () => {
      const result = await hover(schema, `  "level": "error"`, { line: 2, character: 13 });

      expect(result).toEqual({
        contents: {
          kind: "markdown",
          value: `**Level**

Log errors only

---

_hyperjump-json-language-server_`
        }
      });
    });

    test("hovering the property key doesn't show the description of its value", async () => {
      const result = await hover(schema, `  "level": "error"`, { line: 2, character: 4 });

      expect(result).toEqual(hoverTitles("Level"));
    });

    test("hovering the colon of a property doesn't show the description of its value", async () => {
      const result = await hover(schema, `  "level": "error"`, { line: 2, character: 9 });

      expect(result).toEqual(hoverTitles("Level"));
    });

    test("hovering a value that isn't in the enum shows no description", async () => {
      const result = await hover(schema, `  "level": "trace"`, { line: 2, character: 13 });

      expect(result).toEqual(hoverTitles("Level"));
    });

    test("markdownEnumDescriptions is preferred over enumDescriptions", async () => {
      const result = await hover({
        properties: {
          level: {
            enum: ["debug", "error"],
            enumDescriptions: ["Log everything", "Log errors only"],
            markdownEnumDescriptions: ["", "Log **errors** only"]
          }
        }
      }, `  "level": "error"`, { line: 2, character: 13 });

      expect(result).toEqual({
        contents: {
          kind: "markdown",
          value: `Log **errors** only

---

_hyperjump-json-language-server_`
        }
      });
    });

    test("an object value is matched no matter how its keys are ordered", async () => {
      const result = await hover({
        properties: {
          value: {
            enum: [{ 10: 1, b: 2, 9: 3 }],
            enumDescriptions: ["The object"]
          }
        }
      }, `  "value": { "b": 2, "9": 3, "10": 1 }`, { line: 2, character: 11 });

      expect(result).toEqual({
        contents: {
          kind: "markdown",
          value: `The object

---

_hyperjump-json-language-server_`
        }
      });
    });

    test("a number value is matched by its value", async () => {
      const result = await hover({
        properties: {
          value: {
            enum: [1, 2],
            enumDescriptions: ["One", "Two"]
          }
        }
      }, `  "value": 2.0`, { line: 2, character: 11 });

      expect(result).toEqual({
        contents: {
          kind: "markdown",
          value: `Two

---

_hyperjump-json-language-server_`
        }
      });
    });

    test("descriptions that aren't an array of strings are ignored", async () => {
      const result = await hover({
        properties: {
          level: {
            enum: ["debug", "error"],
            enumDescriptions: ["Log everything", "Log errors only"],
            markdownEnumDescriptions: [42, 42]
          }
        }
      }, `  "level": "error"`, { line: 2, character: 13 });

      expect(result).toEqual({
        contents: {
          kind: "markdown",
          value: `Log errors only

---

_hyperjump-json-language-server_`
        }
      });
    });
  });

  describe("default and examples", () => {
    const hoverMarkdown = (value: string) => ({
      contents: {
        kind: "markdown",
        value: `${value}\n\n---\n\n_hyperjump-json-language-server_`
      }
    });

    test("shows the default after the title and description", async () => {
      const result = await hover({
        properties: {
          name: { title: "Name", description: "A name.", default: "Alice" }
        }
      }, `  "name": "Bob"`, { line: 2, character: 12 });

      expect(result).toEqual(hoverMarkdown(`**Name**

A name\\.

**Default:** \`"Alice"\``));
    });

    test("shows the default of a property with no title or description", async () => {
      const result = await hover({
        properties: {
          retries: { type: "number", default: 3 }
        }
      }, `  "retries": 5`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown(`**Default:** \`3\``));
    });

    test("shows a default of null", async () => {
      const result = await hover({
        properties: {
          parent: { default: null }
        }
      }, `  "parent": "x"`, { line: 2, character: 14 });

      expect(result).toEqual(hoverMarkdown(`**Default:** \`null\``));
    });

    test("shows a default of false", async () => {
      const result = await hover({
        properties: {
          enabled: { default: false }
        }
      }, `  "enabled": true`, { line: 2, character: 14 });

      expect(result).toEqual(hoverMarkdown(`**Default:** \`false\``));
    });

    test("shows a default of 0", async () => {
      const result = await hover({
        properties: {
          count: { default: 0 }
        }
      }, `  "count": 1`, { line: 2, character: 11 });

      expect(result).toEqual(hoverMarkdown(`**Default:** \`0\``));
    });

    test("shows a default of an empty string", async () => {
      const result = await hover({
        properties: {
          label: { default: "" }
        }
      }, `  "label": "x"`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown(`**Default:** \`""\``));
    });

    test("shows a default object as formatted JSON", async () => {
      const result = await hover({
        properties: {
          options: { default: { verbose: false, tags: ["a"] } }
        }
      }, `  "options": {}`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown(`**Default:**

\`\`\`json
{
  "verbose": false,
  "tags": [
    "a"
  ]
}
\`\`\``));
    });

    test("shows a default array as formatted JSON", async () => {
      const result = await hover({
        properties: {
          tags: { default: ["a", "b"] }
        }
      }, `  "tags": []`, { line: 2, character: 11 });

      expect(result).toEqual(hoverMarkdown(`**Default:**

\`\`\`json
[
  "a",
  "b"
]
\`\`\``));
    });

    test("shows a single example on the same line as its label", async () => {
      const result = await hover({
        properties: {
          color: { examples: ["red"] }
        }
      }, `  "color": "blue"`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown(`**Examples:** \`"red"\``));
    });

    test("shows each scalar example as a list item", async () => {
      const result = await hover({
        properties: {
          color: { description: "A color.", examples: ["red", "#00ff00"] }
        }
      }, `  "color": "blue"`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown(`A color\\.

**Examples:**

- \`"red"\`
- \`"#00ff00"\``));
    });

    test("shows structured examples as formatted JSON", async () => {
      const result = await hover({
        properties: {
          point: { examples: [{ x: 1 }, { x: 2, y: 3 }] }
        }
      }, `  "point": {}`, { line: 2, character: 12 });

      expect(result).toEqual(hoverMarkdown(`**Examples:**

\`\`\`json
{
  "x": 1
}
\`\`\`

\`\`\`json
{
  "x": 2,
  "y": 3
}
\`\`\``));
    });

    test("shows mixed examples with inline code and JSON blocks", async () => {
      const result = await hover({
        properties: {
          value: { examples: ["a", { n: 1 }] }
        }
      }, `  "value": "b"`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown(`**Examples:**

\`"a"\`

\`\`\`json
{
  "n": 1
}
\`\`\``));
    });

    test("shows examples that include false, 0, null, and an empty string", async () => {
      const result = await hover({
        properties: {
          value: { examples: [false, 0, null, ""] }
        }
      }, `  "value": true`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown(`**Examples:**

- \`false\`
- \`0\`
- \`null\`
- \`""\``));
    });

    test("shows the default before the examples", async () => {
      const result = await hover({
        properties: {
          port: { examples: [80, 443], default: 8080 }
        }
      }, `  "port": 1`, { line: 2, character: 10 });

      expect(result).toEqual(hoverMarkdown(`**Default:** \`8080\`

**Examples:**

- \`80\`
- \`443\``));
    });

    test("shows title, description, default, and examples together", async () => {
      const result = await hover({
        properties: {
          port: {
            title: "Port",
            description: "The port to listen on.",
            default: 8080,
            examples: [80, 443]
          }
        }
      }, `  "port": 1`, { line: 2, character: 10 });

      expect(result).toEqual(hoverMarkdown(`**Port**

The port to listen on\\.

**Default:** \`8080\`

**Examples:**

- \`80\`
- \`443\``));
    });

    test("doesn't show empty examples", async () => {
      const result = await hover({
        properties: {
          foo: { title: "Foo", examples: [] }
        }
      }, `  "foo": 42`, { line: 2, character: 10 });

      expect(result).toEqual(hoverTitles("Foo"));
    });

    test("shows the default and examples from a $ref'd schema with the ones from its sibling", async () => {
      const result = await hover({
        properties: {
          name: { $ref: "#/$defs/name", default: "Bob" }
        },
        $defs: {
          name: { title: "Name", examples: ["Alice"] }
        }
      }, `  "name": "x"`, { line: 2, character: 12 });

      expect(result).toEqual(hoverMarkdown(`**Name**

**Examples:** \`"Alice"\`

**Default:** \`"Bob"\``));
    });

    test("hovering a property key shows its default", async () => {
      const result = await hover({
        properties: {
          foo: { title: "Foo", default: true }
        }
      }, `  "foo": false`, { line: 2, character: 4 });

      expect(result).toEqual(hoverMarkdown(`**Foo**

**Default:** \`true\``));
    });

    test("keeps a longer inline fence when the JSON has backticks in it", async () => {
      const result = await hover({
        properties: {
          snippet: { default: "`code`" }
        }
      }, `  "snippet": ""`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown("**Default:** ``\"`code`\"``"));
    });

    test("keeps a plain fence when a JSON string contains a code fence", async () => {
      const result = await hover({
        properties: {
          snippet: { default: "```js```" }
        }
      }, `  "snippet": ""`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown("**Default:** ````\"```js```\"````"));
    });

    test("shows examples in a draft-04 schema", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", JSON.stringify({
        $schema: "http://json-schema.org/draft-04/schema#",
        properties: {
          name: { examples: ["Alice"] }
        }
      }));
      await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n  "name": "x"\n}`);
      const uri = await client.openDocument("instance.json");

      const result = await client.sendRequest(HoverRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 12 }
      });

      expect(result).toEqual(hoverMarkdown(`**Examples:** \`"Alice"\``));
    });

    test("doesn't show draft-04 examples that aren't an array", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", JSON.stringify({
        $schema: "http://json-schema.org/draft-04/schema#",
        properties: {
          name: { title: "Name", examples: "Alice" }
        }
      }));
      await client.writeDocument("instance.json", `{\n  "$schema": "${fixtureSchemaUri}",\n  "name": "x"\n}`);
      const uri = await client.openDocument("instance.json");

      const result = await client.sendRequest(HoverRequest.type, {
        textDocument: { uri },
        position: { line: 2, character: 12 }
      });

      expect(result).toEqual(hoverTitles("Name"));
    });

    test("shows an enum description after the default and examples", async () => {
      const result = await hover({
        properties: {
          level: {
            enum: ["debug", "info"],
            enumDescriptions: ["Log everything", "Log informational messages"],
            default: "info",
            examples: ["debug", "info"]
          }
        }
      }, `  "level": "info"`, { line: 2, character: 13 });

      expect(result).toEqual(hoverMarkdown(`**Default:** \`"info"\`

**Examples:**

- \`"debug"\`
- \`"info"\`

Log informational messages`));
    });
  });
});

describe("Hover for clients that don't support markdown", () => {
  let client: TestClient;

  beforeEach(async () => {
    client = new TestClient();
    await client.start({
      capabilities: {
        textDocument: {
          hover: { contentFormat: [MarkupKind.PlainText] }
        }
      }
    });
  });

  afterEach(async () => {
    await client.stop();
  });

  const hover = async (nameSchema: object, position = { line: 2, character: 4 }) => {
    const schemaUri = await client.writeDocument("schema.json", JSON.stringify({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      properties: { name: nameSchema }
    }));
    await client.writeDocument("instance.json", `{\n  "$schema": "${schemaUri}",\n  "name": "x"\n}`);
    const uri = await client.openDocument("instance.json");

    return client.sendRequest(HoverRequest.type, { textDocument: { uri }, position });
  };

  test("hover is plain text without escaping", async () => {
    const result = await hover({ title: "Name", description: "The *name*" });

    expect(result).toEqual({
      contents: { kind: MarkupKind.PlainText, value: "Name\n\nThe *name*\n\n---\n\nhyperjump-json-language-server" }
    });
  });

  test("description is used instead of markdownDescription", async () => {
    const result = await hover({ description: "Plain", markdownDescription: "_Markdown_" });

    expect(result).toEqual({
      contents: { kind: MarkupKind.PlainText, value: "Plain\n\n---\n\nhyperjump-json-language-server" }
    });
  });

  test("a markdownDescription without a description or title shows nothing", async () => {
    const result = await hover({ markdownDescription: "_Markdown_" });

    expect(result).toBeNull();
  });

  test("enumDescriptions is used instead of markdownEnumDescriptions", async () => {
    const result = await hover({
      enum: ["x"],
      enumDescriptions: ["The *x*"],
      markdownEnumDescriptions: ["The **x**"]
    }, { line: 2, character: 11 });

    expect(result).toEqual({
      contents: { kind: MarkupKind.PlainText, value: "The *x*\n\n---\n\nhyperjump-json-language-server" }
    });
  });

  const hoverPlain = (value: string) => ({
    contents: { kind: MarkupKind.PlainText, value: `${value}\n\n---\n\nhyperjump-json-language-server` }
  });

  test("shows a scalar default as plain text", async () => {
    const result = await hover({ title: "Name", description: "A name.", default: "Alice" }, { line: 2, character: 11 });

    expect(result).toEqual(hoverPlain(`Name

A name.

Default: "Alice"`));
  });

  test("shows a default of false, 0, null, and an empty string as plain text", async () => {
    expect(await hover({ default: false }, { line: 2, character: 11 })).toEqual(hoverPlain("Default: false"));
    expect(await hover({ default: 0 }, { line: 2, character: 11 })).toEqual(hoverPlain("Default: 0"));
    expect(await hover({ default: null }, { line: 2, character: 11 })).toEqual(hoverPlain("Default: null"));
    expect(await hover({ default: "" }, { line: 2, character: 11 })).toEqual(hoverPlain(`Default: ""`));
  });

  test("shows a default object as formatted JSON without a code fence", async () => {
    const result = await hover({ default: { verbose: false, tags: ["a"] } }, { line: 2, character: 11 });

    expect(result).toEqual(hoverPlain(`Default:
{
  "verbose": false,
  "tags": [
    "a"
  ]
}`));
  });

  test("shows scalar examples as indented plain text", async () => {
    const result = await hover({ examples: ["red", "#00ff00"] }, { line: 2, character: 11 });

    expect(result).toEqual(hoverPlain(`Examples:
  "red"
  "#00ff00"`));
  });

  test("shows a single example on the same line as its label", async () => {
    const result = await hover({ examples: ["red"] }, { line: 2, character: 11 });

    expect(result).toEqual(hoverPlain(`Examples: "red"`));
  });

  test("shows structured examples as formatted JSON without a code fence", async () => {
    const result = await hover({ examples: [{ x: 1 }, { x: 2 }] }, { line: 2, character: 11 });

    expect(result).toEqual(hoverPlain(`Examples:
{
  "x": 1
}

{
  "x": 2
}`));
  });

  test("shows title, description, default, and examples together as plain text", async () => {
    const result = await hover({
      title: "Port",
      description: "The *port*.",
      default: 8080,
      examples: [80, 443]
    }, { line: 2, character: 11 });

    expect(result).toEqual(hoverPlain(`Port

The *port*.

Default: 8080

Examples:
  80
  443`));
  });

  test("doesn't show empty examples as plain text", async () => {
    const result = await hover({ title: "Name", examples: [] });

    expect(result).toEqual(hoverPlain("Name"));
  });

  test("plain text hover has no markdown syntax", async () => {
    const result = await hover({
      title: "Name",
      description: "A name.",
      default: { ok: true },
      examples: ["a", { n: 1 }]
    }, { line: 2, character: 11 });

    expect(result).toEqual(hoverPlain(`Name

A name.

Default:
{
  "ok": true
}

Examples:
"a"

{
  "n": 1
}`));
  });
});
