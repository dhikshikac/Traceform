// End-to-end test of the AI pipeline with the mock AI:
// new project → research generated → build everything → review shows AI content, all editable.
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const PORT = 5197, MOCK = 5196;
const mock = spawn(process.execPath, ["tests/mock-ai.mjs"], { env: { ...process.env, MOCK_PORT: String(MOCK) }, stdio: "ignore" });
const server = spawn(process.execPath, ["server/server.mjs"], { env: { ...process.env, PORT: String(PORT), AI_PROVIDER: "openai", OPENAI_BASE_URL: `http://localhost:${MOCK}/v1`, ARENA_TOKEN: "test", ARENA_API_URL: `http://localhost:${MOCK}/v3/search` }, stdio: "ignore" });
await new Promise(r => setTimeout(r, 900));
const errors = [], fail = m => { throw new Error(m); };
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", e => errors.push(e.message));
  const prompts = [];
  page.on("request", r => { if (r.url().endsWith("/api/ai") && r.method() === "POST") prompts.push(r.postData() || ""); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => /AI live/.test(document.querySelector("#aiState")?.textContent || ""));
  if (!(await page.isVisible("#landing"))) fail("landing page should be the first screen");
  console.log("✓ opens on the projects landing page");
  await page.click("#newProj");
  await page.fill("#wzWhat", "an online ordering site for a food co-op");
  await page.selectOption("#wzType", "webapp");
  await page.fill("#wzName", "Mock Co-op");
  await page.fill("#wzWho", "members over 60, mostly on phones");
  await page.fill("#wzBrief", "Members over 60 order on phones. They care which farm food comes from.");
  await page.click("#wzNext");
  await page.waitForFunction(() => [...document.querySelectorAll("#themes input")].some(i => i.value === "Mock theme A"), null, { timeout: 15000 });
  console.log("✓ research generated");
  const first = prompts[0] || "";
  for (const want of ["PROJECT TYPE: Web or desktop application", "WHO IT'S FOR: members over 60", "DESIGNER'S CONTEXT: Members over 60"])
    if (!first.includes(want)) fail("prompt is missing: " + want);
  console.log("✓ project type and context are in the AI prompt");
  // Opening Review builds every stage it rests on, in order, then designs the page,
  // even when the designer passes through Inspiration while its directions are drafting.
  await page.click('.navrail [data-v="inspiration"]');
  await page.waitForFunction(() => gen().busy === "inspiration", null, { timeout: 5000 });
  await page.click('.navrail [data-v="review"]');
  const frameText = sel => page.evaluate(s => document.querySelector("#designFrame")?.contentDocument?.querySelector(s)?.textContent || "", sel);
  await page.waitForFunction(() => document.querySelector("#designFrame")?.contentDocument?.querySelector(".pg h1")?.textContent === "Mock site headline", null, { timeout: 30000 });
  console.log("✓ inspiration, system and the home page generated");
  // The art direction is picked without asking: B scores best, C is dropped for getting in people's way.
  if (await page.evaluate(() => S.design.concept && S.design.concept.name) !== "Mock concept B") fail("the art direction was not picked from its scores");
  if (!prompts.some(p => p.includes("WHAT TO MAKE") && p.includes("ART DIRECTION") && p.includes("Mock signature B"))) fail("the page was not designed from its art direction");
  if (prompts.some(p => p.includes("WHAT TO MAKE") && /a short value strip|how-it-works row/.test(p))) fail("the page prompt still lists the usual sections");
  console.log("✓ the page is designed from a hidden art direction, not a list of the usual sections");
  const accent = await page.evaluate(() => S.tokens.find(t => t.k === "color.accent").v);
  if (accent !== "#2F5D50") fail("system tokens not applied: " + accent);
  if (!(await page.evaluate(() => S.directions?.length === 3))) fail("directions missing");
  // The Design system page is drawn from what was generated for this project.
  await page.click('.navrail [data-v="system"]');
  let sysText = "";
  for (const sec of ["color", "type", "space", "imagery", "components"]) {
    await page.click(`#secnav [data-s="${sec}"]`);
    sysText += "\n" + await page.textContent("#sysCenter") + "\n" + await page.textContent("#rail-system");
  }
  for (const not of [/som tam/i, /khao soi/i, /Mali/, /pounded/i, /heat pips/i, /dish card/i, /restaurant sites/i, /Order a few/i])
    if (not.test(sysText)) fail("the design system page still shows Mali's Table content: " + not);
  // The AI's estimate for its own choice is shown; nothing is made up for a value it never rated.
  if (await page.evaluate(() => prevFor(T("color.accent"))[1]) !== 9) fail("the AI's estimate for its own choice was not kept");
  await page.evaluate(() => setToken("color.accent", "#000000", "test"));
  if (await page.evaluate(() => prevFor(T("color.accent"))[1]) !== null) fail("an estimate was invented for an edited value");
  await page.evaluate(() => { S.tokens = sysDraft(); save(); renderSystem(); });
  if (await page.evaluate(() => tv("color.accent")) !== "#2F5D50") fail("the generated draft was not kept");
  console.log("✓ the design system page shows no seeded Mali content, and estimates are not invented");
  // Light mode first: a dark ground the designer never asked for is lifted to a pale tint.
  const lightFirst = await page.evaluate(() => {
    const keep = JSON.stringify(S.tokens), r = {};
    applySystem({ tokens: [{ k: "color.ground", v: "#14181C", why: "night shifts" }, { k: "color.ink", v: "#F2F2F2", why: "x" }] });
    r.lifted = !isDarkHex(tv("color.ground")) && isDarkHex(tv("color.ink"));
    r.asked = designerWantsDark({ ...S, brief: "", project: "x", tiles: [{ whole: true, title: "Moody bar", mock: { bg: "#101010" } }] });
    r.nightShift = designerWantsDark({ ...S, project: "Night shift barbers", tiles: [] });
    S.tokens = JSON.parse(keep); save();
    return r;
  });
  if (!lightFirst.lifted) fail("a dark ground nobody asked for was kept");
  if (!lightFirst.asked) fail("borrowing a dark reference whole should allow a dark ground");
  if (lightFirst.nightShift) fail("research about night shifts is not a request for a dark site");
  console.log("✓ the site is designed in light mode unless the designer asks for dark");
  await page.click('.navrail [data-v="review"]');
  await page.waitForSelector("#designFrame");
  if (!(await page.evaluate(() => !!document.querySelector("#genslot-review .genbar") && !document.querySelector("#stage .genbar")))) fail("the generate bar should be its own row above the page");

  const order = prompts.map(p => /affinity mapping/.test(p) ? "research" : /visual directions/.test(p) ? "inspiration" : /Draft this project's design tokens/.test(p) ? "system" : /WHAT TO MAKE/.test(p) ? "page" : "").filter(Boolean);
  // The home page comes first; after it may come a re-ask for smaller sections and the site's other pages.
  if (!/^research>inspiration>system>page(>page)*$/.test(order.join(">"))) fail("stages ran out of order: " + order.join(">"));
  const brief = prompts.find(p => /WHAT TO MAKE/.test(p)) || "";
  for (const want of ["Members choose by where food comes from", "var(--accent)        #2F5D50", "Shop the week", "REJECTED ASSUMPTIONS", "Nothing else is a reference"])
    if (!brief.includes(want)) fail("design brief is missing: " + want);
  console.log("✓ the design brief carries the research, the saved inspiration and the generated design system");

  // The design system reaches the page by reference, and anything outside it is corrected.
  const look = () => page.evaluate(() => { const d = document.querySelector("#designFrame").contentDocument, cs = e => d.defaultView.getComputedStyle(d.querySelector(e)); return { cta: cs(".pg .cta").backgroundColor, hero: cs(".pg .hero").backgroundColor, font: cs(".pg .hero").fontFamily, h1: cs(".pg h1").fontSize }; });
  let seen = await look();
  if (seen.cta !== "rgb(47, 93, 80)") fail("accent token not used by the page: " + seen.cta);
  if (/255, 0, 255/.test(seen.hero)) fail("an off-system colour survived: " + seen.hero);
  if (/comic/i.test(seen.font)) fail("an off-system font survived: " + seen.font);
  if (!(await page.evaluate(() => S.design.fixed.colors === 1 && S.design.fixed.fonts === 1))) fail("corrections were not counted");
  await page.evaluate(() => { setToken("color.accent", "#123456", "test"); renderReview(); });
  await page.waitForFunction(() => { const d = document.querySelector("#designFrame")?.contentDocument; return d && d.querySelector(".pg .cta") && d.defaultView.getComputedStyle(d.querySelector(".pg .cta")).backgroundColor === "rgb(18, 52, 86)"; }, null, { timeout: 5000 });
  console.log("✓ the page uses the design tokens, off-system values are corrected, and a token edit restyles it");

  // The design system's drawings, the designer's own logo and the photo list reach the page.
  const assets = await page.evaluate(() => {
    const keep = { m: S.motifs, u: S.userMotifs };
    S.motifs = [{ name: "Crate slats", kind: "pattern", use: "behind the footer", svg: '<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="60" height="10" fill="currentColor"/></svg>' }];
    S.userMotifs = [{ name: "Logo", use: "top left, small", src: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>') }];
    const css = designVarsCSS(), dump = systemDump();
    const d = document.implementation.createHTMLDocument(""); d.body.innerHTML = '<div class="pg"><span class="mark" data-mark="mark:0" role="img" aria-label="Logo"></span></div>'; fillDesignPhotos(d);
    const r = { motifVar: /--motif-1:url\("data:image\/svg\+xml/.test(css), accentText: /--accent-text:#/.test(css), motifBrief: dump.includes('var(--motif-1)  pattern "Crate slats"'), markBrief: dump.includes('mark:0  "Logo" - top left, small'), filled: d.querySelector("[data-mark] img")?.alt === "Logo" };
    S.motifs = keep.m; S.userMotifs = keep.u; return r;
  });
  for (const [k, v] of Object.entries(assets)) if (!v) fail("design assets not passed to the page: " + k);
  console.log("✓ the drawn motifs, the designer's own logo and a readable accent reach the page");

  // Section records follow the page, and what they cite is checked against the project.
  const rec = await page.evaluate(() => ({ ids: S.design.sections.map(s => s.id), uses: sectionUses(S.design.sections[0]), cov: designCoverage() }));
  if (rec.ids.join(",") !== "hero,extra") fail("section records don't match the page: " + rec.ids);
  if (rec.uses.cards.length !== 1 || rec.uses.refs.length !== 0) fail("invented citations were not dropped: " + JSON.stringify(rec.uses));
  if (rec.cov.research.used.length !== 1 || rec.cov.research.total !== 2) fail("research coverage is wrong");
  if (!(await page.textContent("#rail-review")).includes("1 of 2 insights")) fail("the rail doesn't show what the page was built from");
  if (!(await page.textContent("#rail-review")).includes("AI alone")) fail("an ungrounded section isn't flagged");
  console.log("✓ decision records are checked against the research, inspiration and tokens");

  // Selecting a section must not rebuild the frame.
  // Wait for the frame to be wired (wireDesignFrame sets _fit) before clicking into it:
  // a click that lands while it is still loading selects nothing.
  await page.waitForFunction(() => { const f = document.querySelector("#designFrame"); return f && f._fit && f.contentDocument?.querySelector('[data-tf="hero"]'); });
  await page.evaluate(() => { document.querySelector("#designFrame").dataset.same = "1"; });
  await page.frameLocator("#designFrame").locator('[data-tf="hero"]').click({ position: { x: 5, y: 40 } });
  await page.waitForSelector('#rail-review .secpanel[data-secpanel="hero"]');
  if (!(await page.evaluate(() => document.querySelector("#designFrame").dataset.same === "1"))) fail("selecting a section reloaded the page");
  if (await frameText(".pg h1") !== "Mock site headline") fail("frame lost its content");
  // With a section selected the panel is about that section and nothing else.
  const focused = await page.textContent("#rail-review");
  if (focused.includes("sections to review") || focused.includes("Second section")) fail("the section panel still shows the overview");
  if (!focused.includes("Prompting") || !focused.includes("Farm named in the headline")) fail("the section panel is missing its record");
  await page.click("#secNext");
  await page.waitForSelector('#rail-review .secpanel[data-secpanel="extra"]');
  await page.click("#secBack");
  await page.waitForFunction(() => /sections to review/.test(document.querySelector("#rail-review").textContent) && !document.querySelector("#rail-review .secpanel"));
  if (await page.evaluate(() => !!S.sel)) fail("going back did not clear the selection");
  console.log("✓ selecting a section swaps the overview for that section's panel, without reloading the page");

  // Changing the research afterwards is noticed.
  await page.evaluate(() => { S.themes[0].cards[0].text = "Changed after the page was designed."; select(null); renderReview(); });
  if (!(await page.textContent("#rail-review")).includes("research has changed")) fail("stale design not flagged");
  console.log("✓ a design that has fallen behind its research says so");

  // The audit is axe-core run on the page in the frame: nothing in it is canned.
  await page.click('#rail-review [data-rt="audit"]');
  await page.waitForFunction(() => axView(dzFrameKey).state !== "pending" && dzReflow && dzReflow.state !== "pending", null, { timeout: 30000 });
  const ax = await page.evaluate(() => { const v = axView(dzFrameKey); return { state: v.state, error: v.error, version: v.version, fails: (v.fails || []).map(x => x.rule), passes: (v.passes || []).length }; });
  if (ax.state !== "done") fail("axe did not run: " + ax.error);
  if (!/^\d+\.\d+/.test(ax.version || "")) fail("no axe version reported");
  if (!ax.fails.includes("image-alt")) fail("axe should report the image with no alt text: " + ax.fails);
  if (ax.passes < 5) fail("axe reported too few passing rules: " + ax.passes);
  const auditText = await page.textContent("#rail-review");
  for (const want of ["axe-core " + ax.version, "An image has no text description", "Why it matters", "How to fix", "Images must have alternative text", "1.1.1", "checks pass", "fits a small phone screen"])
    if (!auditText.includes(want)) fail("audit is missing: " + want);
  for (const gone of ["More accessible than", "WCAG score", "placeholder"])
    if (auditText.includes(gone)) fail("the audit still shows seeded content: " + gone);
  // Each problem is one line until it is opened.
  await page.evaluate(() => document.querySelector('#rail-review [data-axshow="hero"]').closest("details").querySelector("summary").click());
  await page.click('#rail-review [data-axshow="hero"]');
  await page.waitForSelector('#rail-review .secpanel[data-secpanel="hero"]');
  console.log("✓ the audit is axe-core " + ax.version + " run on the designed page, and points at the section to fix");

  // History carries the page design: regenerate, then restore the one before.
  const firstAt = await page.evaluate(() => S.design.at);
  await page.evaluate(() => generateFrom("site"));
  await page.waitForFunction(at => S.design.at !== at && !gen().busy, firstAt, { timeout: 20000 });
  await page.click('#rail-review [data-rt="history"]');
  const idx = await page.evaluate(() => S.history.map(h => h.what).lastIndexOf("before AI generated site"));
  if (idx < 0) fail("regenerating did not create a version");
  if (idx < 1) fail("no version to go back to");
  // Entry idx holds the state just before the regenerate, so the version before it shows the first design.
  // Longer runs of changes start folded; open the one that holds this version.
  await page.evaluate(i => { const d = document.querySelector(`#rail-review [data-ver="${i}"]`).closest("details"); if (!d.open) d.querySelector("summary").click(); }, idx - 1);
  await page.click(`#rail-review [data-ver="${idx - 1}"]`);
  await page.waitForSelector("#designPreview");
  await page.waitForFunction(() => document.querySelector("#designPreview")?.contentDocument?.querySelector(".pg h1")?.textContent === "Mock site headline");
  await page.click("#vbBack");
  await page.waitForSelector("#designFrame");
  // Restore is offered on the version being previewed.
  await page.click(`#rail-review [data-ver="${idx - 1}"]`);
  await page.waitForSelector("#designPreview");
  await page.click(`#rail-review [data-restore="${idx - 1}"]`);
  if (await page.evaluate(() => S.design.at) !== firstAt) fail("the earlier design could not be restored");
  await page.waitForFunction(() => document.querySelector("#designFrame")?.contentDocument?.querySelector(".pg h1")?.textContent === "Mock site headline");
  console.log("✓ version history previews and restores earlier page designs");

  // Prompt one section: a question changes nothing, a request rewrites only that section.
  await page.click('#rail-review [data-rt="panel"]');
  await page.evaluate(() => { select(null); renderReviewRail(); });
  await page.click('#rail-review [data-sec="hero"]');
  await page.waitForSelector("#spForm");
  const beforeAt = await page.evaluate(() => S.design.at);
  await page.fill("#spIn", "why this?");
  await page.press("#spIn", "Enter");
  await page.waitForFunction(() => /Because members choose by farm/.test(document.querySelector("#spOut")?.textContent || ""), null, { timeout: 8000 });
  if (await page.evaluate(() => S.design.at) !== beforeAt) fail("a question changed the page");
  await page.fill("#spIn", "make the headline shorter");
  await page.press("#spIn", "Enter");
  await page.waitForFunction(() => document.querySelector("#designFrame")?.contentDocument?.querySelector(".pg h1")?.textContent === "Edited by prompt", null, { timeout: 8000 });
  const ed = await page.evaluate(() => { const d = document.querySelector("#designFrame").contentDocument; return { ids: S.design.sections.map(s => s.id), tf: [...d.querySelectorAll("[data-tf]")].map(e => e.getAttribute("data-tf")), second: !!d.querySelector('[data-tf="extra"]'), h1: d.defaultView.getComputedStyle(d.querySelector(".pg h1")).color, rec: S.design.sections[0], ver: S.history[S.history.length - 1].what }; });
  if (ed.ids.join(",") !== "hero,extra" || ed.tf.join(",") !== "hero,extra" || !ed.second) fail("the edit touched more than its section: " + JSON.stringify(ed.tf));
  if (/0, 255, 0/.test(ed.h1)) fail("an edit escaped the design system: " + ed.h1);
  if (!ed.rec.edited || !/designer's call/.test(ed.rec.receipt)) fail("the decision record was not updated");
  if (!/edited section/.test(ed.ver)) fail("the edit is not a version");
  if (!(await page.textContent('#rail-review .secpanel[data-secpanel="hero"]')).includes("Edited")) fail("the section is not marked as edited");
  await page.click("[data-spundo]");
  await page.waitForFunction(() => document.querySelector("#designFrame")?.contentDocument?.querySelector(".pg h1")?.textContent === "Mock site headline", null, { timeout: 8000 });
  console.log("✓ a section can be questioned, rewritten by prompt within the design system, and undone");
  // Explore searches Are.na with queries drawn from the research; a result saves as a credited reference.
  await page.click('.navrail [data-v="inspiration"]');
  await page.waitForFunction(() => (S.arena?.items || []).length === 4 && document.querySelectorAll('[data-whole^="explore:arena-"]').length === 4, null, { timeout: 15000 });
  const arena = await page.evaluate(() => ({ qs: S.arena.queries, names: S.arena.items.map(i => i.name), img: S.arena.items[0].img }));
  if (arena.qs.join("|") !== "farm stand sign|seed packets") fail("Are.na was not searched with the research's queries: " + arena.qs);
  if (arena.names.some(n => /IMG_\d/.test(n))) fail("a file name was shown as an Are.na title");
  if (!arena.img.startsWith("/api/image-bytes?url=")) fail("Are.na pictures must come through the server so they can be cropped and sent");
  const firstId = await page.evaluate(() => S.arena.items[0].id);
  await page.click(`[data-whole="explore:${firstId}"]`);
  const saved = await page.evaluate(id => { const t = S.tiles.find(x => x.from === id); return t && { whole: t.whole, credit: t.credit && t.credit.page, dump: inspirationDump().includes(t.title) }; }, firstId);
  if (!saved || !saved.whole || saved.credit !== `https://www.are.na/block/${firstId.replace("arena-", "")}` || !saved.dump) fail("an Are.na result did not save as a credited reference: " + JSON.stringify(saved));
  await page.fill("#arenaQ", "tin signs"); await page.press("#arenaQ", "Enter");
  await page.waitForFunction(() => S.arena.queries[0] === "tin signs", null, { timeout: 8000 });
  // A pasted board link brings in that board's images (and only its images).
  await page.fill("#arenaQ", "https://www.are.na/board-owner/mock-board"); await page.press("#arenaQ", "Enter");
  await page.waitForFunction(() => (S.arena.boards || [])[0]?.title === "Mock Board", null, { timeout: 8000 });
  const board = await page.evaluate(() => ({ ids: S.arena.items.filter(i => i.arena.board === "Mock Board").map(i => i.id), page: S.arena.boards[0].page }));
  if (board.ids.join(",") !== "arena-300,arena-301,arena-302") fail("the board's images were not brought in: " + board.ids);
  if (board.page !== "https://www.are.na/board-owner/mock-board") fail("the board is not linked: " + board.page);
  const kept = await page.evaluate(() => S.arena.items.length);
  await page.fill("#arenaQ", "no-such-board"); await page.press("#arenaQ", "Enter");
  await page.waitForFunction(n => /No public Are.na board/.test(document.querySelector("#inspBody")?.textContent || "") && S.arena.items.length === n, kept, { timeout: 8000 });
  console.log("✓ Explore searches Are.na from the research or a pasted board, and a result saves as a credited reference");
} finally { await browser.close(); server.kill(); mock.kill(); }
if (errors.length) { console.error("Page errors:\n" + errors.join("\n")); process.exit(1); }
console.log("✓ pipeline test passed");
