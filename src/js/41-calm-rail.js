/* ---------- shared pieces of the calmer side panels ----------
   Review's Decisions, Audit and History tabs, and every "Prompt this part" box
   (Review sections, System tokens, text styles, style groups), are built from
   these, so they look and behave the same everywhere. */

/* A row that folds open: icon, label, a short value on the right, then the body. */
function foldHTML(icon, label, right, body, open, cls) {
  return `<details class="fold ${cls || ""}" ${open ? "open" : ""}><summary><span class="ms">${icon}</span><span class="fold-l">${label}</span><span class="fold-r">${right || ""}</span><span class="ms fold-chev" aria-hidden="true">expand_more</span></summary><div class="fold-b">${body}</div></details>`;
}

/* "Prompt this part": a single input until it is used. Focusing it, or a
   conversation in progress, opens it into a small sheet with the note, the
   examples and the thread. The ids stay the ones each panel already wires.
   With no AI connected, o.offline says what still works, open or not. */
function askBox(o) {
  const ex = (o.examples || []).map(q => `<button type="button" class="askex" data-askex="${esc(q)}">${esc(q)}</button>`).join("");
  return `<div class="askbox ${o.open ? "open" : ""} ${o.disabled ? "off" : ""}" data-askbox>
    <div class="askhd"><span class="ms">forum</span><span class="title-s">Prompting ${esc(o.label)}</span><span class="spacer"></span><button type="button" class="icon-btn" data-askclose aria-label="Fold the prompt"><span class="ms">expand_more</span></button></div>
    <div class="note askhelp">${esc(o.note || "")}</div>
    ${ex ? `<div class="askexs">${ex}</div>` : ""}
    <div id="${o.out}" class="col askthread">${o.thread || ""}</div>
    <form id="${o.form}" class="askform"><input class="inl" id="${o.input}" ${o.disabled ? "disabled" : ""} placeholder="${esc(o.placeholder)}" aria-label="Prompt ${esc(o.label)}" autocomplete="off"><button class="icon-btn on" aria-label="Send" ${o.disabled ? "disabled" : ""}><span class="ms">send</span></button></form>
    ${o.offline ? `<div class="askoff"><span class="ms">cloud_off</span><span>${esc(o.offline)}</span></div>` : ""}
  </div>`;
}
function askOpen(el) { const b = el && el.closest && el.closest("[data-askbox]"); if (b) b.classList.add("open"); }
document.addEventListener("focusin", e => { if (e.target.matches && e.target.matches("[data-askbox] .askform input")) askOpen(e.target); });
document.addEventListener("submit", e => askOpen(e.target), true);
document.addEventListener("click", e => {
  const c = e.target.closest && e.target.closest("[data-askclose]");
  if (c) { const b = c.closest("[data-askbox]"); b.classList.remove("open"); const i = b.querySelector("input"); if (i) i.blur(); return; }
  const x = e.target.closest && e.target.closest("[data-askex]");
  if (x) { const b = x.closest("[data-askbox]"); const i = b.querySelector("input"); if (i && !i.disabled) { i.value = x.dataset.askex; i.focus(); } }
});

