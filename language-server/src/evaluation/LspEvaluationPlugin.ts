import { getKeyword } from "@hyperjump/json-schema/experimental";
import * as Instance from "@hyperjump/json-schema/instance/experimental";
import * as JsonPointer from "@hyperjump/json-pointer";
import { JsonValueSet } from "./JsonValueSet.ts";
import { SubschemaTracker } from "./SubschemaTracker.ts";
import { Annotation } from "./Annotation.ts";

import type { EvaluationPlugin, Keyword, Node, ValidationContext } from "@hyperjump/json-schema/experimental";
import type { JsonNode } from "@hyperjump/json-schema/instance/experimental";
import type { JsonSchemaType, TypeEntry, ValueEntry } from "./JsonValueSet.ts";
import type { AnnotationRecord } from "./Annotation.ts";
import type { SchemaEvaluation } from "../services/JsonSchema.ts";

// A location annotation applies no matter what the value at the location is.
// A value annotation applies only because of what the value is, such as an
// annotation from an anyOf alternative. A conditional annotation would be a
// location annotation, but it comes from an anyOf/oneOf alternative of a parent
// location, so it applies only if that alternative does.
type RecordedAnnotation = { kind: "location" | "value" | "conditional"; annotation: AnnotationRecord };
type RecordedAnnotations = Record<string, RecordedAnnotation[]>;

// Value sets are built only when something asks for the completions or
// annotations at a location, and only once
type LazyValueSet = () => JsonValueSet;
type Completions = Record<string, LazyValueSet>;

export type Completion = WithAnnotations<ValueEntry> | WithAnnotations<TypeEntry>;
type WithAnnotations<T extends { annotations: AnnotationRecord[] }> = Omit<T, "annotations"> & { annotations: Annotation[] };

type OwnAnnotations = {
  annotation: AnnotationRecord;
  firstAnnotationNode: Node<unknown> | undefined;
};

type SchemaResult = {
  pointer: string;
  annotations: RecordedAnnotations;
  completions: Completions;
  propertyNameCompletions: Completions;
};

type LspContext = ValidationContext & {
  schemaLocation?: string;
  ownAnnotations?: AnnotationRecord;
  schemaAnnotations?: RecordedAnnotations;
  completions?: Completions;
  propertyNameCompletions?: Completions;
  dynamicAnchors?: Record<string, string>;
  evaluatedProperties?: Set<string>;
  schemaEvaluatedProperties?: Set<string>;
  evaluatedItems?: Set<number>;
  schemaEvaluatedItems?: Set<number>;
};

// Collects what the language server needs to know about each instance
// location: the annotations that apply to the value that's there and the
// values that could be there.
export class LspEvaluationPlugin implements EvaluationPlugin<LspContext> {
  static readonly id = "lsp";

  private annotations: RecordedAnnotations = Object.create(null);
  private completions: Completions = Object.create(null);
  private propertyNameCompletions: Completions = Object.create(null);
  private incompleteLocations: Set<string>;
  private hypotheticalLocations: Set<string>;
  // Incomplete locations by the pointer of their parent so the keywords that
  // apply to an object only look at its own incomplete properties
  private incompleteChildren = new Map<string, [string, string][]>();
  private subschemaTracker = new SubschemaTracker<SchemaResult>();

  // A schema that's applied more than once to the same value, such as one
  // that's referenced twice, contributes the same annotations every time. Each
  // schema has one record so its annotations are only used once. They're keyed
  // by instance location and then schema location. Completions are built
  // without an instance, so they're keyed only by schema location.
  private ownAnnotationRecords: Record<string, Record<string, AnnotationRecord>> = Object.create(null);
  private completionAnnotations = new Map<string, OwnAnnotations>();

  constructor(
    incompleteLocations: Set<string> = new Set(),
    hypotheticalLocations: Set<string> = new Set()
  ) {
    this.incompleteLocations = incompleteLocations;
    this.hypotheticalLocations = hypotheticalLocations;
    for (const pointer of incompleteLocations) {
      const [parentPointer, propertyName] = splitPointer(pointer);
      let children = this.incompleteChildren.get(parentPointer);
      if (!children) {
        children = [];
        this.incompleteChildren.set(parentPointer, children);
      }
      children.push([pointer, propertyName]);
    }
  }

  // The plugin is registered once, in build-server.ts
  static from(result: SchemaEvaluation): LspEvaluationPlugin {
    const plugin = result.plugins.get(LspEvaluationPlugin.id);
    if (!plugin) {
      throw Error(`The ${LspEvaluationPlugin.id} evaluation plugin isn't registered`);
    }
    return plugin as LspEvaluationPlugin;
  }

