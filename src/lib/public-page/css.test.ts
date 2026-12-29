import { describe, expect, it } from "vitest";

import { CSS_MAX_LENGTH, cssProblem } from "./css";

describe("the CSS a public page can have", () => {
  it.each([
    "",
    ".page-name { letter-spacing: -0.03em; }",
    ":root { --page-accent: #7a3b2e; }",
    "@media (width < 600px) { .page-entry { gap: 4px } }",
    ".page > .page-frame::before { content: \"→\"; background: linear-gradient(red, blue); }",
    'body { background: url("data:image/png;base64,iVBORw0KGgo=") }',
    "body { background: url( data:image/svg+xml;utf8,%3Csvg%3E ) }",
    "/* from https://example.com/style.css */ h1 { color: red }",
    ".page-photo { background-image: none; object-position: top }",
    "@keyframes in { from { opacity: 0 } } .page { animation: in 1s }",
  ])("takes %s", (css) => {
    expect(cssProblem(css)).toBeNull();
  });

  it.each([
    "body { background: url(https://example.com/x.png) }",
    "body { background: url('//example.com/x.png') }",
    "body { background: url(/api/export) }",
    "body { background: URL( \"https://example.com/x.png\" ) }",
    "body { background: u\\72l(https://example.com/x.png) }",
    "body { background: \\75 rl(https://example.com/x.png) }",
    "body { background: \\000075\\000072\\00006c(https://example.com/x.png) }",
    "body { background: u\\rl(https://example.com/x.png) }",
    'body { content: "/*"; background: url(https://example.com/x.png); quotes: "*/" }',
    "body { background: url(/**/https://example.com/x.png) }",
    "body { background: image-set('https://example.com/x.png' 1x) }",
    "body { background: -webkit-image-set('https://example.com/x.png' 1x) }",
    "body { background: image('https://example.com/x.png') }",
    "@font-face { font-family: x; src: url(https://example.com/x.woff2) }",
    "@font-face { font-family: x; src: src('https://example.com/x.woff2') }",
    ":root { --x: url(https://example.com/x.png) }",
    "body { background: url(data:text/html;base64,AAAA) }",
  ])("refuses to load anything: %s", (css) => {
    expect(cssProblem(css)).toMatch(/can't be loaded from an address/);
  });

  it.each(["@import 'https://example.com/x.css';", "@IMPORT url(data:image/png;base64,A)", "@\\69mport 'x.css';"])("refuses to bring in a file: %s", (css) => {
    expect(cssProblem(css)).toMatch(/@import/);
  });

  it("refuses to end the style it's in, and to be endless", () => {
    expect(cssProblem("</style><script>alert(1)</script>")).toMatch(/isn't CSS/);
    expect(cssProblem("</STYLE >")).toMatch(/isn't CSS/);
    expect(cssProblem(" ".repeat(CSS_MAX_LENGTH + 1))).toMatch(/50,000/);
  });
});
