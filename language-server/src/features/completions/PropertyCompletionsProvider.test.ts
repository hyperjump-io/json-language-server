import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { CompletionItem, CompletionItemKind, CompletionItemTag, CompletionRequest, MarkupKind } from "vscode-languageserver";
import { TestClient } from "../../test/TestClient.ts";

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

        expect(completions.map(({ label }) => label).sort()).toEqual(["bark", "kind", "meow", "name"]);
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
  describe("alternative property annotations (issue #168)", () => {
    const suggestions = async (schema: object, instanceProperties = "\"value\": {\n        \"\"\n      }", position = { line: 3, character: 9 }) => {
      const schemaUri = await client.writeDocument("schema.json", JSON.stringify({
        $schema: "https://json-schema.org/draft/2020-12/schema",
        ...schema
      }));
      await client.writeDocument("instance.json", `{
      "$schema": "${schemaUri}",
      ${instanceProperties}
    }`);
      const uri = await client.openDocument("instance.json");
      const items = await client.sendRequest(CompletionRequest.type, {
        textDocument: { uri },
        position
      }) as CompletionItem[];
      return items;
    };

    for (const keyword of ["anyOf", "oneOf"] as const) {
      test(`${keyword}: a suppressed property is still offered by another alternative`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { name: { doNotSuggest: true } } },
                { properties: { name: { type: "string" } } }
              ]
            }
          }
        });
        expect(items.map(({ label }) => label)).toContain("name");
      });

      test(`${keyword}: all offering alternatives suppress the property`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { name: { doNotSuggest: true } } },
                { properties: { name: { doNotSuggest: true } } }
              ]
            }
          }
        });
        expect(items.map(({ label }) => label)).not.toContain("name");
      });

      test(`${keyword}: an alternative without the property does not override suppression`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { name: { doNotSuggest: true } } },
                { properties: { age: { type: "number" } } }
              ]
            }
          }
        });
        expect(items.map(({ label }) => label)).not.toContain("name");
        expect(items.map(({ label }) => label)).toContain("age");
      });

      test(`${keyword}: different doNotSuggest values are not considered shared`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { name: { type: "number", doNotSuggest: true } } },
                { properties: { name: { type: "string", doNotSuggest: false } } }
              ]
            }
          }
        });
        expect(items.map(({ label }) => label)).toContain("name");
      });

      test(`${keyword}: a property deprecated in only one alternative is not globally deprecated`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { name: { deprecated: true } } },
                { properties: { name: { type: "string" } } }
              ]
            }
          }
        });
        const name = items.find(({ label }) => label === "name");
        expect(name).toBeDefined();
        expect(name?.tags).toBeUndefined();
      });

      test(`${keyword}: a title from an alternative that deprecates the property alone documents it`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { name: { title: "Old name", deprecationMessage: "Use fullName." } } },
                { properties: { name: { title: "Dog name", type: "string" } } }
              ]
            }
          }
        });
        const name = items.find(({ label }) => label === "name");
        expect(name?.tags).toBeUndefined();
        expect(name?.documentation).toEqual({ kind: MarkupKind.Markdown, value: "**Old name**\n\n**Dog name**" });
      });

      test(`${keyword}: deprecated remains set when every offering alternative agrees`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { name: { type: "number", deprecated: true } } },
                { properties: { name: { type: "string", deprecated: true } } }
              ]
            }
          }
        });
        expect(items.find(({ label }) => label === "name")?.tags).toContain(CompletionItemTag.Deprecated);
      });

      test(`${keyword}: a deprecation message in just one alternative does not deprecate the property`, async () => {
        for (const messageKey of ["deprecationMessage", "markdownDeprecationMessage"] as const) {
          const items = await suggestions({
            properties: {
              value: {
                [keyword]: [
                  { properties: { name: { type: "number", [messageKey]: "Use fullName instead." } } },
                  { properties: { name: { type: "string" } } }
                ]
              }
            }
          });
          const name = items.find(({ label }) => label === "name");
          expect(name).toBeDefined();
          expect(name?.tags).toBeUndefined();
        }
      });

      test(`${keyword}: different deprecation messages still deprecate when both alternatives agree`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { name: { type: "number", deprecationMessage: "Use numericId." } } },
                { properties: { name: { type: "string", markdownDeprecationMessage: "Use **textId**." } } }
              ]
            }
          }
        });
        const name = items.find(({ label }) => label === "name");
        expect(name?.tags).toContain(CompletionItemTag.Deprecated);
        expect(JSON.stringify(name?.documentation)).toContain("numericId");
        expect(JSON.stringify(name?.documentation)).toContain("textId");
      });

      test(`${keyword}: a deprecation message is kept when its alternative has a flag the others don't`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { name: { deprecationMessage: "Use a.", doNotSuggest: true } } },
                { properties: { name: { type: "string", deprecationMessage: "Use b." } } }
              ]
            }
          }
        });
        const name = items.find(({ label }) => label === "name");
        expect(name?.tags).toEqual([CompletionItemTag.Deprecated]);
        expect(name?.documentation).toEqual({ kind: MarkupKind.PlainText, value: "Use a.\n\nUse b." });
      });

      test(`${keyword}: the rule also applies to deeper property locations`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                { properties: { details: { properties: { name: { doNotSuggest: true } } } } },
                { properties: { details: { properties: { name: { type: "string" } } } } }
              ]
            }
          }
        }, "\"value\": {\n        \"details\": {\n          \"\"\n        }\n      }", { line: 4, character: 11 });
        expect(items.map(({ label }) => label)).toContain("name");
      });

      test(`${keyword}: nested choice alternatives retain non-suppressed properties`, async () => {
        const items = await suggestions({
          properties: {
            value: {
              [keyword]: [
                {
                  anyOf: [
                    { properties: { name: { doNotSuggest: true } } },
                    { properties: { name: { type: "string" } } }
                  ]
                },
                { properties: { age: { type: "number" } } }
              ]
            }
          }
        });
        expect(items.map(({ label }) => label)).toContain("name");
      });
    }

    test("differing titles from alternatives document the property completion", async () => {
      const items = await suggestions({
        properties: {
          value: {
            anyOf: [
              { properties: { name: { title: "Cat name" } } },
              { properties: { name: { title: "Dog name" } } }
            ]
          }
        }
      });

      expect(items).toMatchObject([
        { label: "name", documentation: { kind: MarkupKind.Markdown, value: "**Cat name**\n\n**Dog name**" } }
      ]);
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