  beforeSchema(url: string, _instance: JsonNode, context: LspContext): void {
    context.schemaLocation = url;
    context.ownAnnotations = undefined;
    context.schemaAnnotations = Object.create(null);
    context.completions = Object.create(null);
    context.propertyNameCompletions = Object.create(null);
    this.subschemaTracker.beforeSchema(context);
  }

  beforeKeyword(keywordNode: Node<unknown>, instance: JsonNode, context: LspContext, schemaContext: LspContext): void {
    const [keywordId, , keywordValue] = keywordNode;

    this.subschemaTracker.beforeKeyword(context);

    switch (keywordId) {
      case "https://json-schema.org/keyword/propertyNames": {
        if (Instance.typeOf(instance) === "object") {
          addCompletions(
            schemaContext.propertyNameCompletions!,
            instance.pointer,
            this.lazyCompletions(keywordValue as string, schemaContext, true)
          );

          const allowedNames = this.lazyCompletions(
            keywordValue as string,
            schemaContext
          );

          for (const [pointer, name] of this.incompleteChildren.get(instance.pointer) ?? []) {
            if (this.hypotheticalLocations.has(pointer)) {
              addCompletions(
                schemaContext.completions!,
                pointer,
                lazy(() => allowedNames().hasValue(JSON.stringify(name))
                  ? JsonValueSet.any()
                  : new JsonValueSet())
              );
            }
          }
        }
        break;
      }

      case "https://json-schema.org/keyword/properties": {
        const properties = keywordValue as Record<string, string>;
        for (const propertyName in properties) {
          const pointer = JsonPointer.append(propertyName, instance.pointer);
          const schemaUri = properties[propertyName];
          const completions = this.lazyCompletions(schemaUri, schemaContext);
          addCompletions(schemaContext.completions!, pointer, completions);

          if (this.incompleteLocations.has(pointer)) {
            context.evaluatedProperties?.add(propertyName);
          }
        }
        break;
      }

      case "https://json-schema.org/keyword/patternProperties": {
        const patternProperties = keywordValue as [RegExp, string][];
        for (const [pattern, schemaUri] of patternProperties) {
          const completions = this.lazyCompletions(schemaUri, schemaContext);
          for (const propertyNameNode of Instance.keys(instance)) {
            const propertyName = Instance.value(propertyNameNode) as string;
            if (pattern.test(propertyName)) {
              const pointer = JsonPointer.append(propertyName, instance.pointer);
              addCompletions(schemaContext.completions!, pointer, completions);
            }
          }

          for (const [pointer, propertyName] of this.incompleteChildren.get(instance.pointer) ?? []) {
            if (pattern.test(propertyName)) {
              addCompletions(schemaContext.completions!, pointer, completions);
              context.evaluatedProperties?.add(propertyName);
            }
          }
        }
        break;
      }

      case "https://json-schema.org/keyword/additionalProperties": {
        const [isDeclaredProperty, schemaUri] = keywordValue as [RegExp, string];
        const completions = this.lazyCompletions(schemaUri, schemaContext);
        for (const propertyNameNode of Instance.keys(instance)) {
          const propertyName = Instance.value(propertyNameNode) as string;
          if (!isDeclaredProperty.test(propertyName)) {
            const pointer = JsonPointer.append(propertyName, instance.pointer);
            addCompletions(schemaContext.completions!, pointer, completions);
          }
        }

        for (const [pointer, propertyName] of this.incompleteChildren.get(instance.pointer) ?? []) {
          if (!isDeclaredProperty.test(propertyName)) {
            addCompletions(schemaContext.completions!, pointer, completions);
            context.evaluatedProperties?.add(propertyName);
          }
        }
        break;
      }

      case "https://json-schema.org/keyword/unevaluatedProperties": {
        const schemaUri = keywordValue as string;
        const completions = this.lazyCompletions(schemaUri, schemaContext);
        for (const propertyNameNode of Instance.keys(instance)) {
          const propertyName = Instance.value(propertyNameNode) as string;
          if (!context.schemaEvaluatedProperties!.has(propertyName)) {
            const pointer = JsonPointer.append(propertyName, instance.pointer);
            addCompletions(schemaContext.completions!, pointer, completions);
          }
        }

        for (const [pointer, propertyName] of this.incompleteChildren.get(instance.pointer) ?? []) {
          if (!context.schemaEvaluatedProperties!.has(propertyName)) {
            addCompletions(schemaContext.completions!, pointer, completions);
            context.evaluatedProperties?.add(propertyName);
          }
        }
        break;
      }

      case "https://json-schema.org/keyword/prefixItems": {
        const prefixItems = keywordValue as string[];
        for (let itemIndex = 0; itemIndex < prefixItems.length; itemIndex++) {
          const pointer = JsonPointer.append(`${itemIndex}`, instance.pointer);
          const completions = this.lazyCompletions(prefixItems[itemIndex], schemaContext);
          addCompletions(schemaContext.completions!, pointer, completions);

          if (this.incompleteLocations.has(pointer)) {
            context.evaluatedItems?.add(Number(itemIndex));
          }
        }
        break;
      }

      case "https://json-schema.org/keyword/draft-04/additionalItems":
      case "https://json-schema.org/keyword/items": {
        const [numberOfPrefixItems, schemaUri] = keywordValue as [number, string];
        const completions = this.lazyCompletions(schemaUri, schemaContext);
        for (let itemIndex = numberOfPrefixItems; itemIndex <= Instance.length(instance); itemIndex++) {
          const pointer = JsonPointer.append(`${itemIndex}`, instance.pointer);
          addCompletions(schemaContext.completions!, pointer, completions);

          if (this.incompleteLocations.has(pointer)) {
            context.evaluatedItems?.add(Number(itemIndex));
          }
        }
        break;
      }

      case "https://json-schema.org/keyword/draft-04/items": {
        if (typeof keywordValue === "string") {
          const completions = this.lazyCompletions(keywordValue, schemaContext);
          for (let itemIndex = 0; itemIndex <= Instance.length(instance); itemIndex++) {
            const pointer = JsonPointer.append(`${itemIndex}`, instance.pointer);
            addCompletions(schemaContext.completions!, pointer, completions);

            if (this.incompleteLocations.has(pointer)) {
              context.evaluatedItems?.add(Number(itemIndex));
            }
          }
        } else {
          const items = keywordValue as string[];
          for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
            const pointer = JsonPointer.append(`${itemIndex}`, instance.pointer);
            const completions = this.lazyCompletions(items[itemIndex], schemaContext);
            addCompletions(schemaContext.completions!, pointer, completions);

            if (this.incompleteLocations.has(pointer)) {
              context.evaluatedItems?.add(Number(itemIndex));
            }
          }
        }
        break;
      }

      case "https://json-schema.org/keyword/unevaluatedItems": {
        const schemaUri = keywordValue as string;
        const completions = this.lazyCompletions(schemaUri, schemaContext);
        for (let itemIndex = 0; itemIndex <= Instance.length(instance); itemIndex++) {
          if (!context.schemaEvaluatedItems!.has(itemIndex)) {
            const pointer = JsonPointer.append(`${itemIndex}`, instance.pointer);
            addCompletions(schemaContext.completions!, pointer, completions);

            if (this.incompleteLocations.has(pointer)) {
              context.evaluatedItems?.add(itemIndex);
            }
          }
        }
        break;
      }
    }
  }

  afterKeyword(node: Node<unknown>, instance: JsonNode, context: LspContext, valid: boolean, schemaContext: LspContext, keyword: Keyword<unknown>): void {
    const [keywordId, , keywordValue] = node;

    this.subschemaTracker.afterKeyword(keywordId, keywordValue, instance, context, valid, schemaContext);

    // A schema's own annotations are recorded where its first annotation
    // keyword is so annotations are in the order they appear in the schema.
    // They're kept even if the schema fails so they're still available while
    // the value is being edited.
    if (keyword.annotation) {
      if (!schemaContext.ownAnnotations) {
        this.ownAnnotationRecords[instance.pointer] ??= Object.create(null);
        schemaContext.ownAnnotations = this.ownAnnotationRecords[instance.pointer][schemaContext.schemaLocation!] ??= {};
        addEnumValues(schemaContext.ownAnnotations, context.ast[schemaContext.schemaLocation!] as Node<unknown>[]);
        appendAnnotations(schemaContext.schemaAnnotations!, {
          [instance.pointer]: [{ kind: "location", annotation: schemaContext.ownAnnotations }]
        });
      }
      schemaContext.ownAnnotations[keywordId] = keyword.annotation(keywordValue, instance, context);
    }

    const subschemaResults = this.subschemaTracker.getSubschemaResults(context);
    const subschemaValues = subschemaResults.map((result) => result.value);
    const discriminatedValues = keywordId === "https://json-schema.org/keyword/anyOf" || keywordId === "https://json-schema.org/keyword/oneOf"
      ? this.subschemaTracker.discriminate(subschemaResults, instance)
      : subschemaValues;

    // Annotations are retained for failing subschemas because the instance is
    // usually invalid while it's being edited. Only anyOf/oneOf alternatives
    // that are ruled out by a discriminating location are dropped.
    let annotationValues: SchemaResult[];
    switch (keywordId) {
      case "https://json-schema.org/keyword/not":
        // Annotations describe the instances a schema matches, so none of
        // them apply when it's negated
        annotationValues = [];
        break;

      default:
        annotationValues = discriminatedValues;
    }

    if (keywordId === "https://json-schema.org/keyword/anyOf" || keywordId === "https://json-schema.org/keyword/oneOf") {
      appendAlternativeAnnotations(schemaContext.schemaAnnotations!, annotationValues, instance.pointer);
    } else {
      const isConditional = conditionalKeywords.has(keywordId);
      for (const { pointer, annotations } of annotationValues) {
        appendAnnotations(schemaContext.schemaAnnotations!, annotations, isConditional ? pointer : undefined);
      }
    }

    // The schema's completions are only shared once the schema is done, so
    // they're combined in place rather than copied for every keyword
    switch (keywordId) {
      case "https://json-schema.org/keyword/anyOf": {
        const combine = (sets: JsonValueSet[]) => sets.reduce((result, set) => result.union(set));
        intersectInto(schemaContext.completions!, combineAlternatives(
          discriminatedValues.map(({ completions }) => completions),
          combine,
          this.hypotheticalLocations
        ));
        intersectInto(
          schemaContext.propertyNameCompletions!,
          combineAlternatives(
            discriminatedValues.map(({ propertyNameCompletions }) => propertyNameCompletions),
            (sets) => combine(sets.map((set) => set.withMemberAnnotations()))
          )
        );
        break;
      }

      case "https://json-schema.org/keyword/oneOf": {
        intersectInto(schemaContext.completions!, combineAlternatives(
          discriminatedValues.map(({ completions }) => completions),
          (sets) => JsonValueSet.exclusiveUnion(sets),
          this.hypotheticalLocations
        ));
        // Object alternatives can allow the same property name while
        // remaining mutually exclusive for other reasons.
        intersectInto(
          schemaContext.propertyNameCompletions!,
          combineAlternatives(
            discriminatedValues.map(({ propertyNameCompletions }) => propertyNameCompletions),
            (sets) => sets.map((set) => set.withMemberAnnotations())
              .reduce((result, set) => result.union(set))
          )
        );
        break;
      }

      case "https://json-schema.org/keyword/if":
        break;

      case "https://json-schema.org/keyword/not": {
        const combinedCompletions: Completions = Object.create(null);
        for (const { completions } of subschemaValues) {
          negateInto(combinedCompletions, completions);
        }
        intersectInto(schemaContext.completions!, combinedCompletions);
        break;
      }

      default:
        for (const { completions, propertyNameCompletions } of subschemaValues) {
          intersectInto(schemaContext.completions!, completions);
          intersectInto(schemaContext.propertyNameCompletions!, propertyNameCompletions);
        }
    }
  }

  afterSchema(_url: string, instance: JsonNode, context: LspContext, valid: boolean): void {
    // Marks the location as reached by evaluation even if it has no annotations
    context.schemaAnnotations![instance.pointer] ??= [];

    this.subschemaTracker.afterSchema(instance, context, valid, {
      pointer: instance.pointer,
      annotations: context.schemaAnnotations!,
      completions: context.completions!,
      propertyNameCompletions: context.propertyNameCompletions!
    });

    this.annotations = context.schemaAnnotations!;
    this.completions = context.completions!;
    this.propertyNameCompletions = context.propertyNameCompletions!;
  }

  // Locations that evaluation reached have the annotations collected while
  // evaluating their value. Locations without a value, such as incomplete
  // properties or properties declared by the schema that aren't in the
  // instance, have the annotations of the values that could be there.

  // All annotations at a location, of every kind
  getAnnotations(instanceLocation: string): Annotation[] {
    if (instanceLocation in this.annotations) {
      return toAnnotations(this.annotations[instanceLocation].map(({ annotation }) => annotation));
    }

    return [...this.getDescriptiveAnnotations(instanceLocation), ...this.getValueAnnotations(instanceLocation)];
  }

  // The annotations that apply no matter what the value at the location is.
  // These describe the property or item rather than its value.
  getLocationAnnotations(instanceLocation: string): Annotation[] {
    if (instanceLocation in this.annotations) {
      return toAnnotations(this.getAnnotationsOfKind(instanceLocation, "location"));
    }

    return toAnnotations(this.completions[instanceLocation]?.().getLocationAnnotations() ?? []);
  }

  // The location annotations and the ones that would be, but only apply if the
  // anyOf/oneOf alternative of a parent location they come from applies. They
  // describe the property or item, but the conditional ones don't decide
  // anything about it, such as whether it's deprecated.
  getDescriptiveAnnotations(instanceLocation: string): Annotation[] {
    if (instanceLocation in this.annotations) {
      return toAnnotations(this.getAnnotationsOfKind(instanceLocation, "location", "conditional"));
    }

    return toAnnotations(this.completions[instanceLocation]?.().getDescriptiveAnnotations() ?? []);
  }

  // The annotations that apply because of what the value at the location is.
  // For example, the annotations of an anyOf alternative.
  getValueAnnotations(instanceLocation: string): Annotation[] {
    if (instanceLocation in this.annotations) {
      return toAnnotations(this.getAnnotationsOfKind(instanceLocation, "value"));
    }

    return toAnnotations(this.completions[instanceLocation]?.().getMemberAnnotations() ?? []);
  }

  // All the annotations that describe a value completion at a location, both
  // the location's descriptive annotations and the ones that apply because of
  // the value
  getCompletionAnnotations(pointer: string, value: string): Annotation[] {
    return toAnnotations(this.completions[pointer]?.().getAnnotations(value) ?? []);
  }

  private getAnnotationsOfKind(instanceLocation: string, ...kinds: RecordedAnnotation["kind"][]): AnnotationRecord[] {
    const annotations: AnnotationRecord[] = [];
    for (const recorded of this.annotations[instanceLocation]) {
      if (kinds.includes(recorded.kind)) {
        annotations.push(recorded.annotation);
      }
    }
    return annotations;
  }

  * getCompletions(pointer: string): Generator<Completion> {
    const valueSet = this.completions[pointer]?.() ?? new JsonValueSet();
    for (const completion of valueSet) {
      if (completion.kind === "value") {
        yield { ...completion, annotations: toAnnotations(completion.annotations) };
      } else {
        for (const value of completion.included) {
          yield { kind: "value", value, annotations: toAnnotations(valueSet.getValueAnnotations(value)) };
        }

        yield { ...completion, annotations: toAnnotations(completion.annotations) };
      }
    }
  }

  * getPropertyNameCompletions(pointer: string) {
    const valueSet = this.propertyNameCompletions[pointer]?.();
    if (!valueSet) {
      return;
    }

    for (const entry of valueSet) {
      // Only finite string values can provide property names.
      if (entry.kind !== "value" || !entry.value.startsWith("\"")) {
        continue;
      }

      yield {
        name: JSON.parse(entry.value) as string,
        value: entry.value,
        annotations: toAnnotations(valueSet.getAnnotations(entry.value)),
        decidingAnnotations: toAnnotations([
          ...valueSet.getLocationAnnotations(),
          ...valueSet.getValueAnnotations(entry.value)
        ])
      };
    }
  }

  // Whether the collected constraints leave no possible value
  // for a hypothetical property.
  forbidsValue(pointer: string): boolean {
    return this.completions[pointer]?.().isEmpty() ?? false;
  }

  getPropertyCompletions(pointer: string) {
    const propertyNames: string[] = [];

    for (const completionPointer in this.completions) {
      const [parentPointer, propertyName] = splitPointer(completionPointer);
      if (parentPointer !== pointer) {
        continue;
      }

      if (!this.completions[completionPointer]().isEmpty()) {
        propertyNames.push(propertyName);
      }
    }

    return propertyNames;
  }

  // The context changes as evaluation continues, so the parts building needs
  // are captured now
  private lazyCompletions(schemaLocation: string, context: LspContext, forPropertyNames = false): LazyValueSet {
    const buildContext = { ...context };
    return lazy(() => this.buildCompletions(schemaLocation, buildContext, new Set(), forPropertyNames));
  }

  // The values that could be at a location and their annotations, built from
  // the schema without an instance. `inProgress` holds the schemas currently
  // being expanded so a schema that references itself in-place doesn't recurse
  // forever. A cycle adds no information, so it's treated as unconstrained.
  // $dynamicRef is resolved using the dynamic scope of the parent, so it's an
  // approximation.
  private buildCompletions(schemaLocation: string, context: LspContext, inProgress: Set<string> = new Set(), forPropertyNames = false): JsonValueSet {
    if (inProgress.has(schemaLocation)) {
      return JsonValueSet.any();
    }

    const nodes = context.ast[schemaLocation];

    if (nodes === true) {
      return JsonValueSet.any();
    }

    if (nodes === false) {
      return new JsonValueSet();
    }

    inProgress.add(schemaLocation);

    // The schema's own annotations go where its first annotation keyword is so
    // annotations are in the order they appear in the schema
    const { annotation, firstAnnotationNode } = this.buildOwnAnnotations(schemaLocation, nodes, context);

    // Suppression affects name suggestions, not schema validity or
    // the completions of property values.
    if (forPropertyNames) {
      const metadata = new Annotation(annotation);
      if (metadata.doNotSuggest()
        || metadata.deprecationMessage() !== undefined
        || metadata.markdownDeprecationMessage() !== undefined) {
        inProgress.delete(schemaLocation);
        return new JsonValueSet();
      }
    }

    // Most keywords don't constrain the value, so they're skipped rather than
    // intersected as an unconstrained set. Every intersection creates a new set,
    // so annotating the result in place doesn't affect any other set.
    let completions: JsonValueSet | undefined;
    for (const node of nodes) {
      const keywordValueSet = this.buildKeywordCompletions(node, context, inProgress, forPropertyNames);
      if (keywordValueSet) {
        completions = completions?.intersect(keywordValueSet) ?? keywordValueSet;
      } else if (node === firstAnnotationNode) {
        completions = (completions ?? JsonValueSet.any()).annotate(annotation);
      }
    }

    inProgress.delete(schemaLocation);

    return completions ?? JsonValueSet.any();
  }

  private buildOwnAnnotations(schemaLocation: string, nodes: Node<unknown>[], context: LspContext): OwnAnnotations {
    let ownAnnotations = this.completionAnnotations.get(schemaLocation);
    if (!ownAnnotations) {
      ownAnnotations = { annotation: {}, firstAnnotationNode: undefined };
      for (const node of nodes) {
        if (addKeywordAnnotation(ownAnnotations.annotation, node, context)) {
          ownAnnotations.firstAnnotationNode ??= node;
        }
      }
      addEnumValues(ownAnnotations.annotation, nodes);
      this.completionAnnotations.set(schemaLocation, ownAnnotations);
    }

    return ownAnnotations;
  }

  // Undefined if the keyword doesn't constrain the value
  private buildKeywordCompletions([keywordId, , keywordValue]: Node<unknown>, context: LspContext, inProgress: Set<string>, forPropertyNames: boolean): JsonValueSet | undefined {
    switch (keywordId) {
      case "https://json-schema.org/keyword/const":
        return new JsonValueSet().addValue(keywordValue as string);

      case "https://json-schema.org/keyword/enum":
        return (keywordValue as string[]).reduce((set, value) => set.addValue(value), new JsonValueSet());

      case "https://json-schema.org/keyword/type": {
        const types = Array.isArray(keywordValue) ? keywordValue : [keywordValue];
        return (types as JsonSchemaType[]).reduce((set, type) => set.addType(type), new JsonValueSet());
      }

      case "https://json-schema.org/keyword/ref":
        return this.buildCompletions(keywordValue as string, context, inProgress, forPropertyNames);

      case "https://json-schema.org/keyword/dynamicRef":
        return this.buildCompletions(context.dynamicAnchors![keywordValue as string], context, inProgress, forPropertyNames);

      case "https://json-schema.org/keyword/draft-2020-12/dynamicRef": {
        const [, fragment, ref] = keywordValue as [string, string, string];
        return this.buildCompletions(context.dynamicAnchors![fragment] ?? ref, context, inProgress, forPropertyNames);
      }

      case "https://json-schema.org/keyword/allOf":
        // The meta-schema requires at least one subschema
        return (keywordValue as string[])
          .map((subSchemaLocation) => this.buildCompletions(subSchemaLocation, context, inProgress, forPropertyNames))
          .reduce((valueSet, subSchemaValueSet) => valueSet.intersect(subSchemaValueSet));

      case "https://json-schema.org/keyword/anyOf":
        return (keywordValue as string[]).reduce((valueSet, subSchemaLocation) => {
          return valueSet.union(this.buildCompletions(subSchemaLocation, context, inProgress, forPropertyNames).withMemberAnnotations());
        }, new JsonValueSet());

      case "https://json-schema.org/keyword/oneOf": {
        const locations = keywordValue as string[];
        const allowed = JsonValueSet.exclusiveUnion(
          locations.map((location) => {
            return this.buildCompletions(location, context, inProgress).withMemberAnnotations();
          })
        );

        if (!forPropertyNames) {
          return allowed;
        }

        // Suppressing a suggestion doesn't change which alternatives
        // validate the name. Determine exclusivity before suppression.
        const suggested = locations.reduce((valueSet, location) => {
          return valueSet.union(
            this.buildCompletions(location, context, inProgress, true).withMemberAnnotations()
          );
        }, new JsonValueSet());

        // Use the allowed set only as a membership constraint.
        return suggested.intersect(allowed.membershipOnly());
      }

      case "https://json-schema.org/keyword/not":
        return this.buildCompletions(keywordValue as string, context, inProgress).complement();
    }
  }
}

