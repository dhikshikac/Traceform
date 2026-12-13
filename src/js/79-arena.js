/* Are.na in Explore.
   Are.na is where designers keep reference boards, so what it returns was chosen
   by people with an eye, not shot for a stock library. The designer pastes the
   link of any public board (theirs or anyone's) and its images join Explore; that
   is free. When the server's Are.na account can search (a token on Premium),
   Explore also searches by itself with a few phrases drawn from this project's
   research (its materials, objects, signage, places), and typed words search too. A result saves as a reference like any other: borrow it whole or
   select a part, and the picture goes to the AI with the rest of the inspiration.
   Pictures are fetched through the server (/api/image-bytes) so they can be
   cropped and sent; every one keeps a link back to its Are.na block. */
/* These are read the first time Explore draws, which can happen at startup before
   this file's top level has run: so "== null", and the queue is made on first use. */
var ARENA = null;         // what the server offers: {search, boards}; null until asked
var arenaBusy = null;     // the project id a search is running for
async function arenaReady() {
  if (ARENA == null) { try { ARENA = await (await fetch("/api/arena/health")).json(); } catch { ARENA = { search: false, boards: false }; } }
  return ARENA;
}
/* A pasted board link or slug ("are.na/someone/shop-signs", "shop-signs") rather
   than words to search for. */
const arenaIsBoard = v => /are\.na\//i.test(v) || /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/i.test(String(v).trim());
const arenaProxy = u => `/api/image-bytes?url=${encodeURIComponent(u)}`;
/* Are.na titles are often just the uploaded file's name. */
function arenaTitle(r, q) {
  const t = String(r.title || "").trim();
  if (!t || /\.(jpe?g|png|gif|webp|avif|heic)$/i.test(t) || /^[0-9a-f_-]{12,}$/i.test(t) || /^(img|dsc|screen ?shot)[\s_-]?\d/i.test(t)) return r.desc ? r.desc.slice(0, 60) : `Are.na: ${q}`;
  return t;
}
function arenaItem(r, q, board) {
  return {
    id: "arena-" + r.id, name: arenaTitle(r, board ? board.title : q), desc: r.desc || "",
    img: arenaProxy(r.img), thumb: r.thumb || r.img,
    arena: { page: r.page, source: r.source || "", by: r.by || "", kind: r.kind || "", ...(q ? { q } : {}), ...(board ? { board: board.title, boardPage: board.page } : {}) },
  };
}
function arenaEntries(st) { return ((st || S).arena && (st || S).arena.items) || []; }

/* What to search for: the physical world of this project, which is where Are.na
   is strong, not "website" or "UI", where it would return other people's apps. */
async function arenaQueries() {
  const fallback = () => { const c = projectContext(); return [c.what, vocab(S.type).items].map(x => String(x || "").split(/[,.;]/)[0].split(/\s+/).slice(0, 3).join(" ")).filter(Boolean); };
  if (!sample) return fallback();
  try {
    const out = await aiRetry(() => sample.json(`${projectHeader()}\n\nRESEARCH:\n${insightDump()}\n\nWrite 4 Are.na search queries that would find visual references a designer would collect for this project. Are.na is a library of images designers save: search the physical world of this project and the people in it (its materials, objects, signage, printed matter, places, crafts, rituals), each query 1 to 3 plain words. Not "website", "UI", "app", "logo" or "landing page", and no brand or person names.\nJSON (no extra keys, no markdown fences): {"queries":[string]}`, { modelTier: "quick", background: true }), 2);
    const qs = (out && Array.isArray(out.queries) ? out.queries : []).map(q => String(q).trim().slice(0, 40)).filter(Boolean).slice(0, 4);
    return qs.length ? qs : fallback();
  } catch { return fallback(); }
}
async function arenaGet(url) {
  const r = await fetch(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "Are.na failed"), { code: j.code });
  return j;
}
async function arenaSearch(q, n) { return ((await arenaGet(`/api/arena?q=${encodeURIComponent(q)}&n=${n || 8}`)).results || []).map(x => arenaItem(x, q)); }
async function arenaBoard(v, n) {
  const j = await arenaGet(`/api/arena/board?board=${encodeURIComponent(v)}&n=${n || 24}`);
  return { board: j.board, items: (j.results || []).map(x => arenaItem(x, "", j.board)) };
}
const arenaWhy = e => e.code === "premium" ? "Searching Are.na needs a Premium account. Paste the link of a board instead: any public board works."
  : e.code === "no_board" || e.code === "bad_board" ? "No public Are.na board at that link."
  : e.code === "bad_token" ? "Are.na refused the token in .env." : e.code === "rate_limited" ? "Are.na is busy; try again in a minute." : "Are.na could not be reached.";
/* Fills Explore from Are.na: the project's own queries the first time, or one
   query the designer typed. New results go first; nothing saved is touched. */
/* One at a time, in order: a board pasted while the first search is still running
   waits for it instead of being dropped. */
