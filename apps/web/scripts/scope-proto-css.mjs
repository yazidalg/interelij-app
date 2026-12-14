// Regenerates src/styles/proto.css from the team prototype (dashboard/styles.css), every rule scoped under .ij-proto.
// Usage (repo root): node apps/web/scripts/scope-proto-css.mjs <dir of postcss> dashboard/styles.css apps/web/src/styles/proto.css
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const [, , pcDir, input, output] = process.argv;
const postcss = createRequire(pcDir + "/")("postcss");
const SCOPE = ".ij-dash .ij-proto";
let css = readFileSync(input, "utf8");
// Variable renames that would clash with shadcn tokens inside .ij-dash
css = css.replace(/var\(--muted\)/g, "var(--ink-soft)").replace(/--muted:/g, "--ink-soft:");
css = css.replace(/--font-text:[^;]+;/, "--font-text: var(--font-urbanist), system-ui, sans-serif;");
css = css.replace(/--font-mono:[^;]+;/, "--font-mono: var(--font-dm-mono), ui-monospace, Menlo, Consolas, monospace;");
const root = postcss.parse(css);
const frames = new Set();
root.walkAtRules("keyframes", (a) => { frames.add(a.params); a.params = "ij-" + a.params; });
root.walkDecls(/^animation(-name)?$/, (d) => {
  d.value = d.value.split(",").map((part) => part.replace(/(^|\s)([\w-]+)(?=\s|$)/g, (m, sp, name) => (frames.has(name) ? sp + "ij-" + name : m))).join(",");
});
const map = (sel, base) => {
  sel = sel.trim();
  if (sel === ":root" || sel === "html" || sel === "body") return SCOPE;
  let m;
  if ((m = sel.match(/^html(\[[^\]]+\])(.*)$/))) return `${SCOPE}${m[1]}${m[2]}`;
  if ((m = sel.match(/^body((?:\.[\w-]+)+)(.*)$/))) return `${SCOPE}${m[1]}${m[2]}`;
  if ((m = sel.match(/^html (.*)$/))) return `${SCOPE} ${m[1]}`;
  if ((m = sel.match(/^body (.*)$/))) return `${SCOPE} ${m[1]}`;
  // Bare element resets (a, button, svg, h1...) get zero specificity, so component classes (shadcn, Tailwind) still win.
  if (base && /^[a-z][a-z0-9]*(::?[\w-]+(\([^)]*\))?)*$/.test(sel)) return `:where(${SCOPE}) ${sel}`;
  return `${SCOPE} ${sel}`;
};
// Base resets live at the top of the prototype stylesheet, before its "Shell" section. They go into Tailwind's
// base layer: unlayered CSS beats every layer, so outside a layer they would override the utility classes that
// shadcn components use (text colours, sizes).
const baseLayer = postcss.atRule({ name: "layer", params: "base" });
root.walkRules((r) => {
  if (r.parent && r.parent.type === "atrule" && /keyframes$/.test(r.parent.name)) return;
  const base = r.source.start.line < 61 && r.parent === root;
  r.selectors = r.selectors.map((sel) => map(sel, base));
  if (base) baseLayer.append(r.remove());
});
root.prepend(baseLayer);
writeFileSync(output, "/* GENERATED from dashboard/styles.css (the team prototype) by scoping every rule under .ij-proto.\n   Do not edit by hand; app-specific additions live in proto-app.css. */\n" + root.toString());
console.log("rules scoped; keyframes renamed:", [...frames].join(", "));
