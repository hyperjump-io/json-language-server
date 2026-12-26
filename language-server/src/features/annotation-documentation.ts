import { MarkupKind } from "vscode-languageserver";

import type { MarkupContent } from "vscode-languageserver";
import type { Json } from "@hyperjump/json-pointer";
import type { Annotation } from "../evaluation/Annotation.ts";

// The titles and descriptions of the annotations in the order they appear.
// Prefers markdownDescription over the standard description keyword.
export const describeAnnotations = (annotations: Annotation[], supportsMarkdown: boolean): MarkupContent[] => {
  const documentation: MarkupContent[] = [];
  for (const annotation of annotations) {
    const title = annotation.title();
    if (title) {
      documentation.push(supportsMarkdown
        ? { kind: MarkupKind.Markdown, value: `**${escapeMarkdown(title)}**` }
        : { kind: MarkupKind.PlainText, value: title });
    }

    const markdownDescription = supportsMarkdown ? annotation.markdownDescription() : undefined;
    const description = annotation.description();
    if (markdownDescription) {
      documentation.push({ kind: MarkupKind.Markdown, value: markdownDescription });
    } else if (description) {
      documentation.push({ kind: MarkupKind.PlainText, value: description });
    }
  }

  return documentation;
};

// The default and examples of an annotation. Markdown uses bold labels, inline
// code for scalars, and fenced JSON for objects and arrays. Plain text uses
// the same layout without markdown syntax.
export const describeValues = (annotation: Annotation, supportsMarkdown: boolean): MarkupContent[] => {
  const documentation: MarkupContent[] = [];

  const defaultValue = annotation.default();
  if (defaultValue !== undefined) {
    documentation.push(describeLabeledValues("Default", [defaultValue], supportsMarkdown));
  }

  const examples = annotation.examples();
  if (examples.length > 0) {
    documentation.push(describeLabeledValues("Examples", examples, supportsMarkdown));
  }

  return documentation;
};

export const supportsMarkdown = (formats: MarkupKind[] | undefined) => !!formats?.includes(MarkupKind.Markdown);

// The descriptions of a value, given as its canonical JSON, from every
// annotation whose enum includes it. Prefers markdownEnumDescriptions over
// enumDescriptions.
export const describeEnumValue = (annotations: Annotation[], value: string, supportsMarkdown: boolean): MarkupContent[] => {
  const documentation: MarkupContent[] = [];
  for (const annotation of annotations) {
    const markdownDescription = supportsMarkdown ? annotation.markdownEnumDescription(value) : undefined;
    const description = annotation.enumDescription(value);
    if (markdownDescription) {
      documentation.push({ kind: MarkupKind.Markdown, value: markdownDescription });
    } else if (description) {
      documentation.push({ kind: MarkupKind.PlainText, value: description });
    }
  }

  return documentation;
};

// Joins documentation into paragraphs. Markdown if any of it is markdown,
// otherwise plain text. Plain text is escaped when it's combined with markdown.
export const joinDocumentation = (documentation: MarkupContent[]): MarkupContent | undefined => {
  if (documentation.length === 0) {
    return;
  }

  const isMarkdown = documentation.some(({ kind }) => kind === MarkupKind.Markdown);
  const value = documentation
    .map(({ kind, value }) => isMarkdown && kind === MarkupKind.PlainText ? escapeMarkdown(value) : value)
    .join("\n\n");

  return { kind: isMarkdown ? MarkupKind.Markdown : MarkupKind.PlainText, value };
};

// Any ASCII punctuation can be escaped, so escaping all of it is always safe.
// Single line breaks would be joined into one paragraph, so they're made into
// paragraph breaks.
const escapeMarkdown = (text: string) => text
  .replace(/[!-/:-@[-`{-~]/g, "\\$&")
  .replace(/([^\n\r])(\r?\n)([^\n\r])/g, "$1\n\n$3");

const describeLabeledValues = (label: string, values: Json[], supportsMarkdown: boolean): MarkupContent => supportsMarkdown
  ? { kind: MarkupKind.Markdown, value: markdownLabeledValues(label, values) }
  : { kind: MarkupKind.PlainText, value: plainLabeledValues(label, values) };

const markdownLabeledValues = (label: string, values: Json[]) => {
  if (values.length === 1 && !isStructuredJson(values[0])) {
    return `**${label}:** ${markdownJson(values[0])}`;
  }

  if (values.every((value) => !isStructuredJson(value))) {
    return `**${label}:**\n\n${values.map((value) => `- ${markdownJson(value)}`).join("\n")}`;
  }

  return `**${label}:**\n\n${values.map(markdownJson).join("\n\n")}`;
};

const plainLabeledValues = (label: string, values: Json[]) => {
  if (values.length === 1 && !isStructuredJson(values[0])) {
    return `${label}: ${compactJson(values[0])}`;
  }

  if (values.every((value) => !isStructuredJson(value))) {
    return `${label}:\n${values.map((value) => `  ${compactJson(value)}`).join("\n")}`;
  }

  return `${label}:\n${values.map(prettyJson).join("\n\n")}`;
};

const markdownJson = (value: Json) => isStructuredJson(value)
  ? `\`\`\`json\n${prettyJson(value)}\n\`\`\``
  : inlineCode(compactJson(value));

// JSON.stringify never starts or ends with a backtick, but a string value can
// contain them, so the fence is longer than any run of backticks in the JSON.
const inlineCode = (text: string) => {
  const longestBacktickRun = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longestBacktickRun + 1);

  return `${fence}${text}${fence}`;
};

const isStructuredJson = (value: Json) => typeof value === "object" && value !== null;

const compactJson = (value: Json) => JSON.stringify(value);

const prettyJson = (value: Json) => JSON.stringify(value, null, 2);
