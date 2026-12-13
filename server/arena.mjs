// Are.na for the Explore section of the Inspiration page.
// Are.na is where designers keep reference boards, so its images are references
// people chose, not stock. Two ways in:
//   boards  - the images on any public board (channel), by its link or slug. Free,
//             and works without a token.
//   search  - Are.na's own search. Needs a personal access token (are.na/settings)
//             set as ARENA_TOKEN in .env, on a Premium account.
// Results are cached for an hour; the token never leaves the server.

const API = "https://api.are.na/v3/search";
const CACHE = new Map(); // "query|n" -> {at, results}
const HOUR = 60 * 60 * 1000;

const token = env => env.ARENA_TOKEN || env.ARENA_ACCESS_TOKEN || "";
const BASE = env => (env.ARENA_API_URL || API).replace(/\/search$/, "");
let SEARCH_PREMIUM = false;   // Are.na said search needs Premium; stop asking until restart
export function arenaInfo(env = process.env) { return { configured: !!token(env), search: !!token(env) && !SEARCH_PREMIUM, boards: true, provider: "are.na" }; }

const text = v => typeof v === "string" ? v : v && typeof v === "object" ? (v.plain || v.markdown || "") : "";

/* One image block, cut down to what the page needs: a title, the picture, and
   where it came from, so the reference can be credited and opened. */
function block(b) {
  const im = b && b.image;
  const src = im && ((im.large && im.large.src) || (im.medium && im.medium.src) || im.src);
  if (!src) return null;
  const user = b.user || b.owner || {};
  return {
    id: String(b.id),
    // "Image" (a picture someone saved) or "Link" (the preview of a web page)
    kind: String(b.type || b.class || ""),
    title: String(b.title || (b.source && b.source.title) || im.alt_text || "Untitled").slice(0, 120),
    desc: text(b.description).replace(/\s+/g, " ").trim().slice(0, 240),
    img: src,
    thumb: (im.medium && im.medium.src) || (im.small && im.small.src) || src,
    w: im.width || null, h: im.height || null,
    page: `https://www.are.na/block/${b.id}`,
    source: b.source && b.source.url ? String(b.source.url) : "",
    by: String(user.name || user.full_name || user.slug || ""),
  };
}

export async function searchArena(q, n = 12, env = process.env) {
  const tk = token(env);
  if (!tk) throw Object.assign(new Error("Are.na is not set up"), { status: 503, code: "no_token" });
  q = String(q || "").trim().slice(0, 80);
  n = Math.max(1, Math.min(30, Number(n) || 12));
  if (!q) return { query: q, results: [] };
  const key = `${q.toLowerCase()}|${n}`;
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < HOUR) return { query: q, results: hit.results, cached: true };
  const url = `${env.ARENA_API_URL || API}?query=${encodeURIComponent(q)}&type=Image&per=${n}`;
  const r = await fetch(url, { headers: { authorization: `Bearer ${tk}`, accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (r.status === 403) {
    const body = await r.json().catch(() => ({}));
    if (/premium/i.test(JSON.stringify(body))) { SEARCH_PREMIUM = true; throw Object.assign(new Error("Are.na search needs a Premium account"), { status: 402, code: "premium" }); }
  }
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error("Are.na refused the token"), { status: 502, code: "bad_token" });
  if (r.status === 429) throw Object.assign(new Error("Are.na rate limit"), { status: 429, code: "rate_limited" });
  if (!r.ok) throw Object.assign(new Error(`Are.na error ${r.status}`), { status: 502, code: "arena_error" });
  const j = await r.json();
  const results = (j.data || []).map(block).filter(Boolean);
  if (CACHE.size > 300) CACHE.clear();
  CACHE.set(key, { at: Date.now(), results });
  return { query: q, results };
}

/* A board's slug from whatever was pasted: a link to it, or the slug itself. */
export function boardSlug(v) {
  v = String(v || "").trim();
  const m = /are\.na\/(?:[^/?#]+\/)?([a-z0-9][a-z0-9_-]{1,120})(?:[/?#]|$)/i.exec(v);
  if (m && !/^(block|settings|search|explore|about)$/i.test(m[1])) return m[1].toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{1,120}$/i.test(v) ? v.toLowerCase() : "";
}
/* The images on one public board. A token is sent when there is one (it also
   opens the owner's private boards) but none is needed. */
export async function arenaBoard(v, n = 24, env = process.env) {
  const slug = boardSlug(v);
  if (!slug) throw Object.assign(new Error("Not an Are.na board link"), { status: 400, code: "bad_board" });
  n = Math.max(1, Math.min(60, Number(n) || 24));
  const key = `board:${slug}|${n}`;
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < HOUR) return { ...hit.body, cached: true };
  const tk = token(env), headers = { accept: "application/json", ...(tk ? { authorization: `Bearer ${tk}` } : {}) };
  const get = u => fetch(u, { headers, signal: AbortSignal.timeout(15000) });
  const [cr, ir] = await Promise.all([get(`${BASE(env)}/channels/${encodeURIComponent(slug)}`), get(`${BASE(env)}/channels/${encodeURIComponent(slug)}/contents?per=${Math.min(100, n * 2)}`)]);
  if (cr.status === 404 || ir.status === 404) throw Object.assign(new Error("No public Are.na board by that name"), { status: 404, code: "no_board" });
  if (!ir.ok) throw Object.assign(new Error(`Are.na error ${ir.status}`), { status: 502, code: "arena_error" });
  const ch = cr.ok ? await cr.json() : {};
  const j = await ir.json();
  const owner = ch.owner || ch.user || {};
  const body = {
    board: { slug, title: String(ch.title || slug), by: String(owner.name || owner.slug || ""), page: `https://www.are.na/${owner.slug ? owner.slug + "/" : ""}${slug}` },
    results: (j.data || []).map(block).filter(Boolean).slice(0, n),
  };
  if (CACHE.size > 300) CACHE.clear();
  CACHE.set(key, { at: Date.now(), body });
  return body;
}
