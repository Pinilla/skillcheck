import { build, type Metafile } from "esbuild";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const SOURCE_DIR = "src/client";
const OUT_DIR = "dist/client";
const SCRIPT_REFERENCE = "./main.js";
const STYLES_REFERENCE = '<link rel="stylesheet" href="./styles.css" />';

await emptyOutputDir();
const bundleName = await bundleClient();
await writeIndexPage(bundleName);
console.log(`Built ${OUT_DIR}/${bundleName}`);

async function emptyOutputDir() {
  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });
}

async function bundleClient(): Promise<string> {
  const result = await build({
    entryPoints: [join(SOURCE_DIR, "main.ts")],
    bundle: true,
    format: "esm",
    target: "es2022",
    minify: true,
    sourcemap: true,
    outdir: OUT_DIR,
    entryNames: "[name]-[hash]",
    metafile: true,
    logLevel: "warning",
  });
  return entryBundleName(result.metafile);
}

function entryBundleName(metafile: Metafile): string {
  const entry = Object.entries(metafile.outputs).find(([, output]) => output.entryPoint);
  if (entry === undefined) {
    throw new Error("esbuild produced no entry bundle");
  }
  return basename(entry[0]);
}

async function writeIndexPage(bundleName: string) {
  const page = await readFile(join(SOURCE_DIR, "index.html"), "utf8");
  const styles = await readFile(join(SOURCE_DIR, "styles.css"), "utf8");
  const styledPage = withReplacement(page, STYLES_REFERENCE, `<style>\n${styles}</style>`);
  const finishedPage = withReplacement(styledPage, SCRIPT_REFERENCE, `./${bundleName}`);
  await writeFile(join(OUT_DIR, "index.html"), finishedPage);
}

function withReplacement(page: string, reference: string, replacement: string): string {
  if (!page.includes(reference)) {
    throw new Error(`index.html must contain ${reference}`);
  }
  return page.replace(reference, () => replacement);
}
