// Traceform dev server + AI proxy. Node 18+, no dependencies.
//
//   GET  /              index.html
//   GET  /app.js        src/js/*.js concatenated in filename order (rebuilt on every request)
//   GET  /src/... /img/...  static files
//   GET  /vendor/axe.min.js  the accessibility checker, from node_modules
//   GET  /api/ai/health which provider is configured (never returns the key)
//   POST /api/ai        {tier, messages, tools, json} -> {text, tool_calls, stop}
//   GET  /api/images?q= stock photo search (Openverse by default, no key needed)
//   POST /api/extract   PDF bytes -> {text, pages} for research uploads
//   POST /api/check-urls {urls:[...]} -> which referenced sites actually resolve
//   GET  /api/shot?url=  cached screenshot of a real site (Microlink; no key needed)
//
// The API key stays on the server. The browser never sees it.

import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildAppJs } from "../scripts/build.mjs";
import { getProvider } from "./providers/index.mjs";
import { searchPhotos, photoInfo } from "./photos.mjs";
import { extractPdf } from "./extract.mjs";
import { checkUrls, isPublicHost } from "./checkurl.mjs";
import { getShot } from "./shots.mjs";
import { searchArena, arenaBoard, arenaInfo } from "./arena.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Minimal .env loader (KEY=value lines). Real environment variables win.
const envFile = path.join(ROOT, ".env");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith("#") && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const PORT = Number(process.env.PORT || 5173);
let FONT_OK = null; // family -> whether Google Fonts has it
const provider = getProvider(process.env);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".ico": "image/x-icon", ".webp": "image/webp" };

