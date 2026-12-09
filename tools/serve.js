import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8"
};
const sources = new Set(["desk", "contract", "connection", "delivery", "preview", "rehearsal", "review"]);
function publicPath(path, built) {
  if (/^\/(index|child)\.html$/.test(path)) return true;
  const parts = path.split("/");
  if (parts.length !== 3 || !/^[a-z][a-z-]*\.(js|css)$/.test(parts[2])) return false;
  return built ? parts[1] === "assets" : sources.has(parts[1]);
}
export async function serve({ directory = "dist", port = 4173 } = {}) {
  const root = resolve(directory);
  const built = directory === "dist";
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://127.0.0.1");
      const path = url.pathname === "/" ? "/index.html" : url.pathname;
      if (!["GET", "HEAD"].includes(request.method) || !publicPath(path, built)) {
        response.writeHead(404).end();
        return;
      }
      const file = resolve(root, "." + path);
      if (!file.startsWith(root + sep)) {
        response.writeHead(404).end();
        return;
      }
      const info = await stat(file);
      if (!info.isFile()) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, {
        "Content-Type": mime[extname(file)],
        "Content-Length": info.size,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; frame-ancestors 'self'; object-src 'none'; base-uri 'none'"
      });
      if (request.method === "HEAD") response.end();
      else createReadStream(file).on("error", () => response.destroy()).pipe(response);
    } catch (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
  });
  await new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", done);
  });
  return {
    server,
    url: "http://127.0.0.1:" + server.address().port
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const directory = process.argv.includes("--source") ? "." : "dist";
  const port = Number(process.env.EMBED_PORT ?? 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("EMBED_PORT 必须为有效本机端口");
  const result = await serve({ directory, port });
  console.log(result.url);
}
