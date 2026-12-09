const KEY_PATTERN =
  /^workspaces\/([^/]+)\/documents\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export interface DocumentRef {
  workspaceId: string;
  documentId: string;
}

/** The storage key a Document's file lives at (TECH-STACK §9). */
export function documentKey({ workspaceId, documentId }: DocumentRef): string {
  return `workspaces/${workspaceId}/documents/${documentId}`;
}

/** Reads the Workspace and Document ids from a storage key, or null if it isn't a Document key. */
export function parseDocumentKey(key: string): DocumentRef | null {
  const match = KEY_PATTERN.exec(key);
  if (!match?.[1] || !match[2]) return null;
  return { workspaceId: match[1], documentId: match[2].toLowerCase() };
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}
