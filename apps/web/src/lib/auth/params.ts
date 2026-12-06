/** First value of a search param (Next gives `string | string[] | undefined`). */
export function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}