// Keywords whose subschemas apply to the instance location only because of
// what the value is. Annotations at that location from these subschemas are
// value annotations. Annotations at other locations, such as properties, aren't
// affected because a condition on an object doesn't depend on the values of its
// properties.
const conditionalKeywords = new Set([
  "https://json-schema.org/keyword/anyOf",
  "https://json-schema.org/keyword/oneOf",
  "https://json-schema.org/keyword/if",
  "https://json-schema.org/keyword/then",
  "https://json-schema.org/keyword/else",
  "https://json-schema.org/keyword/dependentSchemas",
  "https://json-schema.org/keyword/draft-04/dependencies",
  "https://json-schema.org/keyword/propertyDependencies",
  "https://json-schema.org/keyword/contains",
  "https://json-schema.org/keyword/draft-06/contains"
]);

const lazy = (build: () => JsonValueSet): LazyValueSet => {
  let valueSet: JsonValueSet | undefined;
  return () => valueSet ??= build();
};

const lazyIntersect = (a: LazyValueSet, b: LazyValueSet): LazyValueSet => lazy(() => a().intersect(b()));

function addCompletions(completions: Completions, pointer: string, valueSet: LazyValueSet) {
  completions[pointer] = completions[pointer] ? lazyIntersect(completions[pointer], valueSet) : valueSet;
}

