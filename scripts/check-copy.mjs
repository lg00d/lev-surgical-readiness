import { readFile, readdir } from "node:fs/promises";
import { extname, join } from "node:path";

const roots = ["app", "lib"];
const files = ["README.md"];
const extensions = new Set([".ts", ".tsx"]);

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await collect(path);
    else if (extensions.has(extname(entry.name))) files.push(path);
  }
}

for (const root of roots) await collect(root);

const failures = [];
for (const file of files) {
  const lines = (await readFile(file, "utf8")).split("\n");
  lines.forEach((line, index) => {
    if (line.includes("\u2014")) failures.push(`${file}:${index + 1}`);
  });
}

if (failures.length) {
  console.error(`Em dash found in authored copy:\n${failures.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("Copy check passed");
}
