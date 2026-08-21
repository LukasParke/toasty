import { parse as parseYaml } from "yaml";
import type { FileFormat } from "$lib/model/types";

/** Parses JSON or YAML source text into a plain JS value. Throws Error with context on failure. */
export function parseSpecText(
  text: string,
  fileName: string,
): { data: unknown; format: FileFormat } {
  const trimmed = text.trim();
  if (!trimmed) throw new Error(`${fileName}: file is empty`);
  const looksJson =
    trimmed.startsWith("{") ||
    trimmed.startsWith("[") ||
    /\.json$/i.test(fileName);
  if (looksJson) {
    try {
      return { data: JSON.parse(trimmed), format: "json" };
    } catch (error) {
      throw new Error(
        `${fileName}: invalid JSON — ${(error as Error).message}`,
      );
    }
  }
  try {
    return { data: parseYaml(trimmed), format: "yaml" };
  } catch (error) {
    throw new Error(`${fileName}: invalid YAML — ${(error as Error).message}`);
  }
}
