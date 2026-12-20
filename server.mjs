// Zero-dependency local dev server. Allowlist only: the five public demo
// files. Query strings stripped; traversal/dotfiles/tests/etc. rejected.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = dirname(fileURLToPath(import.meta.url));
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".svg": "image/svg+xml" };

export function safePath(urlPath, root = ROOT) {
  let pathname;
  try {
    const raw = decodeURIComponent(String(urlPath).split(/[?#]/)[0]);
    if (raw.split("/").some((seg) => seg === ".." || seg.startsWith("."))) return null;
    pathname = decodeURIComponent(new URL(urlPath, "http://localhost").pathname);
  }
  catch { return null; }
  if (pathname === "/") pathname = "/index.html";
  const segments = pathname.split("/").filter(Boolean);
  if (segments.some((seg) => seg.startsWith("."))) return null; // .git, dotfiles, ..
  const ALLOWLIST = new Set(["index.html", "app.js", "logic.js", "styles.css", "og.svg"]);
  if (segments.length !== 1 || !ALLOWLIST.has(segments[0])) return null;
  const file = resolve(root, segments[0]);
  if (file !== root && !file.startsWith(root + sep)) return null;
  return file;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer(async (req, res) => {
    const file = safePath(req.url || "/");
    if (!file) { res.writeHead(404); res.end("not found"); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
      res.end(body);
    } catch { res.writeHead(404); res.end("not found"); }
  }).listen(process.env.PORT || 3000, () => console.log("FasalPool http://localhost:" + (process.env.PORT || 3000)));
}
