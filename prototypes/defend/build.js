import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const HERE = new URL(".", import.meta.url);
const OUT_DIR = new URL("../../dist/prototypes/", HERE);

const bundle = await build({
  entryPoints: [new URL("main.js", HERE).pathname],
  bundle: true,
  write: false,
  minify: true,
  format: "esm",
  target: "es2023",
  loader: { ".png": "dataurl" },
});
const page = await readFile(new URL("page.html", HERE), "utf8");
const script = bundle.outputFiles[0].text.replaceAll("</script", "<\\/script");
const html = page.replace("<script>", '<script type="module">').replace("/*SCRIPT*/", () => script);
await mkdir(OUT_DIR, { recursive: true });
await writeFile(new URL("skillcheck-defend.html", OUT_DIR), html);
console.log(`Wrote dist/prototypes/skillcheck-defend.html, ${Math.round(html.length / 1024)} KB`);
