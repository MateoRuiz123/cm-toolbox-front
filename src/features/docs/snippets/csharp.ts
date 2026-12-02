import { resolveOperationUrl } from "../openapi-document";
import type { SnippetInput } from "./types";

const escapeCSharpString = (value: string): string =>
  value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");

export const generateCSharpSnippet = ({
  operation,
  serverUrl,
}: SnippetInput): string => {
  const url = resolveOperationUrl(serverUrl, operation);
  const methodPascal =
    operation.method.charAt(0).toUpperCase() +
    operation.method.slice(1).toLowerCase();

  const lines: string[] = [
    "using System.Net.Http;",
    "using System.Net.Http.Headers;",
    "using System.Text;",
    "",
    "using var client = new HttpClient();",
  ];

  if (operation.usesBearer) {
    lines.push(
      'var accessToken = Environment.GetEnvironmentVariable("ACCESS_TOKEN") ?? "$ACCESS_TOKEN";',
    );
    lines.push(
      'client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);',
    );
  } else if (operation.usesBasic) {
    lines.push(
      'client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Basic", "<credenciales_base64>");',
    );
  }

  lines.push(
    `using var request = new HttpRequestMessage(new HttpMethod("${operation.method}"), "${escapeCSharpString(url)}");`,
  );

  if (
    operation.bodyRawExample !== null &&
    operation.bodyRawExample !== undefined &&
    operation.bodyMime
  ) {
    const rawBody = JSON.stringify(operation.bodyRawExample);
    lines.push(
      `request.Content = new StringContent("${escapeCSharpString(rawBody)}", Encoding.UTF8, "${escapeCSharpString(operation.bodyMime)}");`,
    );
  }

  lines.push(`// HttpMethod.${methodPascal}`);
  lines.push("using var response = await client.SendAsync(request);");
  lines.push("var content = await response.Content.ReadAsStringAsync();");
  lines.push("Console.WriteLine(content);");
  return lines.join("\n");
};
