import { resolveOperationUrl } from "../openapi-document";
import type { SnippetInput } from "./types";

export const generateJavaScriptSnippet = ({
  operation,
  serverUrl,
}: SnippetInput): string => {
  const url = resolveOperationUrl(serverUrl, operation);
  const lines: string[] = [];

  if (operation.usesBearer) {
    lines.push('const ACCESS_TOKEN = process.env.ACCESS_TOKEN ?? "$ACCESS_TOKEN";');
    lines.push("");
  }

  const headerLines: string[] = [];
  if (operation.usesBasic) {
    headerLines.push('    Authorization: "Basic <credenciales_base64>",');
  }
  if (operation.usesBearer) {
    headerLines.push("    Authorization: `Bearer ${ACCESS_TOKEN}`,");
  }
  if (operation.bodyMime) {
    headerLines.push(`    "Content-Type": ${JSON.stringify(operation.bodyMime)},`);
  }

  lines.push(`const response = await fetch(${JSON.stringify(url)}, {`);
  lines.push(`  method: ${JSON.stringify(operation.method)},`);
  if (headerLines.length > 0) {
    lines.push("  headers: {");
    lines.push(...headerLines);
    lines.push("  },");
  }

  if (
    operation.bodyRawExample !== null &&
    operation.bodyRawExample !== undefined &&
    operation.bodyMime
  ) {
    if (
      operation.bodyMime === "application/x-www-form-urlencoded" &&
      typeof operation.bodyRawExample === "object"
    ) {
      const entries = Object.entries(
        operation.bodyRawExample as Record<string, unknown>,
      ).map(([k, v]) => [k, String(v)]);
      lines.push(
        `  body: new URLSearchParams(${JSON.stringify(Object.fromEntries(entries))}),`,
      );
    } else {
      const jsonPretty = JSON.stringify(operation.bodyRawExample, null, 2)
        .split("\n")
        .map((row, idx) => (idx === 0 ? row : `  ${row}`))
        .join("\n");
      lines.push(`  body: JSON.stringify(${jsonPretty}),`);
    }
  }

  lines.push("});");
  lines.push("");
  lines.push("const data = await response.json();");
  lines.push("console.log(data);");
  return lines.join("\n");
};
