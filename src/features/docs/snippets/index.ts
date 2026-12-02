import { safeSessionStorage } from "@/shared/lib/safe-storage";
import { generateCSharpSnippet } from "./csharp";
import { generateCurlSnippet } from "./curl";
import { generateJavaSnippet } from "./java";
import { generateJavaScriptSnippet } from "./javascript";
import { generatePythonSnippet } from "./python";
import {
  SNIPPET_LANGUAGES,
  type SnippetInput,
  type SnippetLanguage,
  type SnippetLanguageMeta,
} from "./types";

const SNIPPET_PREF_STORAGE_KEY = "cm-toolbox:docs-snippet-lang";

const VALID_LANGUAGES = new Set<SnippetLanguage>(
  SNIPPET_LANGUAGES.map((item) => item.id),
);

export const generateSnippet = (
  language: SnippetLanguage,
  input: SnippetInput,
): string => {
  switch (language) {
    case "javascript":
      return generateJavaScriptSnippet(input);
    case "python":
      return generatePythonSnippet(input);
    case "csharp":
      return generateCSharpSnippet(input);
    case "java":
      return generateJavaSnippet(input);
    case "curl":
    default:
      return generateCurlSnippet(input);
  }
};

export const readSnippetLanguagePreference = (): SnippetLanguage => {
  try {
    const saved = safeSessionStorage.getItem(SNIPPET_PREF_STORAGE_KEY);
    if (saved && VALID_LANGUAGES.has(saved as SnippetLanguage)) {
      return saved as SnippetLanguage;
    }
  } catch {
    // Fallback a cURL si sessionStorage no está disponible.
  }
  return "curl";
};

export const writeSnippetLanguagePreference = (
  language: SnippetLanguage,
): void => {
  try {
    safeSessionStorage.setItem(SNIPPET_PREF_STORAGE_KEY, language);
  } catch {
    // Preferencia de UI no crítica: ignorar si el storage está bloqueado.
  }
};

export {
  SNIPPET_LANGUAGES,
  type SnippetInput,
  type SnippetLanguage,
  type SnippetLanguageMeta,
};
