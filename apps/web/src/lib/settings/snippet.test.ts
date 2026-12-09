import { expect, it } from "vitest";
import { installSnippet } from "./snippet";

it("builds an async script tag for the Workspace", () => {
  expect(installSnippet("https://app.askdesk.io", "abc")).toBe(
    '<script src="https://app.askdesk.io/widget.js" data-workspace="abc" async></script>',
  );
  expect(installSnippet("http://localhost:3000/", "abc")).toContain(
    'src="http://localhost:3000/widget.js"',
  );
});
