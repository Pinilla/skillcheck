import { build, type Metafile } from "esbuild";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const SOURCE_DIR = "src/client";
const OUT_DIR = "dist/client";
const ENTRY_SCRIPT = "main.js";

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
    assetNames: "[name]-[hash]",
    loader: { ".png": "file" },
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
  const scriptReference = `./${ENTRY_SCRIPT}`;
  if (!page.includes(scriptReference)) {
    throw new Error(`index.html must load ${scriptReference}`);
  }
  await writeFile(join(OUT_DIR, "index.html"), page.replace(scriptReference, `./${bundleName}`));
}
