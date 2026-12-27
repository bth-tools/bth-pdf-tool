/* Optional rendered checks. Use an existing Playwright installation and Chrome.
 * All app requests resolve to local files. The fixture and downloads are synthetic. */
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const { PDFDocument } = require("pdf-lib");

const sizes = [
  [3840, 2160], [2560, 1440], [1920, 1080], [1536, 864], [1440, 900], [1366, 768],
  [1280, 720], [1024, 768], [960, 1080], [768, 1024], [430, 932], [390, 844],
  [375, 667], [320, 568], [844, 390], [1280, 480]
];

async function schedule() {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText([
    "Example Student | Program", "ENG 100: English", "Campus: Hilo",
    "When/Where: M (0900 to 1050) / ROOM", "Credits: 3",
    "Start date: AUG 24 2026", "End date: DEC 18 2026",
    "HIST 101: History", "Campus: Maui College",
    "When/Where: (TBA to TBA) / ONLINE", "Credits: 2",
    "Start date: AUG 24 2026", "End date: DEC 18 2026"
  ].join("\n"), { x: 36, y: 740, size: 14, lineHeight: 22 });
  return { name: "example.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) };
}

async function run(browser) {
  const errors = [], downloads = [];
  const page = await browser.newPage({
    viewport: {width: 1536, height: 864}, reducedMotion: "reduce", hasTouch: true
  });
  page.setDefaultTimeout(5000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("download", download => downloads.push(download));
  const origin = "http://127.0.0.1";
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    const file = path.resolve(__dirname, decodeURIComponent(url.pathname.slice(1)) || "index.html");
    if (url.origin !== origin || !file.startsWith(__dirname + path.sep)) {
      errors.push("Unexpected request " + url);
      return route.abort();
    }
    return route.fulfill({ path: file, contentType: file.endsWith(".mjs") ? "text/javascript" : undefined });
  });
  await page.goto(origin);
  const find = selector => page.locator(selector);
  const click = selector => find(selector).click();
  const jump = n => find(".guide-jump").nth(n - 1).click();
  const check = async n => assert.equal(await find(".current .guide-number").textContent(), String(n));
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  const fits = async () => assert.deepEqual(await page.evaluate(() => {
    const problems = [];
    const form = document.querySelector(".wrap").getBoundingClientRect();
    if (document.documentElement.scrollWidth > innerWidth) problems.push("page overflow");
    for (const control of document.querySelectorAll("#guide button, #guide .guide-picker")) {
      if (!control.getClientRects().length) continue;
      const r = control.getBoundingClientRect();
      if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth ||
          (guide.dataset.mode !== "compact" && r.right > form.left && r.left < form.right)) {
        problems.push(control.outerHTML.slice(0, 90));
      }
    }
    return problems;
  }), []);
  const guide = find("#guide");
  assert.equal(await guide.isVisible(), false);
  assert.equal(await find(".wrap").evaluate(el => el.offsetWidth), 760);
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "howToBtn");
  await page.keyboard.press("Enter");
  assert.equal(await find(".guide-jump").count(), 13);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "themeSelect");
  await page.keyboard.press("Escape");
  assert(await find(".guide-close:visible").isVisible());
  await page.keyboard.press("Tab");
  await check(2);
  await page.keyboard.press("Escape");
  assert.equal(await guide.getAttribute("hidden"), "");
  for (let i = 0; i < 4; i++) {
    await click("#howToBtn");
    await click(".guide-close:visible");
  }
  await click("#howToBtn");
  await page.emulateMedia({colorScheme:"dark"});
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  for (const theme of ["light", "dark", "system"]) {
    await page.selectOption("#themeSelect", theme);
    for (const [width, height] of sizes) {
      await resize(width, height);
      const mode = width >= 1344 ? "wide" : width >= 960 && height >= 720 ? "side" : "compact";
      assert.equal(await guide.getAttribute("data-mode"), mode, width + " x " + height);
      await fits();
    }
  }
  console.log("PASS: keyboard, repeated open/close, 16 viewports in all three themes");
  await resize(1536, 864);
  await page.waitForTimeout(220);
  const fixed = await find(".guide-panel").evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top));
  for (const x of [120, 1400, 12, 765]) {
    const before = await page.evaluate(() => scrollY);
    await page.mouse.move(x, 310);
    await page.mouse.wheel(0, 220);
    await page.waitForFunction(y => scrollY > y, before);
    assert.deepEqual(await find(".guide-panel").evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top)), fixed);
  }
  await page.waitForTimeout(200);
  await find("#year").hover();
  await check(5);
  await find("#name").focus();
  await find("#year").hover();
  await check(4);
  for (let n = 1; n <= 13; n++) {
    await jump(n);
    await check(n);
    assert(await find(".guide-target").isVisible());
    if (n === 9) assert(await find(".guide-hint").isVisible());
    const info = find(".guide-info").nth(n - 1);
    await info.click();
    assert.equal(await info.getAttribute("aria-expanded"), "true");
    assert(await page.evaluate(n => document.querySelector("#guideDetails p").innerHTML.trim() ===
      document.getElementById("guideContent").content.querySelectorAll("li")[n-1].innerHTML.trim(), n));
    await click("#guideCollapse");
    assert(await find("#guideDetails").isHidden());
    assert.equal(await info.getAttribute("aria-expanded"), "false");
  }
  assert.equal(await find(".wrap input:checked").count(), 0);
  assert.equal(downloads.length, 0);
  console.log("PASS: scrolling, hover/focus priority, 13 destinations and full instructions");
  await find(".guide-info").nth(5).click();
  await click('#guideDetails a[href="#actualDates"]');
  assert(await find("#actualDates").evaluate(el=>el.open));
  await click("#actualDates summary");
  await click("#guideCollapse");
  await click("#addUnavailable");
  await click(".add-unavailable-time");
  await find(".u-start").last().fill("13:00");
  await check(6);
  await find(".remove-time").last().click();
  await click(".remove-unavailable-group");
  await page.fill(".c-code", "SCI 101");
  await click("#addClass");
  const second = find(".class-item").last();
  await second.locator(".c-code").fill("ART 201");
  await check(7);
  await second.locator(".async-times summary").click();
  await check(8);
  await second.locator(".c-meets").check();
  await second.locator(".add-meeting").click();
  await second.locator(".m-start").last().fill("10:00");
  await check(9);
  await second.locator(".meeting-row .del").last().click();
  await second.locator(".c-custom-study").check();
  await second.locator(".add-study").click();
  await second.locator(".s-hours").last().fill("1");
  await check(10);
  await second.locator(".remove-time").last().click();
  await jump(9);
  assert(await second.locator(".meetings.guide-target").isVisible());
  await jump(10);
  assert(await second.locator(".guide-target .c-custom-study").isVisible());
  await find(".guide-info").nth(9).click();
  await second.locator(".class-row .del").click();
  assert(await find("#guideDetails").isHidden());
  await jump(7);
  assert(await find(".class-row.guide-target").isVisible());
  await click(".class-row .del");
  await jump(10);
  assert(await find(".guide-hint").isVisible());
  assert.equal(await find(".class-item").count(), 0);
  console.log("PASS: dynamic controls, most recent class, removal and empty list");
  await page.fill("#year", "2026");
  await page.selectOption("#month", "8");
  for (const key of ["816", "817", "819"]) await click("#form" + key);
  await page.setInputFiles("#scheduleFile", await schedule());
  await page.waitForFunction(() => importReview.querySelector(".import-course") || importStatus.textContent.includes("Could not"));
  assert.equal(await find(".import-course").count(), 2, await find("#importStatus").textContent());
  await page.fill("#importReview .m-end", "11:00");
  await check(3);
  await resize(390, 844);
  await check(3);
  assert.equal(await find("#importReview .m-end").inputValue(), "11:00");
  await fits();
  await find(".import-confirm input").tap();
  await find("#importReview button.primary").tap();
  assert.equal(await find("#institution").inputValue(), "UH Hilo; UH Maui College");
  await find(".m-start").tap();
  await check(9);
  await find(".c-custom-study").last().tap();
  await check(10);
  await page.selectOption(".s-day", "2");
  await page.fill(".s-start", "14:00");
  await page.fill(".s-hours", "1");
  await find(".study-preview summary").last().tap();
  for (const [width,height] of sizes) {
    await resize(width,height);
    await fits();
    await check(10);
    assert.equal(await find(".s-hours").inputValue(), "1");
    assert(await find(".study-preview").last().evaluate(el => el.open));
  }
  await resize(375,667);
  for (const n of [3,6,10,11]) {
    await page.selectOption("#guideSelect", String(n));
    await check(n);
    await find("#guideMore").tap();
    assert(await find("#guideDetails").isVisible());
    await fits();
    await find("#guideCollapse").tap();
  }
  await find("#guidePrev").tap();
  await check(10);
  await find("#guideNext").tap();
  await check(11);
  await find(".week-details summary").tap();
  await check(11);
  await find("#generate").tap();
  await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Done."));
  await check(13);
  await page.waitForTimeout(1200);
  for (const key of ["816","817","819"]) {
    const download = downloads.find(d => d.suggestedFilename().startsWith("DHS" + key));
    assert(download, key);
    const pdf = await PDFDocument.load(require("node:fs").readFileSync(await download.path()));
    assert(pdf.getForm().getFields().length);
  }
  await page.selectOption("#guideSelect", "4");
  await find("#name").fill("Sample Student");
  const offset = () => find("#name").evaluate(el => el.getBoundingClientRect().top);
  await resize(1536,864);
  await resize(390,844);
  assert(await offset() >= await guide.evaluate(el => el.offsetHeight));
  const top = await offset();
  await find(".guide-close:visible").tap();
  assert(Math.abs(await offset() - top) < 5);
  assert.equal(await find("#name").inputValue(), "Sample Student");
  assert.equal(await find(".guide-target").count(), 0);
  assert.equal(await find(".form-picker input:checked").count(), 3);
  assert.equal(await find(".class-item").count(), 2);
  assert.deepEqual(errors, []);
  await page.reload();
  assert(await guide.isHidden());
  assert.equal(await find("#name").inputValue(), "");
  console.log("PASS: local STAR import, touch, resize, all three downloads, position and privacy");
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BTH_BROWSER || "chrome" });
  try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