function intersectInto(target: Completions, source: Completions) {
  for (const pointer in source) {
    addCompletions(target, pointer, source[pointer]);
  }
}

function negateInto(target: Completions, source: Completions) {
  for (const pointer in source) {
    const existing = target[pointer];
    const other = source[pointer];
    target[pointer] = existing
      ? lazy(() => existing().union(other().complement()))
      : lazy(() => other().complement());
  }
}

// Combines the anyOf/oneOf alternatives' annotations at each location they
// reach. The alternatives' annotations at the anyOf/oneOf's own location are
// value annotations. At child locations, their location annotations are
// conditional if they carry a flag that not every alternative that offers the
// location has. An alternative offers a location if it has annotations or
// completions there.
function appendAlternativeAnnotations(target: RecordedAnnotations, alternatives: SchemaResult[], valuePointer: string) {
  for (const { annotations } of alternatives) {
    if (valuePointer in annotations) {
      appendAnnotations(target, { [valuePointer]: annotations[valuePointer] }, valuePointer);
    }
  }

  const pointers = new Set(alternatives.flatMap(({ annotations }) => Object.keys(annotations)));
  pointers.delete(valuePointer);
  for (const pointer of pointers) {
    const offering = alternatives
      .filter(({ annotations, completions }) => pointer in annotations || pointer in completions)
      .map(({ annotations }) => annotations[pointer] ?? []);
    const conditional = conditionalAnnotations(offering.map((records) => records
      .filter(({ kind }) => kind === "location")
      .map(({ annotation }) => annotation)));
    for (const records of offering) {
      appendAnnotations(target, {
        [pointer]: records.map(({ kind, annotation }) => ({ kind: conditional.has(annotation) ? "conditional" : kind, annotation }))
      });
    }
  }
}

