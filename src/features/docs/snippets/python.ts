import { resolveOperationUrl } from "../openapi-document";
import type { SnippetInput } from "./types";

export const generatePythonSnippet = ({
  operation,
  serverUrl,
}: SnippetInput): string => {
  const url = resolveOperationUrl(serverUrl, operation);
  const lines: string[] = [];
  if (operation.usesBearer) {
    lines.push("import os");
  }
  lines.push("import requests");
  lines.push("");
  if (operation.usesBearer) {
    lines.push(
      'ACCESS_TOKEN = os.environ.get("ACCESS_TOKEN", "$ACCESS_TOKEN")',
    );
    lines.push("");
  }

  lines.push(`url = ${JSON.stringify(url)}`);
  const headerItems: string[] = [];
  if (operation.usesBasic) {
    headerItems.push('  "Authorization": "Basic <credenciales_base64>",');
  }
  if (operation.usesBearer) {
    headerItems.push('  "Authorization": f"Bearer {ACCESS_TOKEN}",');
  }
  if (operation.bodyMime) {
    headerItems.push(`  "Content-Type": ${JSON.stringify(operation.bodyMime)},`);
  }

  if (headerItems.length > 0) {
    lines.push("headers = {");
    lines.push(...headerItems);
    lines.push("}");
  }

  const hasBody =
    operation.bodyRawExample !== null &&
    operation.bodyRawExample !== undefined &&
    Boolean(operation.bodyMime);
  const isForm = operation.bodyMime === "application/x-www-form-urlencoded";

  if (hasBody) {
    lines.push(
      `payload = ${JSON.stringify(operation.bodyRawExample, null, 2)}`,
    );
  }

  const args: string[] = ["url"];
  if (headerItems.length > 0) args.push("headers=headers");
  if (hasBody) args.push(isForm ? "data=payload" : "json=payload");

  lines.push(
    `response = requests.${operation.method.toLowerCase()}(${args.join(", ")}, timeout=30)`,
  );
  lines.push("print(response.status_code, response.text)");
  return lines.join("\n");
};
