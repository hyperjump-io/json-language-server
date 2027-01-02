import { describe, test, expect } from "vitest";
import { JsonValueSet } from "./JsonValueSet.ts";

import type { AnnotationRecord } from "./Annotation.ts";

const a: AnnotationRecord = { a: true };
const b: AnnotationRecord = { b: true };

const strings = () => new JsonValueSet().addType("string");
const values = (...values: string[]) => values.reduce((set, value) => set.addValue(JSON.stringify(value)), new JsonValueSet());
const annotationsOf = (set: JsonValueSet, value: string) => set.getValueAnnotations(JSON.stringify(value));
const typeAnnotations = (set: JsonValueSet) => Object.fromEntries([...set].flatMap((entry) => entry.kind === "type" ? [[entry.type, entry.annotations]] : []));

// An annotated set that is one alternative for the value
const alternative = (set: JsonValueSet, annotation: AnnotationRecord) => set.annotate(annotation).withMemberAnnotations();

describe("JsonValueSet annotations", () => {
  test("location annotations aren't member annotations", () => {
    const set = values("red").annotate(a);

    expect(annotationsOf(set, "red")).toEqual([]);
  });

  test("withMemberAnnotations makes location annotations member annotations", () => {
    const set = alternative(values("red"), a);

    expect(annotationsOf(set, "red")).toEqual([a]);
  });

  test("getAnnotations includes a location annotation that's also a member annotation once", () => {
    const set = values("red")
      .annotate(a)
      .intersect(alternative(values("red"), a))
      .intersect(alternative(values("red"), b));

    expect(set.getAnnotations(JSON.stringify("red"))).toEqual([a, b]);
  });

  test("withMemberAnnotations annotates a type", () => {
    const set = alternative(strings(), a);

    expect(typeAnnotations(set)).toEqual({ string: [a] });
    expect(annotationsOf(set, "anything")).toEqual([a]);
  });

  test("intersect keeps location annotations from both sets", () => {
    const set = values("red")
      .annotate(a)
      .intersect(values("red").annotate(b));

    expect(annotationsOf(set, "red")).toEqual([]);
    expect(annotationsOf(set.withMemberAnnotations(), "red")).toEqual([a, b]);
  });

  test("intersect of a value and an annotated type keeps the type's annotations", () => {
    const set = values("red").intersect(alternative(strings(), a));

    expect(annotationsOf(set, "red")).toEqual([a]);
  });

  test("union keeps location annotations at the location", () => {
    const set = values("red")
      .annotate(a)
      .union(values("green"));

    expect(annotationsOf(set, "green")).toEqual([]);
    expect(annotationsOf(set.withMemberAnnotations(), "green")).toEqual([a]);
  });

  test("union of alternatives keeps member annotations only for that alternative's members", () => {
    const set = alternative(values("red"), a).union(values("green"));

    expect(annotationsOf(set, "red")).toEqual([a]);
    expect(annotationsOf(set, "green")).toEqual([]);
  });

  test("union of a value and a type that admits it keeps the annotations of both", () => {
    const set = alternative(values("red"), a).union(alternative(strings(), b));

    expect(annotationsOf(set, "red")).toEqual([a, b]);
    expect(annotationsOf(set, "green")).toEqual([b]);
  });

  test("union of types keeps annotations only from the types that admit a value", () => {
    const stringsExceptX = strings().deleteValue(`"x"`);
    const set = alternative(strings(), a).union(alternative(stringsExceptX, b));

    expect(annotationsOf(set, "y")).toEqual([a, b]);
    expect(annotationsOf(set, "x")).toEqual([a]);
  });

  test("exclusiveUnion keeps annotations from the one set that admits a value", () => {
    const set = JsonValueSet.exclusiveUnion([alternative(values("red"), a), alternative(strings(), b)]);

    expect(set.hasValue(`"red"`)).toBe(false);
    expect(annotationsOf(set, "green")).toEqual([b]);
  });

  test("exclusiveUnion keeps location annotations at the location", () => {
    const set = JsonValueSet.exclusiveUnion([values("red").annotate(a), values("green")]);

    expect(annotationsOf(set, "green")).toEqual([]);
    expect(annotationsOf(set.withMemberAnnotations(), "green")).toEqual([a]);
  });

  test("complement drops annotations", () => {
    const set = alternative(values("red"), a).complement();

    expect(annotationsOf(set, "green")).toEqual([]);
    expect(annotationsOf(set.withMemberAnnotations(), "green")).toEqual([]);
    expect(Object.values(typeAnnotations(set)).flat()).toEqual([]);
  });

  const suppressed: AnnotationRecord = { "https://microsoft.com/keyword/doNotSuggest": true };
  const deprecated: AnnotationRecord = { "https://json-schema.org/keyword/deprecated": true };
  const both = { ...suppressed, ...deprecated };
  const deciding = (set: JsonValueSet, value: string) => set.getDecidingFlags(JSON.stringify(value));

  test("recomputes deciding location flags after annotations change", () => {
    const set = values("shared");
    expect(deciding(set, "shared")).toEqual([]);

    set.annotate(suppressed);
    expect(deciding(set, "shared")).toEqual(["doNotSuggest"]);

    const conditional = set.withConditionalAnnotations(new Set([suppressed]));
    expect(deciding(conditional, "shared")).toEqual([]);
    expect(deciding(set, "shared")).toEqual(["doNotSuggest"]);

    conditional.annotate(suppressed);
    expect(deciding(conditional, "shared")).toEqual(["doNotSuggest"]);
  });

  test("union decides flags per member, retaining descriptive annotations", () => {
    const set = alternative(values("hidden", "shared"), suppressed)
      .union(alternative(values("shared", "deprecated"), deprecated));

    expect(deciding(set, "hidden")).toEqual(["doNotSuggest"]);
    expect(deciding(set, "shared")).toEqual([]);
    expect(deciding(set, "deprecated")).toEqual(["deprecated"]);
    expect(annotationsOf(set, "shared")).toEqual([suppressed, deprecated]);
    expect(set.hasValue(JSON.stringify("hidden"))).toBe(true);
  });

  test("union keeps flags independently when one annotation has both", () => {
    const set = alternative(values("shared"), both)
      .union(alternative(values("shared"), deprecated));

    expect(deciding(set, "shared")).toEqual(["deprecated"]);
  });

  test("nested unions do not revive a flag made conditional by an inner union", () => {
    const set = alternative(values("shared"), suppressed)
      .union(values("shared"))
      .union(alternative(values("shared"), suppressed));

    expect(deciding(set, "shared")).toEqual([]);
  });

  test("intersection restores flags required by either constraint", () => {
    const set = alternative(values("shared"), suppressed)
      .union(values("shared"))
      .intersect(alternative(values("shared"), both));

    expect(deciding(set, "shared")).toEqual(["doNotSuggest", "deprecated"]);
  });

  test("union of finite and cofinite members decides flags only for admitting buckets", () => {
    const set = alternative(strings().deleteValue(JSON.stringify("excluded")), suppressed)
      .union(values("shared", "excluded"));

    expect(deciding(set, "shared")).toEqual([]);
    expect(deciding(set, "excluded")).toEqual([]);
    expect(deciding(set, "other")).toEqual(["doNotSuggest"]);
  });

  test("union of cofinite members tracks flags for excluded names", () => {
    const set = alternative(strings(), suppressed)
      .union(strings().deleteValue(JSON.stringify("only")));

    expect(deciding(set, "only")).toEqual(["doNotSuggest"]);
    expect(deciding(set, "shared")).toEqual([]);
  });

  test("exclusive union retains membership independently of suppression", () => {
    const set = JsonValueSet.exclusiveUnion([
      alternative(values("shared", "hidden"), suppressed),
      values("shared", "visible")
    ]);

    expect(set.hasValue(JSON.stringify("shared"))).toBe(false);
    expect(set.hasValue(JSON.stringify("hidden"))).toBe(true);
    expect(deciding(set, "hidden")).toEqual(["doNotSuggest"]);
    expect(deciding(set, "visible")).toEqual([]);
  });
});
