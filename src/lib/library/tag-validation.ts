export type TagDeletePolicy = "move-children" | "delete-subtree";

export function normalizeTagName(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const name = value.trim();
  return name.length > 0 && name.length <= 100 ? name : null;
}

export function normalizeNullableTagId(
  value: unknown,
): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null || value === "") {
    return null;
  }
  return typeof value === "string" && isUuid(value) ? value : undefined;
}

export function isTagDeletePolicy(value: unknown): value is TagDeletePolicy {
  return value === "move-children" || value === "delete-subtree";
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export function collectDescendantTagIds(
  tags: readonly { id: string; parent_id: string | null }[],
  rootId: string,
): string[] {
  const descendants: string[] = [];
  const pending = [rootId];
  while (pending.length > 0) {
    const parentId = pending.shift();
    if (!parentId) {
      continue;
    }
    for (const tag of tags) {
      if (tag.parent_id === parentId) {
        descendants.push(tag.id);
        pending.push(tag.id);
      }
    }
  }
  return descendants;
}
