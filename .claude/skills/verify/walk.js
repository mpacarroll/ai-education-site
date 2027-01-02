// A parent's walk through the site, on a phone and a desktop. Used by the verify skill.
//   NODE_PATH=$(npm root -g) node .claude/skills/verify/walk.js http://127.0.0.1:8123 <screenshot folder>
// Every request that leaves the local server is blocked, so no visit is counted, no form is
// sent and Etsy is never opened. Exits 1 on the first step that fails.
const { chromium } = require("playwright");
const assert = require("assert");
const path = require("path");

const [base, out] = process.argv.slice(2);
if (!base || !out) { console.error("usage: walk.js <local base url> <screenshot folder>"); process.exit(2); }
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/, "local server only");

async function walk(browser, name, viewport) {
  const ctx = await browser.newContext({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
  await ctx.route((url) => url.origin !== new URL(base).origin, (route) => route.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
  const settled = async (step) => {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(wide <= 1, `${name}, ${step}: scrolls sideways by ${wide}px`);
    await page.screenshot({ path: path.join(out, `${name}-${step}.png`) });
  };

  await page.goto(base + "/index.html");
  await settled("1-home");

  await page.locator("#q").fill("zzqx");
  const hits = page.locator("#results a[href*='packs/']");
  await page.locator("#results").waitFor();
  assert.ok((await page.locator("#results").innerText()).trim(), "a search with no match says nothing");
  assert.strictEqual(await hits.count(), 0, "a nonsense search found guides");
  await page.locator("#q").fill("math");
  await hits.first().waitFor();
  await settled("2-search");

  await page.goto(base + "/packs/math-foundations-12wk.html");
  const buy = await page.locator("a.buy").evaluateAll((links) => [...new Set(links.map((a) => a.href))]);
  assert.strictEqual(buy.length, 1, "the buy buttons disagree: " + buy);
  assert.match(buy[0], /^https:\/\/homeschoolaitutor\.etsy\.com\/listing\/\d+$/, "buy button: " + buy[0]);
  await settled("3-course");

  await page.getByRole("link", { name: /free placement check first/ }).click();
  await page.locator(".copybtn").first().click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(copied.length > 500, "the copy button copied " + copied.length + " characters");
  await settled("4-placement-check");

  for (const [step, url] of [["5-start-here", "/start-here.html"], ["6-learn", "/learn/index.html"],
    ["7-printables", "/printables/index.html"], ["8-privacy", "/privacy/index.html"],
    ["9-blog", "/blog/index.html"]]) {
    await page.goto(base + url);
    await page.locator("main h1, main h2").first().waitFor();
    await settled(step);
  }
  await page.locator("main a[href]:not([href^='http'])").first().click();
  await page.locator("article h1, main h1").first().waitFor();
  assert.match(page.url(), /\/blog\/[a-z0-9-]+\//, "the first post did not open: " + page.url());
  await settled("10-post");
  assert.deepStrictEqual(errors, [], name + ": page errors");
  console.log(`${name}: 10 steps passed`);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await walk(browser, "phone", { width: 390, height: 844 });
    await walk(browser, "desktop", { width: 1280, height: 900 });
  } finally { await browser.close(); }
})().catch((e) => { console.error("FAILED: " + e.message); process.exit(1); });
