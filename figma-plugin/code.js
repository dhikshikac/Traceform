// Traceform import: builds a Traceform export in the open Figma file.
//   kind "variables": a variable collection from the project's design tokens.
//   kind "design":    the same variables, plus a new page with a frame for every page
//                     of the designed website (desktop and phone), as editable layers.
// The export file is made by the Traceform app (export menu in the app bar).

figma.showUI(__html__, { width: 340, height: 300, themeColors: true });

figma.ui.onmessage = async (msg) => {
  if (msg.type === "close") return figma.closePlugin();
  if (msg.type !== "import") return;
  try {
    const text = await run(msg.data);
    figma.ui.postMessage({ type: "done", text });
    figma.notify(text);
  } catch (e) {
    console.error(e);
    figma.ui.postMessage({ type: "error", text: "Import failed: " + (e && e.message ? e.message : String(e)) });
  }
};

const progress = (text) => figma.ui.postMessage({ type: "progress", text });

function hexToRgb(hex) {
  const h = String(hex || "").replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 };
}

/* ---------- variables ---------- */
async function upsertVariables(data) {
  const vars = data.variables || [];
  if (!vars.length) return {};
  const name = data.collection || "Traceform";
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  let col = cols.find((c) => c.name === name);
  if (!col) col = figma.variables.createVariableCollection(name);
  const modeId = col.modes[0].modeId;
  const existing = (await figma.variables.getLocalVariablesAsync()).filter((v) => v.variableCollectionId === col.id);
  const byName = {};
  for (const spec of vars) {
    let v = existing.find((x) => x.name === spec.name);
    if (v && v.resolvedType !== spec.type) { v.remove(); v = null; }
    if (!v) v = figma.variables.createVariable(spec.name, col, spec.type);
    const value = spec.type === "COLOR" ? hexToRgb(spec.value) : spec.type === "FLOAT" ? Number(spec.value) || 0 : String(spec.value);
    v.setValueForMode(modeId, value);
    if (spec.description) v.description = spec.description;
    if (spec.type === "FLOAT") v.scopes = spec.name.startsWith("type/") ? ["FONT_SIZE"] : spec.name.startsWith("radius/") ? ["CORNER_RADIUS"] : ["GAP", "WIDTH_HEIGHT"];
    byName[spec.name] = v;
  }
  return byName;
}

/* ---------- fonts ---------- */
const WEIGHT_STYLES = {
  100: ["Thin", "Hairline"], 200: ["ExtraLight", "Extra Light", "UltraLight"], 300: ["Light"],
  400: ["Regular", "Normal", "Book", "Roman"], 500: ["Medium"], 600: ["SemiBold", "Semi Bold", "DemiBold"],
  700: ["Bold"], 800: ["ExtraBold", "Extra Bold", "UltraBold"], 900: ["Black", "Heavy"],
};
let FONT_INDEX = null;
async function fontIndex() {
  if (FONT_INDEX) return FONT_INDEX;
  FONT_INDEX = {};
  for (const f of await figma.listAvailableFontsAsync()) {
    const k = f.fontName.family.toLowerCase();
    (FONT_INDEX[k] = FONT_INDEX[k] || { family: f.fontName.family, styles: [] }).styles.push(f.fontName.style);
  }
  return FONT_INDEX;
}
const resolved = {};
/* The closest style the family has: same weight and slant, then the nearest weight. */
async function resolveFont(font) {
  const key = (font.family || "") + "|" + font.weight + "|" + !!font.italic;
  if (resolved[key]) return resolved[key];
  const idx = await fontIndex();
  const fam = idx[String(font.family || "").toLowerCase()] || idx["inter"];
  const want = Math.round((font.weight || 400) / 100) * 100;
  const weights = [want, ...[100, 200, 300, 400, 500, 600, 700, 800, 900].filter((w) => w !== want).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))];
  let pick = null;
  for (const italic of font.italic ? [true, false] : [false]) {
    for (const w of weights) {
      for (const base of WEIGHT_STYLES[w] || []) {
        const names = italic ? [base + " Italic", w === 400 ? "Italic" : null].filter(Boolean) : [base];
        const hit = names.find((n) => fam.styles.includes(n));
        if (hit) { pick = { family: fam.family, style: hit }; break; }
      }
      if (pick) break;
    }
    if (pick) break;
  }
  if (!pick) pick = { family: fam.family, style: fam.styles[0] };
  await figma.loadFontAsync(pick);
  resolved[key] = pick;
  return pick;
}

