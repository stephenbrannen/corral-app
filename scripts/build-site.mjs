// Copies the published site into _site/. CI checks that folder and deploys that same folder, so
// what passes the checks is exactly what goes live.
//
// The site is every file git tracks, minus the tooling below. Working from git means a new asset
// type or folder (say images/*.svg) ships without anyone editing a list of file patterns.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "_site");
const tooling = [/^\.github\//, /^scripts\//, /^\.[^/]+$/, /^package(-lock)?\.json$/, /^README\.md$/];

const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
  .split("\0")
  .filter((file) => file && !tooling.some((pattern) => pattern.test(file)));

rmSync(out, { recursive: true, force: true });
for (const file of files) {
  mkdirSync(dirname(join(out, file)), { recursive: true });
  copyFileSync(join(root, file), join(out, file));
}
console.log(`Copied ${files.length} files to _site/.`);