// Simple per-IP rate limit so a shared deployment can't run up the bill.
const RATE = Number(process.env.AI_RATE_LIMIT_PER_MIN || 20);
const hits = new Map();
const photoCache = new Map();
const SHOT_CACHE = path.join(ROOT, ".cache", "shots");
const PHOTO_TTL = 6 * 60 * 60 * 1000;
function limited(ip, max = RATE, bucket = "") {
  const key = ip + bucket, now = Date.now(), list = (hits.get(key) || []).filter(t => now - t < 60_000);
  list.push(now); hits.set(key, list);
  return list.length > max;
}

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req, max = 15 * 1024 * 1024) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > max) throw Object.assign(new Error("Request too large"), { status: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function serveStatic(res, urlPath) {
  const rel = decodeURIComponent(urlPath === "/" ? "/index.html" : urlPath);
  // public/ is served at the root (public/img/x.jpg -> /img/x.jpg); everything else from the repo root.
  const candidates = [path.join(ROOT, "public", rel), path.join(ROOT, rel)];
  for (const file of candidates) {
    if (!file.startsWith(ROOT) || file.includes(`${path.sep}server${path.sep}`) || file.includes(`${path.sep}.cache${path.sep}`) || file.endsWith(".env")) continue;
    try { if ((await stat(file)).isFile()) return send(res, 200, await readFile(file), TYPES[path.extname(file)] || "application/octet-stream"); } catch {}
  }
  send(res, 404, "Not found", "text/plain");
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/app.js") return send(res, 200, await buildAppJs(), TYPES[".js"]);
    // axe-core, for the Review page's accessibility audit (runs in the browser).
    if (url.pathname === "/vendor/axe.min.js") return send(res, 200, await readFile(path.join(ROOT, "node_modules", "axe-core", "axe.min.js")), TYPES[".js"]);
    if (url.pathname === "/api/ai/health") return send(res, 200, provider.info());
    if (url.pathname === "/api/images") {
      const q = url.searchParams.get("q") || "";
      const n = Math.max(1, Math.min(10, Number(url.searchParams.get("n") || 3)));
      const key = n + "|" + q.toLowerCase().trim();
      const hit = photoCache.get(key);
      if (hit && Date.now() - hit.at < PHOTO_TTL) return send(res, 200, hit.body);
      if (limited(req.socket.remoteAddress)) return send(res, 429, { code: "rate_limited", error: "Too many requests; try again in a minute." });
      const body = await searchPhotos(q, n);
      photoCache.set(key, { at: Date.now(), body });
      if (photoCache.size > 300) photoCache.delete(photoCache.keys().next().value);
      return send(res, 200, body);
    }
    if (url.pathname === "/api/images/health") return send(res, 200, photoInfo());
    /* Are.na for Explore: public boards by link (free), and search (needs ARENA_TOKEN on Premium). */
    if (url.pathname === "/api/arena/health") return send(res, 200, arenaInfo());
    if (url.pathname === "/api/arena/board") {
      if (limited(req.socket.remoteAddress, 60, "|arena")) return send(res, 429, { code: "rate_limited", error: "Too many requests; try again in a minute." });
      try { return send(res, 200, await arenaBoard(url.searchParams.get("board"), url.searchParams.get("n"))); }
      catch (e) { return send(res, e.status || 502, { code: e.code || "arena_error", error: e.message }); }
    }
    if (url.pathname === "/api/arena") {
      if (limited(req.socket.remoteAddress, 60, "|arena")) return send(res, 429, { code: "rate_limited", error: "Too many requests; try again in a minute." });
      try { return send(res, 200, await searchArena(url.searchParams.get("q"), url.searchParams.get("n"))); }
      catch (e) { return send(res, e.status || 502, { code: e.code || "arena_error", error: e.message }); }
    }
    /* Whether Google Fonts has a family by this exact name, so the design system
       can name any font without a typo leaving a page in a fallback face. */
    if (url.pathname === "/api/font") {
      const fam = String(url.searchParams.get("family") || "").trim();
      if (!/^[A-Za-z0-9 ]{2,60}$/.test(fam)) return send(res, 200, { ok: false });
      FONT_OK = FONT_OK || new Map();
      // Which weights it has: a bold and a regular when it has them, so headings
      // are not faked bold by the browser. Google refuses a weight a family lacks.
      if (!FONT_OK.has(fam)) {
        try {
          let hit = null;
          for (const axes of ["wght@400;700", "wght@400;600", "wght@400;800", "wght@700", ""]) {
            const r = await fetch(`https://fonts.googleapis.com/css2?family=${fam.replace(/ /g, "+")}${axes ? ":" + axes : ""}`, { signal: AbortSignal.timeout(8000) });
            if (r.ok) { hit = axes; break; }
            if (r.status !== 400) throw new Error("google " + r.status);
          }
          FONT_OK.set(fam, hit);
        } catch { return send(res, 200, { ok: null }); }  // unknown: could not ask
      }
      const axes = FONT_OK.get(fam);
      return send(res, 200, { ok: axes !== null, axes: axes || "" });
    }
    /* Image bytes for the Figma export. Stock photos live on other hosts that send
       no CORS headers, so the page cannot read them itself. Only public http(s)
       hosts, only images, at most 10 MB, and every redirect hop is checked again. */
    if (url.pathname === "/api/image-bytes") {
      if (limited(req.socket.remoteAddress, 300, "|img")) return send(res, 429, { code: "rate_limited", error: "Too many requests; try again in a minute." });
      try {
        let target = new URL(url.searchParams.get("url") || "");
        let r;
        for (let hop = 0; hop < 4; hop++) {
          if (!/^https?:$/.test(target.protocol) || !(await isPublicHost(target.hostname))) return send(res, 400, { code: "blocked", error: "Not a public image URL." });
          r = await fetch(target, { redirect: "manual", signal: AbortSignal.timeout(15000), headers: { "user-agent": "traceform/0.1 (figma export)" } });
          if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { target = new URL(r.headers.get("location"), target); continue; }
          break;
        }
        const type = (r && r.headers.get("content-type")) || "";
        if (!r || !r.ok || !type.startsWith("image/")) return send(res, 502, { code: "no_image", error: "That URL did not return an image." });
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 10 * 1024 * 1024) return send(res, 413, { code: "too_big", error: "Image is larger than 10 MB." });
        res.writeHead(200, { "content-type": type, "cache-control": "public, max-age=86400" });
        return res.end(buf);
      } catch (e) {
        return send(res, 502, { code: "no_image", error: "Could not fetch that image." });
      }
    }
    if (url.pathname === "/api/shot") {
      try {
        const rec = await getShot(url.searchParams.get("url") || "", url.searchParams.get("w"), SHOT_CACHE);
        res.writeHead(200, { "content-type": rec.type, "cache-control": "public, max-age=604800" });
        return res.end(rec.buf);
      } catch (e) {
        console.error("shot failed:", e && e.message);
        // A failure must be visible to the page so it can fall back to its mock.
        return send(res, e.status || 502, { code: e.code || "no_shot", error: e.code === "blocked" ? "That site blocks automated screenshots." : "No screenshot available." });
      }
    }
    if (url.pathname === "/api/check-urls" && req.method === "POST") {
      if (limited(req.socket.remoteAddress)) return send(res, 429, { code: "rate_limited", error: "Too many requests; try again in a minute." });
      const body = await readBody(req);
      return send(res, 200, { results: await checkUrls(body && body.urls) });
    }
    if (url.pathname === "/api/extract" && req.method === "POST") {
      const chunks = [];
      let size = 0;
      for await (const c of req) {
        size += c.length;
        if (size > 25 * 1024 * 1024) return send(res, 413, { code: "too_large", error: "PDF is larger than 25 MB." });
        chunks.push(c);
      }
      try {
        const out = await extractPdf(Buffer.concat(chunks));
        return send(res, 200, out);
      } catch (e) {
        return send(res, 422, { code: "unreadable_pdf", error: "That PDF could not be read." });
      }
    }
    if (url.pathname === "/api/ai" && req.method === "POST") {
      if (!provider.configured) return send(res, 503, { code: "not_configured", error: "No AI provider configured. Copy .env.example to .env and add a key." });
      const body = await readBody(req);
      /* Requests the app makes on its own (the art direction behind a page, and
         the other pages of the site) have their own allowance, so they never use up
         the one for what the designer asks for. */
      if (limited(req.socket.remoteAddress, RATE, body && body.background ? "|bg" : "")) return send(res, 429, { code: "rate_limited", error: "Too many requests; try again in a minute." });
      delete body.background;
      const out = await provider.complete(body);
      return send(res, 200, out);
    }
    return serveStatic(res, url.pathname);
  } catch (e) {
    console.error(e);
    send(res, e.status || 502, { code: e.code || "provider_error", error: e.publicMessage || "The AI provider returned an error." });
  }
}).listen(PORT, () => {
  const i = provider.info();
  console.log(`Traceform running at http://localhost:${PORT}`);
  console.log(i.configured ? `AI: ${i.provider} · ${i.model}` : "AI: offline (no provider configured; see README › Connecting an AI)");
  const ph = photoInfo();
  console.log(`Photos: ${ph.provider}${ph.configured ? "" : " (not configured — falling back to placeholders)"}`);
});