var arenaQueue = Promise.resolve();
function arenaFill(q) { arenaQueue = (arenaQueue || Promise.resolve()).then(() => arenaFillNow(q)).catch(() => {}); return arenaQueue; }
async function arenaFillNow(q) {
  const pid = S.pid; if (!q && S.arena && S.arena.status !== "busy") return; arenaBusy = pid;
  const prev = { queries: [], boards: [], items: [], ...(S.arena || {}) };
  S.arena = { ...prev, status: "busy" }; if (S.view === "inspiration") renderInspiration();
  let err = "", qs = [], boards = [];
  const got = [];
  try {
    if (q && arenaIsBoard(q)) {
      try { const b = await arenaBoard(q); boards = [b.board]; got.push(...b.items); } catch (e) { err = arenaWhy(e); }
    } else {
      qs = q ? [q] : await arenaQueries();
      for (const one of qs) { try { got.push(...await arenaSearch(one, q ? 12 : 8)); } catch (e) { err = arenaWhy(e); if (e.code === "premium") { if (ARENA) ARENA.search = false; break; } } }
    }
    if (!stillOnProject(pid)) return;
    const seen = new Set(), items = [...got, ...prev.items].filter(x => !seen.has(x.id) && seen.add(x.id)).slice(0, 80);
    const bseen = new Set();
    S.arena = {
      queries: [...new Set([...(got.length ? qs : []), ...prev.queries])].slice(0, 12),
      boards: [...boards, ...prev.boards].filter(b => !bseen.has(b.slug) && bseen.add(b.slug)).slice(0, 12),
      items, status: got.length ? "ok" : (err ? "error" : "empty"), error: got.length ? "" : err, at: Date.now(),
    };
    save();
  } finally { if (arenaBusy === pid) arenaBusy = null; }
  if (S.view === "inspiration") renderInspiration();
}
/* The Are.na block of Explore: a search box, the queries used, and its state. */
function arenaHead() {
  const a = S.arena || {};
  const qs = [...(a.boards || []).map(b => `<a class="chip" href="${esc(b.page)}" target="_blank" rel="noopener noreferrer"><span class="ms">dashboard</span>${esc(b.title)}${b.by ? ` \u00b7 ${esc(b.by)}` : ""}</a>`),
    ...(a.queries || []).map(q => `<button class="chip" data-arenaq="${esc(q)}">${esc(q)}</button>`)].join("");
  const off = ARENA && ARENA.boards === false;
  const state = off
    ? `<div class="body-s osv arena-off">Are.na could not be reached from the server.</div>`
    : a.status === "busy" ? `<div class="body-s osv row"><span class="spin" aria-hidden="true"></span>Searching Are.na…</div>`
    : a.status === "error" ? `<div class="body-s osv">${esc(a.error || "Are.na could not be reached.")}</div>`
    : a.status === "empty" ? `<div class="body-s osv">Nothing on Are.na for that. Try plainer words, such as a material or an object.</div>` : "";
  return `<div class="pane-hd arena-hd"><div><span class="title-m">From Are.na <span class="badge p">${arenaEntries().length}</span></span><div class="body-s osv">Images designers keep on their reference boards. ${ARENA && ARENA.search ? "Searched from your research, or paste" : "Paste"} the link of any public board to bring in its images. Each links back to where it was saved.</div></div><span class="spacer"></span>
    ${off ? "" : `<form class="row arena-form" id="arenaForm"><input class="inl" id="arenaQ" placeholder="${ARENA && ARENA.search ? "Search, or paste a board link" : "Paste an Are.na board link"}" aria-label="Are.na board link${ARENA && ARENA.search ? " or search" : ""}"><button class="btn tonal sm" type="submit"><span class="ms">${ARENA && ARENA.search ? "search" : "add_link"}</span>${ARENA && ARENA.search ? "Search" : "Add board"}</button></form>`}</div>
    ${qs ? `<div class="row arena-qs"><span class="body-s osv">From:</span>${qs}</div>` : ""}${state}`;
}
function wireArena(root) {
  const f = $("#arenaForm", root); if (f) f.onsubmit = e => { e.preventDefault(); const q = $("#arenaQ", root).value.trim(); if (q) arenaFill(q); };
  $$("[data-arenaq]", root).forEach(b => b.onclick = () => arenaFill(b.dataset.arenaq));
  // The first visit searches by itself, once the server says Are.na is set up.
  // The first visit searches by itself when the server can search; either way the
  // box is redrawn once the server has said what it offers.
  if (!S.arena && arenaBusy !== S.pid) { const known = ARENA != null; arenaReady().then(a => {
    if (S.view !== "inspiration" || S.arena || arenaBusy === S.pid) return;
    if (a.search) { arenaBusy = S.pid; arenaFill(); } else if (!known) renderInspiration();
  }); }
}
/* Saved-from-Explore lookups (borrow, select a part) see Are.na results too. */
{ const _ex = exploreList; exploreList = function () { return [..._ex(), ...arenaEntries()]; }; }
