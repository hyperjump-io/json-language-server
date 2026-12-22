import { registerSchema } from "@hyperjump/json-schema/draft-2020-12";
import { addKeyword, defineVocabulary } from "@hyperjump/json-schema/experimental";
import * as Browser from "@hyperjump/browser";

// VS Code's custom keywords. Only active in dialects whose meta-schema includes this vocabulary.
// Accessors for their annotations are in evaluation/VscodeAnnotation.ts.
addKeyword({
  id: "https://microsoft.com/keyword/markdownDescription",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/completionDetail",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/defaultSnippets",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/deprecationMessage",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/markdownDeprecationMessage",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/errorMessage",
  compile: async (schema) => Browser.value(schema),
  interpret: () => true
});

addKeyword({
  id: "https://microsoft.com/keyword/patternErrorMessage",
  compile: async (schema) => Browser.value(schema),
  interpret: () => true
});

addKeyword({
  id: "https://microsoft.com/keyword/doNotSuggest",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/allowComments",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/allowTrailingCommas",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/allowsTrailingCommas",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/enumDescriptions",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

addKeyword({
  id: "https://microsoft.com/keyword/markdownEnumDescriptions",
  compile: (schema) => Browser.value(schema),
  interpret: () => true,
  annotation: (value: unknown) => value
});

defineVocabulary("https://microsoft.com/vocab/vscode", {
  markdownDescription: "https://microsoft.com/keyword/markdownDescription",
  completionDetail: "https://microsoft.com/keyword/completionDetail",
  defaultSnippets: "https://microsoft.com/keyword/defaultSnippets",
  deprecationMessage: "https://microsoft.com/keyword/deprecationMessage",
  markdownDeprecationMessage: "https://microsoft.com/keyword/markdownDeprecationMessage",
  errorMessage: "https://microsoft.com/keyword/errorMessage",
  patternErrorMessage: "https://microsoft.com/keyword/patternErrorMessage",
  doNotSuggest: "https://microsoft.com/keyword/doNotSuggest",
  allowComments: "https://microsoft.com/keyword/allowComments",
  allowTrailingCommas: "https://microsoft.com/keyword/allowTrailingCommas",
  allowsTrailingCommas: "https://microsoft.com/keyword/allowsTrailingCommas",
  enumDescriptions: "https://microsoft.com/keyword/enumDescriptions",
  markdownEnumDescriptions: "https://microsoft.com/keyword/markdownEnumDescriptions"
});

registerSchema({
  $id: "https://microsoft.com/meta/vscode",
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $dynamicAnchor: "meta",
  properties: {
    markdownDescription: { type: "string" },
    completionDetail: { type: "string" },
    defaultSnippets: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          description: { type: "string" },
          markdownDescription: { type: "string" },
          body: true,
          bodyText: { type: "string" }
        }
      }
    },
    deprecationMessage: { type: "string" },
    markdownDeprecationMessage: { type: "string" },
    errorMessage: { type: "string" },
    patternErrorMessage: { type: "string" },
    doNotSuggest: { type: "boolean" },
    allowComments: { type: "boolean" },
    allowTrailingCommas: { type: "boolean" },
    allowsTrailingCommas: { type: "boolean" },
    enumDescriptions: { type: "array", items: { type: "string" } },
    markdownEnumDescriptions: { type: "array", items: { type: "string" } }
  }
});
