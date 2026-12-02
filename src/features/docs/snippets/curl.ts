import { curlWithToken } from "../openapi-document";
import type { SnippetInput } from "./types";

export const generateCurlSnippet = ({
  operation,
  token = "",
  includeToken = false,
}: SnippetInput): string =>
  operation.usesBearer
    ? curlWithToken(operation.curl, token, includeToken)
    : operation.curl;
