/* ============================ EXPORT MENU ============================
   Every item in the app bar's export menu produces a real file.

   Text exports (tokens, interview guide, receipts, credits) open a preview with
   Download and Copy. The two Figma exports write a .json file that the Traceform
   Figma plugin (figma-plugin/ in this repo) turns into:
     - Figma variables, one per design token, with the why/not as descriptions;
     - frames of the finished website, every page at desktop and phone width,
       built as real layers: frames with fills, borders, radii and shadows, live
       text in the site's fonts, and the photographs themselves.
   Figma has no public API that creates layers from outside the editor, so a plugin
   that runs inside Figma is the only way to put editable frames there. */

function downloadFile(name, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime || "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function exportSlug() { return String(S.project || "project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project"; }
function exportPreview(title, file, text, mime) {
  dialog(`<span class="headline-s">${esc(title)}</span><div class="body-s osv">${esc(file)}</div><div class="field"><textarea rows="14" readonly aria-label="${esc(title)} preview" style="font-family:var(--mono);font-size:12px">${esc(text)}</textarea></div>`,
    [["Close", "text", () => { }],
     ["Copy", "outlined", async () => { try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { toast("Select the text and copy it"); } }],
     ["Download", "filled", () => { downloadFile(file, text, mime); toast(`Downloaded ${file}`); }]]);
}

/* ---------- text exports ---------- */
function tokenDoc(t) { return [t.why && `Why: ${t.why}`, t.not && `Not: ${t.not}`].filter(Boolean).join(" · "); }
function exportTokensJSON() {
  const d = designTokens();
  const out = {
    $description: `Design tokens for ${S.project}, exported from Traceform. "resolved" holds the values the designed website uses.`,
    resolved: {
      color: { ground: d.ground, ink: d.ink, accent: d.accent, signal: d.signal, onAccent: d.onAccent },
      font: { display: d.fontDisplay, body: d.fontBody },
      fontSize: d.t, space: d.s, radius: { s: d.r[0], m: d.r[1], l: d.r[2] },
    },
    tokens: Object.fromEntries((S.tokens || defaultTokens()).map(t => [t.k, { value: t.v, type: t.type || null, why: t.why || "", not: t.not || "" }])),
  };
  return JSON.stringify(out, null, 2);
}
function exportTokensCSS() {
  const d = designTokens();
  const lines = [
    `/* ${S.project} - design tokens exported from Traceform. */`,
    ":root {",
    `  --color-ground: ${d.ground};`, `  --color-ink: ${d.ink};`, `  --color-accent: ${d.accent};`, `  --color-signal: ${d.signal};`, `  --color-on-accent: ${d.onAccent};`,
    `  --font-display: '${d.fontDisplay}', Georgia, serif;`, `  --font-body: '${d.fontBody}', system-ui, sans-serif;`,
    ...Object.entries(d.t).map(([k, v]) => `  --text-${k}: ${v}px;`),
    ...d.s.map((v, i) => `  --space-${i + 1}: ${v}px;`),
    `  --radius-s: ${d.r[0]}px;`, `  --radius-m: ${d.r[1]}px;`, `  --radius-l: ${d.r[2]}px;`,
    "}", "", "/* Every token, with the reason it was chosen. */",
    ...(S.tokens || defaultTokens()).map(t => `/* ${t.k}: ${String(t.v).replace(/\*\//g, "* /")}${tokenDoc(t) ? ` - ${tokenDoc(t).replace(/\*\//g, "* /")}` : ""} */`),
  ];
  return lines.join("\n");
}
function exportGaps() {
  const dz = S.design && S.design.html ? S.design : null;
  const secs = dz ? dzAllSections() : Object.entries(EL).map(([, e]) => e);
  const gaps = secs.flatMap(s => (s.gaps || []).map(g => `- ${g}  (${s.name})`));
  const rejected = (S.assume || []).filter(a => a.rej).map(a => `- ${a.label}`);
  const divergent = (S.themes || []).filter(t => t.mode === "divergent").map(t => `- ${t.name}: ${(t.cards || []).map(c => c.text).join("; ")}`);
  const unsourced = dzCards().filter(c => c.conf === "low").map(c => `- ${c.text}  (${c.theme})`);
  return [`# Follow-up interview guide · ${S.project}`, "",
    "## Open gaps in the design", gaps.join("\n") || "- None recorded.", "",
    "## Low-confidence insights to confirm", unsourced.join("\n") || "- None.", "",
    "## Rejected AI assumptions to check with users", rejected.join("\n") || "- None rejected yet.",
    ...(divergent.length ? ["", "## Divergent themes to resolve", divergent.join("\n")] : [])].join("\n");
}
/* Sections from every designed page, not just the one on screen. */
function dzAllSections() {
  const pages = dzPages().filter(p => p.ready || p.key === (S.design && S.design.page));
  if (!pages.length) return (S.design && S.design.sections) || [];
  return pages.flatMap(p => (p.key === S.design.page ? S.design.sections : p.sections) || []);
}
function exportReceipts() {
  const dz = S.design && S.design.html ? S.design : null;
  let body;
  if (dz) {
    const pages = dzPages().length ? dzPages().filter(p => p.ready || p.key === dz.page) : [{ key: "home", label: "Home" }];
    body = pages.map(p => {
      const secs = (!dzPages().length || p.key === dz.page ? dz.sections : p.sections) || [];
      return `# ${p.label}\n\n` + secs.map((s, i) => {
        const u = sectionUses(s);
        return `## ${i + 1}. ${s.name}\n${s.receipt ? receiptText(s) : "_AI decided - no research behind it._"}` +
          (u.cards.length ? `\n\n**Research:** ${u.cards.map(c => c.text).join(" | ")}` : "") +
          (u.refs.length ? `\n\n**Inspiration:** ${u.refs.map(t => t.title).join(" | ")}` : "") +
          (u.tokens.length ? `\n\n**Design system:** ${u.tokens.map(t => `${t.k} = ${t.v}`).join(" | ")}` : "") +
          ((s.gaps || []).length ? `\n\n**Gaps:** ${s.gaps.join("; ")}` : "");
      }).join("\n\n");
    }).join("\n\n");
  } else {
    body = Object.entries(EL).map(([id, e]) => `## ${e.pin}. ${e.name}${elState(id).hidden ? " (removed)" : ""}\n${e.receipt || "_AI decided - no research behind it._"}\nTypicality: ${e.prev.map(p => `${p[0]} ${p[1]}%`).join(", ")} · yours: ${e.mine}`).join("\n\n");
  }
  const versions = (S.history || []).map(l => `- ${new Date(l.t).toLocaleString()} · ${l.what}`).join("\n");
  return `# Receipts · ${S.project}\n\nWhy each part of the design is the way it is.\n\n${body}\n\n## Version history\n${versions || "- No versions yet."}`;
}
function exportCredits() {
  const c = photoCredits();
  return `# Photo credits · ${S.project}\n\n` + (c.length
    ? c.map(p => `- **${p.alt || p.q}** - ${p.creator}, [${p.license}](${p.licenseUrl || ""})  \n  ${p.source}`).join("\n") + `\n\nPhotos via ${c[0].provider}.`
    : "_This site uses no stock photographs yet._");
}

/* ---------- Figma: variables ---------- */
function figmaVariables() {
  const d = designTokens(), vars = [];
  const add = (name, type, value, k) => vars.push({ name, type, value, description: k && T(k) ? tokenDoc(T(k)) : "" });
  add("color/ground", "COLOR", d.ground, "color.ground"); add("color/ink", "COLOR", d.ink, "color.ink");
  add("color/accent", "COLOR", d.accent, "color.accent"); add("color/signal", "COLOR", d.signal, "color.heat");
  add("color/on-accent", "COLOR", d.onAccent);
  const seen = new Set(vars.map(v => v.value.toUpperCase()));
  (S.tokens || []).filter(t => t.type === "color" && dzHex(t.v) && !["color.ground", "color.ink", "color.accent", "color.heat"].includes(t.k) && !seen.has(String(t.v).toUpperCase()))
    .forEach(t => { seen.add(String(t.v).toUpperCase()); add(t.k.replace(/\./g, "/"), "COLOR", t.v, t.k); });
  add("font/display", "STRING", d.fontDisplay, "type.display"); add("font/body", "STRING", d.fontBody, "type.body");
  Object.entries(d.t).forEach(([k, v]) => add(`type/${k}`, "FLOAT", v, "type.scale"));
  d.s.forEach((v, i) => add(`space/${i + 1}`, "FLOAT", v, "space.scale"));
  ["s", "m", "l"].forEach((k, i) => add(`radius/${k}`, "FLOAT", d.r[i], "shape.radius"));
  return { collection: `${S.project} · Traceform`, variables: vars };
}

/* ---------- Figma: frames of the finished design ---------- */
const FX_SLEEP = ms => new Promise(r => setTimeout(r, ms));
var fxCanvas;
/* Any CSS colour the browser can compute (rgb, color(srgb ...), oklab ...) as 0-1 RGBA, via a 1px canvas. */
function fxColor(str) {
  if (!str || str === "transparent") return null;
  fxCanvas = fxCanvas || Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
  const ctx = fxCanvas.getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = "#000"; ctx.fillStyle = str; ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  if (a === 0) return null;
  return { r: r / 255, g: g / 255, b: b / 255, a: Math.round(a / 255 * 100) / 100 };
}
function fxHex(c) { return "#" + [c.r, c.g, c.b].map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("").toUpperCase(); }
function fxPx(v, size) { if (!v) return 0; const n = parseFloat(v); return /%$/.test(v) ? n / 100 * size : (n || 0); }

/* Render one page of the site, off screen, at a given width, with its photos loaded. */
async function fxRender(html, width) {
  const f = document.createElement("iframe");
  f.setAttribute("sandbox", "allow-same-origin"); f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
  f.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:1000px;border:0;opacity:0;pointer-events:none;z-index:-1`;
  document.body.appendChild(f);
  await new Promise(r => { f.onload = r; f.srcdoc = html; });
  const doc = f.contentDocument;
  fillDesignPhotos(doc);
  doc.querySelectorAll("img").forEach(i => { i.loading = "eager"; if (!i.complete) { const s = i.src; i.removeAttribute("src"); i.src = s; } });
  await Promise.race([doc.fonts.ready.catch(() => { }), FX_SLEEP(5000)]);
  await Promise.race([Promise.all([...doc.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))), FX_SLEEP(10000)]);
  f.style.height = doc.documentElement.scrollHeight + "px";
  await FX_SLEEP(60);
  return f;
}

/* Image bytes as base64 PNG/JPEG (the formats Figma reads), at most 2400px wide. */
async function fxImageData(src) {
  if (!src) return null;
  let blob;
  try {
    const same = /^(data:|blob:)/.test(src) || new URL(src, location.href).origin === location.origin;
    const r = await fetch(same ? src : `/api/image-bytes?url=${encodeURIComponent(src)}`);
    if (!r.ok) return null; blob = await r.blob();
  } catch { return null; }
  try {
    let bmp = await createImageBitmap(blob);
    const okType = /image\/(png|jpeg|gif)/.test(blob.type);
    if (!okType || bmp.width > 2400) {
      const sc = Math.min(1, 2400 / bmp.width), c = document.createElement("canvas");
      c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      blob = await new Promise(r => c.toBlob(r, blob.type === "image/png" ? "image/png" : "image/jpeg", .88));
    }
    bmp.close && bmp.close();
  } catch { return null; }
  return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1] || null); fr.onerror = () => r(null); fr.readAsDataURL(blob); });
}

/* Walk the rendered page into layers. Coordinates are relative to the parent frame. */
function fxCapture(doc, ctx) {
  const win = doc.defaultView;
  const tokenVar = new Map([[ctx.d.ground, "color/ground"], [ctx.d.ink, "color/ink"], [ctx.d.accent, "color/accent"], [ctx.d.signal, "color/signal"], [ctx.d.onAccent, "color/on-accent"]].map(([h, n]) => [String(h).toUpperCase(), n]));
  const paint = c => { if (!c) return null; const p = { type: "SOLID", ...c }; const v = c.a === 1 && tokenVar.get(fxHex(c)); if (v) p.var = v; return p; };
  const secName = id => { const s = dzAllSections().find(x => x.id === id); return s ? s.name : id; };
  const BLOCKY = /^(block|flex|grid|table|list-item|inline-block|inline-flex|inline-grid|flow-root|table-row|table-cell)$/;
  const SEMANTIC = /^(HEADER|FOOTER|NAV|MAIN|SECTION|ARTICLE|ASIDE|FORM|UL|OL|FIGURE)$/;
  const isText = n => n.nodeType === 3 && n.textContent.trim();
  const transform = (s, tt) => tt === "uppercase" ? s.toUpperCase() : tt === "lowercase" ? s.toLowerCase() : tt === "capitalize" ? s.replace(/\b\w/g, m => m.toUpperCase()) : s;
  const fontOf = cs => ({ family: (cs.fontFamily.split(",")[0] || "Inter").replace(/["']/g, "").trim(), weight: Number(cs.fontWeight) || 400, italic: cs.fontStyle === "italic" });

  /* An element is a text leaf when it holds text and nothing that needs its own box. */
  function hasOwnBox(el) {
    const cs = win.getComputedStyle(el);
    if (cs.display === "none") return false;
    if (/^(IMG|SVG|svg|VIDEO|CANVAS|IFRAME|PICTURE|INPUT|BUTTON|SELECT|TEXTAREA)$/.test(el.tagName)) return true;
    if (BLOCKY.test(cs.display)) return true;
    if (cs.position === "absolute" || cs.position === "fixed") return true;
    const bg = fxColor(cs.backgroundColor); if (bg || cs.backgroundImage !== "none") return true;
    if (parseFloat(cs.borderTopWidth) || parseFloat(cs.borderLeftWidth)) return true;
    return [...el.children].some(hasOwnBox);
  }
  /* Text with its styled runs (bold, italic, colour, underline, font), in reading order. */
  function textRuns(el) {
    const runs = []; let text = "";
    const walk = (node, cs) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) {
          let t = n.textContent.replace(/\s+/g, " ");
          if (!t) continue;
          if (text.endsWith(" ") || text.endsWith("\n") || !text) t = t.replace(/^ /, "");
          if (!t) continue;
          t = transform(t, cs.textTransform);
          const start = text.length; text += t;
          const c = fxColor(cs.color) || { r: 0, g: 0, b: 0, a: 1 };
          runs.push({ start, end: text.length, font: fontOf(cs), size: parseFloat(cs.fontSize), color: paint(c), underline: /underline/.test(cs.textDecorationLine) });
        } else if (n.nodeType === 1) {
          if (n.tagName === "BR") { text = text.replace(/ $/, "") + "\n"; continue; }
          const ccs = win.getComputedStyle(n); if (ccs.display === "none" || ccs.visibility === "hidden") continue;
          walk(n, ccs);
        }
      }
    };
    walk(el, win.getComputedStyle(el));
    const trimmed = text.replace(/\s+$/, "");
    return { text: trimmed, runs: runs.filter(r => r.start < trimmed.length).map(r => ({ ...r, end: Math.min(r.end, trimmed.length) })) };
  }
  function textNode(el, target, ox, oy, cs) {
    const range = doc.createRange(); range.selectNodeContents(target);
    const rr = range.getBoundingClientRect(); if (rr.width < 1 || rr.height < 1) return null;
    const { text, runs } = target.nodeType === 3 ? (() => { const t = transform(target.textContent.replace(/\s+/g, " ").trim(), cs.textTransform); return { text: t, runs: [{ start: 0, end: t.length, font: fontOf(cs), size: parseFloat(cs.fontSize), color: paint(fxColor(cs.color)), underline: /underline/.test(cs.textDecorationLine) }] }; })() : textRuns(target);
    if (!text) return null;
    const size = parseFloat(cs.fontSize), lh = cs.lineHeight === "normal" ? null : parseFloat(cs.lineHeight);
    const lines = Math.round(rr.height / (lh || size * 1.2));
    return {
      type: "TEXT", name: text.slice(0, 40), x: rr.left - ox, y: rr.top - oy, w: rr.width, h: rr.height, text, runs,
      font: fontOf(cs), size, lineHeight: lh, letterSpacing: cs.letterSpacing === "normal" ? 0 : parseFloat(cs.letterSpacing),
      align: { center: "CENTER", right: "RIGHT", end: "RIGHT", justify: "JUSTIFIED" }[cs.textAlign] || "LEFT", single: lines <= 1,
    };
  }
  function boxStyle(el, cs, r) {
    const out = { fills: [], strokes: null, sides: [], effects: [] };
    const bg = paint(fxColor(cs.backgroundColor)); if (bg) out.fills.push(bg);
    const m = /url\(["']?([^"')]+)["']?\)/.exec(cs.backgroundImage);
    if (m) out.fills.push({ type: "IMAGE", src: new URL(m[1], doc.baseURI).href, fit: cs.backgroundSize === "contain" ? "FIT" : "FILL" });
    else if (/gradient/.test(cs.backgroundImage)) { const c = (cs.backgroundImage.match(/(rgba?\([^)]+\)|#[0-9a-f]{3,8})/i) || [])[0]; const p = paint(fxColor(c)); if (p) out.fills.push(p); }
    const side = s => ({ w: parseFloat(cs[`border${s}Width`]) || 0, style: cs[`border${s}Style`], c: fxColor(cs[`border${s}Color`]) });
    const sides = ["Top", "Right", "Bottom", "Left"].map(side).map(s => s.style === "none" || !s.c ? { ...s, w: 0 } : s);
    if (sides.every(s => s.w > 0 && s.w === sides[0].w && fxHex(s.c) === fxHex(sides[0].c))) out.strokes = { color: paint(sides[0].c), w: sides[0].w, dashed: /dash|dot/.test(sides[0].style) };
    else sides.forEach((s, i) => { if (s.w > 0) out.sides.push({ i, w: s.w, color: paint(s.c) }); });
    const rad = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map(k => Math.min(fxPx(cs[`border${k}Radius`], Math.min(r.width, r.height)), Math.min(r.width, r.height) / 2));
    if (rad.some(Boolean)) out.radius = rad;
    if (cs.boxShadow && cs.boxShadow !== "none") {
      cs.boxShadow.split(/,(?![^(]*\))/).forEach(sh => {
        if (/inset/.test(sh)) return;
        const col = (sh.match(/(rgba?\([^)]+\)|color\([^)]+\)|#[0-9a-f]{3,8})/i) || [])[0];
        const nums = sh.replace(col || "", "").match(/-?\d*\.?\d+px/g) || [];
        const [x, y, blur, spread] = nums.map(parseFloat); const c = fxColor(col);
        if (c) out.effects.push({ type: "DROP_SHADOW", color: c, x: x || 0, y: y || 0, blur: blur || 0, spread: spread || 0 });
      });
    }
    const op = parseFloat(cs.opacity); if (op < 1) out.opacity = op;
    return out;
  }
  function visit(el, ox, oy) {
    const cs = win.getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return [];
    const r = el.getBoundingClientRect();
    const tag = el.tagName.toUpperCase();
    const base = { x: r.left - ox, y: r.top - oy, w: r.width, h: r.height };
    if (tag === "IMG") {
      if (r.width < 1 || r.height < 1) return [];
      const st = boxStyle(el, cs, r);
      return [{ type: "IMAGE", name: el.alt ? `Photo: ${el.alt.slice(0, 50)}` : "Photo", ...base, src: el.currentSrc || el.src, fit: cs.objectFit === "contain" ? "FIT" : "FILL", radius: st.radius, opacity: st.opacity }];
    }
    if (tag === "SVG") {
      if (r.width < 1 || r.height < 1) return [];
      const clone = el.cloneNode(true);
      clone.setAttribute("width", r.width); clone.setAttribute("height", r.height);
      if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      // currentColor would be lost outside the page.
      clone.innerHTML = clone.innerHTML.replace(/currentColor/g, cs.color); if (/currentColor/.test(clone.getAttribute("fill") || "")) clone.setAttribute("fill", cs.color);
      return [{ type: "SVG", name: el.getAttribute("aria-label") || "Icon", ...base, svg: clone.outerHTML.replace(/currentColor/g, cs.color) }];
    }
    if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|META|LINK)$/.test(tag)) return [];
    const st = boxStyle(el, cs, r);
    const visual = st.fills.length || st.strokes || st.sides.length || st.effects.length;
    const tf = el.getAttribute("data-tf");
    const frame = visual || tf || SEMANTIC.test(tag);
    const cox = frame ? r.left : ox, coy = frame ? r.top : oy;
    let kids = [];
    const leaf = [...el.childNodes].some(isText) && ![...el.children].some(hasOwnBox);
    if (leaf) { const t = textNode(el, el, cox, coy, cs); if (t) kids.push(t); }
    else for (const n of el.childNodes) {
      if (isText(n)) { const t = textNode(el, n, cox, coy, cs); if (t) kids.push(t); }
      else if (n.nodeType === 1) kids.push(...visit(n, cox, coy));
    }
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      const v = el.value || el.placeholder || ""; if (v) kids.push({ type: "TEXT", name: v.slice(0, 40), x: r.left - cox + parseFloat(cs.paddingLeft), y: r.top - coy + (r.height - parseFloat(cs.fontSize) * 1.3) / 2, w: r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h: parseFloat(cs.fontSize) * 1.3, text: v, runs: [{ start: 0, end: v.length, font: fontOf(cs), size: parseFloat(cs.fontSize), color: paint(fxColor(cs.color)) }], font: fontOf(cs), size: parseFloat(cs.fontSize), lineHeight: null, letterSpacing: 0, align: "LEFT", single: true });
    }
    if (!frame) return kids;
    if (r.width < 1 || r.height < 1) return kids.map(k => ({ ...k, x: k.x + r.left - ox, y: k.y + r.top - oy }));
    const name = tf ? secName(tf) : (el.getAttribute("aria-label") || (tag.toLowerCase() + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/)[0] : "")));
    return [{ type: "FRAME", name, ...base, fills: st.fills, strokes: st.strokes, sides: st.sides, radius: st.radius, effects: st.effects, opacity: st.opacity, clip: cs.overflow !== "visible" || !!st.radius, children: kids }];
  }
  const body = doc.body, bcs = win.getComputedStyle(body);
  const H = doc.documentElement.scrollHeight;
  const children = [...body.childNodes].flatMap(n => n.nodeType === 1 ? visit(n, 0, 0) : isText(n) ? [textNode(body, n, 0, 0, bcs)].filter(Boolean) : []);
  return { fills: [paint(fxColor(bcs.backgroundColor)) || paint(fxColor(ctx.d.ground))].filter(Boolean), h: H, children };
}

/* The page's HTML as it is drawn in Review, for any page of the site. */
function fxPageHTML(p) {
  const d = S.design, keep = { page: d.page, html: d.html, css: d.css, extra: d.extra, sections: d.sections, photos: d.photos };
  if (p && p.html && p.key !== d.page) Object.assign(d, { page: p.key, html: p.html, css: p.css, extra: p.extra || {}, sections: p.sections || [], photos: p.photos || [] });
  try { return designFrameHTML(); } finally { Object.assign(d, keep); }
}

async function exportFigmaFrames() {
  if (!(S.design && S.design.html)) { toast("Design the website on Review first"); go("review"); return; }
  const pages = dzPages().length ? dzPages().filter(p => p.ready || p.key === S.design.page) : [{ key: S.design.page || "home", label: "Home" }];
  const waiting = dzPages().filter(p => !p.ready && !p.failed && p.key !== S.design.page).length;
  const widths = [["Desktop", 1440], ["Phone", 390]];
  const d = designTokens();
  const box = modalShell(`<span class="headline-s">Exporting to Figma</span><div class="body-m" id="fxMsg">Preparing…</div><div class="bar"><i id="fxBar" style="width:0%"></i></div>`);
  box.onclick = null; box.onkeydown = null;
  const msg = t => { const m = $("#fxMsg", box); if (m) m.textContent = t; };
  const prog = v => { const b = $("#fxBar", box); if (b) b.style.width = Math.round(v * 100) + "%"; };
  const frames = [], images = {}, srcs = new Map();
  try {
    let step = 0; const total = pages.length * widths.length;
    for (const p of pages) {
      const html = fxPageHTML(p);
      for (const [wname, w] of widths) {
        msg(`Drawing ${p.label} at ${wname.toLowerCase()} width (${step + 1} of ${total})…`);
        const f = await fxRender(html, w);
        try {
          const cap = fxCapture(f.contentDocument, { d });
          frames.push({ type: "FRAME", name: `${p.label} - ${wname}`, page: p.label, device: wname, x: 0, y: 0, w, h: cap.h, fills: cap.fills, clip: true, children: cap.children });
        } finally { f.remove(); }
        prog(++step / (total + 1));
      }
    }
    /* Photos: fetched once each and referenced by id. */
    const collect = n => { if (n.type === "IMAGE" && n.src) { if (!srcs.has(n.src)) srcs.set(n.src, "img" + srcs.size); n.image = srcs.get(n.src); delete n.src; }
      (n.fills || []).forEach(f => { if (f.type === "IMAGE" && f.src) { if (!srcs.has(f.src)) srcs.set(f.src, "img" + srcs.size); f.image = srcs.get(f.src); delete f.src; } });
      (n.children || []).forEach(collect); };
    frames.forEach(collect);
    let i = 0, missing = 0;
    for (const [src, id] of srcs) {
      msg(`Packing photographs (${++i} of ${srcs.size})…`);
      const b64 = await fxImageData(src); if (b64) images[id] = b64; else missing++;
      prog((total + i / Math.max(1, srcs.size)) / (total + 1));
    }
    const fig = figmaVariables();
    const out = { traceform: 1, kind: "design", project: S.project, exportedAt: new Date().toISOString(), collection: fig.collection, variables: fig.variables, frames, images };
    const file = `${exportSlug()}-figma-frames.json`;
    downloadFile(file, JSON.stringify(out), "application/json");
    box.remove();
    figmaHowTo(file, `${pages.length} page${pages.length === 1 ? "" : "s"} at desktop and phone width, ${Object.keys(images).length} photograph${Object.keys(images).length === 1 ? "" : "s"}, and ${fig.variables.length} variables.` +
      (missing ? ` ${missing} photograph${missing === 1 ? "" : "s"} could not be fetched and will show as grey boxes.` : "") +
      (waiting ? ` ${waiting} page${waiting === 1 ? " is" : "s are"} still being designed and ${waiting === 1 ? "is" : "are"} not included.` : ""));
  } catch (e) {
    box.remove(); console.error(e);
    dialog(`<span class="headline-s">Export failed</span><div class="body-m">${esc(e && e.message || String(e))}</div>`, [["Close", "filled", () => { }]]);
  }
}
function exportFigmaVariables() {
  const fig = figmaVariables();
  const file = `${exportSlug()}-figma-variables.json`;
  downloadFile(file, JSON.stringify({ traceform: 1, kind: "variables", project: S.project, exportedAt: new Date().toISOString(), ...fig }, null, 2), "application/json");
  figmaHowTo(file, `${fig.variables.length} variables in a collection named “${fig.collection}”: colours, fonts, type sizes, spacing and radii, each with why it was chosen.`);
}
function figmaHowTo(file, what) {
  dialog(`<span class="headline-s">Downloaded ${esc(file)}</span><div class="body-m">${esc(what)}</div>
    <div class="card outlined col"><span class="title-s">Open it in Figma</span>
    <ol class="body-m" style="margin:0;padding-left:var(--sp-5);display:flex;flex-direction:column;gap:var(--sp-1)">
      <li>In the Figma desktop app, open the file you want it in.</li>
      <li>First time only: <b>Plugins → Development → Import plugin from manifest…</b> and choose <span class="mono">figma-plugin/manifest.json</span> in the Traceform folder.</li>
      <li>Run <b>Plugins → Development → Traceform import</b> and choose <span class="mono">${esc(file)}</span>.</li>
    </ol></div>
    <div class="body-s osv">Frames go on a new Figma page. Variables are added to the file, or updated if you imported this project before; colours in the frames are linked to them.</div>`,
    [["Done", "filled", () => { }]]);
}

/* ---------- menu ---------- */
function exportX(kind) {
  if (typeof syncEL === "function") syncEL();
  const slug = exportSlug();
  if (kind === "figma-frames") return exportFigmaFrames();
  if (kind === "figma") return exportFigmaVariables();
  if (kind === "tokens-json") return exportPreview("Tokens → JSON", `${slug}-tokens.json`, exportTokensJSON(), "application/json");
  if (kind === "tokens-css") return exportPreview("Tokens → CSS variables", `${slug}-tokens.css`, exportTokensCSS(), "text/css");
  if (kind === "gaps") return exportPreview("Gaps → interview guide", `${slug}-interview-guide.md`, exportGaps(), "text/markdown");
  if (kind === "receipts") return exportPreview("Receipts → Markdown", `${slug}-receipts.md`, exportReceipts(), "text/markdown");
  if (kind === "credits") return exportPreview("Photo credits → Markdown", `${slug}-photo-credits.md`, exportCredits(), "text/markdown");
}
