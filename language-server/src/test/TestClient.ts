import { access, glob, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { Duplex } from "node:stream";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  CodeActionKind,
  ConfigurationRequest,
  DiagnosticTag,
  DidChangeConfigurationNotification,
  DidChangeTextDocumentNotification,
  DidChangeWatchedFilesNotification,
  DidCloseTextDocumentNotification,
  DidOpenTextDocumentNotification,
  ExitNotification,
  FileChangeType,
  InitializedNotification,
  InitializeRequest,
  MarkupKind,
  PublishDiagnosticsNotification,
  RegistrationRequest,
  ShutdownRequest
} from "vscode-languageserver";
import { createConnection } from "vscode-languageserver/node";
import { normalizeIri, resolveIri } from "@hyperjump/uri";
import { URI } from "vscode-uri";
import { merge } from "merge-anything";
import { MockAgent, setGlobalDispatcher } from "undici";
import ignore from "ignore";
import * as Pact from "@hyperjump/pact";
import { buildServer } from "../build-server.js";
import { FindFilesRequest } from "../protocol/hyperjump-findFiles.ts";
import { ReadFileRequest } from "../protocol/hyperjump-readFile.ts";

import type {
  Connection,
  Diagnostic,
  DidChangeConfigurationRegistrationOptions,
  Disposable,
  InitializeParams,
  PublishDiagnosticsParams,
  ServerCapabilities
} from "vscode-languageserver";
import type { BuildServerOptions, LanguageServerSettings } from "../build-server.js";

// Encodes a URI the way VS Code does, e.g. "file:///c:/a@b" becomes "file:///c%3A/a%40b". Every URI sent to
// the server goes through this so tests cover URIs that aren't normalized.
const toClientUri = (uri: string) => URI.parse(uri).toString();

export class TestClient {
  private client: Connection;
  private serverName: string;
  private watchEnabled: boolean;
  private _serverCapabilities: ServerCapabilities | undefined;
  private languageServerSettings: Partial<LanguageServerSettings> | undefined;
  private configurationChangeNotificationOptions: DidChangeConfigurationRegistrationOptions | null | undefined;
  private openDocuments: Set<string>;
  private workspaceFolder: Promise<string>;
  private ready: Promise<void>;
  private gitignore: Promise<string>;
  private diagnosticsListeners: Set<(params: PublishDiagnosticsParams) => void>;

  onRequest: Connection["onRequest"];
  sendRequest: Connection["sendRequest"];
  onNotification: Connection["onNotification"];
  sendNotification: Connection["sendNotification"];
  onProgress: Connection["onProgress"];
  sendProgress: Connection["sendProgress"];
  mockAgent: MockAgent;

