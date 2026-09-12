export const MAX_MARKDOWN_NOTE_LENGTH = 100_000;

export function normalizeMarkdownNote(value: unknown): string | null {
  if (typeof value !== "string" || value.length > MAX_MARKDOWN_NOTE_LENGTH) {
    return null;
  }

  return value.replace(/\u0000/g, "");
}