/* ---------- layers ---------- */
function solid(p, vars) {
  let paint = { type: "SOLID", color: { r: p.r, g: p.g, b: p.b }, opacity: p.a == null ? 1 : p.a };
  if (p.var && vars[p.var]) { try { paint = figma.variables.setBoundVariableForPaint(paint, "color", vars[p.var]); } catch (e) { } }
  return paint;
}
function paints(list, ctx) {
  return (list || []).map((f) => {
    if (f.type === "IMAGE") return ctx.images[f.image] ? { type: "IMAGE", imageHash: ctx.images[f.image], scaleMode: f.fit || "FILL" } : null;
    return solid(f, ctx.vars);
  }).filter(Boolean);
}
function applyRadius(node, r) {
  if (!r) return;
  node.topLeftRadius = r[0]; node.topRightRadius = r[1]; node.bottomRightRadius = r[2]; node.bottomLeftRadius = r[3];
}
function place(node, n) {
  node.x = n.x; node.y = n.y;
  if (n.opacity != null) node.opacity = n.opacity;
}
async function build(n, parent, ctx) {
  let node = null;
  const w = Math.max(n.w, 0.01), h = Math.max(n.h, 0.01);
  if (n.type === "FRAME") {
    node = figma.createFrame();
    node.name = n.name || "Frame";
    node.resize(w, h);
    node.fills = paints(n.fills, ctx);
    node.clipsContent = !!n.clip;
    applyRadius(node, n.radius);
    if (n.strokes && n.strokes.color) {
      node.strokes = [solid(n.strokes.color, ctx.vars)];
      node.strokeWeight = n.strokes.w; node.strokeAlign = "INSIDE";
      if (n.strokes.dashed) node.dashPattern = [n.strokes.w * 3, n.strokes.w * 2];
    }
    if (n.effects && n.effects.length) node.effects = n.effects.map((e) => ({ type: "DROP_SHADOW", color: { r: e.color.r, g: e.color.g, b: e.color.b, a: e.color.a }, offset: { x: e.x, y: e.y }, radius: e.blur, spread: e.spread, visible: true, blendMode: "NORMAL" }));
    parent.appendChild(node); place(node, n);
    for (const c of n.children || []) await build(c, node, ctx);
    // Borders on only some sides (a nav underline, a divider) become thin rectangles.
    for (const s of n.sides || []) {
      const r = figma.createRectangle(); r.name = ["Border top", "Border right", "Border bottom", "Border left"][s.i];
      r.fills = s.color ? [solid(s.color, ctx.vars)] : [];
      node.appendChild(r);
      if (s.i === 0) { r.resize(w, s.w); r.x = 0; r.y = 0; }
      if (s.i === 1) { r.resize(s.w, h); r.x = w - s.w; r.y = 0; }
      if (s.i === 2) { r.resize(w, s.w); r.x = 0; r.y = h - s.w; }
      if (s.i === 3) { r.resize(s.w, h); r.x = 0; r.y = 0; }
    }
    return node;
  }
  if (n.type === "IMAGE") {
    node = figma.createRectangle();
    node.name = n.name || "Photo";
    node.resize(w, h);
    node.fills = ctx.images[n.image] ? [{ type: "IMAGE", imageHash: ctx.images[n.image], scaleMode: n.fit || "FILL" }] : [{ type: "SOLID", color: { r: 0.85, g: 0.85, b: 0.85 } }];
    applyRadius(node, n.radius);
    parent.appendChild(node); place(node, n);
    return node;
  }
  if (n.type === "SVG") {
    try { node = figma.createNodeFromSvg(n.svg); } catch (e) { return null; }
    node.name = n.name || "Icon";
    parent.appendChild(node); node.resize(w, h); place(node, n);
    return node;
  }
  if (n.type === "TEXT") {
    node = figma.createText();
    const base = await resolveFont(n.font);
    node.fontName = base;
    node.characters = n.text;
    node.fontSize = Math.max(1, n.size || 16);
    if (n.lineHeight) node.lineHeight = { value: n.lineHeight, unit: "PIXELS" };
    if (n.letterSpacing) node.letterSpacing = { value: n.letterSpacing, unit: "PIXELS" };
    node.textAlignHorizontal = n.align || "LEFT";
    for (const r of n.runs || []) {
      if (r.end <= r.start) continue;
      const f = await resolveFont(r.font || n.font);
      node.setRangeFontName(r.start, r.end, f);
      if (r.size) node.setRangeFontSize(r.start, r.end, r.size);
      if (r.color) node.setRangeFills(r.start, r.end, [solid(r.color, ctx.vars)]);
      if (r.underline) node.setRangeTextDecoration(r.start, r.end, "UNDERLINE");
    }
    parent.appendChild(node);
    // One line stays one line; wrapped text keeps the browser's width.
    if (n.single && n.align === "LEFT") node.textAutoResize = "WIDTH_AND_HEIGHT";
    else { node.textAutoResize = "HEIGHT"; node.resize(Math.max(1, w + 2), h); }
    node.name = n.name || n.text.slice(0, 40);
    place(node, n);
    if (n.align === "CENTER" || n.align === "RIGHT") { node.textAutoResize = "HEIGHT"; node.resize(Math.max(1, w + 2), node.height); node.x = n.x - 1; }
    return node;
  }
  return null;
}

async function run(data) {
  if (!data || data.traceform !== 1) throw new Error("not a Traceform export");
  progress("Adding variables…");
  const vars = await upsertVariables(data);
  const nVars = Object.keys(vars).length;
  if (data.kind === "variables" || !(data.frames && data.frames.length)) {
    return `Added ${nVars} variables to “${data.collection}”.`;
  }
  const images = {};
  const ids = Object.keys(data.images || {});
  for (let i = 0; i < ids.length; i++) {
    progress(`Adding photographs (${i + 1} of ${ids.length})…`);
    try { images[ids[i]] = figma.createImage(figma.base64Decode(data.images[ids[i]])).hash; } catch (e) { }
  }
  const page = figma.createPage();
  page.name = `${data.project || "Traceform"} · Traceform`;
  await figma.setCurrentPageAsync(page);
  const ctx = { vars, images };
  // Desktop and phone of one page side by side; one row per page of the site.
  const GAP = 160, rows = [];
  for (const f of data.frames) { let row = rows.find((r) => r.page === f.page); if (!row) rows.push(row = { page: f.page, frames: [] }); row.frames.push(f); }
  let y = 0; const made = [];
  for (let ri = 0; ri < rows.length; ri++) {
    let x = 0, tallest = 0;
    for (const f of rows[ri].frames) {
      progress(`Building ${f.name}…`);
      const node = await build({ ...f, x, y }, page, ctx);
      made.push(node);
      x += f.w + GAP; tallest = Math.max(tallest, f.h);
    }
    y += tallest + GAP;
  }
  figma.currentPage.selection = made;
  figma.viewport.scrollAndZoomIntoView(made);
  return `Built ${made.length} frames on the page “${page.name}”, with ${nVars} variables.`;
}
