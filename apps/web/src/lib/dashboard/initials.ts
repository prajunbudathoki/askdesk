/**
 * Avatar initials: first letters of the first and last words of `name`, else
 * the first letter of the email's local part, else "?".
 */
export function getInitials(
  name: string | null | undefined,
  email?: string | null,
): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = (word: string | undefined) =>
    word ? (Array.from(word)[0] ?? "") : "";
  if (words.length > 0) {
    const letters =
      words.length === 1
        ? first(words[0])
        : first(words[0]) + first(words[words.length - 1]);
    return letters.toUpperCase();
  }
  const local = (email ?? "").trim().split("@")[0];
  return local ? first(local).toUpperCase() : "?";
}
