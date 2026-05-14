import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const distRoot = resolve(scriptDir, "../dist");

async function collectJavaScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await collectJavaScriptFiles(entryPath));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(entryPath);
    }
  }

  return files;
}

function hasFileExtension(specifier) {
  return extname(specifier) !== "";
}

function fixRelativeSpecifier(specifier) {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
    return specifier;
  }

  if (hasFileExtension(specifier)) {
    return specifier;
  }

  return `${specifier}.js`;
}

function fixImportSpecifiers(source) {
  return source
    .replace(/(\bfrom\s+["'])(\.{1,2}\/[^"']+)(["'])/g, (_match, prefix, specifier, suffix) => {
      return `${prefix}${fixRelativeSpecifier(specifier)}${suffix}`;
    })
    .replace(/(\bimport\s*[(]\s*["'])(\.{1,2}\/[^"']+)(["']\s*[)])/g, (_match, prefix, specifier, suffix) => {
      return `${prefix}${fixRelativeSpecifier(specifier)}${suffix}`;
    })
    .replace(/(\bimport\s+["'])(\.{1,2}\/[^"']+)(["'])/g, (_match, prefix, specifier, suffix) => {
      return `${prefix}${fixRelativeSpecifier(specifier)}${suffix}`;
    });
}

try {
  if (!(await stat(distRoot)).isDirectory()) {
    throw new Error(`dist directory not found: ${distRoot}`);
  }

  const files = await collectJavaScriptFiles(distRoot);
  await Promise.all(files.map(async (file) => {
    const source = await readFile(file, "utf8");
    const nextSource = fixImportSpecifiers(source);
    if (nextSource !== source) {
      await writeFile(file, nextSource, "utf8");
    }
  }));
} catch (error) {
  console.error(error);
  process.exit(1);
}
