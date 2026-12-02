import type { OperationView } from "../openapi-document";

export type SnippetLanguage =
  | "curl"
  | "javascript"
  | "python"
  | "csharp"
  | "java";

export interface SnippetLanguageMeta {
  readonly id: SnippetLanguage;
  readonly label: string;
  readonly shortLabel: string;
  readonly codeLang: string;
}

export const SNIPPET_LANGUAGES: readonly SnippetLanguageMeta[] = [
  { id: "curl", label: "cURL", shortLabel: "cURL", codeLang: "bash" },
  {
    id: "javascript",
    label: "JavaScript (fetch)",
    shortLabel: "JavaScript",
    codeLang: "javascript",
  },
  {
    id: "python",
    label: "Python (requests)",
    shortLabel: "Python",
    codeLang: "python",
  },
  { id: "csharp", label: "C# (HttpClient)", shortLabel: "C#", codeLang: "csharp" },
  {
    id: "java",
    label: "Java (HttpClient)",
    shortLabel: "Java",
    codeLang: "java",
  },
];

export interface SnippetInput {
  readonly operation: OperationView;
  readonly serverUrl: string | null;
  readonly token?: string;
  readonly includeToken?: boolean;
}
