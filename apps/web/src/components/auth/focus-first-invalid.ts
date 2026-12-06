/** Moves focus to the first field (by form order) that has an error. */
export function focusFirstInvalid(
  form: HTMLFormElement | null,
  fields: readonly string[],
): void {
  if (!form || fields.length === 0) return;
  for (const el of Array.from(form.elements)) {
    if (
      el instanceof HTMLInputElement &&
      fields.includes(el.name) &&
      el.type !== "hidden"
    ) {
      el.focus();
      return;
    }
  }
}