  // Diagnostics are sent without a delay so tests don't wait for it
  constructor(serverName = "hyperjumpJsonLanguageServer", options: BuildServerOptions = { diagnosticsDelay: 0 }) {
    this.serverName = serverName;
    this.watchEnabled = false;
    this.openDocuments = new Set();
    this.diagnosticsListeners = new Set();
    // The "@" is percent-encoded by toClientUri, so URIs from the client never match normalized URIs as-is.
    // URIs are kept in the form the server sees them, which includes VS Code's lowercase drive letter on Windows.
    this.workspaceFolder = mkdtemp(join(tmpdir(), "test-workspace@"))
      .then((path) => normalizeIri(toClientUri(pathToFileURL(path).toString())));
    this.gitignore = this.workspaceFolder.then(async (rootPath) => {
      const gitignorePath = join(rootPath, ".gitignore");
      try {
        return await readFile(gitignorePath, "utf8");
      } catch {
        return "";
      }
    });

    this.mockAgent = new MockAgent();
    this.mockAgent.disableNetConnect();
    setGlobalDispatcher(this.mockAgent);

    const up = new TestStream();
    const down = new TestStream();

    const connection = createConnection(up, down);

    const server = buildServer(connection, options);
    server.listen();
    this.ready = server.isInitialized;

    this.client = createConnection(down, up);
    this.onRequest = this.client.onRequest.bind(this.client);
    this.sendRequest = this.client.sendRequest.bind(this.client);
    this.onNotification = this.client.onNotification.bind(this.client);
    this.sendNotification = this.client.sendNotification.bind(this.client);
    this.onProgress = this.client.onProgress.bind(this.client);
    this.sendProgress = this.client.sendProgress.bind(this.client);

    this.client.onRequest(RegistrationRequest.type, ({ registrations }) => {
      for (const registration of registrations) {
        if (registration.method === DidChangeConfigurationNotification.method) {
          this.configurationChangeNotificationOptions = registration.registerOptions === undefined
            ? null
            : registration.registerOptions as DidChangeConfigurationRegistrationOptions;
        } else if (registration.method === DidChangeWatchedFilesNotification.method) {
          this.watchEnabled = true;
        } else {
          throw Error(`Unsupported Registration: '${registration.method}'`);
        }
      }
    });

    this.client.onRequest(ConfigurationRequest.type, (params) => {
      return params.items.map((configurationItem) => {
        switch (configurationItem.section) {
          case this.serverName:
            return this.languageServerSettings;
          default:
            throw Error(`Unsupported configuration section: ${configurationItem.section}`);
        }
      });
    });

    // The connection allows only one handler per notification, so all diagnostics listeners share this one
    this.client.onNotification(PublishDiagnosticsNotification.type, (params) => {
      for (const listener of this.diagnosticsListeners) {
        listener(params);
      }
    });

    this.client.onRequest(ReadFileRequest.type, async (params) => {
      const path = fileURLToPath(params.uri);
      return await readFile(path, "utf8");
    });

    this.client.onRequest(FindFilesRequest.type, async (params) => {
      const ig = ignore()
        .add(await this.gitignore)
        .add(params.exclude ?? "");

      const workspacePath = fileURLToPath(await this.workspaceFolder);

      return await Pact.pipe(
        glob(params.include, { cwd: workspacePath }),
        Pact.asyncFilter((file) => !ig.ignores(file)),
        Pact.asyncMap((relativePath: string) => join(workspacePath, relativePath)),
        Pact.asyncMap((fullPath: string) => URI.file(fullPath).toString()),
        Pact.asyncTake(params.maxResults ?? Number.MAX_SAFE_INTEGER),
        Pact.asyncCollectArray
      );
    });

    this.client.listen();
  }

  get serverCapabilities() {
    return structuredClone(this._serverCapabilities);
  }

  async start(params: Partial<InitializeParams> = {}) {
    const defaultInitParams: InitializeParams = {
      processId: null,
      rootUri: null,
      capabilities: {
        workspace: {
          workspaceFolders: true,
          didChangeWatchedFiles: {
            dynamicRegistration: true
          },
          configuration: true,
          didChangeConfiguration: {
            dynamicRegistration: true
          }
        },
        window: {
          workDoneProgress: true
        },
        textDocument: {
          publishDiagnostics: {
            tagSupport: {
              valueSet: [DiagnosticTag.Unnecessary, DiagnosticTag.Deprecated]
            }
          },
          codeAction: {
            codeActionLiteralSupport: {
              codeActionKind: {
                valueSet: [CodeActionKind.QuickFix]
              }
            }
          },
          hover: {
            contentFormat: [MarkupKind.Markdown, MarkupKind.PlainText]
          },
          completion: {
            completionItem: {
              documentationFormat: [MarkupKind.Markdown, MarkupKind.PlainText]
            }
          },
          semanticTokens: {
            dynamicRegistration: true,
            tokenTypes: [
              "namespace",
              "type",
              "class",
              "enum",
              "interface",
              "struct",
              "typeParameter",
              "parameter",
              "variable",
              "property",
              "enumMember",
              "event",
              "function",
              "method",
              "macro",
              "keyword",
              "modifier",
              "comment",
              "string",
              "number",
              "regexp",
              "operator",
              "decorator"
            ],
            tokenModifiers: [
              "declaration",
              "definition",
              "readonly",
              "static",
              "deprecated",
              "abstract",
              "async",
              "modification",
              "documentation",
              "defaultLibrary"
            ],
            formats: ["relative"],
            requests: {
              range: true,
              full: {
                delta: true
              }
            },
            multilineTokenSupport: false,
            overlappingTokenSupport: false,
            serverCancelSupport: true,
            augmentsSyntaxTokens: true
          }
        }
      },
      workspaceFolders: [
        {
          name: "root",
          uri: toClientUri(await this.workspaceFolder)
        }
      ]
    };

    const initializeResult = await this.client.sendRequest(InitializeRequest.type, merge(defaultInitParams, params) as InitializeParams);
    this._serverCapabilities = initializeResult.capabilities;

    await this.client.sendNotification(InitializedNotification.type, {});
    await this.ready;

    await this.changeConfiguration();
  }

