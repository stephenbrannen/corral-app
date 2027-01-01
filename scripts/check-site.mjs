// Checks that the linters don't cover. Fails with a list of problems, exit code 1.
//
// * Every local href, src and srcset in the pages points at a file that exists,
//   and every #fragment points at an id on that page.
// * appcast.xml is well-formed and still lists releases. Installed copies of
//   Corral read it through Sparkle, so a broken feed stops every update.
// * CNAME still names corralapp.org. GitHub Pages drops the custom domain without it.
// * style.css uses no colour outside the two palette blocks, so the site keeps
//   the palette it shares with bushelapp.org and swathapp.org.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];
const read = (file) => readFileSync(join(root, file), "utf8");

const pages = readdirSync(root).filter((file) => file.endsWith(".html"));
const idsByPage = new Map(
  pages.map((page) => [page, new Set([...read(page).matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]))]),
);

for (const page of pages) {
  const html = read(page);
  const references = [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((match) => match[1]);
  for (const srcset of html.matchAll(/\ssrcset="([^"]*)"/g)) {
    references.push(...srcset[1].split(",").map((candidate) => candidate.trim().split(/\s+/)[0]));
  }
  for (const reference of references) {
    if (/^(https?:|mailto:)/.test(reference)) continue;
    const [path, fragment] = reference.split("#");
    const target = path === "" ? page : normalize(path);
    if (!existsSync(join(root, target))) {
      problems.push(`${page}: "${reference}" points at a missing file`);
      continue;
    }
    if (fragment && target.endsWith(".html") && !idsByPage.get(target)?.has(fragment)) {
      problems.push(`${page}: "${reference}" points at a missing id`);
    }
  }
}

try {
  // Python's parser is on every GitHub runner and every Mac; Node has no XML parser built in.
  execFileSync("python3", [
    "-I",
    "-c",
    "import sys, xml.etree.ElementTree as ET\n" +
      "items = ET.parse(sys.argv[1]).getroot().findall('./channel/item')\n" +
      "sys.exit(0 if items and all(i.find('enclosure') is not None for i in items) else 'no releases with an enclosure')",
    join(root, "appcast.xml"),
  ], { stdio: ["ignore", "ignore", "pipe"] });
} catch (error) {
  problems.push(`appcast.xml: ${error.stderr?.toString().trim().split("\n").at(-1) || error.message}`);
}

if (read("CNAME").trim() !== "corralapp.org") problems.push('CNAME: must contain exactly "corralapp.org"');

const outsidePalette = read("style.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(
  /:root\s*\{[^}]*\}|@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{[^}]*\}\s*\}/g,
  "",
);
for (const colour of outsidePalette.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(|\b(?:white|black)\b/gi) ?? []) {
  problems.push(`style.css: "${colour}" is outside the palette; use a var(--…) colour`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Checked ${pages.length} pages, appcast.xml, CNAME and the palette.`);
