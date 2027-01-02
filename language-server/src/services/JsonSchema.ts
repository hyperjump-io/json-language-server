import { addMediaTypePlugin, addUriSchemePlugin, getFileMediaType, httpSchemePlugin } from "@hyperjump/browser";
import { buildSchemaDocument, compile, getSchema, interpret } from "@hyperjump/json-schema/experimental";
import * as Instance from "@hyperjump/json-schema/instance/experimental";
import { JSE } from "@hyperjump/json-schema-errors";
import { parseIri, toAbsoluteIri } from "@hyperjump/uri";
import { abbreviateUri } from "../util/utils.ts";

import "@hyperjump/json-schema/draft-2020-12";
import "@hyperjump/json-schema/draft-2019-09";
import "@hyperjump/json-schema/draft-07";
import "@hyperjump/json-schema/draft-06";
import "@hyperjump/json-schema/draft-04";
import "../vocabularies/vscode.ts";

import type { CompiledSchema, EvaluationPlugin } from "@hyperjump/json-schema/experimental";
import type { UriSchemePlugin } from "@hyperjump/browser";
import type { JSEOutput } from "@hyperjump/json-schema-errors";
import type { JsonDocuments } from "./JsonDocuments.ts";
import type { JsonDocument } from "../models/JsonDocument.ts";
import type { JsonSchemaRegistry } from "./JsonSchemaRegistry.ts";
import type { Server } from "./Server.ts";
import type { Workspace } from "./Workspace.ts";

type EvaluationPluginFactory = (jsonDocument: JsonDocument) => EvaluationPlugin;

export type SchemaEvaluation = JSEOutput & {
  plugins: Map<string, EvaluationPlugin>;
};

type DidChangeDocumentSchemaHandler = (params: DidChangeDocumentSchemaParams) => Promise<void> | void;
type DidChangeDocumentSchemaParams = {
  document: JsonDocument;
};

export class JsonSchema {
  private server: Server;
  private registry: JsonSchemaRegistry;
  private jsonDocuments: JsonDocuments;
  private fileSchemaUris: Map<string, Promise<string | undefined>> = new Map();
  private pluginFactories: Map<string, EvaluationPluginFactory> = new Map();
  private compiledSchemaCache: Map<string, Promise<CompiledSchema>> = new Map();
  private validationCache: Map<string, SchemaEvaluation> = new Map();
  private didChangeDocumentSchemaHandlers: Set<DidChangeDocumentSchemaHandler> = new Set();

  constructor(server: Server, workspace: Workspace, jsonDocuments: JsonDocuments, registry: JsonSchemaRegistry) {
    this.server = server;
    this.registry = registry;
    this.jsonDocuments = jsonDocuments;

    addMediaTypePlugin("application/json", {
      parse: async (response) => {
        return buildSchemaDocument(await response.json(), response.url);
      },
      fileMatcher: async (path) => path.endsWith(".json")
    });

    const uriSchemePlugin: UriSchemePlugin = {
      async retrieve(uri: string) {
        if (!(await registry.has(uri)) && !uri.startsWith("https://json.schemastore.org")) {
          throw Error(`Only schemas in the SchemaStore.org registry can be retrieved over HTTP.`);
        }

        return httpSchemePlugin.retrieve(uri);
      }
    };
    addUriSchemePlugin("http", uriSchemePlugin);
    addUriSchemePlugin("https", uriSchemePlugin);

    addUriSchemePlugin("file", {
      async retrieve(uri, baseUri) {
        if (baseUri) {
          const { scheme } = parseIri(baseUri);

          if (scheme !== "file") {
            throw Error(`Accessing a file (${uri}) from a non-filesystem context (${baseUri}) is not allowed`);
          }
        }

        let responseUri = toAbsoluteIri(uri);

        const contentType = await getFileMediaType(responseUri);
        const file = jsonDocuments.get(responseUri)?.getText() ?? await workspace.readFile(uri);
        const stream = new Blob([file]).stream();
        const response = new Response(stream, {
          headers: { "Content-Type": contentType }
        });
        Object.defineProperty(response, "url", { value: responseUri });

        return response;
      }
    });

    jsonDocuments.onDidChangeContent(async (params) => {
      this.validationCache.delete(params.document.uri);
    });

    jsonDocuments.onDidClose(async (params) => {
      this.validationCache.delete(params.document.uri);
      this.fileSchemaUris.delete(params.document.uri);
    });

    registry.onDidChangeSchema(async ({ schemaUri, fileUri, editedDocumentUri }) => {
      const changedSchemaUris = new Set<string>();
      for (const [cachedSchemaUri, compiledSchema] of this.compiledSchemaCache) {
        if (cachedSchemaUri === schemaUri || await this.dependsOn(compiledSchema, schemaUri)) {
          this.compiledSchemaCache.delete(cachedSchemaUri);
          changedSchemaUris.add(cachedSchemaUri);
          this.server.console.log(`clear schema cache for ${abbreviateUri(cachedSchemaUri)}`);
        }
      }

      for (const jsonDocument of jsonDocuments.all()) {
        if (jsonDocument.uri === editedDocumentUri) {
          continue;
        }

        const documentSchemaUri = await this.getSchemaUri(jsonDocument);
        if (
          jsonDocument.uri !== fileUri
          && await this.registry.getSchemaUri(jsonDocument.uri) !== schemaUri
          && (!documentSchemaUri || !changedSchemaUris.has(documentSchemaUri))
        ) {
          continue;
        }

        this.validationCache.delete(jsonDocument.uri);
        for (const handler of this.didChangeDocumentSchemaHandlers) {
          await handler({ document: jsonDocument });
        }
      }
    });
  }

