/* The designed home page.

   The Review page used to render a fixed layout - hero, two cards, a story strip,
   an hours block - and pour generated words into it. Whatever the research said,
   every project came out the same shape, so the design system could only change
   colours and type. This asks the model to design the page itself: structure,
   sections, rhythm and all, from the research, the borrowed references and the
   design system.

   The result is plain HTML and CSS rendered in a sandboxed frame, so the page's
   own stylesheet cannot reach the app (the generated site's short class names -
   .s, .nav, .pin - used to leak into Traceform's chrome).

   Three things keep the page tied to the earlier stages rather than merely
   informed by them:
     - the design system reaches the page as CSS variables, so a token is used by
       reference and a later token edit restyles the page without regenerating;
       anything the model writes outside the system is corrected (enforceTokens);
     - every section names the insight cards, saved references and tokens it rests
       on, and those names are checked against what actually exists;
     - the inputs are fingerprinted, so the Review page can say when the research,
       inspiration or system has moved on since the page was designed.

   Only the home page is designed. Its nav names the other pages so the structure
   is legible, but those links do nothing yet.

   NOTE: everything on the render path here is a function declaration. This file
   is concatenated after 40-app.js, whose boot() already ran renderAll(), so a
   top-level const from this file is not initialised yet when the page first draws. */

