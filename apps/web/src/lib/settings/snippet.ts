/** The one line an Owner pastes into their site (TECH-STACK §8: /widget.js). */
export function installSnippet(appOrigin: string, workspaceId: string): string {
  const src = new URL("/widget.js", appOrigin).toString();
  return `<script src="${src}" data-workspace="${workspaceId}" async></script>`;
}