// Combines the alternatives' value sets at each location they reach. Their
// location annotations become conditional like they do for evaluated locations.
function combineAlternatives(
  alternatives: Completions[],
  combine: (sets: JsonValueSet[]) => JsonValueSet,
  hypotheticalLocations?: Set<string>
): Completions {
  const byPointer = alternativesByPointer(alternatives);
  const result: Completions = Object.create(null);
  for (const pointer in byPointer) {
    if (hypotheticalLocations?.has(pointer)) {
      // Missing constraints leave the hypothetical value unrestricted.
      // Object-level oneOf alternatives may admit overlapping values.
      result[pointer] = lazy(() => alternatives
        .map((alternative) => alternative[pointer]?.() ?? JsonValueSet.any())
        .reduce((valueSet, set) => valueSet.union(set)));

      continue;
    }

    const lazySets = byPointer[pointer];
    result[pointer] = lazy(() => {
      const sets = lazySets.map((set) => set());
      const conditional = conditionalAnnotations(sets.map((set) => set.getLocationAnnotations()));
      return combine(sets.map((set) => set.withConditionalAnnotations(conditional)));
    });
  }
  return result;
}

// What each alternative has at each location, for only the alternatives that
// reach that location
function alternativesByPointer<T>(alternatives: Record<string, T>[]): Record<string, T[]> {
  const byPointer: Record<string, T[]> = Object.create(null);
  for (const alternative of alternatives) {
    for (const pointer in alternative) {
      (byPointer[pointer] ??= []).push(alternative[pointer]);
    }
  }
  return byPointer;
}