  async stop() {
    await this.client.sendRequest(ShutdownRequest.type);
    await this.client.sendNotification(ExitNotification.type);
    await rm(fileURLToPath(await this.workspaceFolder), { recursive: true });
    this.client.dispose();
  }

  async changeConfiguration(languageServerSettings?: Partial<LanguageServerSettings>) {
    this.languageServerSettings = languageServerSettings ?? this.languageServerSettings;

    if (this.configurationChangeNotificationOptions === null) {
      await this.client.sendNotification(DidChangeConfigurationNotification.type, {
        settings: null
      });
    } else if (this.configurationChangeNotificationOptions) {
      await this.client.sendNotification(DidChangeConfigurationNotification.type, {
        settings: {
          [this.serverName]: this.languageServerSettings
        }
      });
    }
  }

  async writeDocument(uri: string, text: string) {
    const fullUri = resolveIri(uri, await this.workspaceFolder + "/");
    const fullPath = fileURLToPath(fullUri);
    const exists = await access(fullPath)
      .then(() => true)
      .catch(() => false);

    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, text, "utf-8");

    if (this.watchEnabled) {
      await this.client.sendNotification(DidChangeWatchedFilesNotification.type, {
        changes: [{
          type: exists ? FileChangeType.Changed : FileChangeType.Created,
          uri: toClientUri(fullUri)
        }]
      });
    }

    return fullUri;
  }

  async deleteDocument(uri: string) {
    const fullUri = resolveIri(uri, await this.workspaceFolder + "/");
    await rm(fileURLToPath(fullUri));

    if (this.watchEnabled) {
      await this.client.sendNotification(DidChangeWatchedFilesNotification.type, {
        changes: [{
          type: FileChangeType.Deleted,
          uri: toClientUri(fullUri)
        }]
      });
    }

    return fullUri;
  }

  async openDocument(uri: string) {
    const fullUri = resolveIri(uri, await this.workspaceFolder + "/");
    const fullPath = fileURLToPath(fullUri);

    await this.client.sendNotification(DidOpenTextDocumentNotification.type, {
      textDocument: {
        uri: toClientUri(fullUri),
        languageId: fullPath.endsWith(".jsonc") ? "jsonc" : "json",
        version: 0,
        text: await readFile(fullPath, "utf-8")
      }
    });

    this.openDocuments.add(fullUri);

    return fullUri;
  }

  async changeDocument(uri: string, text: string) {
    const fullUri = resolveIri(uri, await this.workspaceFolder + "/");

    await this.client.sendNotification(DidChangeTextDocumentNotification.type, {
      textDocument: {
        uri: toClientUri(fullUri),
        version: 1
      },
      contentChanges: [{ text }]
    });

    return fullUri;
  }

  async closeDocument(uri: string) {
    const fullUri = resolveIri(uri, await this.workspaceFolder + "/");
    this.openDocuments.delete(fullUri);

    await this.client.sendNotification(DidCloseTextDocumentNotification.type, {
      textDocument: {
        uri: toClientUri(fullUri)
      }
    });
  }

  async getDiagnostics(uri: string) {
    const fullUri = resolveIri(uri, await this.workspaceFolder + "/");

    return new Promise<Diagnostic[]>((resolve) => {
      const listener = (params: PublishDiagnosticsParams) => {
        if (params.uri === fullUri) {
          this.diagnosticsListeners.delete(listener);
          resolve(params.diagnostics);
        }
      };
      this.diagnosticsListeners.add(listener);
    });
  }

  async onDiagnostics(uri: string, handler: (diagnostics: Diagnostic[]) => void): Promise<Disposable> {
    const fullUri = resolveIri(uri, await this.workspaceFolder + "/");

    const listener = (params: PublishDiagnosticsParams) => {
      if (params.uri === fullUri) {
        handler(params.diagnostics);
      }
    };
    this.diagnosticsListeners.add(listener);

    return {
      dispose: () => {
        this.diagnosticsListeners.delete(listener);
      }
    };
  }
}

export class TestStream extends Duplex {
  _write(chunk: string, _encoding: string, done: () => void) {
    this.emit("data", chunk);
    done();
  }

  _read() {
  }
}
