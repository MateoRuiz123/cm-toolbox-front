import { resolveOperationUrl } from "../openapi-document";
import type { SnippetInput } from "./types";

const escapeJavaString = (value: string): string =>
  value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");

export const generateJavaSnippet = ({
  operation,
  serverUrl,
}: SnippetInput): string => {
  const url = resolveOperationUrl(serverUrl, operation);
  const lines: string[] = [
    "import java.net.URI;",
    "import java.net.http.HttpClient;",
    "import java.net.http.HttpRequest;",
    "import java.net.http.HttpResponse;",
    "",
  ];

  if (operation.usesBearer) {
    lines.push(
      'String accessToken = System.getenv("ACCESS_TOKEN") != null ? System.getenv("ACCESS_TOKEN") : "$ACCESS_TOKEN";',
    );
  }

  lines.push("HttpClient client = HttpClient.newHttpClient();");
  lines.push("HttpRequest.Builder builder = HttpRequest.newBuilder()");
  lines.push(`    .uri(URI.create("${escapeJavaString(url)}"))`);

  if (operation.usesBearer) {
    lines.push('    .header("Authorization", "Bearer " + accessToken)');
  } else if (operation.usesBasic) {
    lines.push(
      '    .header("Authorization", "Basic <credenciales_base64>")',
    );
  }

  if (
    operation.bodyRawExample !== null &&
    operation.bodyRawExample !== undefined &&
    operation.bodyMime
  ) {
    const rawBody = JSON.stringify(operation.bodyRawExample);
    lines.push(
      `    .header("Content-Type", "${escapeJavaString(operation.bodyMime)}")`,
    );
    lines.push(
      `    .method("${operation.method}", HttpRequest.BodyPublishers.ofString("${escapeJavaString(rawBody)}"));`,
    );
  } else {
    lines.push(
      `    .method("${operation.method}", HttpRequest.BodyPublishers.noBody());`,
    );
  }

  lines.push("");
  lines.push("HttpResponse<String> response = client.send(");
  lines.push("    builder.build(),");
  lines.push("    HttpResponse.BodyHandlers.ofString()");
  lines.push(");");
  lines.push("System.out.println(response.body());");
  return lines.join("\n");
};