/* ---------- History: plain words, grouped by where the change happened ---------- */
function verPlain(w) {
  w = String(w || "");
  let m;
  if ((m = w.match(/^token (\S+) → (.*)$/))) { const t = T(m[1]); const n = t ? decName(t) : m[1]; const hex = /^#[0-9a-f]{3,8}$/i.test(m[2].trim()) ? m[2].trim() : null; return { text: hex ? `${n} changed` : `${n} set to ${m[2]}`, swatch: hex }; }
  if ((m = w.match(/^text style (.+?) → (.+?) (\d+)px (\d+)$/))) return { text: `${m[1]} type set to ${m[2]}, ${m[3]}px${+m[4] >= 600 ? " bold" : ""}` };
  if ((m = w.match(/^before AI generated (\w+)/))) return { text: ({ research: "AI drafted the research", inspiration: "AI suggested inspiration", system: "AI drafted the design system", site: "AI designed the page" })[m[1]] || `AI generated the ${m[1]}` };
  if ((m = w.match(/^restored “(.*)”$/))) return { text: `Restored: ${verPlain(m[1]).text}` };
  if ((m = w.match(/^(edited|removed) section · (.+)$/))) return { text: `${m[2]} ${m[1]}` };
  const fixed = { "Edit insight card": "Edited an insight card", "Delete insight card": "Deleted an insight card", "added reference": "Added a reference", "removed reference": "Removed a reference", "annotated a reference": "Annotated a reference", "removed annotation": "Removed an annotation", "borrowed an entire reference": "Borrowed a whole reference" };
  if (fixed[w]) return { text: fixed[w] };
  const v = typeof verLabel === "function" ? verLabel(w) : w;
  return { text: v.charAt(0).toUpperCase() + v.slice(1) };
}
function verStage(w) {
  w = String(w || "");
  if (/^restored “/.test(w)) return verStage(w.slice(10, -1));
  if (/^before AI generated (\w+)/.test(w)) { const s = w.match(/^before AI generated (\w+)/)[1]; return s === "site" ? "page" : s === "inspiration" ? "inspiration" : s === "system" ? "system" : s === "research" ? "research" : "page"; }
  if (/^(token|text style|reset text style|base system|design system|added motif|described motif|drew motifs|removed motif|renamed motif)/.test(w)) return "system";
  if (/reference|annotation/.test(w)) return "inspiration";
  if (/insight|research|AI added context/i.test(w)) return "research";
  if (/^(reset |.* reset$)/.test(w) && !/section/.test(w)) return "system";
  return "page";
}
const VER_STAGE = { page: ["web", "Page"], system: ["palette", "Design system"], inspiration: ["photo_library", "Inspiration"], research: ["science", "Research"] };
function verTime(t) { return new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }

/* note: what a version keeps, shown folded at the bottom. */
function verListCalm(note) {
  const H = S.history; if (!H.length) return `<div class="note">No versions yet. Every change creates one.</div>`;
  const last = H.length - 1, shown = [...H.keys()].reverse().slice(0, 20);
  const runs = [];
  shown.forEach(i => { const st = verStage(H[i].what); if (runs.length && runs[runs.length - 1].st === st) runs[runs.length - 1].ids.push(i); else runs.push({ st, ids: [i] }); });
  const today = H.every(h => new Date(h.t).toDateString() === new Date().toDateString());
  const sel = previewVer;
  const row = i => {
    const p = verPlain(H[i].what), cur = i === last, on = sel === i || (sel === null && cur);
    const acts = sel === i && !cur;
    return `${acts ? `<div class="verpick">` : ""}<div class="ver2 ${on ? "on" : ""} ${cur ? "cur" : ""}" data-ver="${i}" tabindex="0" role="button" aria-pressed="${on}"><span class="d"></span>${p.swatch ? `<i class="sw" style="background:${esc(p.swatch)}"></i>` : ""}<span class="vt">${esc(p.text)}</span>${cur ? `<span class="badge p">now</span>` : ""}<span class="body-s osv vtm">${esc(verTime(H[i].t))}</span></div>`
      + (acts ? `<div class="veracts"><button class="btn filled sm" data-restore="${i}">Restore this version</button><button class="btn text sm" data-verback>Back to now</button></div></div>` : "");
  };
  const list = runs.map(r => {
    const [icon, name] = VER_STAGE[r.st];
    const a = verTime(H[r.ids[r.ids.length - 1]].t), b = verTime(H[r.ids[0]].t);
    const open = r.ids.length <= 2 || r.ids.includes(last) || r.ids.includes(sel);
    return `<details class="verrun" ${open ? "open" : ""}><summary><span class="ms">${icon}</span><span class="vrn">${name}</span><span class="spacer"></span><span class="body-s osv">${a === b ? a : `${a}–${b}`}</span>${r.ids.length > 2 ? `<span class="badge">${r.ids.length} changes</span>` : ""}<span class="ms fold-chev" aria-hidden="true">expand_more</span></summary>${r.ids.map(row).join("")}</details>`;
  }).join("");
  return `<div><div class="title-m">${H.length} version${H.length === 1 ? "" : "s"}${today ? " today" : ""}</div><div class="body-s osv">${sel === null ? "Click one to see the page as it was. Nothing changes until you restore it." : "Previewing a past version. Nothing has changed yet."}</div></div>
    <div class="verlist">${list}</div>
    ${foldHTML("info", "What a version keeps", "", `<div class="body-s osv">${esc(note)}</div>`)}`;
}

/* ---------- Decisions: one decision at a time ---------- */
var dzSecView = "summary";
function dzClip(t, n) { t = String(t || ""); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; }
/* The decision itself, before the "<-" list of what it cites. */
function dzClaim(s) {
  const r = receiptText(s); if (!r) return "";
  const c = r.split(/\s+(?:<-|←)\s+/)[0].trim();
  return c || r;
}
function dzSrcName(id) { const x = (S.sources || []).find(s => s.id === id); return x ? x.name : ""; }
function dzQuote(c) { return String(c.quote || (c.quotes || [])[0] || "").trim(); }
function dzRefWho(t) { return t.kind === "yours" || t.why === "uploaded" ? ["person", "You added this"] : t.from ? ["explore", "Saved from Explore"] : ["photo_library", "In your inspiration"]; }
function dzEvCard(c) {
  const q = dzQuote(c), src = dzSrcName(c.src);
  return `<div class="evcard"><span class="ms">science</span><div class="evb"><div class="evt">${esc(c.text)}</div>${q ? `<div class="evq">${esc(q)}</div>` : ""}<div class="evsrc"><span class="ms">description</span>${src ? esc(src) + " · " : ""}insight ${esc(c.id)}</div></div></div>`;
}
function dzEvRef(t) {
  const [ic, who] = dzRefWho(t);
  return `<div class="evcard"><span class="ms">photo_library</span><div class="evb"><div class="evt">${esc(t.title)}</div>${t.borrow ? `<div class="evq">Borrowed: ${esc(t.borrow)}</div>` : ""}<div class="evsrc"><span class="ms">${ic}</span>${who}</div></div></div>`;
}
function dzBadges(s, u) {
  return `${s.edited ? `<span class="badge p" title="${esc(s.ask || "")}">Edited</span>` : ""}${u.cards.length || u.refs.length ? "" : `<span class="badge e">AI alone</span>`}`;
}
function dzSectionHTML(sel, secs, fails) {
  const i = secs.indexOf(sel), u = sectionUses(sel), typ = dzTypical(sel), mine = dzMinePct(sel);
  const claim = dzClaim(sel);
  const nav = `<div class="row secnavrow" style="flex-wrap:nowrap"><button class="btn text sm" id="secBack"><span class="ms">arrow_back</span>All sections</button><span class="spacer"></span><button class="icon-btn" id="secPrev" aria-label="Previous section" ${i > 0 ? "" : "disabled"}><span class="ms">chevron_left</span></button><span class="body-s osv">${i + 1} of ${secs.length}</span><button class="icon-btn" id="secNext" aria-label="Next section" ${i < secs.length - 1 ? "" : "disabled"}><span class="ms">chevron_right</span></button></div>`;
  const view = dzSecView === "trace" ? "trace" : "summary";
  const head = `<div class="row" style="flex-wrap:nowrap"><span class="pinnum">${i + 1}</span><span class="title-m" style="flex:1;min-width:0">${esc(sel.name)}</span>${dzBadges(sel, u)}<div class="seg sm" role="group" aria-label="How to show this section"><button data-secview="summary" class="${view === "summary" ? "on" : ""}" aria-pressed="${view === "summary"}">Summary</button><button data-secview="trace" class="${view === "trace" ? "on" : ""}" aria-pressed="${view === "trace"}">Trace</button></div></div>`;
  const claimHTML = claim ? `<div class="dzclaim">${esc(claim)}</div>` : `<div class="body-m bad-t">No record came back for this section.</div>`;
  const tokRows = u.tokens.map(t => `<div class="tokrow"><span class="mono">${esc(t.k)}</span><span class="body-s osv">${esc(t.v)}</span></div>`).join("");
  const typRows = typ.map(x => `<div class="pr ${x[0] === sel.mine ? "me" : ""}"><span>${esc(x[0])}${x[0] === sel.mine ? " (this page)" : ""}</span><div class="bar ${x[0] === sel.mine && x[1] > 50 ? "red" : ""}"><i style="width:${Math.min(100, x[1])}%"></i></div><span class="mono">${x[1]}%</span></div>`).join("") + `<div class="note">Estimates from the AI, not measurements.</div>`;
  const gaps = sel.gaps || [];
  const gapRows = gaps.map(g => `<div class="gap"><span class="mono">${esc(g.match(/^\[[^\]]+\]/)?.[0] || "")}</span><span>${esc(g.replace(/^\[[^\]]+\]\s*/, ""))}</span></div>`).join("");
  const typFold = typ.length ? foldHTML("bar_chart", "How common in AI output", mine == null ? "?" : `${mine}% · ${mine > 50 ? "common" : "uncommon"}`, typRows) : "";
  const gapFold = foldHTML("help", "Gaps · research missing", gaps.length ? `<span class="badge w">${gaps.length} to ask</span>` : "none", gapRows || `<div class="body-s osv">None for this section.</div>`);
  const recFold = foldHTML("receipt_long", "Full decision record", "", `<div class="body-s ${sel.receipt ? "" : "bad-t"}">${sel.receipt ? esc(receiptText(sel)) : "No record came back for this section."}</div>`);
  if (view === "trace") {
    const c = u.cards[0], t = u.refs[0];
    const step = (icon, label, main, sub) => `<div class="tstep"><span class="ms">${icon}</span><div><div class="label-m osv">${label}</div><div class="tmain">${main}</div>${sub ? `<div class="body-s osv">${sub}</div>` : ""}</div></div>`;
    let steps = "";
    if (c && dzQuote(c)) steps += step("record_voice_over", "What someone said", esc(dzQuote(c)), esc(dzSrcName(c.src)));
    if (c) steps += step("science", "Insight", esc(c.text), `insight ${esc(c.id)}${c.theme ? ` · theme “${esc(c.theme)}”` : ""}${c.conf ? ` · ${esc(c.conf)} confidence` : ""}`);
    if (t) steps += step("photo_library", "Inspiration", esc(t.title), `${t.borrow ? `Borrowed: ${esc(t.borrow)} · ` : ""}${dzRefWho(t)[1]}`);
    if (u.tokens.length) {
      const tk = u.tokens.slice(0, 3), extra = u.tokens.length - tk.length;
      steps += step("palette", "Design system", tk.map(x => `${esc(x.k)} <span class="osv">${esc(dzClip(x.v, 18))}</span>`).join(" · ") + (extra ? ` <span class="osv">+${extra} more</span>` : ""), extra ? "All of them are under Summary → Design tokens used." : "");
    }
    steps += step("web", "On the page", esc(claim || sel.name), `section ${i + 1}${mine != null ? ` · ${mine}% of AI pages make this choice` : ""}`);
    const more = [...u.cards.slice(1).map(x => `insight ${esc(x.id)} “${esc(x.text)}”${dzSrcName(x.src) ? ` (${esc(dzSrcName(x.src))})` : ""}`), ...u.refs.slice(1).map(x => `“${esc(x.title)}”`)];
    const alone = !c && !t ? `<div class="body-s osv">Nothing from your research or inspiration is cited. The AI decided this alone.</div>` : "";
    return `${nav}<div class="secpanel" data-secpanel="${esc(sel.id)}">${head}${alone}<div class="trace">${steps}</div>${more.length ? `<div class="body-s osv">Also cites: ${more.join("; ")}</div>` : ""}<div class="folds">${gapFold}${recFold}</div></div>`;
  }
  const evAll = [...u.cards.map(dzEvCard), ...u.refs.map(dzEvRef)];
  const first = evAll.slice(0, 3), rest = evAll.slice(3);
  const because = evAll.length ? `<div class="label-m osv">Because</div><div class="evs">${first.join("")}</div>` : `<div class="body-s osv">Nothing from your research or inspiration is cited. The AI decided this alone.</div>`;
  const folds = [
    rest.length ? foldHTML("format_quote", "More evidence", `${rest.length} more`, `<div class="evs">${rest.join("")}</div>`) : "",
    u.tokens.length ? foldHTML("palette", "Design tokens used", String(u.tokens.length), tokRows) : foldHTML("palette", "Design tokens used", "none", `<div class="body-s osv">No design-system values are cited.</div>`),
    typFold, gapFold, recFold,
  ].join("");
  return `${nav}<div class="secpanel" data-secpanel="${esc(sel.id)}">${head}${claimHTML}${because}<div class="folds">${folds}</div></div>`;
}

function dzOverviewHTML(d, secs, fails) {
  const cov = designCoverage(), stale = designStale(), busy = typeof gen === "function" && !!gen().busy;
  const tone = (used, total) => !total ? "" : used >= total ? "ok" : used ? "w" : "e";
  const staleNote = stale.length ? `<div class="card srcstale"><div class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:var(--sp-2)"><span class="ms warn-t">sync_problem</span><div class="body-s" style="flex:1">Your ${stale.join(stale.length > 2 ? ", " : " and ")} ${stale.length > 1 ? "have" : "has"} changed since this page was designed.</div></div><div class="row" style="justify-content:flex-end"><button class="btn tonal sm" id="dzRegen" ${busy ? "disabled" : ""}><span class="ms">refresh</span>Regenerate page</button></div></div>` : "";
  const status = s => {
    const u = sectionUses(s), g = (s.gaps || []).length, pc = dzMinePct(s);
    if (!u.cards.length && !u.refs.length) return `<span class="badge e">AI alone</span>`;
    if (!s.receipt) return `<span class="badge e">no record</span>`;
    if (g) return `<span class="badge w">${g} gap${g === 1 ? "" : "s"}</span>`;
    if ((pc || 0) > 50) return `<span class="badge w">common choice</span>`;
    return `<span class="badge ok">grounded</span>`;
  };
  const marked = secs.filter(s => !/grounded/.test(status(s))).length;
  const line = (s, i) => `<button class="secline" data-sec="${esc(s.id)}"><span class="pinnum">${i + 1}</span><span class="seclinetext"><span class="title-s">${esc(s.name)}</span><span class="body-s osv">${esc(dzClaim(s) || "No record came back for this section.")}</span></span>${s.edited ? `<span class="badge p">Edited</span>` : ""}${status(s)}<span class="ms osv">chevron_right</span></button>`;
  const R = cov.research, I = cov.inspiration, Y = cov.system, fx = Y.fixed.colors + Y.fixed.fonts;
  const list = (items, label) => items.length ? `<div class="unused"><div class="label-m osv">${items.length} not used</div>${items.map(x => `<div class="body-s osv">${esc(dzClip(label(x), 110))}</div>`).join("")}</div>` : "";
  const row = (view, icon, name, right, text, more) => foldHTML(icon, name, right, `<div class="body-s osv">${text}</div>${more || ""}<button class="btn text sm srcgo" data-goview="${view}">Open ${name}<span class="ms">arrow_forward</span></button>`, false, "pagerow");
  const common = secs.filter(s => (dzMinePct(s) || 0) > 50).length, gaps = secs.reduce((n, s) => n + (s.gaps || []).length, 0), pf = designPatterns();
  const box = `<div class="pagebox"><div class="label-m osv">This page</div>
    ${row("research", "science", "Research", R.total ? `<span class="badge ${tone(R.used.length, R.total)}">${R.used.length} of ${R.total} insights</span>` : "none yet",
      R.total ? `${R.used.length === R.total ? "Every insight card is cited by a section." : `${R.used.length} insight card${R.used.length === 1 ? " is" : "s are"} cited by a section.`}${R.avoid ? ` ${R.avoid} rejected assumption${R.avoid === 1 ? "" : "s"} kept off the page.` : ""}` : "No insight cards yet.", list(R.unused, c => c.text))}
    ${row("inspiration", "photo_library", "Inspiration", I.total ? `<span class="badge ${tone(I.used.length, I.total)}">${I.used.length} of ${I.total} borrowed</span>` : "none",
      I.total ? `${I.used.length === I.total ? "Every reference you chose to borrow from is named by a section." : `${I.used.length} of the references you chose to borrow from ${I.used.length === 1 ? "is" : "are"} named by a section.`}` : I.saved ? "References are saved, but nothing is marked to borrow, so the page takes nothing from them." : "Nothing saved, so the page borrows from nowhere.", list(I.unused, t => t.title))}
    ${row("system", "palette", "Design system", Y.template ? `<span class="badge w">starting values</span>` : Y.total ? `<span class="badge">${Y.used.length} of ${Y.total} tokens</span>` : "",
      Y.template ? "The design system has not been drafted yet, so the page is using starting values. Generate it, then regenerate this page." : `Colour, type, spacing and radius are read live from your tokens.${fx ? ` ${fx} value${fx === 1 ? "" : "s"} the AI wrote outside the system ${fx === 1 ? "was" : "were"} corrected to it.` : ""}`, list(Y.unused, t => `${t.k}: ${t.v}`))}
    ${foldHTML("flag", "Most common AI choices", `${common} of ${secs.length}`, pf.length ? `<div class="audit">${pf.map(p => `<div class="it"><span class="ms ${p.lvl === "warn" ? "warn-t" : "osv"}">${p.lvl === "warn" ? "flag" : "rule"}</span><span>${esc(p.t)}</span><button class="btn text sm" data-show="${esc(p.id)}">Show</button></div>`).join("")}</div>` : `<div class="body-s osv">No section makes the most common AI choice, and every section is backed by research or inspiration.</div>`, false, "pagerow")}
    ${foldHTML("help", "Gaps · research missing", gaps ? `<span class="badge w">${gaps}</span>` : "none", gaps ? secs.filter(s => (s.gaps || []).length).map(s => `<button class="btn text sm" data-show="${esc(s.id)}">${esc(s.name)} · ${(s.gaps || []).length}</button>`).join("") : `<div class="body-s osv">No section reports missing research.</div>`, false, "pagerow")}
    <button class="pagelink" data-gotab="audit"><span class="ms">accessibility_new</span><span class="fold-l">Accessibility</span><span class="fold-r">${fails == null ? "checking…" : fails ? `<span class="badge e">${fails} to fix</span>` : `<span class="badge ok">all good</span>`}</span><span class="ms fold-chev">chevron_right</span></button>
  </div>`;
  return `${staleNote}<div><div class="title-m">${secs.length} section${secs.length === 1 ? "" : "s"} to review</div><div class="body-s osv">Each one says what was decided and what it rests on.${marked ? " Start with the ones marked." : ""}</div></div>
    ${secs.length ? `<div class="seclist">${secs.map(line).join("")}</div>` : `<div class="note body-s">This page came back without section records.</div>`}
    ${box}
    ${d.reasoning ? `<div class="folds">${foldHTML("lightbulb", "Why the page looks like this", "", `<div class="body-s osv">${esc(dzNameCards(d.reasoning))}</div>`)}</div>` : ""}`;
}

/* Every "Prompt this part" stays put at the bottom of its side panel, as on Review:
   the panel's content scrolls, the prompt box does not. Called right after a panel
   is drawn (before anything is focused), it moves the content into a scrolling
   body and leaves the prompt box as the footer. Tabs stay above. The scroll
   position is kept while the same thing stays selected. */
function pinAsk(r) {
  if (!r) return;
  r.classList.remove("haspin");
  const a = r.querySelector(".askslot"); if (!a) return;
  const key = (r.querySelector(".rhead .title-m, .tabs + * .title-s") || {}).textContent || "";
  const sc = document.createElement("div"); sc.className = "pinscroll";
  [...r.childNodes].forEach(n => { if (!(n.nodeType === 1 && n.classList.contains("tabs"))) sc.appendChild(n); });
  r.appendChild(sc); a.classList.add("pinned"); r.appendChild(a); r.classList.add("haspin");
  if (r._pinKey === key && r._pinTop) sc.scrollTop = r._pinTop; else r._pinTop = 0;
  r._pinKey = key;
  sc.addEventListener("scroll", () => { r._pinTop = sc.scrollTop; }, { passive: true });
}
