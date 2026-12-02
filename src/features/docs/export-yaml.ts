const PLAIN_STRING_RE = /^[a-zA-Z0-9_./:-]+$/;
const YAML_BOOL_OR_NUM_RE = /^(?:true|false|null|~|-?\d+(?:\.\d+)?)$/i;

const needsQuotes = (value: string): boolean => {
  if (!value) return true;
  if (YAML_BOOL_OR_NUM_RE.test(value)) return true;
  if (value.trim() !== value) return true;
  if (/[:#[\]{}&*!|>'",%@`?\\]/.test(value)) return true;
  return !PLAIN_STRING_RE.test(value);
};

const formatScalar = (value: unknown): string => {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean" || typeof value === "number") {
    return String(value);
  }
  const str = String(value);
  if (str.includes("\n")) {
    return JSON.stringify(str);
  }
  return needsQuotes(str) ? JSON.stringify(str) : str;
};

const formatKey = (key: string): string =>
  needsQuotes(key) || /[\s:]/.test(key) ? JSON.stringify(key) : key;

const serializeYaml = (value: unknown, indent: number): string[] => {
  const pad = " ".repeat(indent);

  if (Array.isArray(value)) {
    if (value.length === 0) return [`${pad}[]`];
    const lines: string[] = [];
    for (const item of value) {
      if (item !== null && typeof item === "object") {
        const nested = serializeYaml(item, indent + 2);
        if (nested.length === 0) {
          lines.push(`${pad}- {}`);
        } else {
          lines.push(`${pad}- ${nested[0].trimStart()}`);
          lines.push(...nested.slice(1));
        }
      } else {
        lines.push(`${pad}- ${formatScalar(item)}`);
      }
    }
    return lines;
  }

  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v !== undefined,
    );
    if (entries.length === 0) return [`${pad}{}`];
    const lines: string[] = [];
    for (const [key, val] of entries) {
      const formattedKey = formatKey(key);
      if (val !== null && typeof val === "object") {
        const isEmptyArray = Array.isArray(val) && val.length === 0;
        const isEmptyObj =
          !Array.isArray(val) &&
          Object.values(val as Record<string, unknown>).every(
            (v) => v === undefined,
          );
        if (isEmptyArray) {
          lines.push(`${pad}${formattedKey}: []`);
        } else if (isEmptyObj) {
          lines.push(`${pad}${formattedKey}: {}`);
        } else {
          lines.push(`${pad}${formattedKey}:`);
          lines.push(...serializeYaml(val, indent + 2));
        }
      } else {
        lines.push(`${pad}${formattedKey}: ${formatScalar(val)}`);
      }
    }
    return lines;
  }

  return [`${pad}${formatScalar(value)}`];
};

/** Serializa un objeto OpenAPI (u otro valor JSON) a YAML válido sin dependencias externas. */
export const toYaml = (value: unknown): string => `${serializeYaml(value, 0).join("\n")}\n`;
