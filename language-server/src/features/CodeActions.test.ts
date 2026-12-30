import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { CodeActionKind, CodeActionRequest } from "vscode-languageserver";
import { TextDocument } from "vscode-languageserver-textdocument";
import { TestClient } from "../test/TestClient.ts";

import type { CodeAction, Diagnostic } from "vscode-languageserver";

describe("CodeActions", () => {
  let client: TestClient;

  beforeEach(async () => {
    client = new TestClient();
    await client.start();
  });

  afterEach(async () => {
    await client.stop();
  });

  const draft202012 = "https://json-schema.org/draft/2020-12/schema";

  // Requests the code actions at the "|" in the text, or for the text between
  // two of them. The document's schema is added in place of "SCHEMA".
  const getCodeActions = async (schema: object, markedText: string, fileName = "instance.json") => {
    const schemaUri = await client.writeDocument("schema.json", JSON.stringify({ $schema: draft202012, ...schema }));
    const [before, ...rest] = markedText.replace("SCHEMA", schemaUri).split("|");
    const text = before + rest.join("");

    await client.writeDocument(fileName, text);
    const diagnosticsPromise = client.getDiagnostics(fileName);
    const uri = await client.openDocument(fileName);
    const diagnostics = await diagnosticsPromise;

    const textDocument = TextDocument.create(uri, "json", 0, text);
    const start = before.length;
    const end = rest.length > 1 ? start + rest[0].length : start;
    const codeActions = await client.sendRequest(CodeActionRequest.type, {
      textDocument: { uri },
      range: { start: textDocument.positionAt(start), end: textDocument.positionAt(end) },
      context: { diagnostics }
    }) as CodeAction[];

    return { codeActions, diagnostics, textDocument, schemaUri };
  };

  // The title of each fix with the text it results in
  const getFixes = async (...args: Parameters<typeof getCodeActions>) => {
    const { codeActions, textDocument, schemaUri } = await getCodeActions(...args);
    return Object.fromEntries(codeActions.map(({ title, edit }) => {
      const text = TextDocument.applyEdits(textDocument, edit!.changes![textDocument.uri]);
      return [title, text.replace(schemaUri, "SCHEMA")];
    }));
  };

  describe("missing required properties", () => {
    const schema = {
      required: ["age"],
      properties: { age: { type: "integer" } }
    };

    test("the server supports quick fixes", () => {
      expect(client.serverCapabilities?.codeActionProvider).toEqual({ codeActionKinds: [CodeActionKind.QuickFix] });
    });

    test("clients that don't support code action literals aren't offered code actions", async () => {
      const oldClient = new TestClient();
      await oldClient.start({ capabilities: { textDocument: { codeAction: { codeActionLiteralSupport: undefined } } } });

      expect(oldClient.serverCapabilities).not.toHaveProperty("codeActionProvider");
      await oldClient.stop();
    });

    test("a missing property has a quick fix for its diagnostic", async () => {
      const { codeActions, diagnostics } = await getCodeActions(schema, `{ "$schema": "SCHEMA"| }`);

      expect(diagnostics.map(({ message }: Diagnostic) => message)).toEqual(["Missing required property: age"]);
      expect(codeActions).toMatchObject([
        { title: "Add missing property 'age'", kind: CodeActionKind.QuickFix, diagnostics }
      ]);
    });

    test("there are no quick fixes if nothing is missing", async () => {
      expect(await getFixes(schema, `{ "$schema": "SCHEMA", "age": 1| }`)).toEqual({});
    });

    test("there are no quick fixes for a document without a schema", async () => {
      expect(await getFixes(schema, `{ "name": "foo"| }`)).toEqual({});
    });

    test("there are no quick fixes for a document with a schema that can't be loaded", async () => {
      expect(await getFixes(schema, `{ "$schema": "./missing.json"| }`)).toEqual({});
    });

    test("there are no quick fixes for a document with syntax errors", async () => {
      expect(await getFixes(schema, `{ "$schema": "SCHEMA", "age":| }`)).toEqual({});
    });

    test("there are no quick fixes if the document changes while it's being validated", async () => {
      const schemaUri = await client.writeDocument("schema.json", JSON.stringify({ $schema: draft202012, ...schema }));
      await client.writeDocument("instance.json", `{ "$schema": "${schemaUri}" }`);
      const uri = await client.openDocument("instance.json");

      const position = { line: 0, character: 1 };
      const codeActions = client.sendRequest(CodeActionRequest.type, {
        textDocument: { uri },
        range: { start: position, end: position },
        context: { diagnostics: [] }
      });
      await client.changeDocument("instance.json", `{ "$schema": "${schemaUri}", "age": }`);

      expect(await codeActions).toEqual([]);
    });

    test("a quick fix is only for the diagnostics about the missing property", async () => {
      const object = { required: ["a"], minProperties: 1 };
      const { codeActions, diagnostics } = await getCodeActions({ properties: { x: object, y: object } }, `{ "$schema": "SCHEMA", "x": {|}, "y": {} }`);

      const [first, second] = diagnostics
        .filter(({ message }) => message === "Missing required property: a")
        .sort((a, b) => a.range.start.character - b.range.start.character);
      expect(diagnostics).toHaveLength(4);
      expect(second).toBeDefined();
      expect(codeActions.map(({ diagnostics }) => diagnostics)).toEqual([[first]]);
    });

    test.each([
      ["string", { type: "string" }, `""`],
      ["integer", { type: "integer" }, "0"],
      ["number", { type: "number" }, "0"],
      ["boolean", { type: "boolean" }, "false"],
      ["array", { type: "array" }, "[]"],
      ["object", { type: "object" }, "{}"],
      ["null", { type: "null" }, "null"],
      ["const", { const: "a" }, `"a"`],
      ["true const", { const: true }, "true"],
      ["enum", { enum: ["b", "a"] }, `"b"`],
      ["unknown type", {}, "null"],
      ["$ref", { $ref: "#/$defs/name" }, `""`]
    ])("the value of a property is the empty value for its schema: %s", async (_name, propertySchema, value) => {
      const fixes = await getFixes({
        required: ["foo"],
        properties: { foo: propertySchema },
        $defs: { name: { type: "string" } }
      }, `{ "$schema": "SCHEMA"| }`);

      expect(fixes).toEqual({ "Add missing property 'foo'": `{ "$schema": "SCHEMA", "foo": ${value} }` });
    });

    test("the value of a property that isn't declared is null", async () => {
      const fixes = await getFixes({ required: ["foo"] }, `{ "$schema": "SCHEMA"| }`);

      expect(fixes).toEqual({ "Add missing property 'foo'": `{ "$schema": "SCHEMA", "foo": null }` });
    });

    test("a property name is escaped", async () => {
      const fixes = await getFixes({ required: [`a"/~b`], properties: { [`a"/~b`]: { type: "string" } } }, `{ "$schema": "SCHEMA"| }`);

      expect(fixes).toEqual({ [`Add missing property 'a"/~b'`]: `{ "$schema": "SCHEMA", "a\\"/~b": "" }` });
    });

    test("a required property that's present isn't offered", async () => {
      const fixes = await getFixes({ required: ["foo", "bar"] }, `{ "$schema": "SCHEMA", "foo": 1| }`);

      expect(fixes).toEqual({ "Add missing property 'bar'": `{ "$schema": "SCHEMA", "foo": 1, "bar": null }` });
    });

    test("dependentRequired", async () => {
      const fixes = await getFixes({
        properties: { bar: { type: "string" } },
        dependentRequired: { foo: ["bar"], baz: ["qux"] }
      }, `{ "$schema": "SCHEMA", "foo": 1| }`);

      expect(fixes).toEqual({ "Add missing property 'bar'": `{ "$schema": "SCHEMA", "foo": 1, "bar": "" }` });
    });

    test("draft-07 dependencies", async () => {
      const fixes = await getFixes({
        $schema: "http://json-schema.org/draft-07/schema#",
        properties: { bar: { type: "string" } },
        dependencies: { foo: ["bar"], baz: ["qux"], $schema: {} }
      }, `{ "$schema": "SCHEMA", "foo": 1| }`);

      expect(fixes).toEqual({ "Add missing property 'bar'": `{ "$schema": "SCHEMA", "foo": 1, "bar": "" }` });
    });

    test("more than one missing property can be added one at a time or all at once", async () => {
      const fixes = await getFixes({
        required: ["foo", "bar"],
        properties: { foo: { type: "string" }, bar: { type: "array" } }
      }, `{ "$schema": "SCHEMA"| }`);

      expect(fixes).toEqual({
        "Add missing property 'foo'": `{ "$schema": "SCHEMA", "foo": "" }`,
        "Add missing property 'bar'": `{ "$schema": "SCHEMA", "bar": [] }`,
        "Add all missing properties": `{ "$schema": "SCHEMA", "foo": "", "bar": [] }`
      });
    });

    test("an error can combine the missing properties of more than one schema", async () => {
      const { codeActions, diagnostics } = await getCodeActions({
        allOf: [{ required: ["foo"] }, { required: ["bar"] }]
      }, `{ "$schema": "SCHEMA"| }`);

      expect(diagnostics).toHaveLength(1);
      expect(codeActions.map(({ title }) => title)).toEqual([
        "Add missing property 'foo'",
        "Add missing property 'bar'",
        "Add all missing properties"
      ]);
    });

    test("a property that's missing for more than one reason is only offered once", async () => {
      const { codeActions, diagnostics } = await getCodeActions({
        $schema: "http://json-schema.org/draft-07/schema#",
        dependencies: { foo: ["bar"], $schema: { required: ["bar", "baz"] } }
      }, `{ "$schema": "SCHEMA", "foo": 1| }`);

      expect(diagnostics).toHaveLength(2);
      expect(codeActions.map(({ title, diagnostics }) => [title, diagnostics])).toEqual([
        ["Add missing property 'bar'", diagnostics],
        ["Add missing property 'baz'", diagnostics],
        ["Add all missing properties", diagnostics]
      ]);
    });

    test("properties that only an anyOf alternative requires aren't offered", async () => {
      const fixes = await getFixes({ anyOf: [{ required: ["foo"] }, { required: ["bar"] }] }, `{ "$schema": "SCHEMA"| }`);

      expect(fixes).toEqual({});
    });
  });

  describe("the object a property is added to", () => {
    const object = { type: "object", required: ["a"], properties: { a: { type: "integer" } } };
    const nested = { required: ["b"], properties: { "x y/%": object } };

    test("the innermost object at the cursor that's missing a property", async () => {
      expect(await getFixes(nested, `{ "$schema": "SCHEMA", "x y/%": { "c": |1 } }`)).toEqual({
        "Add missing property 'a'": `{ "$schema": "SCHEMA", "x y/%": { "c": 1, "a": 0 } }`
      });
    });

    test("an object that contains the innermost one if it isn't missing anything", async () => {
      expect(await getFixes(nested, `{ "$schema": "SCHEMA", "x y/%": { "a": |1 } }`)).toEqual({
        "Add missing property 'b'": `{ "$schema": "SCHEMA", "x y/%": { "a": 1 }, "b": null }`
      });
    });

    test("the innermost object doesn't depend on the order of the errors", async () => {
      const { required, properties } = nested;
      const text = `{ "$schema": "SCHEMA", "x y/%": { "c": |1 } }`;
      const expected = { "Add missing property 'a'": `{ "$schema": "SCHEMA", "x y/%": { "c": 1, "a": 0 } }` };

      expect(await getFixes({ allOf: [{ required }, { properties }] }, text, "outer-first.json")).toEqual(expected);
      expect(await getFixes({ allOf: [{ properties }, { required }] }, text, "inner-first.json")).toEqual(expected);
    });

    test("an object before or after the cursor isn't fixed", async () => {
      expect(await getFixes(nested, `{ "$schema": |"SCHEMA", "x y/%": {} }`, "before.json")).toEqual({
        "Add missing property 'b'": `{ "$schema": "SCHEMA", "x y/%": {}, "b": null }`
      });
      expect(await getFixes(nested, `{ "$schema": "SCHEMA", "x y/%": {}, "c": |1 }`, "after.json")).toEqual({
        "Add missing property 'b'": `{ "$schema": "SCHEMA", "x y/%": {}, "c": 1, "b": null }`
      });
    });

    test("an error that can't be located because of a duplicate property is ignored", async () => {
      expect(await getFixes(
        { required: ["b"], properties: { v: { properties: { x: object } } } },
        `{ "$schema": "SCHEMA"|, "v": {}, "v": { "x": {} } }`
      )).toEqual({
        "Add missing property 'b'": `{ "$schema": "SCHEMA", "v": {}, "v": { "x": {} }, "b": null }`
      });
    });

    test("the object that contains all of a selection", async () => {
      expect(await getFixes(nested, `|{ "$schema": "SCHEMA", "x y/%": { "c": 1 } }|`)).toEqual({
        "Add missing property 'b'": `{ "$schema": "SCHEMA", "x y/%": { "c": 1 }, "b": null }`
      });
    });

    test("the object that ends at the cursor", async () => {
      expect(await getFixes(nested, `{ "$schema": "SCHEMA", "x y/%": { "c": 1 }| }`)).toEqual({
        "Add missing property 'a'": `{ "$schema": "SCHEMA", "x y/%": { "c": 1, "a": 0 } }`
      });
    });
  });

  describe("formatting", () => {
    const schema = {
      properties: {
        value: { type: "object", required: ["a"], properties: { a: { type: "integer" } } }
      }
    };

    const addsProperty = async (text: string, expected: string, fileName?: string) => {
      expect(await getFixes(schema, text, fileName)).toEqual({ "Add missing property 'a'": expected });
    };

    test("an object on one line stays on one line", async () => {
      await addsProperty(`{"$schema":"SCHEMA","value":{"b":1|}}`, `{"$schema":"SCHEMA","value":{"b":1, "a": 0}}`);
    });

    test("a property goes on its own line with the indentation of the one before it", async () => {
      await addsProperty(
        `{\n\t"$schema": "SCHEMA",\n\t"value": {\n\t\t"b": {\n\t\t\t"c": 1|\n\t\t}\n\t}\n}`,
        `{\n\t"$schema": "SCHEMA",\n\t"value": {\n\t\t"b": {\n\t\t\t"c": 1\n\t\t},\n\t\t"a": 0\n\t}\n}`
      );
    });

    test("all missing properties go on their own lines", async () => {
      const fixes = await getFixes({
        required: ["b", "c"],
        properties: { b: { type: "integer" }, c: { type: "integer" } }
      }, `{\n  "$schema": "SCHEMA"|\n}`);

      expect(fixes["Add all missing properties"]).toEqual(`{\n  "$schema": "SCHEMA",\n  "b": 0,\n  "c": 0\n}`);
    });

    test("line endings are preserved", async () => {
      await addsProperty(
        `{\r\n  "$schema": "SCHEMA",\r\n  "value": {\r\n    "b": 1|\r\n  }\r\n}`,
        `{\r\n  "$schema": "SCHEMA",\r\n  "value": {\r\n    "b": 1,\r\n    "a": 0\r\n  }\r\n}`
      );
    });

    test("an empty object on one line", async () => {
      await addsProperty(`{ "$schema": "SCHEMA", "value": {|} }`, `{ "$schema": "SCHEMA", "value": { "a": 0 } }`);
      await addsProperty(`{ "$schema": "SCHEMA", "value": { | } }`, `{ "$schema": "SCHEMA", "value": { "a": 0 } }`, "spaces.json");
    });

    test("an empty object on more than one line uses the document's indentation", async () => {
      await addsProperty(
        `{\n    "$schema": "SCHEMA",\n    "value": {\n        |\n    }\n}`,
        `{\n    "$schema": "SCHEMA",\n    "value": {\n        "a": 0\n    }\n}`
      );
    });

    test("comments stay with the property they're about", async () => {
      await addsProperty(
        `{\n  "$schema": "SCHEMA",\n  "value": {\n    "b": 1| // One\n  }\n}`,
        `{\n  "$schema": "SCHEMA",\n  "value": {\n    "b": 1, // One\n    "a": 0\n  }\n}`,
        "instance.jsonc"
      );
    });

    test("a comment stays with the property before it on one line", async () => {
      await addsProperty(
        `{ "$schema": "SCHEMA", "value": { "b": 1| /* One */ } }`,
        `{ "$schema": "SCHEMA", "value": { "b": 1 /* One */, "a": 0 } }`,
        "instance.jsonc"
      );
    });

    test("the document's indentation isn't taken from the text of a comment", async () => {
      await addsProperty(
        `/*\n * License\n */\n{\n\t"$schema": "SCHEMA",\n\t"value": {|\n\t}\n}`,
        `/*\n * License\n */\n{\n\t"$schema": "SCHEMA",\n\t"value": {\n\t\t"a": 0\n\t}\n}`,
        "instance.jsonc"
      );
    });

    test("the document's indentation can come from an object in an array", async () => {
      const fixes = await getFixes({
        properties: { list: { items: { required: ["a"] } } }
      }, `{ "$schema": "SCHEMA", "list": [\n  {\n    "a": 1\n  },\n  {|\n  }\n] }`);

      expect(fixes).toEqual({
        "Add missing property 'a'": `{ "$schema": "SCHEMA", "list": [\n  {\n    "a": 1\n  },\n  {\n    "a": null\n  }\n] }`
      });
    });

    test("an empty object in a document that isn't indented", async () => {
      await addsProperty(`{ "$schema": "SCHEMA", "value": {|\n} }`, `{ "$schema": "SCHEMA", "value": {\n  "a": 0\n} }`);
    });

    test("a line comment after a property on the same line as the brace", async () => {
      await addsProperty(
        `{\n  "$schema": "SCHEMA",\n  "value": { "b": 1| // One\n  }\n}`,
        `{\n  "$schema": "SCHEMA",\n  "value": { "b": 1, // One\n  "a": 0\n  }\n}`,
        "instance.jsonc"
      );
    });

    test("a trailing comma isn't duplicated", async () => {
      await addsProperty(
        `{\n  "$schema": "SCHEMA",\n  "value": {\n    "b": 1|, // One\n  },\n}`,
        `{\n  "$schema": "SCHEMA",\n  "value": {\n    "b": 1, // One\n    "a": 0\n  },\n}`,
        "instance.jsonc"
      );
    });

    test("a trailing comma in another object isn't mistaken for the object's own", async () => {
      await addsProperty(
        `{ "$schema": "SCHEMA", "value": { "b": { "c": 1, }| }, }`,
        `{ "$schema": "SCHEMA", "value": { "b": { "c": 1, }, "a": 0 }, }`,
        "instance.jsonc"
      );
    });
  });
});