/* ---------- the design system as CSS variables ---------- */
function dzHex(v) { return /^#[0-9a-f]{6}$/i.test(String(v || "")); }
function dzNums(v) { return (String(v || "").match(/\d+(?:\.\d+)?/g) || []).map(Number); }
/* Which token each variable family carries, for the "applied" check. */
function dzVarMap() {
  return [
    ["color.ground", /var\(\s*--ground\b/], ["color.ink", /var\(\s*--ink\b/],
    ["color.accent", /var\(\s*--accent\b/], ["color.heat", /var\(\s*--signal\b/],
    ["type.display", /var\(\s*--font-display\b/], ["type.body", /var\(\s*--font-body\b/],
    ["type.scale", /var\(\s*--t-(display|h2|h3|body|small)\b/],
    ["space.scale", /var\(\s*--s[1-5]\b/], ["shape.radius", /var\(\s*--r-[sml]\b/],
    ["color.surface", /var\(\s*--surface\b/], ["shape.border", /var\(\s*--border\b/],
    ["surface.texture", /var\(\s*--texture\b/], ["type.displayCase", /var\(\s*--display-case\b/],
  ];
}
function designTokens() {
  const col = (k, d) => dzHex(tv(k)) ? tv(k) : d;
  const ground = col("color.ground", "#FFFFFF"), ink = col("color.ink", "#111111");
  const accent = col("color.accent", "#333333"), signal = col("color.heat", accent);
  // Type: body is the step nearest 16px, small the smallest, headings the steps above body.
  const ts = dzNums(tv("type.scale")).filter(n => n >= 9 && n <= 120).sort((a, b) => b - a);
  const body = ts.length ? ts.reduce((b, n) => Math.abs(n - 16) < Math.abs(b - 16) ? n : b, ts[0]) : 16;
  const heads = ts.filter(n => n > body);
  const small = ts.length && ts[ts.length - 1] < body ? ts[ts.length - 1] : Math.round(body * 0.82);
  const display = heads[0] || Math.round(body * 2.5);
  const h3 = heads.length > 1 ? heads[heads.length - 1] : Math.round(body * 1.25);
  const h2 = heads.length > 2 ? heads[Math.floor(heads.length / 2)] : Math.round((display + h3) / 2);
  // Spacing: five steps, sampled evenly from a longer scale or extended from a shorter one.
  let sp = dzNums(tv("space.scale")).filter(n => n > 0 && n <= 200).sort((a, b) => a - b);
  if (!sp.length) sp = [8, 16, 24, 40, 64];
  if (sp.length > 5) sp = [0, 1, 2, 3, 4].map(i => sp[Math.round(i * (sp.length - 1) / 4)]);
  while (sp.length < 5) sp.push(Math.round(sp[sp.length - 1] * 1.6));
  const rad = dzNums(tv("shape.radius"));
  const r = i => rad.length ? rad[Math.min(i, rad.length - 1)] : [4, 8, 12][i];
  const border = Math.max(0, Math.min(6, Math.round(dzNums(tv("shape.border"))[0] ?? 0)));
  const cs = String(tv("type.displayCase") || "");
  return {
    ground, ink, accent, signal, surface: col("color.surface", ground), border, accentText: dzReadable(accent, ground, ink),
    // A light accent (signal yellow) cannot mark a button on a light ground by itself.
    accentOutlined: ratio(accent, ground) < 3 && ratio(ink, accent) >= 3,
    texture: dzTexture(String(tv("surface.texture") || "none"), ink),
    displayCase: /upper/i.test(cs) && !/small/i.test(cs) ? "uppercase" : "none", displayCaps: /small/i.test(cs) ? "small-caps" : "normal",
    onAccent: ratio("#ffffff", accent) >= 4.5 ? "#FFFFFF" : (ratio(ink, accent) >= 4.5 ? ink : "#111111"),
    fontDisplay: String(tv("type.display") || "Georgia").replace(/['"]/g, ""),
    fontBody: String(tv("type.body") || "system-ui").replace(/['"]/g, ""),
    t: { display, h2, h3, body, small }, s: sp, r: [r(0), r(1), r(2)],
  };
}
/* The accent as text on the ground (links, small coloured labels): the accent
   itself when it reads, else the same hue darkened until it does, so a bright
   accent can fill buttons without making links unreadable. */
function dzReadable(c, bg, ink) {
  for (let k = 0; k < 16 && ratio(c, bg) < 4.5; k++) c = "#" + c.slice(1).match(/../g).map(h => Math.round(parseInt(h, 16) * 0.86).toString(16).padStart(2, "0")).join("");
  return ratio(c, bg) >= 4.5 ? c : ink;
}
/* A texture drawn from the ink colour alone, faint enough that text on it still
   reads: [background-image, background-size]. */
function dzTexture(name, ink) {
  const h = (ink || "#111111").replace("#", ""), rgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0).join(",");
  const a = x => `rgba(${rgb},${x})`;
  const noise = (f, o) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${f}' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${parseInt(h.slice(0, 2), 16) / 255 || 0} 0 0 0 0 ${parseInt(h.slice(2, 4), 16) / 255 || 0} 0 0 0 0 ${parseInt(h.slice(4, 6), 16) / 255 || 0} 0 0 0 ${o} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`).replace(/%2523/g, "%23")}")`;
  switch ((/grain|paper|grid|dots|lines|halftone/i.exec(name) || ["none"])[0].toLowerCase()) {
    case "grain": return [noise(0.75, 0.09), "240px 240px"];
    case "paper": return [noise(0.025, 0.07), "240px 240px"];
    case "grid": return [`linear-gradient(${a(0.07)} 1px,transparent 1px),linear-gradient(90deg,${a(0.07)} 1px,transparent 1px)`, "28px 28px"];
    case "dots": return [`radial-gradient(${a(0.14)} 1px,transparent 1.6px)`, "18px 18px"];
    case "lines": return [`repeating-linear-gradient(0deg,${a(0.07)} 0 1px,transparent 1px 30px)`, "auto"];
    case "halftone": return [`radial-gradient(${a(0.1)} 2px,transparent 2.6px)`, "10px 10px"];
    default: return ["none", "auto"];
  }
}
/* The motifs the design system drew, as images the page can place: they were
   only ever shown on the Design system page, and the page got a sentence instead. */
function dzMotifs() {
  const acc = designTokens().accent;
  return (S.motifs || []).filter(m => m && m.svg).slice(0, 4).map((m, i) => ({
    name: m.name, use: m.use, kind: m.kind || "", v: `--motif-${i + 1}`,
    url: `url("data:image/svg+xml,${encodeURIComponent(m.svg.replace(/currentcolor/gi, acc).replace(/^<svg(?![^>]*xmlns=)/i, '<svg xmlns="http://www.w3.org/2000/svg"'))}")`,
  }));
}
function designVarsCSS() {
  const d = designTokens();
  return `:root{--ground:${d.ground};--ink:${d.ink};--accent:${d.accent};--accent-text:${d.accentText};--signal:${d.signal};--on-accent:${d.onAccent};` +
    `--font-display:'${d.fontDisplay}',Georgia,serif;--font-body:'${d.fontBody}',system-ui,sans-serif;` +
    `--t-display:${d.t.display}px;--t-h2:${d.t.h2}px;--t-h3:${d.t.h3}px;--t-body:${d.t.body}px;--t-small:${d.t.small}px;` +
    d.s.map((n, i) => `--s${i + 1}:${n}px;`).join("") +
    `--r-s:${d.r[0]}px;--r-m:${d.r[1]}px;--r-l:${d.r[2]}px;` +
    `--surface:${d.surface};--border:${d.border}px;--texture:${d.texture[0]};--texture-size:${d.texture[1]};--display-case:${d.displayCase};--display-caps:${d.displayCaps};` +
    dzMotifs().map(m => `${m.v}:${m.url};`).join("") + "}";
}
/* Tokens that are prose rather than a value: imagery, motif, component specs. */
function dzSpecTokens() {
  const vars = new Set(dzVarMap().map(x => x[0]));
  return (S.tokens || []).filter(t => !vars.has(t.k) && String(t.v || "").trim() && !/^\[from research\]$/i.test(t.v) && !/^none$/i.test(t.v));
}
function dzSystemIsTemplate() { return S.pid !== "p-mali" && !(S.gen && S.gen.system) && !(S.tokens || []).some(t => t.edited || t.ai); }

/* ---------- what each earlier page contributes ---------- */
function dzCards() { return (S.themes || []).flatMap(t => (t.cards || []).map(c => ({ ...c, theme: t.name }))); }
/* A saved reference counts as "borrowed from" only once something was chosen. */
function dzBorrowed() {
  return (S.tiles || []).filter(t => t.whole || (t.annotations || []).length ||
    (t.borrow && !/^\(not yet chosen\)$/i.test(t.borrow) && !/^nothing\b/i.test(t.borrow)));
}
function systemDump() {
  const d = designTokens();
  const why = k => { const t = T(k); return t && t.why && !/^Template default/i.test(t.why) ? `   <- ${t.why}${t.not ? ` (NOT: ${t.not})` : ""}` : ""; };
  const lines = [
    "Colour, type, spacing and radius are provided to the page as CSS variables. Use them by name:",
    `  var(--ground)        ${d.ground}  page background${why("color.ground")}`,
    `  var(--ink)           ${d.ink}  text${why("color.ink")}`,
    `  var(--accent)        ${d.accent}  primary buttons, links, the one emphasis colour${why("color.accent")}`,
    `  var(--signal)        ${d.signal}  secondary signal colour, used sparingly${why("color.heat")}`,
    `  var(--on-accent)     ${d.onAccent}  text placed on --accent`,
    ...(d.accentOutlined ? [`  NOTE: --accent is too light to stand out on --ground by itself: every shape filled with var(--accent) (buttons, badges, panels) gets a solid outline of var(--ink), at least 2px.`] : []),
    `  var(--accent-text)   ${d.accentText}  the accent as text on the ground: links, coloured labels and small accent text (never var(--accent) for text)`,
    `  var(--font-display)  ${d.fontDisplay}  headings${why("type.display")}`,
    `  var(--font-body)     ${d.fontBody}  everything else${why("type.body")}`,
    `  var(--t-display) ${d.t.display}px · var(--t-h2) ${d.t.h2}px · var(--t-h3) ${d.t.h3}px · var(--t-body) ${d.t.body}px · var(--t-small) ${d.t.small}px${why("type.scale")}`,
    `  var(--s1)..var(--s5) ${d.s.join(" / ")}px  every margin, padding and gap${why("space.scale")}`,
    `  var(--r-s) ${d.r[0]}px · var(--r-m) ${d.r[1]}px · var(--r-l) ${d.r[2]}px  corner radius${why("shape.radius")}`,
    `  var(--surface)       ${d.surface}  cards and panels${why("color.surface")}`,
    `  var(--border)        ${d.border}px  outline width of cards, panels, inputs and dividers (${d.border ? "on cards and form fields only, in color-mix(in srgb,var(--ink) 15%,var(--ground)); never a box around a whole section" : "0: no outlines; separate with --surface and space"})${why("shape.border")}`,
    `  var(--display-case)  ${d.displayCaps === "small-caps" ? "small caps" : d.displayCase}  case of headings (already applied to h1-h3)${why("type.displayCase")}`,
    `  surface texture: ${String(tv("surface.texture") || "none")}${d.texture[0] === "none" ? "" : " (already drawn behind the page; leave the body background transparent to it, and use var(--texture) with background-size var(--texture-size) on a panel if it should carry it too)"}${why("surface.texture")}`,
  ];
  const motifs = dzMotifs();
  if (motifs.length) {
    lines.push("", "This project's motifs, drawn for it (SVG images in the accent colour). They are optional: use at most one, and only where it helps the page read (a small icon by a heading, or one divider between sections); leaving them out is fine. Where you use one, set it as background-image: var(--motif-N) on a decorative element or pseudo-element with a set size (background-repeat for a pattern, no-repeat for an icon or divider), aria-hidden on decorative elements. Text must always stay readable: no motif at full strength behind words:");
    const how = { pattern: "on its own decorative band with no text on it, e.g. a 32-64px strip or an empty panel: background:var(--motif-N) repeat; background-size:48px. Never behind headings or body text at full strength; behind text only as a ::before layer at opacity .08", divider: "a full-width strip, e.g. height:24px; background:var(--motif-N) repeat-x center/auto 100%", icon: "a fixed-size mark, e.g. width:56px; height:56px; background:var(--motif-N) no-repeat center/contain" };
    motifs.forEach(m => lines.push(`  var(${m.v})  ${m.kind ? m.kind + " " : ""}"${m.name}"${m.use ? `: ${m.use}` : ""}${how[m.kind] ? ` (${how[m.kind].replace(/N\)/g, m.v.slice(-1) + ")")})` : ""}`));
  }
  const specs = dzSpecTokens();
  if (specs.length) {
    lines.push("", "Specs to follow as written (cite the key in \"uses.tokens\" where a section applies one):");
    specs.forEach(t => lines.push(`  ${t.k}: ${t.v}${t.why && !/^Template default/i.test(t.why) ? `   <- ${t.why}` : ""}${t.not ? ` (NOT: ${t.not})` : ""}`));
  }
  const rs = S.reasons || {};
  const reasoned = ["color", "type", "space", "imagery", "components"].filter(k => rs[k]);
  if (reasoned.length) { lines.push("", "Why the system is the way it is:"); reasoned.forEach(k => lines.push(`  ${k}: ${rs[k]}`)); }
  const marks = (S.userMotifs || []).map((m, i) => ({ m, i })).filter(x => x.m && x.m.src);
  if (marks.length) {
    lines.push("", "The designer's own logo and marks (images they uploaded). Place each the way its note says, as <span class=\"mark\" data-mark=\"KEY\" role=\"img\" aria-label=\"what it is\"></span> with a width and height set in CSS; it is drawn uncropped inside that box. A logo goes in the header at least:");
    marks.forEach(({ m, i }) => lines.push(`  mark:${i}  "${m.name || "mark"}"${m.use ? ` - ${m.use}` : " - no note: use it as the brand mark in the header"}`));
  }
  const imgs = (S.userImgs || []).map((u, i) => ({ u, i })).filter(x => x.u && x.u.src);
  if (imgs.length) {
    lines.push("", "The designer's own photographs. Use each where its note says, with data-photo set to its key:");
    imgs.forEach(({ u, i }) => lines.push(`  user:${i}  "${u.name}"${u.slot ? ` [assigned to: ${u.slot}]` : ""}${u.use ? ` - ${u.use}` : ""}`));
  }
  /* The design system's photography list was only shown on its own page: the page
     designer chose photo subjects without it. */
  const kim = S.kit && S.kit.imagery;
  if (kim && (kim.show || []).length) {
    lines.push("", "What the photographs show (decided by the design system; use these subjects, as plain nouns, in data-photo):");
    kim.show.forEach(x => lines.push(`  ${x.subject}${x.what ? ` - ${x.what}` : ""}${x.why ? `   <- ${x.why}` : ""}`));
  }
  if (kim && (kim.avoid || []).length) lines.push("Never show in a photograph: " + kim.avoid.map(x => x.what).join("; "));
  if (dzSystemIsTemplate()) lines.push("", "(These are still starting values: no design system has been drafted for this project yet.)");
  return lines.join("\n");
}

/* ---------- the brief ---------- */
function designBrief() {
  const cards = dzCards();
  return [
    projectHeader(),
    "",
    `1. RESEARCH - ${cards.length} insight card${cards.length === 1 ? "" : "s"}, grouped by theme. Each id (the word before the colon) is citable:`,
    insightDump(),
    "",
    "REJECTED ASSUMPTIONS - the design must not do any of these:",
    avoidList().join("; ") || "(none)",
    "",
    "2. INSPIRATION - only what the designer saved and chose to borrow. Nothing else is a reference:",
    inspirationDump(),
    "",
    "3. DESIGN SYSTEM - decisions already made:",
    systemDump(),
  ].join("\n");
}

function designRules() {
  return `
WHAT TO MAKE
A complete, production-quality home page for this project: the page a good studio
would hand over, not a wireframe and not a template with the words swapped.
It is the home page of a multi-page site: the pages in its nav are designed too,
each holding its own content. So the home page does only what a home page does
(say what this is, show the core thing, point onward) and leaves the detail of
each other page to that page instead of cramming it all in here.

TASKS FIRST
A home page is used before it is admired. Before anything else it lets visitors do
everything under WHAT VISITORS COME TO DO above:
- The facts they check most (for example today's hours, the address, a price) are
  in the first screen on a phone, as plain text, not inside a picture or a story.
- Each thing on offer that the page shows carries what people need to choose it
  (its price or key fact) and an action that goes where it is done.
- The main action is in the first screen. On a phone, every task is reached within
  a few screens: a large photograph is for one thing, not one per item.
- Anything that looks like a control (a stepper, a progress bar, a tracker, tabs, a
  counter, a filter) is one. The page has no JavaScript, so it never uses them as
  decoration or as a way of telling a story.
The art direction decides how this looks, never whether it works.

IT MUST FOLLOW THE THREE SOURCES ABOVE
- Research decides structure and copy. Every section traces to an insight card, a
  saved reference or a design-system decision; one finding may need several small
  sections, so split it rather than packing it into one. The strongest
  (high-confidence) findings get the most prominent sections.
  Nothing on the page may contradict a card or do anything on the rejected list.
- Inspiration decides the borrowed moves. Every borrowed part listed under
  INSPIRATION must be visibly honoured somewhere on the page - the layout idea,
  rhythm, type treatment or component the designer pointed at - and the section
  that honours it names that reference. Where an attached image is one of those
  references, look at it. If nothing was saved, borrow from nowhere.
- The design system decides every visual value. Colours, fonts, font sizes,
  spacing, radius, card colour (--surface) and outline width (--border) come ONLY
  from the CSS variables listed above, and "border-width" is always var(--border):
  "color:var(--ink)", "padding:var(--s4)", "font-size:var(--t-h2)". Never write a
  hex, rgb or named colour, a font name, or define your own variables. For a tint
  or shade, mix the variables: "color-mix(in srgb,var(--accent) 12%,var(--ground))".
  The component and imagery specs are instructions, not suggestions.

HOW IT MUST BE BUILT
- Return the page as CSS plus body HTML. No <html>, <head>, <body>, <script>,
  no external fonts, images, or URLs of any kind (the motifs are already
  provided as var(--motif-N); use those).
- Scope every CSS rule under ".pg" (the body HTML is wrapped in a .pg element).
  Write ".pg .intro h1 {...}", never "h1 {...}".
- Layout with flex and grid. It must hold up from 320px to 1400px wide
  with no sideways scrolling: rows of links or cards wrap (flex-wrap) or stack. Do not
  size anything in vh.
- No JavaScript and no interactivity beyond :hover and :focus styles.
- Accessible markup: the page's top bar in a <header> (its nav in a <nav>), the
  content sections inside one <main>, the closing section a <footer>, so nothing
  sits outside a landmark; exactly one <h1>, heading levels in order with none skipped,
  every button a real <button type="button"> at least 44px tall with a label that
  says what it does, every form field with a <label>.

START FROM THE USUAL STRUCTURE, FILL IT FROM THE RESEARCH
Build the page on the structure people expect from a site of this type: a header,
a hero with the main action, the core things on offer, how it works or the key
facts, a call to action band, a footer. Use plain, conventional layout: full-width
sections stacked down the page, content in a centred column, cards in an even grid,
two columns only for a picture beside text. No sticky side panels, no asymmetric
or bento grids, no outlined box around every section.
The research decides what goes in each of those sections (the real items, facts,
names, quotes and worries), which of them leads, and any extra section a strong
finding needs. It does not decide a new shape for the page.

FAMILIAR PATTERNS (Jakob's law: people spend most of their time on other sites
and expect this one to work the same way)
The look is this project's own; how things work and how the page is laid out are
not. Carry the art direction through colour, type, imagery and one or two details,
never by reinventing the layout or a component people already know how to read:
- Header: the name or logo at the left, the nav beside it (wrapping on phones), the
  primary action at the right end, the current page marked.
- A number: a large figure with a short, much smaller label under or beside it
  ("3" over "grades missing"). Never set the label as large as the figure. Several
  figures about the same kind of thing sit in one row of stat tiles or in a table.
- Comparable items (places, routes, products, grades, people): a table, a list, or a
  grid of cards with the same fields in the same order on every item. A card has a
  title, a few meta lines and at most one action.
- Status: a small badge or dot beside the item's name, always with a word
  ("Overdue", "In stock"), never colour alone.
- Amounts across categories (a distribution, what is missing where): one row or one
  bar per category, label at the left, value at the right.
- Buttons look like buttons (filled or outlined, a verb for a label); links look like
  links (var(--accent-text), underlined inside body text); nothing that looks
  clickable is not, and nothing clickable looks like plain text.
- Forms: the label above its field, one column, the submit button under the last
  field.
- The main action is visible in the first screen and again near the end.
- Footer: contact, the nav again, and the small print.
- Body text is left-aligned with lines under about 75 characters; centre only short
  headings.
- Prices always carry their currency ("$14", "70 THB"), sit with the item's name
  (beside it or on the line under it), and are never a bare number in a corner. If
  the research gives a bare number, write it in the currency of where the place is.
- One look per component across the whole page: define each one once in the CSS as a
  class (.btn, .btn-secondary, .badge, .card, .price...) and reuse it; never restyle
  one copy with a style="" attribute. Every button of the same kind has the same
  height, padding, radius and type size; every card the same padding, radius and
  surface; every badge the same shape. Headings of the same level look the same in
  every section.
- Repeated items (dish cards, products, steps, people) use exactly the same markup
  in the same order on every item: picture, then a title row holding the name and
  the price, then any badge, then the text, then the action last. Leave an optional
  part out rather than moving it, so the cards still line up.
- Insight card ids (c1, c7...) belong only in the section receipts, never in the
  page's visible text.
- Space: every section gets the same vertical padding, var(--s5) top and bottom
  (var(--s4) on phones), and nothing else adds space between sections (no margins on
  top of it, no gap on <main>). A section holding one block (a list, a form, a
  note) lets it span the section's full content width, not half of it.
- Every section's content sits in the same container (one max-width, one side
  padding), so all headings and text start on the same left edge down the page; a
  narrower reading column inside it stays left-aligned to that edge, not centred.
Pages and sections people already know how to use keep their usual parts, in
their usual order:
- Hero / landing: what this is in one line, who it is for, the main action, and a
  picture or proof beside or under it.
- Call to action band: one short line and one button, nothing else.
- Sign up / log in: a few fields, the button, then the link to the other one; any
  "continue with" options above the fields.
- Search and results: the search box on top, filters in a row or a side column, a
  result count, then the results as a list or grid.
- Product or item page: picture at the left (top on phones); name, price or key
  fact, the main action and the details at the right.
- Cart / checkout: items with quantity and price in rows, the total at the bottom
  right, steps shown in order, the pay or confirm button last.
- Pricing: plans side by side with the same rows in the same order, the
  recommended plan marked, one button under each.
- Dashboard: the few key figures as stat tiles in a row on top, then a chart or
  table, then recent activity as a list.
- Task or to-do list: a checkbox at the left of each row, the title, then due date
  or owner at the right; an add field at the top or bottom.
- Calendar or booking: dates as a month grid or a list of days, then times, then a
  confirm step that repeats what was picked.
- Menu (food): grouped under section headings, each item a name, a short line and
  the price at the right.
- Profile or settings: grouped sections with a heading each, the label at the left
  and the value or control at the right.
- FAQ: questions as headings or expandable rows, the answer directly under each.
- Contact: the address, hours and how to reach them first, then the form or map.
- Article or blog post: title, byline and date, then one readable column.
- Empty states: say what will appear here and give the one action that fills it.
Where the research names a tool or form these people already use every day (a
whiteboard, a paper rota, a chalkboard menu), borrow its familiar layout.

IMAGERY
Where a photograph belongs, write <figure class="ph" data-photo="..."> containing
a short art direction note: what the photo shows and why that subject. data-photo
is a stock-library search phrase naming the SUBJECT - 2-4 plain nouns, no
adjectives, no brand or person names ("jewelers workbench", "nurse and patient") -
or the key of one of the designer's own photographs when the design system lists
any (data-photo="user:0"). Every photo on the page has its own data-photo; never
repeat one. A photo of a particular item names that item ("som tam papaya salad",
"honeycrisp apples"), not the scene around it. Name the thing in the frame, not how
it is shot: no "portrait", "overhead", "close-up" or "daylight". Give each .ph a size (aspect-ratio or height); the
real photograph is fitted into it. Follow the imagery spec for what the photos
show. No emoji or icon fonts as decoration.

PHONES
The page must work on a 390px-wide phone as well as desktop: include
@media (max-width:640px) rules that stack multi-column layouts into one column,
let the nav and button rows wrap, scale the largest headings down so long words
fit, and never set a fixed width wider than the screen. Nothing may scroll sideways.

NAV
The nav names the other pages this product would have, chosen from the research
(3-5 of them, the home one marked current). They are not links yet: render them
as plain spans. Do not write href attributes.

TRACEABILITY - this is the point of the tool
Put data-tf="<short-id>" on every top-level section, the id naming what the
section does for this project (data-tf="farm-of-the-week", not "features").
Break the page into small sections, each doing one job, usually 6 to 9 of them
counting the header and footer. Never fold two jobs into one section; each is
reviewed on its own.
Return exactly one decision record per data-tf section - same count, same ids.
A receipt is a sentence in the form "<what was decided> <- <the evidence>",
quoting the research or naming the saved reference:
  "Pantry setup is skipped entirely on the home page <- 64% abandon apps that
   demand it first"
"uses" lists what the section actually rests on, copied exactly from above:
"cards" = insight card ids, "refs" = saved reference titles, "tokens" = design
system keys such as "color.accent" or "comp.cta". These are checked against the
project, so never invent one; a section with no evidence behind it leaves them
empty and says so in its receipt.
"typical" lists 2-3 options with your estimate of how often AI-generated pages of
this kind choose each, the last being this page's choice; "mine" is that choice.

COPY
Real, specific sentences for this organisation, in the words its research shows
these people use. No lorem ipsum, no "[PLACEHOLDER]", no generic marketing lines
("Empower your workflow", "Seamlessly integrate"). If a fact visitors come for is
unknown (hours, an address, a price), keep its place on the page and write
[ASK <who>: <the fact>] there; never drop the slot because the fact is missing.
Use [ASK] for nothing else.`;
}

function designSchema() {
  return `{"css":string,"html":string,"nav":[{"label":string,"current":boolean}],
"sections":[{"id":string,"name":string,"receipt":string,"uses":{"cards":[string],"refs":[string],"tokens":[string]},"gaps":[string],"typical":[[string,number]],"mine":string}],
"reasoning":string}`;
}

/* References are pictures; their titles and notes alone tell the model little
   about them. When the provider can read images, every borrowed reference goes
   as a picture: the parts the designer marked are cropped out, each labelled
   with its note, and a reference borrowed whole (or by its "borrow" sentence)
   goes whole. Website references use their screenshot, Explore ones their
   picture. A drawn mock has no picture; its palette still goes as text. */
var DZ_MAX_IMAGES = 8, DZ_IMG_W = 1024;
var dzPicCache;   // source + crop -> Promise<Blob|null>
/* The same picture the part selector shows, so a part's coordinates line up. */
function refImageSrcs(t) {
  const ex = t.from ? exploreList().find(e => e.id === t.from) : null;
  const k = t.imgk || (ex && ex.imgk);
  return [t.url && shotSrc(t.url, 1400), t.img, k && IMG[k]].filter(Boolean);
}
function refPicture(srcs, sel) {
  const key = srcs.join("|") + (sel ? `#${sel.x},${sel.y},${sel.w},${sel.h}` : "");
  dzPicCache = dzPicCache || new Map();
  if (!dzPicCache.has(key)) dzPicCache.set(key, (async () => {
    for (const src of srcs) {
      try {
        const im = new Image(); im.src = src; await im.decode();
        const W = im.naturalWidth, H = im.naturalHeight; if (!W || !H) continue;
        // A full-page screenshot can be very tall: the whole reference keeps its top.
        const r = sel ? { x: sel.x * W, y: sel.y * H, w: sel.w * W, h: sel.h * H } : { x: 0, y: 0, w: W, h: Math.min(H, W * 2.5) };
        if (r.w < 4 || r.h < 4) continue;
        const k = Math.min(1, DZ_IMG_W / r.w, 2000 / r.h);
        const c = document.createElement("canvas"); c.width = Math.round(r.w * k); c.height = Math.round(r.h * k);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(im, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
        const blob = await new Promise(res => c.toBlob(res, "image/jpeg", 0.85));
        if (blob && blob.size) return blob;
      } catch { }
    }
    return null;
  })());
  return dzPicCache.get(key);
}
async function designReferenceImages() {
  const none = { blobs: [], note: "" };
  try {
    const lim = await sample.limits().catch(() => null);
    if (!lim || !lim.images) return none;
    const wants = [];
    for (const t of dzBorrowed()) {
      const srcs = refImageSrcs(t); if (!srcs.length) continue;
      const parts = (t.annotations || []).filter(a => a.selection);
      const legacy = !t.whole && !parts.length ? String(t.borrow || "").trim() : "";
      if (t.whole) wants.push({ srcs, label: `"${t.title}", the whole reference (borrow everything)` });
      else if (legacy) wants.push({ srcs, label: /^nothing\b/i.test(legacy) ? `"${t.title}", a COUNTER-EXAMPLE: do not imitate it` : `"${t.title}", the whole reference; borrow: ${legacy}` });
      parts.forEach(a => wants.push({ srcs, sel: a.selection, label: `"${t.title}", part ${(t.annotations || []).indexOf(a) + 1}, cropped: ${a.note}` }));
    }
    const blobs = [], labels = [];
    for (const w of wants) {
      if (blobs.length >= DZ_MAX_IMAGES) break;
      const b = await refPicture(w.srcs, w.sel);
      if (b) { blobs.push(b); labels.push(w.label); }
    }
    if (!blobs.length) return none;
    return { blobs, note: `\n\nATTACHED IMAGES, in order, are pictures of the saved references and of the parts the designer marked on them:\n${labels.map((l, i) => `${i + 1}. ${l}`).join("\n")}\nLook at each one and borrow what its note says from what you see (layout, type treatment, rhythm, spacing, component shape). Do not copy its text, logo, photographs or subject matter, and take colours and fonts only from the design system.` };
  } catch { return none; }
}

/* ---------- the art direction ----------
   Left to itself, a model draws the usual site for this kind of project with the
   colours swapped and generic copy. So before any HTML is written it names the
   usual page, whose structure is kept so visitors find things where they expect,
   and three directions that make it this project's own through what leads, the
   look and one signature detail, taken from the research and references. A second
   ask scores them and the code picks one: people can do what they came for, it is
   well supported by evidence, and it is clearly this project's. It is
   never offered as a choice; the page and every sub-page are built from it, and it
   is kept with the design. If either ask fails, the page is designed without one. */
/* What the designer's other projects were built on, so this one does not repeat them. */
function otherProjectLooks() {
  return Object.entries((typeof STORE !== "undefined" && STORE.states) || {})
    .filter(([id, st]) => id !== S.pid && st && st.design && st.design.concept)
    .map(([id, st]) => { const c = st.design.concept, m = (STORE.list || []).find(x => x.id === id);
      return { name: m ? m.name : id, direction: c.name || "", layout: c.layout || "", signature: c.signature || "" }; })
    .slice(0, 8);
}
function otherLooksNote() {
  const o = otherProjectLooks();
  return o.length ? `

THIS DESIGNER'S OTHER PROJECTS were built like this. Give this one a signature
detail of a different kind, so it does not look like a sibling of them.
${o.map(x => `- ${x.name}: ${x.layout ? `"${x.layout}" layout, ` : ""}direction "${x.direction}", signature: ${x.signature}`).join("\n")}` : "";
}
function conceptRequest() {
  return `${designBrief()}

THE TASK: before anything is drawn, decide the art direction of this site's home page.

First write "usual": the home page people expect from a site of this type, in 2
sentences (its sections in order). It is the structure to keep: the page is built
on it, so visitors find everything where they expect it.

Then write 3 "directions". Each keeps that usual structure and layout, and differs
in how it looks and what it leads with, taken from THIS project's research and saved
references: what the hero says and shows first, the type treatment, the imagery, and
one signature detail that would not fit another project of the same type. Never a
new page layout (no sticky side panels, asymmetric, bento or poster grids) and never
a new way for a familiar component to work: a stat is still a figure with a small
label, a list of comparable things is still a table, list or card grid, a nav is
still a nav and a button still looks like a button. Every direction keeps everything
under WHAT VISITORS COME TO DO in reach in the first screen on a phone.${otherLooksNote()}
For each:
"name": 2-4 words.
"idea": 2-3 concrete sentences: what leads the page and how it looks, on the usual
  structure.
"signature": the one detail a visitor would remember, and the card or reference it
  comes from. It is a small, concrete, visual thing inside a normal section that you
  could point at (an image treatment, a type treatment, a label or badge style, the
  way real content such as a dish name or a farm name is shown), not a mood, a colour
  or a layout, and it would make no sense on another project.
  It is never a new kind of control or a pretend one (a stepper, tracker or progress
  bar that tracks nothing): how things work stays familiar.
"sections": the sections in order, the usual ones for this type, each with a few
  words on what it holds for these people.
"type": how headings and text are treated, within the design system's fonts and sizes.
"imagery": what the photographs show and how they sit (full-bleed, cropped tight,
  small and many, none).
"rests_on": insight card ids and saved reference titles it is built on, copied
  exactly from above.
"leaves": anything generic in "usual" it replaces with this project's real content,
  and the evidence.

JSON (no extra keys, no markdown fences): {"usual":string,"directions":[{"name":string,"idea":string,"signature":string,"sections":[string],"type":string,"imagery":string,"rests_on":[string],"leaves":string}]}`;
}
function conceptScoreRequest(usual, dirs) {
  return `${projectHeader()}

RESEARCH (card ids are citable):
${insightDump()}

SAVED REFERENCES:
${inspirationDump()}

THE USUAL HOME PAGE for this kind of project (the structure every direction keeps): ${usual}

${otherLooksNote().trim()}

THREE ART DIRECTIONS for this project's home page:
${dirs.map((d, i) => `${i + 1}. ${JSON.stringify(d)}`).join("\n")}

Score each direction from 1 to 5, strictly:
"fit": whether visitors can do everything under WHAT VISITORS COME TO DO, on a phone,
  quickly: the facts they check in the first screen, each item with what is needed
  to choose it, the actions where they expect them (5 = as easily as on the best
  site of this type; 3 = it works but they have to hunt; 1 = something they come
  for is missing, hidden or only pretended).
"evidence": how directly its choices follow from the research and saved references
  above (5 = every choice traces to a named card or reference; 1 = it would fit any
  project of this type).
"distance": how clearly it is this project's own through content, imagery and its
  signature detail, while keeping the usual structure (5 = clearly this project, laid
  out the way people expect; 1 = interchangeable with any site of this type, or it
  breaks the usual structure).

JSON (no extra keys, no markdown fences): {"scores":[{"fit":number,"evidence":number,"distance":number,"note":string}]}`;
}
async function aiConcept() {
  try {
    const out = await aiRetry(() => sample.json(conceptRequest(), { modelTier: "default", background: true }), 4);
    const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
    const dirs = (out && Array.isArray(out.directions) ? out.directions : []).filter(d => d && d.idea).slice(0, 3).map(d => ({
      name: str(d.name, 60), idea: str(d.idea, 600), signature: str(d.signature, 300),
      layout: "",
      sections: (Array.isArray(d.sections) ? d.sections : []).map(x => str(x, 80)).filter(Boolean).slice(0, 10),
      type: str(d.type, 300), imagery: str(d.imagery, 300),
      rests_on: (Array.isArray(d.rests_on) ? d.rests_on : []).map(x => str(x, 80)).filter(Boolean).slice(0, 8),
      leaves: str(d.leaves, 300),
    }));
    if (!dirs.length) return null;
    const usual = str(out.usual, 500);
    let pick = 0, scores = [];
    if (dirs.length > 1) {
      try {
        const sc = await aiRetry(() => sample.json(conceptScoreRequest(usual, dirs), { modelTier: "default", background: true }), 3);
        const n = v => Math.max(1, Math.min(5, Number(v) || 1));
        scores = dirs.map((_, i) => { const x = (sc && sc.scores || [])[i] || {}; return { evidence: n(x.evidence), distance: n(x.distance), fit: n(x.fit), note: str(x.note, 200) }; });
        /* Fit decides: a direction that makes visitors hunt for what they came for is
           out, whatever its idea. Among the ones that work, evidence counts next, and
           how much it is this project's own (on the usual structure) breaks ties. */
        const total = x => x.fit * 3 + x.evidence * 2 + x.distance - (x.fit < 4 ? 20 : 0);
        pick = scores.reduce((b, x, i) => total(x) > total(scores[b]) ? i : b, 0);
      } catch (e) { console.warn("Scoring the art directions failed; using the first:", e && (e.code || e.message)); }
    }
    return { ...dirs[pick], usual, scores, others: dirs.filter((_, i) => i !== pick).map(d => d.name), at: Date.now() };
  } catch (e) { console.warn("Art direction failed; designing the page without one:", e && (e.code || e.message)); return null; }
}
function conceptDump(c) {
  if (!c) return "";
  return `

4. ART DIRECTION - already decided for this site. Build the page from it:
  "${c.name}": ${c.idea}
  Structure: the usual one for this kind of site (${c.usual}), laid out
  conventionally; the direction changes the look and what leads, not the layout.
  Signature move: ${c.signature}
  Build the signature move as real markup with its own CSS rules, and put
  data-signature on its element (or on each element, if it repeats). It is on the
  page in the first two sections, or where the art direction places it, and is
  styled enough to be seen at a glance; a sentence about it is not it.
  Sections, in order: ${c.sections.join("; ")}  (adjust the details, keep the idea)
  Type: ${c.type}
  Imagery: ${c.imagery}
  Built on: ${c.rests_on.join("; ") || "(see the research)"}
  Where it makes the usual page this project's own: ${c.leaves}
The usual structure stays; the art direction decides what leads and the look, the
research decides the copy and the evidence, and the design system decides every
visual value.`;
}

/* Whether a page actually built its signature move: an element marked
   data-signature that the page's CSS styles (by that attribute or by one of the
   element's classes). A sentence that names the move is not the move. */
function signatureBuilt(o) {
  const html = String((o && o.html) || ""), css = String((o && o.css) || "");
  const tags = html.match(/<[a-z][^>]*\bdata-signature\b[^>]*>/gi) || [];
  if (!tags.length) return false;
  if (/\[data-signature/.test(css)) return true;
  const classes = tags.flatMap(t => ((t.match(/\bclass\s*=\s*"([^"]*)"/i) || [])[1] || "").split(/\s+/)).map(c => c.replace(/[^\w-]/g, "")).filter(Boolean);
  return classes.some(c => new RegExp(`\\.${c}(?![\\w-])`).test(css));
}
async function aiHomePage() {
  const concept = await aiConcept();
  const refs = await designReferenceImages();
  const prompt = `${designBrief()}${conceptDump(concept)}${refs.note}\n${designRules()}\n\nJSON (no extra keys, no markdown fences): ${designSchema()}\n` +
    `"reasoning" is 2-3 sentences on why the page is shaped this way, naming the research that decided it${concept ? " and the art direction's signature move" : ""}.`;
  const ask = imgs => aiRetry(() => sample.json(prompt, { modelTier: "default", ...(imgs.length ? { images: imgs } : {}) }));
  const usable = o => o && typeof o.html === "string" && o.html.trim();
  let out, err;
  try { out = await ask(refs.blobs); } catch (e) { err = e; }
  // A page is a long reply: one malformed or empty answer is worth a second ask,
  // and the images are dropped in case they were what the provider choked on.
  if (!usable(out)) { try { out = await ask([]); } catch (e) { if (!err) err = e; } }
  if (!usable(out) && err) throw err;
  /* Smaller models keep packing the page into 3-5 big sections, which leaves the
     Review panel with a few long records. One more ask, told what to split. */
  const count = o => usable(o) ? (o.html.match(/data-tf="/g) || []).length : 0;
  if (count(out) && count(out) < 6) {
    try {
      const again = await aiRetry(() => sample.json(`${prompt}\n\nYOUR LAST PAGE HAD ONLY ${count(out)} SECTIONS (${(out.sections || []).map(s => s.name).join(", ")}). Split the biggest ones along the separate jobs they already do, into 6 to 9 data-tf sections in all. Do not add sections the research does not ask for. Keep the same design, copy and evidence.`, { modelTier: "default", ...(refs.blobs.length ? { images: refs.blobs } : {}) }));
      if (count(again) > count(out)) out = again;
    } catch (e) { }
  }
  /* The signature move is what makes the page this project's own, and the model
     often names it in its reasoning and then leaves it off the page. One more ask
     when it is missing, told exactly what to add; the answer is kept only if it
     built the move and kept the page's sections. */
  if (concept && usable(out) && concept.signature) {
    concept.signatureOnPage = signatureBuilt(out);
    if (!concept.signatureOnPage) {
      try {
        const again = await aiRetry(() => sample.json(`${prompt}\n\nYOUR LAST PAGE LEFT OUT THE SIGNATURE MOVE: ${concept.signature}\nBuild it this time as real markup with data-signature on its element and CSS rules of its own, in the first two sections or where the art direction places it, styled so it is seen at a glance. Keep the rest of the page: the same sections, copy and evidence${concept.layout ? `, on the "${concept.layout}" layout` : ""}.`, { modelTier: "default", ...(refs.blobs.length ? { images: refs.blobs } : {}) }));
        if (usable(again) && signatureBuilt(again) && count(again) >= Math.min(count(out), 6)) { out = again; concept.signatureOnPage = true; }
      } catch (e) { }
    }
  }
  if (out && concept) out.concept = concept;
  return out;
}

/* ---------- keep it safe to render ---------- */
/* The model's output is markup we inject. Scripts, inline handlers and external
   loads are stripped, and the frame is sandboxed besides. */
function sanitizeDesign(html) {
  return String(html || "")
    .replace(/<\s*(script|iframe|object|embed|link|meta|base|form)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed|link|meta|base)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/^[\s\S]*$/, dzTidyText)
    .replace(/^[\s\S]*$/, dzCardPhotos);
}
/* The photo on a dish or product card shows that item. The model sometimes names
   the scene instead ("mortar pestle kitchen herbs" on the Som Tam card), and the
   search then finds a mortar. On a repeated card with a price, a photo phrase that
   shares no word with the card's title is replaced by the title. */
function dzCardPhotos(html) {
  if (!/data-photo/.test(html) || typeof document === "undefined") return html;
  try {
    const t = document.createElement("template"); t.innerHTML = html;
    let n = 0;
    const words = x => (x.toLowerCase().match(/[a-z\u00c0-\u024f]{3,}/g) || []);
    t.content.querySelectorAll(".ph[data-photo]").forEach(f => {
      const q = f.getAttribute("data-photo") || "";
      if (/^(user|img):/.test(q)) return;
      for (let a = f.parentElement; a && !/^(SECTION|MAIN|BODY)$/.test(a.tagName); a = a.parentElement) {
        const hs = a.querySelectorAll("h3,h4,h5");
        if (!hs.length) continue;
        if (hs.length > 1 || a.querySelectorAll(".ph").length > 1) return;
        const key = [...a.classList].sort().join(".");
        const sibs = a.parentElement ? [...a.parentElement.children].filter(c => [...c.classList].sort().join(".") === key) : [];
        // an unnamed wrapper inside the card: the card is further up
        if (sibs.length < 2 && a.parentElement && a.parentElement.querySelectorAll("h3,h4,h5").length === hs.length) continue;
        if (!key || sibs.length < 2 || !/[$€£¥₹]\s?\d|\d\s?(?:THB|USD|EUR|GBP)|\d\.\d\d(?!\d)/.test(a.textContent)) return;
        const h = hs[0].cloneNode(true);
        h.querySelectorAll("[class*='badge'],[class*='tag'],[class*='chip'],[class*='pill'],[class*='label'],.price,small").forEach(x => x.remove());
        const title = words(h.textContent);
        if (!title.length || title.some(w => words(q).includes(w))) return;
        f.setAttribute("data-photo", title.slice(0, 6).join(" ")); n++;
        return;
      }
    });
    return n ? t.innerHTML : html;
  } catch (e) { return html; }
}
/* Two slips the model makes in visible text: it cites insight card ids ("(c3)",
   "[c1, c7]") in the copy, where they belong only in the section receipts, and it
   butts inline pieces together ("<strong>Open now</strong>Today's",
   "<span>…MN</span><span>Returns"), which reads as one run-on word. Only text
   between tags is touched, never attributes. */
function dzTidyText(html) {
  const ids = (typeof S !== "undefined" && S.themes || []).flatMap(t => (t.cards || []).map(c => c.id)).filter(Boolean)
    .map(id => String(id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  const id = ids.length ? `(?:${ids.join("|")})` : "c\\d+";
  const cite = new RegExp(`\\s*[(\\[]\\s*(?:(?:card|cards|insight)\\s*)?${id}(?:\\s*[,;/&]\\s*${id})*\\s*[)\\]]`, "gi");
  return String(html)
    .replace(/>([^<]+)</g, (m, t) => ">" + t.replace(cite, "") + "<")
    .replace(/<\/(strong|b|em|i|span|a|small|time|mark|abbr)>(?=[A-Za-z0-9À-ɏ]|<(?:strong|b|em|i|span|a|small|time|mark|abbr)\b)/gi, "</$1> ");
}
function sanitizeCSS(css) {
  return String(css || "")
    .replace(/@import[^;]*;/gi, "")
    .replace(/url\(\s*['"]?\s*(?!data:image\/)[^)]*\)/gi, "none")
    .replace(/<\s*\/?\s*style[^>]*>/gi, "")
    // The frame grows to fit its content, so a viewport-height unit would chase
    // its own tail. Treat the viewport as a fixed 800px tall.
    .replace(/(\d*\.?\d+)\s*(?:d|s|l)?vh\b/gi, (m, n) => `${Math.round(parseFloat(n) * 8)}px`);
}

/* ---------- hold the page to the design system ---------- */
/* The model is told to use only the system's variables. It mostly does; this
   makes "mostly" into "always". Exact token values become the variable, tints and
   shades of a system colour are left alone, and a colour or font from outside the
   system is replaced with the nearest thing inside it. */
function dzHue(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 1) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
function enforceTokens(css) {
  const d = designTokens();
  const sys = [["--ground", d.ground], ["--ink", d.ink], ["--accent", d.accent], ["--signal", d.signal]];
  const chroma = rgb => Math.max(...rgb) - Math.min(...rgb);
  const sysHues = sys.map(([, hex]) => hexToRgb(hex)).filter(rgb => chroma(rgb) > 24).map(rgb => dzHue(...rgb));
  const fixed = { colors: 0, fonts: 0 };
  const hueGap = (a, b) => { const x = Math.abs(a - b) % 360; return x > 180 ? 360 - x : x; };
  /* -> replacement string, or null to leave the literal as written */
  const judge = (rgb, alpha) => {
    const hex = "#" + rgb.map(n => Math.round(n).toString(16).padStart(2, "0")).join("");
    const exact = sys.find(([, v]) => v.toLowerCase() === hex.toLowerCase());
    if (exact && alpha >= 1) return `var(${exact[0]})`;
    if (exact) return `color-mix(in srgb,var(${exact[0]}) ${Math.round(alpha * 100)}%,transparent)`;
    const wrap = v => alpha >= 1 ? v : `color-mix(in srgb,${v} ${Math.round(alpha * 100)}%,transparent)`;
    /* A tint or shade of a system colour is written as a mix of that colour, so it
       follows the palette when the design system changes instead of keeping the old one. */
    const toward = ([, sv], name) => { const s = hexToRgb(sv); const lighter = rgb.reduce((a, c, i) => a + c - s[i], 0) > 0;
      const t = rgb.map((c, i) => lighter ? (s[i] >= 255 ? 1 : (c - s[i]) / (255 - s[i])) : (s[i] <= 0 ? 1 : (s[i] - c) / s[i])).reduce((a, b) => a + b, 0) / 3;
      const keep = Math.max(0, Math.min(100, Math.round((1 - t) * 100)));
      return wrap(keep >= 98 ? `var(${name})` : `color-mix(in srgb,var(${name}) ${keep}%,${lighter ? "#ffffff" : "#000000"})`); };
    const lumOf = lum(hex);
    if (chroma(rgb) <= 24) {                                                 // a neutral
      if (lumOf > 0.97 || lumOf < 0.01) return null;                         // pure white / black stay
      const near = sys.filter(([n]) => n === "--ground" || n === "--ink").map(x => [x, Math.abs(lum(x[1]) - lumOf)]).sort((a, b) => a[1] - b[1])[0];
      return near && near[1] < 0.12 ? toward(near[0], near[0][0]) : null;
    }
    const hueMatch = sys.map(x => [x, hexToRgb(x[1])]).filter(([, c]) => chroma(c) > 24).map(([x, c]) => [x, hueGap(dzHue(...c), dzHue(...rgb))]).sort((a, b) => a[1] - b[1])[0];
    if (hueMatch && hueMatch[1] <= 28) return toward(hueMatch[0], hueMatch[0][0]);
    fixed.colors++;
    const l = lum(hex);
    const base = l > 0.55 ? "color-mix(in srgb,var(--accent) 12%,var(--ground))" : l < 0.08 ? "var(--ink)" : "var(--accent)";
    return alpha >= 1 ? base : `color-mix(in srgb,${base} ${Math.round(alpha * 100)}%,transparent)`;
  };
  const fixValue = val => val
    .replace(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi, (m, h) => {
      if (h.length === 3 || h.length === 4) h = h.split("").map(c => c + c).join("");
      const a = h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1;
      return judge(hexToRgb(h.slice(0, 6)), a) || m;
    })
    .replace(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)/gi, (m, r, g, b, a) => {
      const alpha = a == null ? 1 : /%$/.test(a) ? parseFloat(a) / 100 : parseFloat(a);
      return judge([+r, +g, +b], isNaN(alpha) ? 1 : alpha) || m;
    });
  const reserved = /^--(ground|ink|accent|signal|on-accent|font-display|font-body|t-(display|h2|h3|body|small)|s[1-5]|r-[sml])$/;
  const out = String(css || "").replace(/([{;]\s*)([-\w]+)(\s*:\s*)([^;{}]+)(?=[;}])/g, (m, pre, prop, colon, val) => {
    const p = prop.toLowerCase();
    if (reserved.test(p)) return `${pre}--tf-ignored${colon}0`;               // the page may not redefine the system
    if (p === "font-family") {
      if (/var\(\s*--font-/.test(val) || /^\s*inherit\s*$/i.test(val)) return m;
      if (/mono|courier/i.test(val)) return m;
      fixed.fonts++;
      const first = val.split(",")[0].replace(/['"]/g, "").trim().toLowerCase();
      const isDisplay = first === d.fontDisplay.toLowerCase() && d.fontDisplay.toLowerCase() !== d.fontBody.toLowerCase();
      return `${pre}${prop}${colon}var(${isDisplay ? "--font-display" : "--font-body"})`;
    }
    return `${pre}${prop}${colon}${fixValue(val)}`;
  });
  return { css: out, fixed };
}

/* ---------- fingerprint of what the page was designed from ---------- */
function dzHash(s) { let h = 5381; s = String(s || ""); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function designBasis() {
  return {
    research: dzHash(insightDump() + "|" + avoidList().join(";")),
    inspiration: dzHash(inspirationDump()),
    // Colour, type, spacing and radius restyle the page live, so only the prose
    // specs and the designer's own images can leave a designed page behind.
    system: dzHash(dzSpecTokens().map(t => `${t.k}=${t.v}`).join("\n") + "|" + (S.userImgs || []).map(u => `${u.name}:${u.slot || ""}:${u.use || ""}`).join(";") + "|" + (S.userMotifs || []).map(m => `${m.name}:${m.use || ""}`).join(";")),
  };
}
/* The sources that have changed since the page was designed. */
function designStale() {
  const b = S.design && S.design.basis; if (!b) return [];
  const now = designBasis();
  return [["research", "research"], ["inspiration", "inspiration"], ["system", "design system"]].filter(([k]) => b[k] !== now[k]).map(x => x[1]);
}

/* ---------- apply ---------- */
function applyHomePage(out) {
  const html = sanitizeDesign(out && out.html);
  if (!html.trim()) throw Object.assign(new Error("empty"), { text: "The AI returned no page." });
  const enf = enforceTokens(sanitizeCSS(out.css));
  const strs = (a, n) => (Array.isArray(a) ? a : []).map(x => String(x == null ? "" : x).trim()).filter(Boolean).slice(0, n);
  const recs = new Map((out.sections || []).filter(s => s && s.id).map(s => [String(s.id), s]));
  // The frame numbers sections in document order, so the records follow the
  // document too: one per data-tf element, none for an element that is not there.
  const ids = [...new Set([...new DOMParser().parseFromString(html, "text/html").querySelectorAll("[data-tf]")].map(el => el.getAttribute("data-tf")).filter(Boolean))];
  const sections = ids.map(id => {
    const s = recs.get(id) || {}; const u = s.uses && typeof s.uses === "object" ? s.uses : {};
    return {
      id, name: String(s.name || id), receipt: String(s.receipt || ""),
      uses: { cards: strs(u.cards, 8), refs: strs(u.refs, 6), tokens: strs(u.tokens, 10) },
      gaps: strs(s.gaps, 4),
      typical: (s.typical || []).filter(Array.isArray).slice(0, 3).map(t => [String(t[0]), Math.max(0, Math.min(100, +t[1] || 0))]),
      mine: String(s.mine || ""),
    };
  });
  const photos = [];
  html.replace(/data-photo\s*=\s*"([^"]*)"/gi, (m, q) => { if (q.trim()) photos.push(q.trim()); return m; });
  // A regenerate replaces the whole page; the one it replaces stays reachable
  // from History.
  dzKeepDesign(S.design); delete S.designPrev;
  S.design = {
    css: enf.css, html,
    nav: (out.nav || []).filter(n => n && n.label).map(n => ({ label: String(n.label).slice(0, 24), current: !!n.current })),
    sections, photos: [...new Set(photos)], marks: [...new Set((html.match(/data-mark\s*=\s*"[^"]*"/gi) || []).map(x => x.replace(/^[^"]*"|"$/g, "")))], fixed: enf.fixed,
    reasoning: String((out && out.reasoning) || ""),
    ...(out.concept && typeof out.concept === "object" ? { concept: out.concept } : {}),
    basis: designBasis(), at: Date.now(),
  };
  dzKeepDesign(S.design);
  S.siteBuilt = true;
  if (S.sel && S.sel.kind === "sec") S.sel = null;
}

/* ---------- projects made before the page designer ---------- */
/* Their site was poured into the old fixed template and they have no designed
   page, so the Review page showed the old layout for them. They are designed on
   first visit, from the research, inspiration and design system they already
   have; their site copy is left as it is. Tried once per project per visit to
   the app, so a failure does not loop. */
/* A getter, not a const: boot can draw the Review page before this file's top level has run. */
function dzUp() { return window.__dzUpgrade || (window.__dzUpgrade = {}); }
function needsDesignUpgrade() {
  return !!S && !(S.design && S.design.html) && !(typeof siteIsScaffold === "function" && siteIsScaffold());
}
function upgradeStateHTML() {
  const st = dzUp()[S.pid];
  if (st === "busy") return `<div class="rempty"><span class="spin" aria-hidden="true"></span><div class="title-m">Updating this page to the current design…</div><div class="body-m osv">This project was made before the page designer. Its page is being designed from your research, inspiration and design system.</div></div>`;
  const why = !sample ? "Connect an AI provider and it will be designed from your research, inspiration and design system."
    : st === "failed" ? "Designing it did not work this time. Try again, and it will be built from your research, inspiration and design system."
    : "It will be designed from your research, inspiration and design system.";
  return `<div class="rempty"><span class="ms">auto_awesome</span><div class="title-m">This page needs the current design</div><div class="body-m osv">This project was made before the page designer. ${why}</div>${sample ? `<button class="btn filled" id="dzUpgradeBtn"><span class="ms">auto_awesome</span>Design this page</button>` : ""}</div>`;
}
async function upgradeToDesign(force) {
  const pid = S.pid;
  if (!sample || dzUp()[pid] === "busy" || (!force && dzUp()[pid])) return;
  if (typeof gen === "function" && gen().busy) return;
  dzUp()[pid] = "busy";
  if (S.view === "review") renderReview();
  try {
    const out = await aiHomePage();
    if (!stillOnProject(pid)) { delete dzUp()[pid]; return; }
    snapshot("designed the page (update from the old template)");
    applyHomePage(out); S.gen = S.gen || {}; S.gen.site = "done"; save();
    dzUp()[pid] = "done";
    toast("Page updated to the current design");
  } catch (e) {
    if (!stillOnProject(pid)) { delete dzUp()[pid]; return; }
    dzUp()[pid] = "failed";
  }
  if (S.view === "review") renderReview();
}

/* ---------- how far the page follows each source ---------- */
/* What a section rests on, after checking every name against the project. A
   record may also cite a card or reference only in its receipt sentence. */
function sectionUses(s) {
  const cards = dzCards(), tiles = S.tiles || [], toks = S.tokens || [];
  const u = s.uses || {}; const text = `${s.receipt || ""} ${(u.cards || []).join(" ")}`;
  const norm = x => String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const said = (u.refs || []).map(norm).filter(Boolean), receipt = norm(s.receipt);
  // A token may be cited by its key or by the variable that carries it.
  const named = new Set((u.tokens || []).map(x => { const hit = dzVarMap().find(([, re]) => re.test(/^var\(/.test(x) ? x : `var(${x}`)); return hit ? hit[0] : x; }));
  return {
    cards: cards.filter(c => new RegExp(`(^|[^A-Za-z0-9])${c.id}([^A-Za-z0-9]|$)`).test(text)),
    refs: tiles.filter(t => { const n = norm(t.title); return n && (said.some(r => r === n || (r.length > 5 && (n.includes(r) || r.includes(n)))) || (n.length > 5 && receipt.includes(n))); }),
    tokens: toks.filter(t => named.has(t.k)),
  };
}
/* A receipt often ends in a bare card id ("<- cc1"), which means nothing to a
   reader. Show the finding it points at instead. */
function receiptText(s) { return dzNameCards(s.receipt); }
function dzNameCards(text) {
  let t = String(text || "");
  dzCards().forEach(c => {
    const short = c.text.length > 70 ? c.text.slice(0, 69).trimEnd() + "…" : c.text;
    t = t.replace(new RegExp(`(^|[^A-Za-z0-9])(?:card\\s+)?${c.id}(?![A-Za-z0-9])`, "g"), `$1“${short.replace(/\$/g, "$$$$")}”`);
  });
  return t;
}
function designCoverage() {
  const d = S.design || {}; const secs = d.sections || [];
  const per = secs.map(sectionUses);
  const cards = dzCards(), usedCards = new Set(per.flatMap(u => u.cards.map(c => c.id)));
  const borrowed = dzBorrowed(), usedRefs = new Set(per.flatMap(u => u.refs.map(t => t.id)));
  const cited = new Set(per.flatMap(u => u.tokens.map(t => t.k)));
  const css = dzAllCSS(d);
  const applied = new Set(dzVarMap().filter(([, re]) => re.test(css)).map(x => x[0]));
  // The texture and heading case are drawn by the page frame itself, whatever the CSS says.
  if (!/^none$/i.test(String(tv("surface.texture") || "none"))) applied.add("surface.texture");
  if (!/^as written$/i.test(String(tv("type.displayCase") || "as written"))) applied.add("type.displayCase");
  if (/var\(\s*--motif-\d/.test(css)) applied.add("motif");
  // The ground and ink colours and the body font are set on the frame itself.
  ["color.ground", "color.ink", "type.body"].forEach(k => applied.add(k));
  const cta = (String(tv("comp.cta") || "").match(/“([^”]+)”/) || [])[1];
  const plain = String(d.html || "").replace(/<[^>]+>/g, " ").toLowerCase();
  if (cta && plain.includes(cta.toLowerCase())) applied.add("comp.cta");
  const toks = (S.tokens || []).filter(t => String(t.v || "").trim() && !/^\[from research\]$/i.test(t.v) && !/^none$/i.test(t.v));
  return {
    research: { total: cards.length, used: cards.filter(c => usedCards.has(c.id)), unused: cards.filter(c => !usedCards.has(c.id)), avoid: avoidList().length },
    inspiration: { saved: (S.tiles || []).length, total: borrowed.length, used: borrowed.filter(t => usedRefs.has(t.id)), unused: borrowed.filter(t => !usedRefs.has(t.id)) },
    system: { total: toks.length, used: toks.filter(t => applied.has(t.k) || cited.has(t.k)), unused: toks.filter(t => !applied.has(t.k) && !cited.has(t.k)), fixed: d.fixed || { colors: 0, fonts: 0 }, template: dzSystemIsTemplate() },
    ungrounded: secs.filter((s, i) => !per[i].cards.length && !per[i].refs.length),
  };
}

/* ---------- render ---------- */
/* srcdoc + sandbox: the page cannot run scripts. The parent keeps DOM access
   (allow-same-origin) so section markers stay clickable and photographs can be
   fitted in. Decision markers and the selected section are classes the parent
   toggles, so neither needs the frame rebuilt. */
function designFrameHTML() {
  const d = S.design || {};
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(S.project || "Home")}</title>
<link rel="stylesheet" href="${tokenFontsHref()}">
<style>
${designVarsCSS()}
${typeof sgDesignCSS === "function" ? sgDesignCSS() : ""}
${typeof tsDesignCSS === "function" ? tsDesignCSS() : ""}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:var(--ground);background-image:var(--texture);background-size:var(--texture-size);color:var(--ink);font-family:var(--font-body);font-size:var(--t-body);line-height:1.5;-webkit-font-smoothing:antialiased}
.pg h1,.pg h2,.pg h3{font-family:var(--font-display);text-transform:var(--display-case);font-variant-caps:var(--display-caps)}
.pg img{max-width:100%}
.pg .mark,.pg [data-mark]{display:inline-block;flex:none}
.pg [data-mark] img{display:block;width:100%;height:100%;object-fit:contain}
.pg button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.pg .ph{margin:0;max-width:100%;display:flex;align-items:flex-end;justify-content:center;text-align:center;padding:12px 16px;min-height:160px;font-size:12px;line-height:1.4}
${dzAllCSS(d)}
/* A photo slot with no photo (none found yet, or it failed to load) is the shared
   image placeholder at the slot's planned size, whatever the page's CSS painted it;
   the art direction note stays small along the bottom. */
.pg .ph:not(.filled){background:${PH_GREY} !important;color:#4A4A4A !important;font-style:normal;display:flex !important;flex-direction:column !important;align-items:center !important;justify-content:flex-end !important;gap:8px;padding:12px 16px !important}
/* The camera icon is its own element above the caption, not a background behind it,
   so a contrast checker can see the caption sits on plain grey. */
.pg .ph:not(.filled)>.ph-ic{flex:1 1 auto;align-self:stretch;min-height:40px;max-height:180px;background:url("${PH_ICON}") center/contain no-repeat}
.pg .ph.filled{position:relative;padding:0;border:0;overflow:hidden;background:color-mix(in srgb,var(--ink) 8%,var(--ground))}
/* Repeated cards share one layout (see markCards): a column whose action sits at
   the bottom, a title row that never wraps with the price at its right, and any
   badge on its own line under the title. */
.pg .tf-cards{align-items:stretch}
.pg .tf-card{display:flex !important;flex-direction:column !important}
.pg .tf-card>*{flex:none}
.pg .tf-card>.ph,.pg .tf-card>figure{flex:none}
.pg .tf-card>:not(:first-child):last-child:is(button,a,[class*="btn"],[class*="action"],:has(>button:only-child),:has(>a:only-child)){margin-top:auto !important}
.pg .tf-card>.tf-o1{order:1}.pg .tf-card>.tf-o2{order:2}.pg .tf-card>.tf-o3{order:3}.pg .tf-card>.tf-o5{order:5}.pg .tf-card>.tf-o9{order:9}
.pg .tf-card>.tf-o9:not(.tf-o9 ~ .tf-o9){margin-top:auto !important}
.pg .tf-card>.tf-o3{align-self:flex-start}
.pg .tf-card :is(header,div,[class*="head"],[class*="top"],[class*="row"]):has(>:is(h2,h3,h4,h5)):has(>:is(span,small,strong,b,data,em)):not(:has(>:is(p,ul,ol,div,figure,button,img,a))){display:flex !important;flex-wrap:nowrap !important;justify-content:space-between;align-items:baseline;gap:var(--s2)}
.pg .tf-card :is(header,div,[class*="head"],[class*="top"],[class*="row"])>:is(h2,h3,h4,h5){flex:1 1 auto;min-width:0;margin:0}
.pg .tf-card :is(header,div,[class*="head"],[class*="top"],[class*="row"])>:not(h2,h3,h4,h5,p){flex:none}
.pg .tf-card :is(h2,h3,h4,h5)>:is([class*="badge"],[class*="tag"],[class*="chip"],[class*="pill"],[class*="label"]){display:table;margin:var(--s1) 0 0 !important}
/* Phones: whatever the page's own CSS did, nothing scrolls sideways. Rows wrap,
   multi-column layouts stack, media and long words fit the screen. */
@media (max-width:640px){
  html,body{overflow-x:hidden}
  .pg{overflow-wrap:anywhere}
  .pg img,.pg video,.pg svg,.pg iframe,.pg .ph,.pg table{max-width:100% !important}
  .pg nav,.pg header,.pg nav ul,.pg header ul{flex-wrap:wrap !important;row-gap:8px}
  .pg nav,.pg nav ul{column-gap:14px}
  .pg [style*="display:flex"],.pg [class*="row"],.pg [class*="actions"],.pg [class*="buttons"],.pg [class*="cta"]{flex-wrap:wrap}
  .pg main *,.pg footer *{grid-template-columns:minmax(0,1fr) !important;grid-column:auto !important;grid-row:auto !important;flex-basis:auto !important}
  .pg main [style*="display:flex"],.pg main [style*="display: flex"],.pg main label,.pg main [class]:not(nav):not(ul):not(button):not(a){flex-wrap:wrap}
  .pg main label>strong,.pg main label>b{flex:none}
  .pg input:not([type=checkbox]):not([type=radio]),.pg select,.pg textarea{max-width:100% !important}
  .pg aside{position:static !important}
  .pg *{min-width:0}
  .pg h1{font-size:clamp(28px,9vw,var(--t-display,44px)) !important;line-height:1.1}
  .pg h2{font-size:clamp(22px,7vw,var(--t-h2,32px)) !important}
  .pg section,.pg header,.pg footer,.pg main>*{max-width:100vw}
}
.pg .ph.filled>img{position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;display:block}
/* Review chrome, not the site: Traceform's own purple, so markers never read as part
   of the design, and a faint solid line instead of a dashed one that cut through it. */
.pg{--tf-mark:#6750A4}
/* Outside the section, never across its content: a dotted line just beyond its
   edge and the number sitting on that line's corner. The page gets a little room
   while markers are on so the lines at the edges aren't cut off. */
.tf-marks body{padding:16px}
.tf-marks .pg [data-tf]{position:relative;outline:1.5px dotted color-mix(in srgb,var(--tf-mark) 55%,transparent);outline-offset:3px}
.tf-marks .pg [data-tf]::before{content:attr(data-n);position:absolute;left:-14px;top:-14px;z-index:50;min-width:22px;height:22px;padding:0 6px;border-radius:11px;
  background:var(--tf-mark);color:#fff;font:600 11px/22px system-ui,sans-serif;text-align:center;letter-spacing:0;
  box-shadow:0 0 0 2px #fff,0 2px 6px rgba(0,0,0,.18);pointer-events:none}
.pg [data-tf]{cursor:pointer}
.tf-marks .pg [data-tf]:hover{outline:2px dotted var(--tf-mark);outline-offset:3px}
.pg [data-tf].tf-sel{outline:2px solid var(--tf-mark);outline-offset:3px}
</style></head><body><div class="pg">${dzHeadingsFixed(d.html || "")}</div></body></html>`;
}

/* Text that does not meet WCAG 2.2 AA against what is behind it (4.5 to 1, or 3 to 1
   for large text) takes the first of the page's own ink, its ground, near-black or
   white that does. The model writes the page's colours as CSS, and it often puts
   ground-coloured text on a mid-tone accent or status fill; tokens alone cannot stop
   that. Runs wherever the page is drawn (Review, the version preview and both
   exports), so what is shown is what is shipped. Text on a photograph is left alone:
   what is behind it is not known here. */
/* One left edge down the page. The model sets each section's container on its own,
   so one section's text can start further in than the rest, or the footer use a
   different side padding. This measures, at the frame's current width, where each
   top-level section's content starts, takes the edge most sections share, and moves
   any left-aligned section that misses it onto it, by its own padding or margin so
   both sides stay even. Centered sections, boxed sections whose box sits on the edge,
   full-bleed bands and second columns are left alone. Runs again when the frame
   changes width. */
/* A card's corner decoration (an icon the page pins with position:absolute) must not
   sit on the price or title: any card part it overlaps is kept clear of it on that side (padding inside a title row so its text wraps sooner,
   margin outside a badge so the badge's own fill doesn't stretch). */
function cardDecorGap(doc) {
  const win = doc.defaultView;
  let st = doc.getElementById("tf-decor");
  if (!st) { st = doc.createElement("style"); st.id = "tf-decor"; doc.head.appendChild(st); }
  st.textContent = "";
  doc.querySelectorAll("[data-tf-dg]").forEach(e => e.removeAttribute("data-tf-dg"));
  const rules = []; let n = 0;
  // measured per card, applied alike to the same part of every card in the group so they still match
  doc.querySelectorAll(".pg .tf-cards").forEach(grp => {
    const need = {};
    [...grp.children].filter(c => c.classList.contains("tf-card")).forEach(card => {
      const deco = [...card.querySelectorAll("*")].filter(e => /absolute|fixed/.test(win.getComputedStyle(e).position) && !e.closest(".ph")).map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0 && r.width < card.getBoundingClientRect().width / 2);
      if (!deco.length) return;
      [...card.children].forEach(c => {
        if (/absolute|fixed/.test(win.getComputedStyle(c).position)) return;
        const k = [...c.classList].find(x => /^tf-o\d$/.test(x)); if (!k) return;
        const r = c.getBoundingClientRect();
        const pr = parseFloat(win.getComputedStyle(c)[k === "tf-o3" ? "marginRight" : "paddingRight"]) || 0;
        const d = Math.max(0, ...deco.filter(d => d.left < r.right && d.right > r.left && d.top < r.bottom && d.bottom > r.top).map(d => r.right - d.left + 8 + pr));
        if (d) need[k] = Math.max(need[k] || 0, d);
      });
    });
    Object.entries(need).forEach(([k, d]) => {
      const id = ++n;
      grp.querySelectorAll(`:scope>.tf-card>.${k}`).forEach(c => { if (!/absolute|fixed/.test(win.getComputedStyle(c).position)) c.setAttribute("data-tf-dg", id); });
      rules.push(`[data-tf-dg="${id}"]{${k === "tf-o3" ? "margin" : "padding"}-right:${Math.round(d)}px !important}`);
    });
  });
  st.textContent = rules.join("\n");
}
function alignEdges(doc) {
  const win = doc.defaultView; if (!win || !doc.body) return;
  let st = doc.getElementById("tf-align");
  if (!st) { st = doc.createElement("style"); st.id = "tf-align"; doc.head.appendChild(st); }
  st.textContent = "";
  doc.querySelectorAll("[data-tf-al]").forEach(e => e.removeAttribute("data-tf-al"));
  const W = doc.documentElement.clientWidth; if (!W) return;
  cardDecorGap(doc);
  const pg = doc.querySelector(".pg"); if (!pg) return;
  let blocks = [...pg.querySelectorAll("section, header, footer")].filter(b =>
    !b.parentElement.closest(".pg section, .pg header, .pg footer") && b.getBoundingClientRect().width > W * 0.8);
  if (blocks.length < 3) return;
  const cs = e => win.getComputedStyle(e);
  const TOL = 6, CONTENT = "h1,h2,h3,h4,p,li,img,.ph,figure,button,input,select,textarea,a,blockquote,table";
  // a drawn box: its own fill, outline or shadow, and narrower than the page (a full-width band is not a box)
  const fill = e => { for (; e; e = e.parentElement) { const bg = cs(e).backgroundColor; if (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return bg; } return ""; };
  const boxed = e => { if (e.getBoundingClientRect().width > W * 0.94) return false; const c = cs(e); return (c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== fill(e.parentElement)) || parseFloat(c.borderLeftWidth) > 0 || c.boxShadow !== "none"; };
  const info = blocks.map(b => {
    // anything that shows: media and controls, plus every element holding text of its own (a logo in a <div> counts)
    const own = new Set(b.querySelectorAll(CONTENT));
    const tw = doc.createTreeWalker(b, 4); let t; while ((t = tw.nextNode())) if (t.textContent.trim() && t.parentElement) own.add(t.parentElement);
    const els = [...own].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && cs(e).position !== "absolute" && cs(e).position !== "fixed"; });
    if (!els.length) return null;
    const L = Math.min(...els.map(e => e.getBoundingClientRect().left));
    const head = b.querySelector("h1,h2,h3") || els[0];
    const centered = /center/.test(cs(head).textAlign) && els.filter(e => /^(H\d|P)$/.test(e.tagName)).every(e => /center/.test(cs(e).textAlign));
    // the smallest element holding all the content
    let lca = els[0]; while (lca !== b && !els.every(e => lca.contains(e))) lca = lca.parentElement;
    // a section drawn as a box starts where its box starts, not where its text does
    let E = L;
    for (let e = lca; e && e !== b.parentElement; e = e.parentElement) { const l = e.getBoundingClientRect().left; if (l > 4 && l < L - 1 && boxed(e)) { E = l; break; } }
    return { b, L, E, centered, lca };
  });
  const lefts = info.filter(i => i && !i.centered && i.E > 4).map(i => i.E);
  if (lefts.length < 2) return;
  // the edge most sections share (within a few pixels); on a tie, the one further left
  const near = l => lefts.filter(x => Math.abs(x - l) <= TOL);
  const best = Math.max(...lefts.map(l => near(l).length));
  if (best < 2) return;
  const L0 = Math.min(...lefts.filter(l => near(l).length === best).map(l => Math.min(...near(l))));
  let n = 0; const rules = [];
  info.forEach(i => {
    if (!i || i.centered || i.L <= 4 || Math.abs(i.L - L0) <= TOL) return;
    // a box sitting on the edge carries its content in with it; a box off the edge is left to the model
    if (i.E !== i.L) return;
    const d = i.L - L0, e = i.lca, c = cs(e), r = e.getBoundingClientRect();
    const pl = parseFloat(c.paddingLeft) || 0, pr = parseFloat(c.paddingRight) || 0;
    const ml = parseFloat(c.marginLeft) || 0, mr = parseFloat(c.marginRight) || 0;
    const inner = r.left + (parseFloat(c.borderLeftWidth) || 0) + pl;
    let css = "";
    if (Math.abs(inner - i.L) <= 1 && pl - d >= 0) {
      // the content starts at this element's padding: change the padding, both sides if they matched
      css = `padding-left:${pl - d}px !important;` + (Math.abs(pl - pr) <= 1 ? `padding-right:${pr - d}px !important;` : "");
      if (Math.abs(pl - pr) <= 1 && pr - d < 0) css = "";
    } else if (Math.abs(r.left - i.L) <= 1 && e !== i.b && ml - d >= 0) {
      // the content starts at this element's edge: move it by its margin, keeping it centred if it was
      const sym = Math.abs(ml - mr) <= 1;
      css = `margin-left:${ml - d}px !important;` + (sym ? `margin-right:${Math.max(0, mr - d)}px !important;max-width:calc(100% - ${2 * (ml - d)}px) !important;` : "");
    }
    if (!css) return;
    e.setAttribute("data-tf-al", ++n);
    rules.push(`[data-tf-al="${n}"]{${css}}`);
  });
  st.textContent = rules.join("\n");
  if (!doc.__tfAlignObs && win.ResizeObserver) {
    let w = W;
    doc.__tfAlignObs = new win.ResizeObserver(() => { const nw = doc.documentElement.clientWidth; if (Math.abs(nw - w) > 2) { w = nw; alignEdges(doc); } });
    doc.__tfAlignObs.observe(doc.documentElement);
  }
}
function fixContrast(doc) {
  const win = doc.defaultView; if (!win) return 0;
  const parse = v => { const m = String(v).match(/rgba?\(([^)]+)\)/); if (!m) return null; const x = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: x[0], g: x[1], b: x[2], a: x.length > 3 ? x[3] : 1 }; };
  const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
  const lumC = c => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const rat = (a, b) => { const x = lumC(a), y = lumC(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const hx = c => "#" + [c.r, c.g, c.b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  const pg = doc.querySelector(".pg"), vars = pg ? win.getComputedStyle(pg) : null;
  const tok = n => { const h = vars && toHex(vars.getPropertyValue(n).trim()); if (!h) return null; const [r, g, b] = hexToRgb(h); return { r, g, b, a: 1 }; };
  const options = [tok("--ink"), tok("--ground"), { r: 17, g: 17, b: 17, a: 1 }, { r: 255, g: 255, b: 255, a: 1 }].filter(Boolean);
  const behind = el => { const layers = []; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const cs = win.getComputedStyle(e);
      /* a photograph behind the text; a texture or motif drawn as SVG is not one */
      if (e !== doc.documentElement && e !== doc.body && /url\((?!["']?data:image\/svg)/.test(cs.backgroundImage)) return null;
      if (e.tagName === "IMG" || e.tagName === "VIDEO" || e.tagName === "PICTURE") return null;
      const c = parse(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } }
    let b = { r: 255, g: 255, b: 255, a: 1 }; for (let i = layers.length - 1; i >= 0; i--) b = over(layers[i], b); return b; };
  let fixed = 0;
  doc.querySelectorAll(".pg *").forEach(el => {
    if (!/\S/.test([...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(""))) return;
    if (el.closest(".ph:not(.filled)")) return;
    const cs = win.getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return;
    const fg = parse(cs.color); if (!fg) return;
    const bg = behind(el); if (!bg) return;
    const size = parseFloat(cs.fontSize) || 16, need = size >= 24 || (+cs.fontWeight >= 700 && size >= 18.66) ? 3 : 4.5;
    let op = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) op *= +win.getComputedStyle(e).opacity;
    if (rat(over({ ...fg, a: fg.a * op }, bg), bg) >= need) return;
    if (+cs.opacity < 1) el.style.setProperty("opacity", "1", "important");
    const pick = options.find(c => rat(c, bg) >= need) || options.slice().sort((a, b) => rat(b, bg) - rat(a, bg))[0];
    el.style.setProperty("color", hx(pick), "important"); fixed++;
  });
  return fixed;
}

/* Heading order as screen readers hear it, without changing how anything looks.
   The AI is asked for headings in order but sometimes styles the restaurant's name
   in the header as an <h4>, or jumps from h2 to h4. A name in the header or nav
   before the page's main heading stops being a heading; a heading that skips a
   level is announced one level below the heading before it. */
/* Applied to the page's source, so the page shown and the page the audit checks
   are the same. Remembered per page, since the frame HTML is rebuilt often. */
var dzHeadMemo; /* no initialiser: the frame can be built before this line runs */
function dzHeadingsFixed(html) {
  if (dzHeadMemo && dzHeadMemo.src === html) return dzHeadMemo.out;
  let out = html;
  try { const t = document.createElement("template"); t.innerHTML = `<div class="pg">${html}</div>`; if (fixHeadings(t.content) | markCards(t.content)) out = t.content.firstElementChild.innerHTML; } catch (e) { }
  dzHeadMemo = { src: html, out };
  return out;
}
/* Repeated items (dish cards, products, steps) are marked so the page CSS can give
   every one the same layout: two or more siblings with the same class, each with a
   heading. The model writes the same markup for each, but a title row that wraps
   wherever its text runs out puts the badge, price and button somewhere different
   on every card. */
/* Every card in a group shows its parts in one order, whatever order the model wrote
   them in: picture, title row, badge, text, action. */
function cardOrder(card) {
  [...card.children].forEach(c => {
    const txt = (c.textContent || "").trim();
    const media = c.matches(".ph,figure,img,picture") || (c.querySelector(".ph,img,picture") && !c.querySelector("h2,h3,h4,h5,p") && txt.length < 40);
    const act = c.matches("button,a") || (c.querySelector("button,a,input,select") && !c.querySelector("h2,h3,h4,h5,p") && txt.length < 60 && !media);
    const head = !media && (c.matches("h2,h3,h4,h5") || !!c.querySelector("h2,h3,h4,h5"));
    const badge = !head && !media && c.matches("[class*='badge'],[class*='tag'],[class*='chip'],[class*='pill'],[class*='label']") && txt.length < 40;
    c.classList.add(media ? "tf-o1" : head ? "tf-o2" : badge ? "tf-o3" : act ? "tf-o9" : "tf-o5");
  });
}
function markCards(doc) {
  let n = 0;
  doc.querySelectorAll(".pg *").forEach(par => {
    if (par.closest("nav,header:not(main header),footer")) return;
    const groups = {};
    [...par.children].forEach(c => { const k = c.tagName + "." + [...c.classList].filter(x => !/^tf-/.test(x)).sort().join("."); if (c.classList.length) (groups[k] = groups[k] || []).push(c); });
    Object.values(groups).forEach(g => {
      if (g.length < 2 || !g.every(c => c.querySelector("h2,h3,h4,h5"))) return;
      par.classList.add("tf-cards"); g.forEach(c => { c.classList.add("tf-card"); cardOrder(c); }); n++;
    });
  });
  /* Copies of one component that the model restyled one by one with style="" stop
     matching: where copies sharing a class carry different inline styles, the
     inline styles go and the class decides. */
  const byClass = {};
  doc.querySelectorAll(".pg .tf-card, .pg button[class], .pg a[class*='btn'], .pg [class*='badge'], .pg [class*='card']").forEach(e => {
    const k = e.tagName + "." + [...e.classList].sort().join(".");
    (byClass[k] = byClass[k] || []).push(e);
  });
  Object.values(byClass).forEach(g => {
    if (g.length < 2) return;
    const styles = new Set(g.map(e => (e.getAttribute("style") || "").replace(/\s+/g, "")));
    if (styles.size > 1) { g.forEach(e => e.removeAttribute("style")); n++; }
  });
  return n > 0;
}
function fixHeadings(doc) {
  const hs = [...doc.querySelectorAll(".pg h1,.pg h2,.pg h3,.pg h4,.pg h5,.pg h6")];
  const main = hs.findIndex(h => h.tagName === "H1");
  let prev = 0, n = 0;
  hs.forEach((h, i) => {
    if (h.getAttribute("role") === "none") return;
    if (main > 0 && i < main && h.closest("header,nav")) { h.setAttribute("role", "none"); n++; return; }
    const lv = +h.tagName[1];
    if (prev && lv > prev + 1) { h.setAttribute("aria-level", String(prev + 1)); prev = prev + 1; n++; }
    else prev = lv;
  });
  return n;
}

/* Fit real photographs into the page's photo slots: the designer's own image
   where one was named, otherwise the stock photograph frozen for that subject. */
function fillDesignPhotos(doc) {
  let n = 0;
  if (typeof phWatch === "function") phWatch(doc);
  try { fixContrast(doc); } catch (e) { }
  try { alignEdges(doc); } catch (e) { }
  const icon = f => { if (!f.classList.contains("filled") && !f.querySelector(":scope>.ph-ic")) { const s = doc.createElement("span"); s.className = "ph-ic"; s.setAttribute("aria-hidden", "true"); f.prepend(s); } };
  doc.querySelectorAll(".pg .ph").forEach(icon);
  /* One photograph appears once on a page. A repeated subject takes the search's
     next result, and with none left it stays a placeholder. */
  const used = new Set([...doc.querySelectorAll(".pg .ph.filled>img")].map(i => i.getAttribute("src")));
  doc.querySelectorAll(".pg .ph[data-photo]").forEach(f => {
    if (f.classList.contains("filled")) return;
    const q = f.getAttribute("data-photo");
    let ph = typeof photoGet === "function" ? photoGet(q) : null;
    const own = userImg(q) || bundledImg(q);
    if (!own && ph && !ph.miss && used.has(ph.src)) ph = (ph.alts || []).find(a => a.src && !used.has(a.src)) || null;
    const src = own || (ph && !ph.miss && ph.src) || null;
    if (!src) return;
    used.add(src);
    const note = f.textContent.trim();
    f.textContent = "";
    const img = doc.createElement("img");
    // A photo that fails to load puts the slot back to the placeholder.
    img.addEventListener("error", () => { img.remove(); f.classList.remove("filled"); f.textContent = note; icon(f); });
    img.src = src; img.alt = note || (ph && ph.alt) || ""; img.loading = "lazy";
    if (ph && ph.creator) img.setAttribute("data-credit", `${ph.creator} · ${ph.license}`);
    f.appendChild(img); f.classList.add("filled"); n++;
  });
  doc.querySelectorAll(".pg [data-mark]").forEach(f => {
    if (f.classList.contains("filled")) return;
    const m = (S.userMotifs || [])[+(String(f.getAttribute("data-mark")).match(/\d+/) || [-1])[0]];
    if (!m || !m.src) return;
    const img = doc.createElement("img");
    img.src = m.src; img.alt = f.getAttribute("aria-label") || m.name || ""; f.removeAttribute("role");
    f.textContent = ""; f.appendChild(img); f.classList.add("filled"); n++;
  });
  return n;
}

/* Put the designed page on the stage. The frame is only rebuilt when the page
   itself changed: selecting a section or toggling the markers must not reload it,
   or the page jumps back to the top on every click. */
/* Declared without a value on purpose: boot() in 40-app.js has already mounted
   the frame by the time this line runs, and an initialiser here would wipe the
   key it just set (reloading the frame and stranding the reflow check). */
var dzFrameKey, dzPhotoBusy;
function mountDesignFrame(st) {
  const key = designFrameHTML();
  let f = st.querySelector("#designFrame");
  if (!f || dzFrameKey !== key || !f.contentDocument) {
    st.innerHTML = `<div class="designwrap"><iframe id="designFrame" class="designframe" sandbox="allow-same-origin" title="Designed home page"></iframe></div>`;
    f = st.querySelector("#designFrame");
    dzFrameKey = key;
    f.onload = () => wireDesignFrame(f);
    f.srcdoc = key;
  } else {
    // Anything else the last render left on the stage (the generate banner is re-added by its owner).
    [...st.children].forEach(c => { if (!c.classList.contains("designwrap")) c.remove(); });
  }
  f.classList.toggle("phone", S.device === "phone");
  dzFitWidth(f);
  syncDesignFrame();
}
/* Desktop shows the page the way a desktop browser lays it out (1440px wide),
   shrunk to fit the pane, rather than reflowed to the pane's narrower width,
   which squeezed columns and made the type look oversized. */
var DZ_DESK = 1440;
function dzFitWidth(f) {
  const wrap = f && f.parentElement; if (!wrap) return;
  const s = f.classList.contains("phone") ? 1 : Math.min(1, wrap.clientWidth / DZ_DESK);
  const on = s > 0 && s < 1;
  f.classList.toggle("scaled", on); wrap.classList.toggle("scaled", on);
  f.style.setProperty("--dz-s", String(on ? s : 1));
  if (!wrap._dzRO) { try { wrap._dzRO = new ResizeObserver(() => dzFitWidth(wrap.querySelector("iframe"))); wrap._dzRO.observe(wrap); } catch { } }
  // Narrow windows let the page set its own height; the shrunk copy then needs a box its visible size.
  wrap.style.height = on && !matchMedia("(min-width:1081px)").matches ? Math.round(f.offsetHeight * s) + "px" : "";
}
/* The same for a page that sits in a scrolling box (the System preview): laid
   out at desktop width and shrunk to the box. A transform keeps the frame's
   layout size, so negative margins take back the space the shrinking frees. */
function dzScaleBox(f, box) {
  if (!f || !box) return;
  const cs = getComputedStyle(box);
  const w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const s = Math.min(1, w / DZ_DESK), on = s > 0 && s < 1;
  f.style.width = on ? DZ_DESK + "px" : "";
  f.style.maxWidth = on ? "none" : "";
  f.style.transformOrigin = "0 0";
  f.style.transform = on ? `scale(${s})` : "";
  f.style.marginRight = on ? -Math.round(DZ_DESK * (1 - s)) + "px" : "";
  f.style.marginBottom = on ? -Math.round(f.offsetHeight * (1 - s)) + "px" : "";
  if (!box._dzRO) { try { let lw = box.clientWidth; box._dzRO = new ResizeObserver(() => { if (box.clientWidth !== lw) { lw = box.clientWidth; dzScaleBox(box.querySelector("iframe"), box); } }); box._dzRO.observe(box); } catch { } }
}
function wireDesignFrame(f) {
  const doc = f.contentDocument; if (!doc) return;
  [...doc.querySelectorAll("[data-tf]")].forEach(el => {
    el.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      // The innermost marked section wins when sections are nested.
      select({ kind: "sec", id: el.getAttribute("data-tf") }); S.reviewTab = "panel"; save();
      syncDesignFrame(); renderReviewRail();
    });
  });
  doc.addEventListener("click", () => { if (S.sel && S.sel.kind === "sec") { select(null); syncDesignFrame(); renderReviewRail(); } });
  /* The site's own nav moves between its pages, as it would on the real site. */
  const pages = dzPages();
  if (pages.length > 1) [...doc.querySelectorAll("nav a, nav span, nav li, header a, header span")].forEach(el => {
    const p = pages.find(x => x.label.toLowerCase() === el.textContent.trim().toLowerCase()); if (!p) return;
    el.style.cursor = "pointer";
    el.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); dzShowPage(p.key); }, true);
  });
  const fit = () => { try { f.style.height = Math.max(320, doc.body.scrollHeight) + "px"; dzFitWidth(f); } catch { } };
  f._fit = fit;
  try { new ResizeObserver(fit).observe(doc.body); } catch { }
  try { doc.fonts.ready.then(fit); } catch { }
  syncDesignFrame();
  // The audit reads this document, so it can only be drawn once it has loaded.
  dzCheckReflow(dzFrameKey);
  axRun(dzFrameKey);
  if (dzScrollAfter) { const id = dzScrollAfter; dzScrollAfter = null; setTimeout(() => scrollDesignTo(id), 150); }
  // Look up whatever photographs the page asks for and has not been given yet.
  const want = ((S.design && S.design.photos) || []).filter(q => !/^(user|img):/.test(q) && typeof photoGet === "function" && !photoGet(q));
  // One at a time (the library rate-limits bursts), and each is shown as it
  // lands: a slow lookup must not hold back the photographs already found.
  if (want.length && !dzPhotoBusy && typeof photoResolve === "function") {
    dzPhotoBusy = true;
    const pid = currentPid();
    (async () => {
      for (const q of want) {
        if (!stillOnProject(pid)) break;
        if (await photoResolve(q) && stillOnProject(pid) && S.view === "review") syncDesignFrame();
      }
    })().finally(() => { dzPhotoBusy = false; });
  }
}
/* Everything about the frame that can change without reloading it. */
function syncDesignFrame() {
  const f = document.querySelector("#designFrame"); const doc = f && f.contentDocument; if (!doc || !doc.body) return;
  doc.documentElement.classList.toggle("tf-marks", !!(S.overlays && S.overlays.receipts));
  const ids = ((S.design && S.design.sections) || []).map(s => s.id);
  const selId = S.sel && S.sel.kind === "sec" ? S.sel.id : null;
  doc.querySelectorAll("[data-tf]").forEach(el => {
    const id = el.getAttribute("data-tf");
    el.setAttribute("data-n", String(ids.indexOf(id) + 1 || ""));
    el.classList.toggle("tf-sel", id === selId);
  });
  fillDesignPhotos(doc);
  if (f._fit) f._fit();
}
function scrollDesignTo(id) {
  const f = document.querySelector("#designFrame"); const doc = f && f.contentDocument; if (!doc) return;
  const el = [...doc.querySelectorAll("[data-tf]")].find(e => e.getAttribute("data-tf") === id);
  if (el) try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch { }
}

/* ---------- designs in version history ---------- */
/* A history entry records which design was current (by its timestamp), not the
   design itself: a page is several kilobytes and there are up to forty entries.
   The last few designs are kept alongside, in S.designs. */
function dzKeepDesign(d) {
  if (!d || !d.html || !d.at) return;
  S.designs = S.designs || {};
  S.designs[d.at] = d;
  Object.keys(S.designs).map(Number).sort((a, b) => b - a).slice(5).forEach(k => { delete S.designs[k]; });
}
/* The design a history entry points at: null when there was none, undefined
   when it is no longer kept (the caller then leaves the current design alone). */
function dzDesignAt(at) {
  if (at == null) return null;
  if (S.design && S.design.at === at) return S.design;
  return (S.designs && S.designs[at]) || undefined;
}
function applyVersionDesign(st) {
  if (!st || !("design" in st) || st.design === undefined) return;
  S.design = st.design ? JSON.parse(JSON.stringify(st.design)) : null;
  if (S.sel && S.sel.kind === "sec") S.sel = null;
}

/* ---------- typicality ---------- */
/* The estimate sometimes comes back as a fraction (0.1) rather than a percentage. */
function dzTypical(s) {
  const list = (s.typical || []).filter(t => Array.isArray(t));
  const frac = list.length && list.every(t => t[1] <= 1);
  return list.map(t => [String(t[0]), Math.round(frac ? t[1] * 100 : t[1])]);
}
function dzMinePct(s) { const t = dzTypical(s).find(x => x[0] === s.mine); return t ? t[1] : null; }

/* ---------- reflow ---------- */
/* The accessibility audit itself is axe-core (77-audit.js). axe has no rule for
   reflow, so that one criterion is measured here. */
var dzReflow;
/* Does the page fit a 320px-wide screen without scrolling sideways? Measured in
   a hidden copy of the frame, so the preview itself is not resized. */
function dzCheckReflow(key) {
  if (!key || (dzReflow && dzReflow.key === key)) return;
  const mine = dzReflow = { key, state: "pending", over: 0, tries: 0 };
  /* Like the audit, this only means something if the browser actually laid the
     copy out. In a background tab it has no width at all, which would read as
     "fits" - so wait for a drawn frame, and measure again rather than trust a
     copy with no size. */
  const measure = () => {
    if (dzReflow !== mine) return;
    mine.tries++;
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-same-origin"); f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
    f.style.cssText = "position:fixed;left:0;top:0;width:320px;height:640px;opacity:0;pointer-events:none;z-index:-1;border:0";
    f.onload = () => {
      setTimeout(() => {
        let w = 0, drawn = false;
        try { w = f.contentDocument.documentElement.scrollWidth; drawn = f.contentWindow.innerWidth > 0 && f.contentDocument.body.getBoundingClientRect().height > 0; } catch { }
        f.remove();
        if (dzReflow !== mine) return;
        if (!drawn) { if (mine.tries < 6) requestAnimationFrame(() => setTimeout(measure, 400)); return; }
        mine.state = w > 322 ? "bad" : "ok"; mine.over = w - 320;
        if (S.view === "review" && (S.reviewTab === "audit" || !(S.sel && S.sel.kind === "sec"))) renderReviewRail();
      }, 250);
    };
    f.srcdoc = key;
    document.body.appendChild(f);
  };
  requestAnimationFrame(measure);
}
/* Pattern flags for a designed page: where it made the most common AI choice,
   and where a section has nothing behind it. */
function designPatterns() {
  const p = [];
  ((S.design && S.design.sections) || []).forEach(s => {
    const pc = dzMinePct(s); const u = sectionUses(s);
    if (pc != null && pc > 50) p.push({ lvl: "warn", t: `${s.name} makes the most common AI choice (${pc}%)`, id: s.id });
    if (!u.cards.length && !u.refs.length) p.push({ lvl: "edge", t: `${s.name} isn't backed by research or inspiration`, id: s.id });
  });
  return p;
}

/* ---------- prompt one section ---------- */
/* The older "Prompt this part" drove tools that edit the fixed layout's content
   model. A designed page has no such model, so here the AI is handed the one
   section - its HTML, its extra CSS, its decision record - together with the same
   research, inspiration and design system the page was built from, and returns
   either an answer or that section rewritten. Nothing outside the section is
   touched, the rewrite goes through the same sanitising and token enforcement as
   a generated page, and every change is a version that can be undone. */
var dzAsk;            // {id, busy, turns:[{role, content, ver?}]} for the section being discussed
var dzScrollAfter;    // section to bring back into view once the frame reloads
function dzAllCSS(d) { d = d || {}; return (d.css || "") + "\n" + Object.values(d.extra || {}).join("\n"); }
function dzSectionEl(doc, id) { return [...doc.querySelectorAll("[data-tf]")].find(e => e.getAttribute("data-tf") === id) || null; }
function sectionRules(id) {
  return `
HOW TO ANSWER
- If the designer is asking a question ("why this?", "what research is behind
  it?"), answer it in "reply" in 1-3 plain sentences, naming the research,
  reference or token that decided it, and set "change" to false.
- If they are asking for a change, make it to THIS SECTION ONLY and set "change"
  to true. Do what they asked, and keep everything they did not ask about.
- If what they ask for is on the rejected list or contradicts an insight card,
  do not do it: set "change" to false and say which finding it conflicts with.
- If they ask to remove the section, set "change" and "remove" to true.

WHEN YOU CHANGE IT
- "html" is the section's complete new HTML: one root element carrying
  data-tf="${id}". No other data-tf attributes, no <script>, no href, no URLs.
- "css" is ALL the extra CSS this section needs beyond the page's stylesheet. It
  replaces the section's current extra CSS, so repeat any of that you still
  rely on. Scope every rule under .pg [data-tf="${id}"].
- The design system still decides every visual value: colours, fonts, sizes,
  spacing and radius only through the CSS variables listed above, tints through
  color-mix of those variables. Never a hex, rgb or named colour or a font name.
- Components stay the ones people already know: a stat is a large figure with a
  small label, comparable items are a table, list or card grid with the same fields,
  status is a badge with a word, buttons look like buttons and links like links.
- Photographs stay <figure class="ph" data-photo="2-4 plain nouns">art direction</figure>.
- Buttons are <button type="button">; keep one <h1> on the page and heading
  levels in order; nothing may scroll sideways at 320px wide.
- "record" is the section's updated decision record. The receipt says what the
  section now does and why, in the form "<decision> <- <evidence>"; where the
  change came from the designer rather than the research, say "designer's call".
  "uses" lists only insight card ids, saved reference titles and token keys that
  really exist above.
- "reply" is one sentence saying what you changed.

JSON (no extra keys, no markdown fences): {"reply":string,"change":boolean,"remove":boolean,"html":string,"css":string,
"record":{"name":string,"receipt":string,"uses":{"cards":[string],"refs":[string],"tokens":[string]},"gaps":[string],"typical":[[string,number]],"mine":string}}`;
}
function applySectionEdit(id, out, ask) {
  const d = S.design; const old = (d.sections || []).find(x => x.id === id);
  const doc = new DOMParser().parseFromString(d.html, "text/html"); const el = dzSectionEl(doc, id);
  if (!old || !el) throw Object.assign(new Error("gone"), { text: "That section is no longer on the page." });
  const strs = (a, n) => (Array.isArray(a) ? a : []).map(x => String(x == null ? "" : x).trim()).filter(Boolean).slice(0, n);
  const next = { ...d, sections: d.sections.map(x => ({ ...x })), extra: { ...(d.extra || {}) }, fixed: { colors: 0, fonts: 0, ...(d.fixed || {}) } };
  if (out.remove) {
    el.remove(); next.sections = next.sections.filter(x => x.id !== id); delete next.extra[id];
  } else {
    const body = new DOMParser().parseFromString(sanitizeDesign(out.html), "text/html").body;
    if (!body.firstElementChild) throw Object.assign(new Error("empty"), { text: "The AI returned no section." });
    let root = body.children.length === 1 ? body.firstElementChild : null;
    if (!root) { root = doc.createElement("section"); root.innerHTML = body.innerHTML; }
    // The section keeps its identity; anything inside it claiming to be another
    // top-level section would have no record to go with it.
    const known = new Set(d.sections.map(x => x.id));
    root.querySelectorAll("[data-tf]").forEach(n => { if (n.getAttribute("data-tf") === id || !known.has(n.getAttribute("data-tf"))) n.removeAttribute("data-tf"); });
    root.setAttribute("data-tf", id);
    el.replaceWith(doc.importNode(root, true));
    const enf = enforceTokens(sanitizeCSS(out.css || ""));
    next.extra[id] = enf.css;
    next.fixed.colors += enf.fixed.colors; next.fixed.fonts += enf.fixed.fonts;
    const r = out.record && typeof out.record === "object" ? out.record : {}; const u = r.uses && typeof r.uses === "object" ? r.uses : null;
    const typ = (r.typical || []).filter(Array.isArray).slice(0, 3).map(t => [String(t[0]), Math.max(0, Math.min(100, +t[1] || 0))]);
    Object.assign(next.sections.find(x => x.id === id), {
      name: String(r.name || old.name), receipt: String(r.receipt || old.receipt),
      uses: u ? { cards: strs(u.cards, 8), refs: strs(u.refs, 6), tokens: strs(u.tokens, 10) } : old.uses,
      gaps: Array.isArray(r.gaps) ? strs(r.gaps, 4) : old.gaps,
      ...(typ.length ? { typical: typ, mine: String(r.mine || typ[typ.length - 1][0]) } : {}),
      edited: true, ask: String(ask || "").slice(0, 200),
    });
  }
  snapshot(`${out.remove ? "removed" : "edited"} section · ${old.name}`);
  next.html = doc.body.innerHTML;
  const photos = []; next.html.replace(/data-photo\s*=\s*"([^"]*)"/gi, (m, q) => { if (q.trim()) photos.push(q.trim()); return m; });
  next.photos = [...new Set(photos)];
  next.at = Date.now();
  S.design = next; dzKeepDesign(next);
  if (out.remove && S.sel && S.sel.kind === "sec") S.sel = null;
  save();
  return S.history.length - 1;
}
async function askSection(id, q) {
  const d = S.design; const s = d && (d.sections || []).find(x => x.id === id);
  if (!s || !sample || (dzAsk && dzAsk.busy)) return;
  if (!dzAsk || dzAsk.id !== id) dzAsk = { id, turns: [] };
  const earlier = dzAsk.turns.slice(-6).map(t => `${t.role === "user" ? "DESIGNER" : "YOU"}: ${t.content}`).join("\n");
  dzAsk.turns.push({ role: "user", content: q }); dzAsk.busy = true; renderReviewRail();
  const pid = S.pid, at = d.at; let changed = false;
  try {
    const el = dzSectionEl(new DOMParser().parseFromString(d.html, "text/html"), id);
    const prompt = [
      designBrief(), "",
      "THE PAGE'S STYLESHEET (read-only; reuse its classes where they fit):", String(d.css || "").slice(0, 12000), "",
      `THE DESIGNER IS ASKING ABOUT ONE SECTION of the designed home page: "${s.name}" (data-tf="${id}").`,
      "ITS HTML NOW:", el ? el.outerHTML : "(missing)",
      "ITS EXTRA CSS NOW:", (d.extra && d.extra[id]) || "(none)",
      "ITS DECISION RECORD NOW:", JSON.stringify({ name: s.name, receipt: s.receipt, uses: s.uses, gaps: s.gaps, typical: s.typical, mine: s.mine }),
      earlier ? `\nEARLIER IN THIS CONVERSATION:\n${earlier}` : "",
      `\nTHE DESIGNER SAYS: """${q}"""`,
      sectionRules(id),
    ].join("\n");
    const out = await aiRetry(() => sample.json(prompt, { modelTier: "default" }));
    // The answer belongs to the page it was asked about.
    if (S.pid !== pid || !S.design || S.design.at !== at) return;
    const turn = { role: "assistant", content: String((out && out.reply) || "").trim() };
    if (out && out.change && (out.remove || String(out.html || "").trim())) {
      turn.ver = applySectionEdit(id, out, q); changed = true;
      if (!turn.content) turn.content = out.remove ? "Removed this section." : "Changed this section.";
      if (!out.remove) dzScrollAfter = id;
    }
    dzAsk.turns.push({ ...turn, content: turn.content || "I have no answer for that." });
  } catch (e) {
    if (dzAsk) dzAsk.turns.push({ role: "assistant", sys: true, content: e.text || ({ rate_limited: "Too many requests; try again in a minute.", bad_json: "The AI's reply couldn't be read. Try again.", refused: "The AI declined that; try rephrasing." }[e.code] || "Couldn't reach the AI (" + (e.code || "error") + ").") });
  } finally {
    if (dzAsk) dzAsk.busy = false;
    if (S.pid === pid && S.view === "review") { if (changed) renderReview(); else renderReviewRail(); }
  }
}
function sectionPromptBox(s) {
  const st = dzAsk && dzAsk.id === s.id ? dzAsk : { turns: [], busy: false };
  const lastEdit = [...st.turns].reverse().find(t => t.ver != null);
  const canUndo = t => t === lastEdit && S.history[t.ver] && S.history.length - 1 === t.ver;
  /* The same box as every other "Prompt this part" (askBox, 41-calm-rail.js). */
  return askBox({
    label: s.name, out: "spOut", form: "spForm", input: "spIn",
    open: st.turns.length > 0 || st.busy, disabled: !sample || st.busy,
    note: sample ? "Ask why it is this way, or ask for a change. Only this section is rewritten, from the same research, inspiration and design system." : "Connect an AI provider to prompt this section.",
    examples: sample ? ["why this?", "make the headline shorter", "add pickup hours"] : [],
    offline: sample ? "" : "No AI connected. Rewriting a section needs one: connect it from “AI offline” at the top.",
    placeholder: !sample ? "Needs an AI provider" : st.busy ? "Working on it…" : "Ask why, or ask for a change",
    thread: st.turns.map(t => `<div class="msg ${t.role === "user" ? "me" : ""} ${t.sys ? "sys" : ""}">${esc(t.role === "user" ? t.content : dzNameCards(t.content))}${canUndo(t) ? `<div class="acts"><button class="btn text sm" data-spundo="${t.ver}"><span class="ms">undo</span>Undo</button></div>` : ""}</div>`).join("") + (st.busy ? `<div class="msg">Thinking…</div>` : ""),
  });
}
function wireSectionPrompt(r, id) {
  const form = r.querySelector("#spForm"); if (!form) return;
  const out = r.querySelector("#spOut"); if (out) out.scrollTop = out.scrollHeight;
  form.onsubmit = e => { e.preventDefault(); const q = r.querySelector("#spIn").value.trim(); if (q) askSection(id, q); };
  r.querySelectorAll("[data-spundo]").forEach(b => b.onclick = e => {
    e.preventDefault(); const i = +b.dataset.spundo;
    if (dzAsk) dzAsk.turns.forEach(t => { if (t.ver === i) delete t.ver; });
    dzScrollAfter = id; restore(i);
  });
}


/* ---------- the whole site: every page in the nav ----------
   S.design is the page on screen (everything else reads it); S.design.pages holds
   every page, and dzShowPage swaps one in. The other pages are designed after the
   home page, in the background, reusing its CSS, header and footer so the site
   stays one design. */
function dzKey(label) { return String(label || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page"; }
function dzPages() { const d = S.design; return d && Array.isArray(d.pages) ? d.pages : []; }
function dzStash() {
  const d = S.design; if (!d || !Array.isArray(d.pages)) return;
  const cur = d.pages.find(p => p.key === d.page); if (!cur) return;
  Object.assign(cur, { html: d.html, css: d.css, extra: d.extra || {}, sections: d.sections, photos: d.photos, reasoning: d.reasoning, ready: true });
}
function dzShowPage(key) {
  const d = S.design; const pg = dzPages().find(p => p.key === key); if (!d || !pg) return;
  if (pg.failed) { retrySitePage(key); return; }
  if (!pg.ready) { toast(`${pg.label} is still being designed…`); return; }
  dzStash();
  Object.assign(d, { page: key, html: pg.html, css: pg.css, extra: pg.extra || {}, sections: pg.sections || [], photos: pg.photos || [], reasoning: pg.reasoning || "" });
  if (S.sel && S.sel.kind === "sec") S.sel = null;
  save(); if (S.view === "review") renderReview(); if (S.view === "system") renderSystem();
}
/* Header and footer markup of the home page, so every page shares them. */
function dzChrome(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const pick = sel => { const el = doc.querySelector(sel); return el ? el.outerHTML : ""; };
  return { header: pick("header") || pick("nav"), footer: pick("footer") };
}
async function aiSitePage(label, home) {
  const ch = dzChrome(home.html);
  const refs = await designReferenceImages();
  const withImgs = o => refs.blobs.length ? { ...o, images: refs.blobs } : o;
  const prompt = `${designBrief()}${conceptDump(S.design && S.design.concept)}${refs.note}\n${designRules()}\n\n` +
    `THIS IS NOT THE HOME PAGE. The art direction above, if any, carries over: same idea and signature move, applied to this page's content.\n` +
    `THIS PAGE: Design the "${label}" page of the same site.\n` +
    `- Its content is what the "${label}" page of this product would actually hold, taken from the research; do not repeat the home page's sections.\n` +
    `- Reuse the home page's design: its CSS below is already loaded on this page, so use its classes; put only rules for NEW classes in "css".\n` +
    `- Use exactly this header (with "${label}" marked as the current page instead of Home) and this footer:\n${ch.header}\n${ch.footer}\n` +
    `- Prefix every data-tf id with "${dzKey(label)}-".\n\nHOME PAGE CSS (already loaded):\n${String(home.css || "").slice(0, 7000)}\n\n` +
    `JSON (no extra keys, no markdown fences): ${designSchema()}\n"reasoning" is 1-2 sentences on why this page is shaped this way.`;
  // If the pictures are what the provider choked on, ask once more without them.
  let out;
  try { out = await aiRetry(() => sample.json(prompt, withImgs({ modelTier: "default", background: true })), 4); }
  catch (e) { if (!refs.blobs.length) throw e; out = await aiRetry(() => sample.json(prompt, { modelTier: "default", background: true }), 2); }
  /* Same second ask as the home page: smaller models pack a page into one or two
     big sections, which leaves the Review panel with a few long records. */
  const count = o => o && typeof o.html === "string" ? (o.html.match(/data-tf="/g) || []).length : 0;
  if (count(out) && count(out) < 5) {
    try {
      const again = await aiRetry(() => sample.json(`${prompt}\n\nYOUR LAST PAGE HAD ONLY ${count(out)} SECTION${count(out) === 1 ? "" : "S"} (${(out.sections || []).map(s => s.name).join(", ")}). Split the biggest ones along the separate jobs they already do, into 5 to 8 data-tf sections plus the shared header and footer. Do not add sections the research does not ask for. Keep the same design, copy and evidence.`, withImgs({ modelTier: "default", background: true })), 4);
      if (count(again) > count(out)) out = again;
    } catch (e) { }
  }
  return out;
}
/* Built the way applyHomePage builds the home page, without replacing it. */
function dzPageFrom(out) {
  const keep = S.design, keepDesigns = S.designs, keepSel = S.sel, keepPrev = S.designPrev;
  try { applyHomePage(out); return S.design; } finally { S.design = keep; S.designs = keepDesigns; S.sel = keepSel; S.designPrev = keepPrev; }
}
/* Every page in the site's nav gets designed, not just the home page. They are
   designed one at a time after the home page (the provider rate-limits bursts).
   The list of pages is saved with the design, so a reload, a project switch or
   an older design that only ever had a home page carries on from where it got
   to: ensureSitePages() runs whenever the Review page is drawn. */
/* "<pid>|<at>|<key>" -> true while that page is being designed. Made on first use:
   the Review page can be drawn at startup, before this file's top level has run. */
var dzBusyMap_;
function dzBusy() { return dzBusyMap_ || (dzBusyMap_ = Object.create(null)); }
function dzSlotKey(key) { return `${S.pid}|${S.design && S.design.at}|${key}`; }
function dzNavLabels(d) {
  return (d.nav || []).filter(n => !n.current).map(n => n.label).filter(l => l && dzKey(l) !== "home").slice(0, 4);
}
/* Make sure the design has a slot for every nav page. Returns the slots still to design. */
function dzPlanPages() {
  const d = S.design; if (!d || !d.html) return [];
  if (!Array.isArray(d.pages) || !d.pages.length) {
    d.page = "home";
    d.pages = [{ key: "home", label: (d.nav || []).find(n => n.current)?.label || "Home", ready: true }, ...dzNavLabels(d).map(l => ({ key: dzKey(l), label: l, ready: false }))];
    dzStash(); save();
  }
  return d.pages.filter(p => !p.ready && !p.failed && !dzBusy()[dzSlotKey(p.key)]);
}
async function dzDesignSlot(slot) {
  const d = S.design, pid = S.pid, at = d.at, bk = dzSlotKey(slot.key);
  if (dzBusy()[bk]) return;
  dzBusy()[bk] = true; delete slot.busy;   // a flag older saves stored; dzBusy replaces it
  if (S.view === "review") renderReview();
  const homeSlot = dzPages().find(p => p.key === "home") || {};
  const home = { html: homeSlot.html || d.html, css: homeSlot.css || d.css };
  let pg = null;
  try {
    /* The provider fails in bursts; a page that failed waits and gets one more try. */
    for (let k = 0; k < 2 && !pg; k++) { if (k) await new Promise(r => setTimeout(r, 8000)); try { pg = dzPageFrom(await aiSitePage(slot.label, home)); } catch (e) { } }
  } finally { delete dzBusy()[bk]; }
  if (S.pid !== pid || !S.design || S.design.at !== at) return;     // another project, or a newer design
  const live = dzPages().find(p => p.key === slot.key); if (!live) return;
  if (pg) { Object.assign(live, { html: pg.html, css: `${home.css}\n${pg.css}`, extra: {}, sections: pg.sections, photos: pg.photos, reasoning: pg.reasoning, ready: true, failed: false }); toast(`${live.label} page designed`); }
  else { live.failed = true; toast(`Couldn't design the ${live.label} page · click it in the site's nav to try again`); }
  save(); if (S.view === "review") renderReview();
}
var dzQueueRunning = false;
async function designOtherPages() {
  if (dzQueueRunning || typeof sample === "undefined" || !sample) return;
  dzQueueRunning = true;
  try {
    for (;;) {
      if (!S.design || !S.design.html) break;
      const next = dzPlanPages()[0]; if (!next) break;
      await dzDesignSlot(next);
    }
  } finally { dzQueueRunning = false; }
}
/* Called after every Review render: carries on with any page not designed yet. */
function ensureSitePages() {
  if (typeof previewVer !== "undefined" && previewVer !== null) return;
  if (!S.design || !S.design.html || typeof sample === "undefined" || !sample) return;
  if (dzPlanPages().length) setTimeout(() => { designOtherPages().catch(() => { }); }, 0);
}
/* Clicking a page that failed designs it again. */
async function retrySitePage(key) {
  const slot = dzPages().find(p => p.key === key); if (!S.design || !slot || dzBusy()[dzSlotKey(key)]) return;
  if (typeof sample === "undefined" || !sample) { toast("Connect an AI to design this page"); return; }
  slot.failed = false; toast(`Designing the ${slot.label} page…`);
  await dzDesignSlot(slot);
}
/* One line under the Review header while pages are still on their way. */
function dzPagesStatus() {
  const pages = dzPages(); if (pages.length < 2) return "";
  const busy = pages.find(p => dzBusy()[dzSlotKey(p.key)]);
  const waiting = pages.filter(p => !p.ready && !p.failed).length;
  const failed = pages.filter(p => p.failed);
  if (!waiting && !failed.length) return "";
  return `<span class="body-s osv" id="dzPagesStatus">${busy ? `Designing the ${esc(busy.label)} page…` : waiting ? "Waiting to design the other pages…" : ""}${waiting ? ` ${pages.length - waiting} of ${pages.length} pages ready.` : ""}${failed.length ? ` ${failed.map(p => esc(p.label)).join(", ")} failed; click ${failed.length === 1 ? "it" : "them"} in the site's nav to try again.` : ""}</span>`;
}