  onDidChangeDocumentSchema(handler: DidChangeDocumentSchemaHandler) {
    this.didChangeDocumentSchemaHandlers.add(handler);
  }

  registerPlugin(id: string, factory: EvaluationPluginFactory) {
    this.pluginFactories.set(id, factory);
  }

  async getSchemaUri(jsonDocument: JsonDocument) {
    const documentSchemaUri = jsonDocument.getSchemaUri();
    if (documentSchemaUri) {
      return documentSchemaUri;
    }

    // Matching against the catalog is expensive and only depends on the URI
    if (!this.fileSchemaUris.has(jsonDocument.uri)) {
      this.fileSchemaUris.set(jsonDocument.uri, this.registry.matchSchemaUri(jsonDocument.uri));
    }
    return this.fileSchemaUris.get(jsonDocument.uri);
  }

  // Returns undefined if the document doesn't have a schema or was closed
  // before it could be validated
  async validate(jsonDocument: JsonDocument): Promise<SchemaEvaluation | undefined> {
    if (!this.validationCache.has(jsonDocument.uri)) {
      const version = jsonDocument.version;
      const schemaUri = await this.getSchemaUri(jsonDocument);

      let compiledSchemaPromise: Promise<CompiledSchema> | undefined;
      let compiledSchema: CompiledSchema | undefined;
      if (schemaUri) {
        // The schema might be a workspace schema that hasn't been registered yet
        await this.registry.ready;

        compiledSchemaPromise = this.getCompiledSchema(schemaUri);
        compiledSchema = await compiledSchemaPromise;
      }

      // The document was closed while waiting. The cache is keyed by URI, so
      // its result would be used for the document if it's reopened.
      if (this.jsonDocuments.get(jsonDocument.uri) !== jsonDocument) {
        return undefined;
      }

      // The document or its schema changed while waiting. Caching this result
      // would overwrite or outlive the invalidation.
      if (jsonDocument.version !== version || (schemaUri && this.compiledSchemaCache.get(schemaUri) !== compiledSchemaPromise)) {
        return this.validate(jsonDocument);
      }

      let result: JSEOutput | undefined;
      const plugins = new Map<string, EvaluationPlugin>();
      if (schemaUri && compiledSchema) {
        for (const [id, factory] of this.pluginFactories) {
          plugins.set(id, factory(jsonDocument));
        }

        const node = jsonDocument.findNodeAtPointer("")!;
        const instance = jsonDocument.getNodeValue(node);
        const startTime = performance.now();
        result = interpret(compiledSchema, Instance.fromJs(instance), { outputFormat: JSE, plugins: [...plugins.values()] });
        this.server.console.log(`validate ${abbreviateUri(jsonDocument.uri)} against schema ${abbreviateUri(schemaUri)} (${(performance.now() - startTime).toFixed(2)}ms)`);
        this.validationCache.set(jsonDocument.uri, { ...result, plugins });
      }
    }

    return this.validationCache.get(jsonDocument.uri);
  }

  // Evaluate hypothetical locations without replacing the cached
  // validation result used by diagnostics and other providers.
  async evaluateWith(
    jsonDocument: JsonDocument,
    plugin: EvaluationPlugin,
    expected: SchemaEvaluation
  ): Promise<boolean> {
    const version = jsonDocument.version;
    const schemaUri = await this.getSchemaUri(jsonDocument);

    if (!schemaUri) {
      return false;
    }

    await this.registry.ready;

    const compiledSchemaPromise = this.getCompiledSchema(schemaUri);
    const compiledSchema = await compiledSchemaPromise;

    // Avoid combining results from different document versions
    // or schemas that changed during evaluation.
    if (
      this.jsonDocuments.get(jsonDocument.uri) !== jsonDocument
      || jsonDocument.version !== version
      || this.validationCache.get(jsonDocument.uri) !== expected
      || this.compiledSchemaCache.get(schemaUri) !== compiledSchemaPromise
    ) {
      return false;
    }

    const node = jsonDocument.findNodeAtPointer("");
    if (!node) {
      return false;
    }

    const instance = jsonDocument.getNodeValue(node);

    interpret(compiledSchema, Instance.fromJs(instance), {
      outputFormat: JSE,
      plugins: [plugin]
    });

    return true;
  }

  // The identifiers of the schema and every schema it references, directly or indirectly
  async getDependencies(schemaUri: string) {
    // The schema might be a workspace schema that hasn't been registered yet
    await this.registry.ready;

    try {
      return schemaDependencies(await this.getCompiledSchema(schemaUri));
    } catch {
      // Compilation errors are reported by validation
      return new Set<string>();
    }
  }

  // Returns the cached promise so callers can tell if the cache entry was replaced
  private getCompiledSchema(schemaUri: string) {
    if (!this.compiledSchemaCache.has(schemaUri)) {
      this.compiledSchemaCache.set(schemaUri, (async () => {
        const startTime = performance.now();
        const schema = await getSchema(schemaUri);
        const compiledSchema = await compile(schema);
        this.server.console.log(`compile schema for ${abbreviateUri(schemaUri)} (${(performance.now() - startTime).toFixed(2)}ms)`);
        return compiledSchema;
      })());
    }

    return this.compiledSchemaCache.get(schemaUri)!;
  }

  private async dependsOn(compiledSchema: Promise<CompiledSchema>, schemaUri: string) {
    try {
      return schemaDependencies(await compiledSchema).has(schemaUri);
    } catch {
      // A schema that failed to compile might be fixed by this change
      return true;
    }
  }
}

const schemaDependencies = ({ ast }: CompiledSchema) => {
  const dependencies = new Set<string>();
  for (const key in ast) {
    if (key !== "metaData" && key !== "plugins") {
      dependencies.add(toAbsoluteIri(key));
    }
  }
  return dependencies;
};
