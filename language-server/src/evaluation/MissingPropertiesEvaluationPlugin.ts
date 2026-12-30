import * as Instance from "@hyperjump/json-schema/instance/experimental";

import type { EvaluationPlugin, Node, ValidationContext } from "@hyperjump/json-schema/experimental";
import type { JsonNode } from "@hyperjump/json-schema/instance/experimental";
import type { ErrorObject } from "@hyperjump/json-schema-errors";
import type { SchemaEvaluation } from "../services/JsonSchema.ts";

// Errors for missing properties only name the properties in their message.
// Errors identify the keywords that failed by their instance location and
// schema location, so this collects the properties that are missing for each
// keyword that failed at each instance location.
export class MissingPropertiesEvaluationPlugin implements EvaluationPlugin {
  static readonly id = "missing-properties";

  // Keyed by instance location, then schema location
  private missingProperties: Record<string, Record<string, string[]>> = Object.create(null);

  // The plugin is registered once, in CodeActions.ts
  static from(result: SchemaEvaluation): MissingPropertiesEvaluationPlugin {
    const plugin = result.plugins.get(MissingPropertiesEvaluationPlugin.id);
    if (!plugin) {
      throw Error(`The ${MissingPropertiesEvaluationPlugin.id} evaluation plugin isn't registered`);
    }
    return plugin as MissingPropertiesEvaluationPlugin;
  }

  afterKeyword([keywordUri, keywordLocation, keywordValue]: Node<unknown>, instance: JsonNode, _context: ValidationContext, valid: boolean): void {
    if (!valid) {
      const missingProperties = requiredProperties(keywordUri, keywordValue, instance)
        .filter((propertyName) => !Instance.has(propertyName, instance));

      if (missingProperties.length > 0) {
        const instanceLocation = Instance.uri(instance);
        this.missingProperties[instanceLocation] ??= Object.create(null);
        this.missingProperties[instanceLocation][keywordLocation] = missingProperties;
      }
    }
  }

  // An error can combine keywords from more than one schema
  getMissingProperties(error: ErrorObject): string[] {
    const locationMissingProperties = this.missingProperties[error.instanceLocation] ?? {};
    return error.schemaLocations.flatMap((schemaLocation) => locationMissingProperties[schemaLocation] ?? []);
  }
}

const requiredProperties = (keywordUri: string, keywordValue: unknown, instance: JsonNode): string[] => {
  switch (keywordUri) {
    case "https://json-schema.org/keyword/required":
      return keywordValue as string[];

    case "https://json-schema.org/keyword/dependentRequired":
    case "https://json-schema.org/keyword/draft-04/dependencies":
      // A dependency is the location of a schema if it isn't an array
      return (keywordValue as [string, string[] | string][]).flatMap(([propertyName, dependency]) => {
        return Array.isArray(dependency) && Instance.has(propertyName, instance) ? dependency : [];
      });

    default:
      return [];
  }
};
