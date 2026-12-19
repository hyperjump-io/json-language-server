# Hyperjump - JSON Language Server

A JSON language server that supports all major versions of JSON Schema. It gives
editors schema-aware features for JSON documents.

## Highlights

* **Reference schemas by `$id`** - A document can point at any schema in your
  workspace using the schema's `$id`.
* **Respects `$schema`** - Each schema is evaluated using the JSON Schema
  version its `$schema` declares, so features from different versions never
  get mixed.
* **Completions that follow the schema's logic** - Suggestions come from the
  whole schema, including keywords such as `$ref`, `allOf`, `anyOf`, `oneOf`,
  `not`, `if`/`then`/`else`, etc., so you only see suggestions that fit what
  you've already written.
* **Live schema updates** - Editing a schema in your workspace re-checks every
  document that uses it.

## Features

* **Completions** - Property names, values, and `defaultSnippets`
* **Hover** - Titles and descriptions from the schema
* **Diagnostics** - Syntax errors, schema validation errors, and deprecations
* **Document symbols** - An outline of the document
* **Document links** - A link from `$schema` to the schema
* **Colors** - A color picker for values with `"format": "color-hex"`
* **Folding ranges**, **selection ranges**, and **formatting**

The server also supports VSCode's custom JSON Schema keywords such as
`markdownDescription`, `deprecationMessage`, `doNotSuggest`, and
`enumDescriptions`.

## Usage

Point a JSON document at its schema with `$schema`.

```json
{
  "$schema": "./my-schema.json",
  "name": "Alice"
}
```

The `$schema` can be a path relative to the document, the `$id` of a schema in
your workspace, or a [schemastore.org](https://www.schemastore.org) URL. Other
schemas aren't downloaded over HTTP. Documents that match a file name pattern
from schemastore.org get that schema automatically.

### Supported JSON Schema versions

* Draft 2020-12
* Draft 2019-09
* Draft-07
* Draft-06
* Draft-04

## Editor Setup

* [VSCode](vscode/README.md)
* [Neovim](neovim/README.md)

## Repository Layout

```
language-server/       The language server
  src/
    server.ts          Entry point. Starts the server
    build-server.ts    Connects the services and features
    services/          Documents, workspace files, and schema loading
    parser/            Parses JSON text into a tree
    models/            The parsed document
    evaluation/        Collects annotations and possible values from a schema
    features/          One file per editor feature, such as hover or completions
    vocabularies/      VSCode's custom JSON Schema keywords
    localization/      Translated messages
    protocol/          Custom requests the server sends to the editor
vscode/                The VSCode extension that runs the language server
neovim/                A Neovim configuration that runs the language server
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).