// Flags decide something about a location rather than describe it, so one
// alternative having a flag doesn't mean the location has it
const flags = [
  (annotation: Annotation) => annotation.doNotSuggest(),
  (annotation: Annotation) => annotation.deprecated()
];

// The location annotations of each alternative at one location that only apply
// if that alternative does. A flag applies no matter which alternative applies
// only if every alternative has it.
function conditionalAnnotations(alternatives: AnnotationRecord[][]): Set<AnnotationRecord> {
  const conditional = new Set<AnnotationRecord>();
  for (const flag of flags) {
    const flagged = alternatives.map((records) => records.filter((record) => flag(new Annotation(record))));
    if (flagged.some((records) => records.length === 0)) {
      for (const record of flagged.flat()) {
        conditional.add(record);
      }
    }
  }
  return conditional;
}

// Adds a keyword's annotation without an instance, for locations that
// evaluation doesn't reach.
// Returns whether the keyword contributed an annotation
function addKeywordAnnotation(annotation: AnnotationRecord, [keywordId, , keywordValue]: Node<unknown>, context: ValidationContext): boolean {
  const keyword = getKeyword(keywordId);
  if (keyword?.annotation) {
    try {
      annotation[keywordId] = keyword.annotation(keywordValue, undefined as unknown as JsonNode, context);
      return true;
    } catch {
      // Some annotation functions expect a real instance node; skip rather than crash.
    }
  }
  return false;
}

