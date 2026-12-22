import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import { CompletionItem, CompletionItemKind, CompletionItemTag, CompletionRequest, MarkupKind } from "vscode-languageserver";
import { TestClient } from "../../test/TestClient.ts";
import { JsonSchema } from "../../services/JsonSchema.ts";

describe("Property completions", () => {
  let client: TestClient;
  let fixtureSchemaUri: string;

  beforeEach(async () => {
    client = new TestClient();
    await client.start();
  });

  afterEach(async () => {
    await client.stop();
  });

  test("completion returns no completions when there are no properties", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object"
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toEqual([]);
  });

  test("completion returns properties", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "properties": {
            "name": { "type": "string" }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "name" }
    ]);
  });

  test("completion escapes property names that need escaping in JSON", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", String.raw`{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "properties": {
            "a\"b": { "type": "string" },
            "C:\\dir": { "type": "string" }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: `a"b`, textEdit: { newText: String.raw`"a\"b": ` } },
      { label: String.raw`C:\dir`, textEdit: { newText: String.raw`"C:\\dir": ` } }
    ]);
  });

  test("completion suggests a property literally named the empty string", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "properties": {
            "": { "type": "string" },
            "name": { "type": "string" }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "name" }
    ]);
  });

  test("completion kind", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "properties": {
            "name": { "type": "string" }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    }) as CompletionItem[];

    expect(completions[0].kind).toEqual(CompletionItemKind.Property);
  });

  test("completion filterText", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "properties": {
            "name": { "type": "string" }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    }) as CompletionItem[];

    expect(completions[0].filterText).toEqual(`"name"`);
  });

  test("completion textEdit", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "properties": {
            "name": { "type": "string" }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    }) as CompletionItem[];

    expect(completions[0].textEdit).toEqual({
      range: { start: { line: 3, character: 8 }, end: { line: 3, character: 10 } },
      newText: `"name": `
    });
  });

  test("completion returns properties for nested object", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "properties": {
            "address": {
              "type": "object",
              "properties": {
                "street": { "type": "string" },
                "city": { "type": "string" },
                "zipCode": { "type": "number" }
              }
            }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "address": {
          ""
        }
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 11 }
    });

    expect(completions).toMatchObject([
      { label: "street" },
      { label: "city" },
      { label: "zipCode" }
    ]);
  });

  test("completion returns non duplicate properties across allOf", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "allOf": [
            {
              "properties": {
                "foo": { "type": "string" },
                "bar": { "type": "string" }
              },
              "required": ["foo"]
            },
            {
              "properties": {
                "foo": { "type": "string" },
                "baz": { "type": "string" }
              },
              "required": ["foo"]
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "foo" },
      { label: "bar" },
      { label: "baz" }
    ]);
  });

  test("allOf: does not drop property just because some property fails", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "allOf": [
            {
              "properties": {
                "foo": { "type": "string" },
                "bar": { "type": "string" }
              },
              "required": ["foo"]
            },
            {
              "properties": {
                "foo": { "type": "string", "minLength": 3 },
                "baz": { "type": "string" }
              },
              "required": ["foo"]
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "foo": "a",
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "bar" },
      { label: "baz" }
    ]);
  });

  test("completion returns the union across anyOf branches before a discriminant is typed", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "anyOf": [
            {
              "properties": {
                "foo": { "type": "string" },
                "bar": { "type": "string" }
              },
              "required": ["foo"]
            },
            {
              "properties": {
                "foo": { "type": "string" },
                "baz": { "type": "string" }
              },
              "required": ["foo"]
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "foo" },
      { label: "bar" },
      { label: "baz" }
    ]);
  });

  test("completion narrows completion for anyOf once the discriminant is typed", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "anyOf": [
            {
              "properties": {
                "foo": { "type": "number" },
                "bar": { "type": "string" }
              },
              "required": ["foo"]
            },
            {
              "properties": {
                "foo": { "type": "string" },
                "baz": { "type": "string" }
              },
              "required": ["foo"]
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "foo": 123,
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "bar" }
    ]);
  });

  test("completion returns properties from every oneOf branch before a discriminant is typed", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "oneOf": [
            {
              "properties": {
                "foo": { "type": "string" },
                "bar": { "type": "string" }
              }
            },
            {
              "properties": {
                "foo": { "type": "string" },
                "baz": { "type": "string" }
              }
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "bar" },
      { label: "baz" }
    ]);
  });

  test("completion narrows completion for oneOf once the discriminant is typed", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "oneOf": [
            {
              "properties": {
                "foo": { "const": "a" },
                "bar": { "type": "string" }
              },
              "required": ["foo"]
            },
            {
              "properties": {
                "foo": { "const": "b" },
                "baz": { "type": "string" }
              },
              "required": ["foo"]
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "foo": "a",
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "bar" }
    ]);
  });

  test("completion shows other properties when an existing property has an invalid value", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "properties": {
            "bar": { "type": "string" },
            "baz": { "type": "string" }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "bar": 42,
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "baz" }
    ]);
  });

  test("completion shows other properties when no oneOf branch fully matches", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "oneOf": [
            {
              "properties": {
                "foo": { "const": "a" },
                "bar": { "type": "string" },
                "baz": { "type": "string" }
              },
              "additionalProperties": false
            },
            {
              "properties": {
                "foo": { "const": "b" },
                "qux": { "type": "string" }
              },
              "additionalProperties": false
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "foo": "a",
        "bar": 42,
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 5, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "baz" }
    ]);
  });

  test("oneOf: suggests the remaining required property of the branch already selected by a discriminator", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "oneOf": [
            {
              "properties": {
                "foo": { "const": "a" },
                "bar": { "type": "string" },
                "baz": { "type": "string" }
              },
              "required": ["foo", "bar", "baz"]
            },
            {
              "properties": {
                "foo": { "const": "b" },
                "qux": { "type": "string" }
              },
              "required": ["foo", "qux"]
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "foo": "a",
        "bar": "b",
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 5, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "baz" }
    ]);
  });

  test("oneOf: suggests required properties from all branches when the instance matches none", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "oneOf": [
            {
              "properties": {
                "a": { "type": "string" }
              },
              "required": ["a"]
            },
            {
              "properties": {
                "b": { "type": "string" }
              },
              "required": ["b"]
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "c": "",
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "a" },
      { label: "b" }
    ]);
  });

  test("oneOf: suggests missing required properties from both branches when the existing property fits both", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "oneOf": [
            {
              "type": "object",
              "properties": {
                "foo": { "const": "a" },
                "a": { "type": "string" }
              },
              "required": ["foo", "a"]
            },
            {
              "type": "object",
              "properties": {
                "c": { "type": "boolean" }
              },
              "required": ["c"],
              "additionalProperties": {
                "type": "string"
              }
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "a": "",
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "foo" },
      { label: "c" }
    ]);
  });

  test("oneOf: only offers the matching branch's own properties when additionalProperties is false", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "oneOf": [
            {
              "type": "object",
              "properties": {
                "foo": { "const": "x" },
                "a": { "type": "number" }
              },
              "additionalProperties": false
            },
            {
              "type": "object",
              "properties": {
                "c": { "type": "boolean" }
              },
              "additionalProperties": false
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "foo": "x",
        "a": 42,
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 5, character: 9 }
    });

    expect(completions).toMatchObject([]);
  });

  test("patternProperties: an existing pattern-matched property is suggested alongside declared properties", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "properties": {
            "name": { "type": "string" }
          },
          "patternProperties": {
            "^x_": { "type": "string" }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "x_1": "a",
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "name" }
    ]);
  });

  test("patternProperties: narrows to the branch where the pattern matched property is valid", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "oneOf": [
            {
              "properties": {
                "a": { "type": "string" }
              },
              "patternProperties": {
                "^x_": { "type": "string" }
              }
            },
            {
              "properties": {
                "b": { "type": "string" }
              },
              "patternProperties": {
                "^x_": { "type": "number" }
              }
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "x_1": "a",
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "a" }
    ]);
  });

  test("patternProperties: keeps every branch when the pattern matched property is valid in none", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "oneOf": [
            {
              "properties": {
                "a": { "type": "string" }
              },
              "patternProperties": {
                "^x_": { "type": "string" }
              }
            },
            {
              "properties": {
                "b": { "type": "string" }
              },
              "patternProperties": {
                "^x_": { "type": "number" }
              }
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "x_1": true,
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "a" },
      { label: "b" }
    ]);
  });

  test("not: suggests a property declared inside 'not' since that key can still appear", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "properties": {
            "foo": { "type": "string" }
          },
          "not": {
            "properties": {
              "bar": { "type": "string" }
            }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "foo" },
      { label: "bar" }
    ]);
  });

  test("nested not: even number of 'not' should have no effect on completion", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "properties": {
            "foo": { "type": "string" }
          },
          "not": {
            "not": {
              "properties": {
                "bar": { "type": "string" }
              }
            }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "foo" },
      { label: "bar" }
    ]);
  });

  test("not: a property left with no valid values by negation is not suggested", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "type": "object",
          "properties": {
            "foo": { "type": "string" }
          },
          "not": {
            "properties": {
              "bar": {}
            }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "foo" }
    ]);
  });

  test("completion suggests a property name containing a slash unescaped", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "properties": {
            "a/b": { "type": "string" },
            "c~d": { "type": "string" }
          }
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "a/b" },
      { label: "c~d" }
    ]);
  });

  test("anyOf: excludes a branch's properties when an existing value fails that branch's own type, even though another branch's additionalProperties would accept it", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "foo": { "const": "x" },
                "a": { "type": "number" }
              },
              "required": ["foo", "a"]
            },
            {
              "type": "object",
              "properties": {
                "c": { "type": "boolean" }
              },
              "required": ["c"],
              "additionalProperties": {
                "type": "string"
              }
            }
          ]
        }
      }
    }`);

    const instanceText = `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        "a": "",
        ""
      }
    }`;

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 4, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "c" }
    ]);
  });

  test("completion is documented with the title and description of the property", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "title": "Name", "description": "The name of the thing" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.Markdown, value: "**Name**\n\nThe name of the thing" } }
    ]);
  });

  test("completion is documented with only a title", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "title": "Name" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.Markdown, value: "**Name**" } }
    ]);
  });

  test("completion is documented in plain text with only a plain description", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "description": "The name of the thing" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.PlainText, value: "The name of the thing" } }
    ]);
  });

  test("completion is documented with every title and description that applies to the property", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "allOf": [
            { "title": "A", "description": "The first" },
            { "title": "B" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.Markdown, value: "**A**\n\nThe first\n\n**B**" } }
    ]);
  });

  test("completion is documented with the titles of every parent anyOf alternative", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "value": {
          "anyOf": [
            {
              "properties": {
                "name": { "title": "Cat name" }
              }
            },
            {
              "properties": {
                "name": { "title": "Dog name" }
              }
            }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      "value": {
        ""
      }
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 3, character: 9 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.Markdown, value: "**Cat name**\n\n**Dog name**" } }
    ]);
  });

  test("completion documentation prefers markdownDescription over description", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "description": "Plain", "markdownDescription": "_Markdown_" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.Markdown, value: "_Markdown_" } }
    ]);
  });

  test("completion documentation escapes a plain title and description", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "title": "*.json", "description": "Use <name>\\nor a_b_c" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.Markdown, value: "**\\*\\.json**\n\nUse \\<name\\>\n\nor a\\_b\\_c" } }
    ]);
  });

  test("completion documentation doesn't escape a markdownDescription", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "title": "Name", "markdownDescription": "_Markdown_" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.Markdown, value: "**Name**\n\n_Markdown_" } }
    ]);
  });

  test("completion is documented with the annotations of a schema applied twice only once", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "allOf": [{ "$ref": "#/$defs/name" }, { "$ref": "#/$defs/name" }] }
      },
      "$defs": {
        "name": { "title": "Name" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.Markdown, value: "**Name**" } }
    ]);
  });

  test("completion is not documented with annotations that only apply to some values", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": {
          "title": "Name",
          "anyOf": [
            { "const": "a", "title": "A" },
            { "const": "b", "title": "B" }
          ]
        }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.Markdown, value: "**Name**" } }
    ]);
  });

  test("completion is not documented when the property has no title or description", async () => {
    fixtureSchemaUri = await client.writeDocument("schema.json", `{
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "name": { "type": "string" }
      }
    }`);

    await client.writeDocument("instance.json", `{
      "$schema": "${fixtureSchemaUri}",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toHaveLength(1);
    expect((completions as CompletionItem[])[0]).not.toHaveProperty("documentation");
  });

  test("completion returns no completions when the schema can't be loaded", async () => {
    await client.writeDocument("instance.json", `{
      "$schema": "./missing.json",
      ""
    }`);
    const uri = await client.openDocument("instance.json");

    const completions = await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 7 }
    });

    expect(completions).toEqual([]);
  });

  describe("deprecated", () => {
    beforeEach(async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": { "type": "string", "deprecationMessage": "Use fullName instead." },
              "age": { "type": "integer", "deprecated": true },
              "bar": {
                "anyOf": [
                  { "const": "a", "deprecated": true },
                  { "const": "b" }
                ]
              },
              "fullName": { "type": "string" }
            }
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value": {
          ""
        }
      }`);
    });

    test("deprecated properties are tagged with the message as documentation", async () => {
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name", tags: [CompletionItemTag.Deprecated], documentation: { kind: "plaintext", value: "Use fullName instead." } },
        { label: "age", tags: [CompletionItemTag.Deprecated] },
        { label: "bar" },
        { label: "fullName" }
      ]);
      expect(completions[1].documentation).toBeUndefined();
    });

    test("a property with a deprecated value isn't deprecated itself", async () => {
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions[2].tags).toBeUndefined();
      expect(completions[3].tags).toBeUndefined();
    });

    test("a property deprecated through $ref or allOf is deprecated", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "foo": { "$ref": "#/$defs/deprecated" },
              "bar": { "allOf": [{ "$ref": "#/$defs/deprecated" }] }
            }
          }
        },
        "$defs": {
          "deprecated": { "deprecated": true }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "foo", tags: [CompletionItemTag.Deprecated] },
        { label: "bar", tags: [CompletionItemTag.Deprecated] }
      ]);
    });

    test("a markdownDeprecationMessage is markdown documentation", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": { "markdownDeprecationMessage": "Use **fullName** instead." }
            }
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name", tags: [CompletionItemTag.Deprecated], documentation: { kind: "markdown", value: "Use **fullName** instead." } }
      ]);
    });

    test("messages from every schema that deprecates a property are combined", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": {
                "allOf": [
                  { "deprecationMessage": "One." },
                  { "deprecationMessage": "Two." }
                ]
              }
            }
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name", tags: [CompletionItemTag.Deprecated], documentation: { kind: "plaintext", value: "One.\n\nTwo." } }
      ]);
    });

    test("documentation is markdown with plain text messages escaped if any of the messages is markdown", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": {
                "allOf": [
                  { "deprecationMessage": "Use *new* <name>." },
                  { "markdownDeprecationMessage": "**Two.**" }
                ]
              }
            }
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name", documentation: { kind: "markdown", value: "Use \\*new\\* \\<name\\>\\.\n\n**Two.**" } }
      ]);
    });

    test("documentation leads with the deprecation message followed by the title and description", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": {
                "title": "Name",
                "description": "The name of the thing",
                "markdownDeprecationMessage": "Use **fullName** instead."
              }
            }
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        {
          label: "name",
          tags: [CompletionItemTag.Deprecated],
          documentation: { kind: "markdown", value: "Use **fullName** instead.\n\n**Name**\n\nThe name of the thing" }
        }
      ]);
    });

    test("a plain text deprecation message is escaped when it's combined with a title or description", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": { "title": "Name", "deprecationMessage": "Use *fullName*." }
            }
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name", tags: [CompletionItemTag.Deprecated], documentation: { kind: "markdown", value: "Use \\*fullName\\*\\.\n\n**Name**" } }
      ]);
    });

    test("a deprecated property without a message is documented with its title and description", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": { "title": "Name", "deprecated": true }
            }
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name", tags: [CompletionItemTag.Deprecated], documentation: { kind: "markdown", value: "**Name**" } }
      ]);
    });

    test("a property deprecated in only one of a parent's anyOf alternatives isn't deprecated", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "name": { "deprecated": true }
                }
              },
              {
                "properties": {
                  "name": { "type": "string" }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name" }
      ]);
      expect(completions[0].tags).toBeUndefined();
    });

    test("a property with a deprecationMessage in only one of a parent's anyOf alternatives isn't deprecated", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "name": { "deprecationMessage": "Use fullName instead." }
                }
              },
              {
                "properties": {
                  "name": { "type": "string" }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name" }
      ]);
      expect(completions[0].tags).toBeUndefined();
    });

    test("a property deprecated in every parent anyOf alternative is deprecated with the message of each", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "name": { "deprecationMessage": "Use numericId." }
                }
              },
              {
                "properties": {
                  "name": { "markdownDeprecationMessage": "Use **textId**." }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name", tags: [CompletionItemTag.Deprecated], documentation: { kind: "markdown", value: "Use numericId\\.\n\nUse **textId**." } }
      ]);
    });

    test("a property deprecated in every parent anyOf alternative has the message of an alternative with doNotSuggest the others don't have", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "name": { "deprecationMessage": "Use a.", "doNotSuggest": true }
                }
              },
              {
                "properties": {
                  "name": { "deprecationMessage": "Use b." }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name", tags: [CompletionItemTag.Deprecated], documentation: { kind: "plaintext", value: "Use a.\n\nUse b." } }
      ]);
    });

    test("a property deprecated in only one of a parent's anyOf alternatives is documented with that alternative's title", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "name": { "title": "Old name", "deprecated": true }
                }
              },
              {
                "properties": {
                  "name": { "title": "Dog name" }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name", documentation: { kind: "markdown", value: "**Old name**\n\n**Dog name**" } }
      ]);
      expect(completions[0].tags).toBeUndefined();
    });
  });

  describe("doNotSuggest", () => {
    beforeEach(async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": { "type": "string", "doNotSuggest": true },
              "age": { "type": "integer", "doNotSuggest": false },
              "fullName": { "type": "string" }
            }
          }
        }
      }`);

      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value": {
          ""
        }
      }`);
    });

    test("a property with doNotSuggest isn't suggested", async () => {
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "age" },
        { label: "fullName" }
      ]);
    });

    test("a property doNotSuggest through $ref or allOf isn't suggested", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "foo": { "$ref": "#/$defs/hidden" },
              "bar": { "allOf": [{ "$ref": "#/$defs/hidden" }] },
              "baz": { "type": "string" }
            }
          }
        },
        "$defs": {
          "hidden": { "doNotSuggest": true }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "baz" }
      ]);
    });

    test("a property with doNotSuggest in an anyOf alternative is still suggested", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": {
                "anyOf": [
                  { "doNotSuggest": true },
                  { "type": "string" }
                ]
              }
            }
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name" }
      ]);
    });

    test("a property is still suggested when doNotSuggest isn't a boolean", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": { "type": "string", "doNotSuggest": "yes" }
            }
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name" }
      ]);
    });

    test("doNotSuggest from a dialect that includes the vscode vocabulary", async () => {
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

      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://example.com/dialect/vscode",
        "type": "object",
        "properties": {
          "value": {
            "properties": {
              "name": { "type": "string", "doNotSuggest": true },
              "age": { "type": "integer" }
            }
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "age" }
      ]);
    });

    test("a property with doNotSuggest in every anyOf alternative isn't suggested", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "name": { "doNotSuggest": true }
                }
              },
              {
                "properties": {
                  "name": { "doNotSuggest": true }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([]);
    });

    test("a property with doNotSuggest in only one of a parent's anyOf alternatives is still suggested", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "name": { "doNotSuggest": true }
                }
              },
              {
                "properties": {
                  "name": { "type": "string" }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name" }
      ]);
    });

    test("a property with doNotSuggest in the only parent anyOf alternative that has it isn't suggested", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "name": { "doNotSuggest": true }
                }
              },
              {
                "properties": {
                  "age": { "type": "number" }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "age" }
      ]);
    });

    test("a property with doNotSuggest in one parent anyOf alternative and doNotSuggest false in another is still suggested", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "name": { "doNotSuggest": true }
                }
              },
              {
                "properties": {
                  "name": { "doNotSuggest": false }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name" }
      ]);
    });

    test("a nested property with doNotSuggest in only one of a parent's anyOf alternatives is still suggested", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "properties": {
                  "details": {
                    "properties": {
                      "name": { "doNotSuggest": true }
                    }
                  }
                }
              },
              {
                "properties": {
                  "details": {
                    "properties": {
                      "name": { "type": "string" }
                    }
                  }
                }
              }
            ]
          }
        }
      }`);
      await client.writeDocument("instance.json", `{
        "$schema": "${fixtureSchemaUri}",
        "value": {
          "details": {
            ""
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 4, character: 13 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name" }
      ]);
    });

    test("a property with doNotSuggest in only one alternative of a parent's nested anyOf is still suggested", async () => {
      fixtureSchemaUri = await client.writeDocument("schema.json", `{
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "properties": {
          "value": {
            "anyOf": [
              {
                "anyOf": [
                  {
                    "properties": {
                      "name": { "doNotSuggest": true }
                    }
                  },
                  {
                    "properties": {
                      "name": { "type": "string" }
                    }
                  }
                ]
              },
              {
                "properties": {
                  "age": { "type": "number" }
                }
              }
            ]
          }
        }
      }`);
      const uri = await client.openDocument("instance.json");

      const completions = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position: { line: 3, character: 11 }
      }) as CompletionItem[];

      expect(completions).toMatchObject([
        { label: "name" },
        { label: "age" }
      ]);
    });

    describe("oneOf alternatives", () => {
      beforeEach(async () => {
        fixtureSchemaUri = await client.writeDocument("schema.json", `{
          "$schema": "https://json-schema.org/draft/2020-12/schema",
          "type": "object",
          "properties": {
            "value": {
              "oneOf": [
                {
                  "properties": {
                    "kind": { "const": "cat" },
                    "name": { "doNotSuggest": true },
                    "meow": true
                  },
                  "required": ["kind"]
                },
                {
                  "properties": {
                    "kind": { "const": "dog" },
                    "name": { "type": "string" },
                    "bark": true
                  },
                  "required": ["kind"]
                }
              ]
            }
          }
        }`);
      });

      test("a property is suggested before the discriminant is typed if an alternative doesn't have doNotSuggest", async () => {
        await client.writeDocument("instance.json", `{
          "$schema": "${fixtureSchemaUri}",
          "value": {
            ""
          }
        }`);
        const uri = await client.openDocument("instance.json");

        const completions = await client.sendRequest(CompletionRequest.type, {
          textDocument: { uri },
          position: { line: 3, character: 13 }
        }) as CompletionItem[];

        expect(completions).toMatchObject([
          { label: "kind" },
          { label: "name" },
          { label: "meow" },
          { label: "bark" }
        ]);
      });

      test("a property is suggested once the discriminant selects an alternative without doNotSuggest", async () => {
        await client.writeDocument("instance.json", `{
          "$schema": "${fixtureSchemaUri}",
          "value": {
            "kind": "dog",
            ""
          }
        }`);
        const uri = await client.openDocument("instance.json");

        const completions = await client.sendRequest(CompletionRequest.type, {
          textDocument: { uri },
          position: { line: 4, character: 13 }
        }) as CompletionItem[];

        expect(completions).toMatchObject([
          { label: "name" },
          { label: "bark" }
        ]);
      });

      test("a property isn't suggested once the discriminant selects an alternative with doNotSuggest", async () => {
        await client.writeDocument("instance.json", `{
          "$schema": "${fixtureSchemaUri}",
          "value": {
            "kind": "cat",
            ""
          }
        }`);
        const uri = await client.openDocument("instance.json");

        const completions = await client.sendRequest(CompletionRequest.type, {
          textDocument: { uri },
          position: { line: 4, character: 13 }
        }) as CompletionItem[];

        expect(completions).toMatchObject([
          { label: "meow" }
        ]);
      });
    });
  });
});

describe("Property completions for clients that don't support markdown", () => {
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

  const getCompletions = async (properties: object) => {
    const schemaUri = await client.writeDocument("schema.json", JSON.stringify({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties
    }));
    await client.writeDocument("instance.json", `{\n  "$schema": "${schemaUri}",\n  ""\n}`);
    const uri = await client.openDocument("instance.json");

    return await client.sendRequest(CompletionRequest.type, {
      textDocument: { uri },
      position: { line: 2, character: 3 }
    }) as CompletionItem[];
  };

  test("documentation is plain text without escaping", async () => {
    const completions = await getCompletions({
      name: { title: "Name", description: "The *name*" }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.PlainText, value: "Name\n\nThe *name*" } }
    ]);
  });

  test("description is used instead of markdownDescription", async () => {
    const completions = await getCompletions({
      name: { description: "Plain", markdownDescription: "_Markdown_" }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.PlainText, value: "Plain" } }
    ]);
  });

  test("a markdownDescription without a description isn't shown", async () => {
    const completions = await getCompletions({
      name: { title: "Name", markdownDescription: "_Markdown_" }
    });

    expect(completions).toMatchObject([
      { label: "name", documentation: { kind: MarkupKind.PlainText, value: "Name" } }
    ]);
  });

  test("deprecationMessage is used instead of markdownDeprecationMessage", async () => {
    const completions = await getCompletions({
      name: { title: "Name", deprecationMessage: "Use *fullName*.", markdownDeprecationMessage: "Use **fullName**." }
    });

    expect(completions).toMatchObject([
      {
        label: "name",
        tags: [CompletionItemTag.Deprecated],
        documentation: { kind: MarkupKind.PlainText, value: "Use *fullName*.\n\nName" }
      }
    ]);
  });

  test("a property deprecated only by a markdownDeprecationMessage is still tagged", async () => {
    const completions = await getCompletions({
      name: { title: "Name", markdownDeprecationMessage: "Use **fullName**." }
    });

    expect(completions).toMatchObject([
      { label: "name", tags: [CompletionItemTag.Deprecated], documentation: { kind: MarkupKind.PlainText, value: "Name" } }
    ]);
  });

  test("a property with no documentation isn't documented", async () => {
    const completions = await getCompletions({
      name: { type: "string" }
    });

    expect(completions).toHaveLength(1);
    expect(completions[0]).not.toHaveProperty("documentation");
  });
});

describe("PropertyNames completions", () => {
  let client: TestClient;

  beforeEach(async () => {
    client = new TestClient();
    await client.start();
  });

  afterEach(async () => {
    await client.stop();
  });

  const requestNames = async (
    objectSchema: Record<string, unknown>,
    existing: Record<string, unknown> = {},
    dialect = "https://json-schema.org/draft/2020-12/schema"
  ) => {
    const schemaUri = await client.writeDocument(
      "schema.json",
      JSON.stringify({
        $schema: dialect,
        type: "object",
        properties: {
          value: objectSchema
        }
      })
    );

    const lines = [
      "{",
      "  \"$schema\": " + JSON.stringify(schemaUri) + ",",
      "  \"value\": {",
      ...Object.entries(existing).map(
        ([name, value]) => "    " + JSON.stringify(name) + ": "
          + JSON.stringify(value) + ","
      ),
      "    \"\""
    ];

    const position = {
      line: lines.length - 1,
      character: 5
    };

    lines.push("  }", "}");

    await client.writeDocument(
      "instance.json",
      lines.join("\n")
    );

    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(
      CompletionRequest.type,
      {
        textDocument: { uri },
        position
      }
    );

    expect(Array.isArray(result)).toBe(true);

    return result as CompletionItem[];
  };

  test("suggests names from propertyNames enum", async () => {
    const result = await requestNames({
      propertyNames: {
        enum: ["debug", "info", "error"]
      }
    });

    expect(result.map((item) => item.label).sort()).toEqual(
      ["debug", "error", "info"]
    );
  });

  test("suggests a propertyNames const", async () => {
    const result = await requestNames({
      propertyNames: { const: "debug" }
    });

    expect(result).toMatchObject([
      {
        label: "debug",
        kind: CompletionItemKind.Property,
        textEdit: { newText: "\"debug\": " }
      }
    ]);
  });

  test("does not suggest existing property names", async () => {
    const result = await requestNames({
      propertyNames: {
        enum: ["debug", "info"]
      }
    }, { debug: true });

    expect(result.map((item) => item.label)).toEqual(["info"]);
  });

  test("combines properties and propertyNames without duplicates", async () => {
    const result = await requestNames({
      properties: {
        debug: { type: "boolean" },
        explicit: { type: "string" }
      },
      propertyNames: {
        enum: ["debug", "info", "explicit"]
      }
    });

    expect(result.map((item) => item.label).sort()).toEqual(
      ["debug", "explicit", "info"]
    );
  });

  test("only suggests string enum members", async () => {
    const result = await requestNames({
      propertyNames: {
        enum: ["debug", 42, true, null, {}, []]
      }
    });

    expect(result.map((item) => item.label)).toEqual(["debug"]);
  });

  test("suppresses propertyNames with doNotSuggest", async () => {
    const result = await requestNames({
      propertyNames: {
        enum: ["debug", "info"],
        doNotSuggest: true
      }
    });

    expect(result).toEqual([]);
  });

  test("suggests propertyNames with deprecated true and tags them", async () => {
    const result = await requestNames({
      propertyNames: { enum: ["debug"], deprecated: true }
    });

    expect(result).toMatchObject([
      { label: "debug", tags: [CompletionItemTag.Deprecated] }
    ]);
  });

  test("suggests propertyNames with a deprecationMessage and documents them", async () => {
    const result = await requestNames({
      propertyNames: {
        enum: ["debug"],
        deprecationMessage: "Use another name"
      }
    });

    expect(result).toMatchObject([
      {
        label: "debug",
        tags: [CompletionItemTag.Deprecated],
        documentation: { kind: MarkupKind.PlainText, value: "Use another name" }
      }
    ]);
  });

  test("suggests propertyNames with only a markdownDeprecationMessage", async () => {
    const result = await requestNames({
      propertyNames: {
        const: "debug",
        markdownDeprecationMessage: "Use **another name**"
      }
    });

    expect(result).toMatchObject([
      {
        label: "debug",
        tags: [CompletionItemTag.Deprecated],
        documentation: { kind: MarkupKind.Markdown, value: "Use **another name**" }
      }
    ]);
  });

  test("marks a shared name deprecated only if every admitting alternative deprecates it", async () => {
    const result = await requestNames({
      propertyNames: {
        anyOf: [
          { enum: ["old", "shared", "both"], deprecated: true },
          { const: "shared" },
          { const: "both", deprecationMessage: "Use another name" }
        ]
      }
    });

    expect(result.find((item) => item.label === "old")?.tags).toEqual([CompletionItemTag.Deprecated]);
    expect(result.find((item) => item.label === "both")?.tags).toEqual([CompletionItemTag.Deprecated]);
    expect(result.find((item) => item.label === "shared")).toBeDefined();
    expect(result.find((item) => item.label === "shared")?.tags).toBeUndefined();
  });

  test("keeps deprecation and suppression separate in alternatives", async () => {
    const result = await requestNames({
      propertyNames: {
        anyOf: [
          { const: "shared", deprecated: true, doNotSuggest: true },
          { const: "shared", deprecated: true }
        ]
      }
    });

    expect(result).toMatchObject([
      { label: "shared", tags: [CompletionItemTag.Deprecated] }
    ]);
  });

  test("preserves existing properties when hypothetical evaluation is unavailable", async () => {
    const probe = vi.spyOn(JsonSchema.prototype, "evaluateWith").mockResolvedValue(false);
    try {
      const result = await requestNames({
        properties: { ordinary: { type: "string" } },
        propertyNames: { enum: ["ordinary", "unchecked"], deprecated: true }
      });

      expect(probe).toHaveBeenCalled();
      expect(result.map((item) => item.label)).toEqual(["ordinary"]);
      expect(result[0].tags).toBeUndefined();
    } finally {
      probe.mockRestore();
    }
  });

  test("does not suppress unrelated properties", async () => {
    const result = await requestNames({
      properties: {
        visible: { type: "string" }
      },
      propertyNames: {
        enum: ["hidden", "visible"],
        doNotSuggest: true
      }
    });

    expect(result.map((item) => item.label)).toEqual(["visible"]);
  });

  test("does not invent names for pattern constraints", async () => {
    const result = await requestNames({
      propertyNames: { pattern: "^[a-z]+$" }
    });

    expect(result).toEqual([]);
  });

  test("does not invent names for maxLength constraints", async () => {
    const result = await requestNames({
      propertyNames: { maxLength: 5 }
    });

    expect(result).toEqual([]);
  });

  test("filters propertyNames enum with pattern", async () => {
    const result = await requestNames({
      propertyNames: { enum: ["foo", "bar"], pattern: "^f" }
    });

    expect(result.map((item) => item.label)).toEqual(["foo"]);
  });

  test("filters propertyNames enum with minLength", async () => {
    const result = await requestNames({
      propertyNames: { enum: ["foo", "b"], minLength: 2 }
    });

    expect(result.map((item) => item.label)).toEqual(["foo"]);
  });

  test("filters propertyNames using Unicode-aware maxLength", async () => {
    const result = await requestNames({
      propertyNames: { enum: ["😀", "ab"], maxLength: 1 }
    });

    expect(result.map((item) => item.label)).toEqual(["😀"]);
  });

  test("filters propertyNames against constraints from another allOf branch", async () => {
    const result = await requestNames({
      allOf: [
        { propertyNames: { enum: ["foo", "bar"] } },
        { propertyNames: { pattern: "^f" } }
      ]
    });

    expect(result.map((item) => item.label)).toEqual(["foo"]);
  });

  test("filters propertyNames through a referenced constraint", async () => {
    const result = await requestNames({
      $defs: { names: { enum: ["foo", "bar"], pattern: "^f" } },
      propertyNames: { $ref: "#/properties/value/$defs/names" }
    });

    expect(result.map((item) => item.label)).toEqual(["foo"]);
  });

  test("resolves propertyNames through a reference", async () => {
    const result = await requestNames({
      $defs: {
        names: { enum: ["debug", "info"] }
      },
      propertyNames: {
        $ref: "#/properties/value/$defs/names"
      }
    });

    expect(result.map((item) => item.label).sort()).toEqual(
      ["debug", "info"]
    );
  });

  test("combines finite propertyNames alternatives", async () => {
    const result = await requestNames({
      propertyNames: {
        anyOf: [
          { const: "debug" },
          { const: "info" }
        ]
      }
    });

    expect(result.map((item) => item.label).sort()).toEqual(
      ["debug", "info"]
    );
  });

  test("intersects propertyNames constraints", async () => {
    const result = await requestNames({
      propertyNames: {
        allOf: [
          { enum: ["debug", "info"] },
          { enum: ["info", "error"] }
        ]
      }
    });

    expect(result.map((item) => item.label)).toEqual(["info"]);
  });

  test("escapes property names when inserting JSON", async () => {
    const name = "a\"b";

    const result = await requestNames({
      propertyNames: { const: name }
    });

    expect(result).toMatchObject([
      {
        label: name,
        textEdit: {
          newText: JSON.stringify(name) + ": "
        }
      }
    ]);
  });

  test("describes property names using enumDescriptions", async () => {
    const result = await requestNames({
      propertyNames: {
        enum: ["debug", "info"],
        enumDescriptions: [
          "Enable debug logging",
          "Enable informational logging"
        ]
      }
    });

    expect(result.find((item) => item.label === "debug"))
      .toMatchObject({
        documentation: {
          kind: MarkupKind.PlainText,
          value: "Enable debug logging"
        }
      });

    expect(result.find((item) => item.label === "info"))
      .toMatchObject({
        documentation: {
          kind: MarkupKind.PlainText,
          value: "Enable informational logging"
        }
      });
  });

  test("falls back to propertyNames description", async () => {
    const result = await requestNames({
      propertyNames: {
        const: "debug",
        description: "A supported logging level"
      }
    });

    expect(result).toMatchObject([
      {
        label: "debug",
        documentation: {
          kind: MarkupKind.PlainText,
          value: "A supported logging level"
        }
      }
    ]);
  });

  test("prefers markdown enum descriptions", async () => {
    const result = await requestNames({
      propertyNames: {
        enum: ["debug"],
        enumDescriptions: ["Debug logging"],
        markdownEnumDescriptions: ["**Debug logging**"]
      }
    });

    expect(result).toMatchObject([
      {
        label: "debug",
        documentation: {
          kind: MarkupKind.Markdown,
          value: "**Debug logging**"
        }
      }
    ]);
  });

  test("keeps nested propertyNames suggestions separate", async () => {
    const result = await requestNames({
      propertyNames: {
        enum: ["root", "nested"]
      },
      properties: {
        nested: {
          propertyNames: {
            enum: ["child"]
          }
        }
      }
    }, { nested: {} });

    expect(result.map((item) => item.label)).toEqual(["root"]);
  });

  test("intersects propertyNames across object allOf branches", async () => {
    const result = await requestNames({
      allOf: [
        {
          propertyNames: {
            enum: ["debug", "info"]
          }
        },
        {
          propertyNames: {
            enum: ["info", "error"]
          }
        }
      ]
    });

    expect(result.map((item) => item.label)).toEqual(["info"]);
  });

  test("preserves shared names across object oneOf branches", async () => {
    const result = await requestNames({
      oneOf: [
        {
          propertyNames: {
            enum: ["shared", "alpha"]
          },
          required: ["alpha"]
        },
        {
          propertyNames: {
            enum: ["shared", "beta"]
          },
          required: ["beta"]
        }
      ]
    });

    expect(result.map((item) => item.label).sort()).toEqual(
      ["alpha", "beta", "shared"]
    );
  });

  test("keeps property name suppression scoped to its alternative", async () => {
    const result = await requestNames({
      anyOf: [
        {
          propertyNames: {
            const: "hidden",
            doNotSuggest: true
          }
        },
        {
          propertyNames: {
            const: "visible"
          }
        }
      ]
    });

    expect(result.map((item) => item.label)).toEqual(["visible"]);
  });

  test("does not use property name candidates as property values", async () => {
    const schemaUri = await client.writeDocument(
      "schema.json",
      JSON.stringify({
        $schema: "https://json-schema.org/draft/2020-12/schema",
        properties: {
          value: {
            propertyNames: {
              enum: ["debug", "info"]
            },
            additionalProperties: {
              enum: [true, false]
            }
          }
        }
      })
    );

    const valueLine = "  " + JSON.stringify("value")
      + ": { " + JSON.stringify("debug") + ": "
      + JSON.stringify("") + " }";

    const instanceText = [
      "{",
      "  " + JSON.stringify("$schema") + ": "
      + JSON.stringify(schemaUri) + ",",
      valueLine,
      "}"
    ].join("\n");

    await client.writeDocument("instance.json", instanceText);
    const uri = await client.openDocument("instance.json");

    const result = await client.sendRequest(
      CompletionRequest.type,
      {
        textDocument: { uri },
        position: {
          line: 2,
          character: valueLine.lastIndexOf(JSON.stringify("")) + 1
        }
      }
    );

    expect(Array.isArray(result)).toBe(true);

    expect(
      (result as CompletionItem[]).map((item) => item.label).sort()
    ).toEqual(["false", "true"]);
  });

  test("suggests a shared name offered by an unsuppressed object alternative", async () => {
    const result = await requestNames({
      anyOf: [
        {
          propertyNames: {
            const: "shared",
            doNotSuggest: true
          }
        },
        {
          propertyNames: {
            const: "shared"
          }
        }
      ]
    });

    expect(result.map((item) => item.label)).toEqual(["shared"]);
  });

  test("suppresses a shared name when every offering alternative suppresses it", async () => {
    const result = await requestNames({
      anyOf: [
        {
          propertyNames: {
            const: "shared",
            doNotSuggest: true
          }
        },
        {
          propertyNames: {
            const: "shared",
            doNotSuggest: true
          }
        }
      ]
    });

    expect(result).toEqual([]);
  });

  test("preserves unsuppressed names inside propertyNames anyOf", async () => {
    const result = await requestNames({
      propertyNames: {
        anyOf: [
          {
            enum: ["hidden", "shared"],
            doNotSuggest: true
          },
          {
            enum: ["visible", "shared"]
          }
        ]
      }
    });

    expect(result.map((item) => item.label).sort())
      .toEqual(["shared", "visible"]);
  });

  test("keeps explicit unsuppressed names when another alternative admits all strings", async () => {
    const result = await requestNames({
      propertyNames: {
        anyOf: [
          { type: "string", doNotSuggest: true },
          { const: "visible" }
        ]
      }
    });

    expect(result.map((item) => item.label)).toEqual(["visible"]);
  });

  test("determines deprecation separately for names across object alternatives", async () => {
    const result = await requestNames({
      anyOf: [
        { propertyNames: { enum: ["old", "shared"], deprecated: true } },
        { propertyNames: { const: "shared" } }
      ]
    });

    expect(result.find((item) => item.label === "old")?.tags).toEqual([CompletionItemTag.Deprecated]);
    expect(result.find((item) => item.label === "shared")).toBeDefined();
    expect(result.find((item) => item.label === "shared")?.tags).toBeUndefined();
  });

  test("does not change oneOf exclusivity when suppressing names", async () => {
    const result = await requestNames({
      propertyNames: {
        oneOf: [
          {
            const: "shared",
            doNotSuggest: true
          },
          {
            enum: ["shared", "visible"]
          }
        ]
      }
    });

    expect(result.map((item) => item.label)).toEqual(["visible"]);
  });

  test("suppresses names through propertyNames allOf", async () => {
    const result = await requestNames({
      propertyNames: {
        allOf: [
          {
            enum: ["debug", "info"]
          },
          {
            doNotSuggest: true
          }
        ]
      }
    });

    expect(result).toEqual([]);
  });

  test("supports propertyNames in draft-06", async () => {
    const result = await requestNames({
      propertyNames: {
        enum: ["debug", "info"]
      }
    }, {}, "http://json-schema.org/draft-06/schema#");

    expect(result.map((item) => item.label).sort())
      .toEqual(["debug", "info"]);
  });

  test("supports propertyNames in draft-07", async () => {
    const result = await requestNames({
      propertyNames: {
        const: "debug"
      }
    }, {}, "http://json-schema.org/draft-07/schema#");

    expect(result.map((item) => item.label)).toEqual(["debug"]);
  });

  test("preserves unsuppressed names in nested alternatives", async () => {
    const result = await requestNames({
      propertyNames: {
        oneOf: [
          {
            anyOf: [
              {
                const: "shared",
                doNotSuggest: true
              },
              {
                const: "shared"
              }
            ]
          },
          {
            const: "other"
          }
        ]
      }
    });

    expect(result.map((item) => item.label).sort())
      .toEqual(["other", "shared"]);
  });

  test("keeps property name descriptions scoped to their alternatives", async () => {
    const result = await requestNames({
      anyOf: [
        {
          propertyNames: {
            const: "debug",
            description: "Debug logging"
          }
        },
        {
          propertyNames: {
            const: "info",
            description: "Informational logging"
          }
        }
      ]
    });

    expect(result.find((item) => item.label === "debug"))
      .toMatchObject({
        documentation: {
          value: "Debug logging"
        }
      });

    expect(result.find((item) => item.label === "info"))
      .toMatchObject({
        documentation: {
          value: "Informational logging"
        }
      });
  });

  test("does not suggest a name when properties is false", async () => {
    const result = await requestNames({
      properties: { b: false },
      propertyNames: { enum: ["a", "b"] }
    });

    expect(result.map((item) => item.label)).toEqual(["a"]);
  });

  test("does not suggest a name when additionalProperties is false", async () => {
    const result = await requestNames({
      properties: { a: {} },
      additionalProperties: false,
      propertyNames: { enum: ["a", "b"] }
    });

    expect(result.map((item) => item.label)).toEqual(["a"]);
  });

  test("does not suggest a name when patternProperties is false", async () => {
    const result = await requestNames({
      patternProperties: { "^b$": false },
      propertyNames: { enum: ["a", "b"] }
    });

    expect(result.map((item) => item.label)).toEqual(["a"]);
  });

  test("does not suggest a name when unevaluatedProperties is false", async () => {
    const result = await requestNames({
      properties: { a: {} },
      unevaluatedProperties: false,
      propertyNames: { enum: ["a", "b"] }
    });

    expect(result.map((item) => item.label)).toEqual(["a"]);
  });

  test("does not suggest a name when an allOf branch forbids it", async () => {
    const result = await requestNames({
      allOf: [
        { propertyNames: { enum: ["a", "b"] } },
        {
          properties: { a: {} },
          additionalProperties: false
        }
      ]
    });

    expect(result.map((item) => item.label)).toEqual(["a"]);
  });

  test("suggests a name that an unrestricted anyOf alternative allows", async () => {
    const result = await requestNames({
      propertyNames: { enum: ["a", "b"] },
      anyOf: [
        {
          properties: { a: {} },
          additionalProperties: false
        },
        {}
      ]
    });

    expect(result.map((item) => item.label).sort())
      .toEqual(["a", "b"]);
  });

  test("preserves names with overlapping value types in object oneOf alternatives", async () => {
    const result = await requestNames({
      propertyNames: { enum: ["kind", "b"] },
      oneOf: [
        {
          properties: {
            kind: { const: "first" },
            b: { type: "string" }
          },
          required: ["kind"]
        },
        {
          properties: {
            kind: { const: "second" },
            b: { type: "string" }
          },
          required: ["kind"]
        }
      ]
    });

    expect(result.map((item) => item.label).sort())
      .toEqual(["b", "kind"]);
  });

  test("checks name and value constraints within the same alternative", async () => {
    const result = await requestNames({
      anyOf: [
        {
          propertyNames: { const: "b" },
          properties: { b: false }
        },
        {
          propertyNames: { const: "a" }
        }
      ]
    });

    expect(result.map((item) => item.label)).toEqual(["a"]);
  });
});
