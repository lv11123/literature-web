export function matchesLibrarySearch(
  keyword: string,
  fields: readonly (string | null | undefined)[],
): boolean {
  const normalizedKeyword = keyword.trim().toLocaleLowerCase();
  if (!normalizedKeyword) {
    return true;
  }

  return fields.some((field) =>
    field?.toLocaleLowerCase().includes(normalizedKeyword),
  );
}