// The values of enum aren't an annotation, but they're recorded with a
// schema's annotations because enumDescriptions describes them by position.
// They don't create a record on their own.
function addEnumValues(annotation: AnnotationRecord, nodes: Node<unknown>[]) {
  const enumNode = nodes.find(([keywordId]) => keywordId === "https://json-schema.org/keyword/enum");
  if (enumNode) {
    annotation[enumNode[0]] = enumNode[2];
  }
}

function toAnnotations(records: AnnotationRecord[]): Annotation[] {
  return records.map((record) => new Annotation(record));
}

// A schema's annotations are only used once at a location. If they're recorded
// as more than one kind, the one that applies most unconditionally is kept:
// location, then value, then conditional. Annotations at `valuePointer` are
// appended as value annotations.
function appendAnnotations(target: RecordedAnnotations, source: RecordedAnnotations, valuePointer?: string) {
  for (const pointer in source) {
    target[pointer] ??= [];
    for (const recorded of source[pointer]) {
      const kind = pointer === valuePointer ? "value" : recorded.kind;
      const index = target[pointer].findIndex(({ annotation }) => annotation === recorded.annotation);
      if (index === -1) {
        target[pointer].push({ kind, annotation: recorded.annotation });
      } else if (kindPrecedence[kind] < kindPrecedence[target[pointer][index].kind]) {
        target[pointer][index] = { kind, annotation: recorded.annotation };
      }
    }
  }
}

const kindPrecedence: Record<RecordedAnnotation["kind"], number> = { location: 0, value: 1, conditional: 2 };

function splitPointer(pointer: string): [string, string] {
  const lastSlash = pointer.lastIndexOf("/");
  const propertyName = pointer.slice(lastSlash + 1)
    .replace(/~1/g, "/")
    .replace(/~0/g, "~");
  return [pointer.slice(0, lastSlash), propertyName];
}
