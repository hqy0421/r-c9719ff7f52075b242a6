import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const options = {
  entryPoints: { main: "desk/main.js", child: "desk/child-page.js", desk: "desk/desk.css" },
  outdir: "dist/assets",
  bundle: true,
  platform: "browser",
  target: "chrome120",
  format: "esm",
  minify: true,
  metafile: true,
  logLevel: "info"
};
const result = await build(options);
await mkdir("dist", { recursive: true });
for (const [name, script] of [["index.html", "main"], ["child.html", "child"]]) {
  const template = await readFile(name, "utf8");
  const doc = template.replace("./desk/desk.css", "./assets/desk.css")
    .replace(/\.\/desk\/(main|child-page)\.js/, "./assets/" + script + ".js");
  await writeFile(join("dist", name), doc);
}
await writeFile("dist/build-info.json", JSON.stringify(result.metafile, null, 2));
