import { existsSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, normalize } from "node:path";
import axe from "axe-core";
import type { Browser, BrowserContextOptions, Page } from "playwright-core";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { closePages, launch } from "./page";

// The project website in Chromium, from dist-site/ (`pnpm build:site`). A small server gives the page a
// real origin: the clipboard needs one.
const ROOT = "dist-site";
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".png": "image/png",
  ".gif": "image/gif",
  ".txt": "text/plain",
  ".xml": "application/xml",
};

let browser: Browser;
let server: Server;
let base = "";
beforeAll(async () => {
  if (!existsSync(`${ROOT}/index.html`))
    throw new Error("run pnpm build and pnpm build:site first");
  server = createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0]!)).replace(
      /^(\.\.[/\\])+/,
      "",
    );
    const file = join(ROOT, path.endsWith("/") ? `${path}index.html` : path);
    if (!existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}/`;
  browser = await launch();
});
afterEach(() => closePages(browser));
afterAll(async () => {
  await browser?.close();
  server?.close();
});

const FONT_HOSTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

/** The site in a new context; `errors` collects the page errors, `aborted` the font requests. */
async function site(
  options: BrowserContextOptions = {},
  path = "",
): Promise<{ page: Page; errors: string[]; aborted: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  // the tests need no network: the web fonts of the real site are not loaded
  const aborted: string[] = [];
  await context.route(FONT_HOSTS, (route) => {
    aborted.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${base}${path}`, { waitUntil: "load" });
  return { page, errors, aborted };
}

/** The WCAG 2.2 AA problems that axe finds on the page now. */
async function problems(page: Page): Promise<string[]> {
  if (!(await page.evaluate(() => "axe" in window)))
    await page.addScriptTag({ content: axe.source });
  return page.evaluate(async () => {
    const r = await (window as unknown as { axe: typeof axe }).axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
    });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  });
}

const focused = (page: Page) => page.evaluate(() => document.activeElement?.id ?? "");
/** The distance from the top of the window to the element, in whole pixels. */
const topOf = (page: Page, id: string) =>
  page.evaluate((i) => Math.round(document.getElementById(i)!.getBoundingClientRect().top), id);
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme ?? null);
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const WHITE = "rgb(255, 255, 255)";
const DARK = "rgb(14, 18, 23)";

describe("site test setup", () => {
  it("does not load the web fonts from the network", async () => {
    const { page, errors, aborted } = await site();
    // the page asks for the fonts of Google, and the helper answers each request with an abort
    expect(aborted.length).toBeGreaterThan(0);
    expect(aborted.every((u) => FONT_HOSTS.test(u))).toBe(true);
    expect(await page.evaluate(() => document.fonts.status)).toBe("loaded");
    expect(errors).toEqual([]);
  });
});

describe("site accessibility", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    it(`has no WCAG 2.2 AA problem in ${colorScheme} mode, on a desktop and on a phone with the menu open`, async () => {
      const { page, errors } = await site({ colorScheme });
      expect(await problems(page)).toEqual([]);
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await problems(page)).toEqual([]);
      await page.click("#menu");
      expect(await problems(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  it("starts with a skip link to the content", async () => {
    const { page } = await site();
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.className)).toBe("skip");
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => location.hash)).toBe("#top");
  });

  it("does not scroll sideways from a small phone to a desktop", async () => {
    const { page } = await site();
    for (const width of [320, 375, 390, 430, 721, 745, 768, 1100, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect([width, await page.evaluate(() => document.documentElement.scrollWidth)]).toEqual([
        width,
        width,
      ]);
    }
  });
});

describe("what's new page", () => {
  const WHATS_NEW = "whats-new.html";

  for (const colorScheme of ["light", "dark"] as const) {
    it(`has no WCAG 2.2 AA problem in ${colorScheme} mode, on a desktop and on a phone with the menu open`, async () => {
      const { page, errors } = await site({ colorScheme }, WHATS_NEW);
      expect(await problems(page)).toEqual([]);
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await problems(page)).toEqual([]);
      await page.click("#menu");
      expect(await problems(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  it("does not scroll sideways from a small phone to a desktop", async () => {
    const { page } = await site({}, WHATS_NEW);
    for (const width of [320, 375, 390, 430, 721, 745, 768, 1000, 1100, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect([width, await page.evaluate(() => document.documentElement.scrollWidth)]).toEqual([
        width,
        width,
      ]);
    }
  });

  it("keeps the header links on one line where the menu button is not shown", async () => {
    const { page } = await site();
    for (const width of [901, 1000, 1100, 1101]) {
      await page.setViewportSize({ width, height: 900 });
      if (await page.isVisible("#menu")) continue;
      const tops = await page.$$eval("#site-nav a", (as) =>
        as.map((a) => Math.round(a.getBoundingClientRect().top)),
      );
      expect([width, new Set(tops).size]).toEqual([width, 1]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });

  it("opens a section of the home page from the header, and comes back from the home page", async () => {
    const { page, errors } = await site({}, WHATS_NEW);
    await page.click('#site-nav a[href="index.html#tools"]');
    await page.waitForURL(/index\.html#tools$/);
    expect(await page.isVisible("#tools")).toBe(true);
    await page.click('#site-nav a[href="whats-new.html"]');
    await page.waitForURL(/whats-new\.html$/);
    expect(await page.isVisible("#update")).toBe(true);
    expect(errors).toEqual([]);
  });

  it("stops a link to a release below the header that stays at the top", async () => {
    const { page } = await site({}, WHATS_NEW);
    const id = await page.$eval("article", (a) => a.id);
    await page.goto(`${base}${WHATS_NEW}#${id}`, { waitUntil: "load" });
    await expect.poll(() => topOf(page, id)).toBeGreaterThan(0);
    const bar = await page.$eval(".site-bar", (b) => b.getBoundingClientRect().bottom);
    expect(await topOf(page, id)).toBeGreaterThanOrEqual(Math.floor(bar));
  });

  it("opens each link out of the site in a new tab, and says so", async () => {
    const { page } = await site({}, WHATS_NEW);
    const links = await page.$$eval("main a[href^='http']", (as) =>
      as.map((a) => [a.getAttribute("target"), a.getAttribute("rel"), a.textContent?.trim()]),
    );
    expect(links.length).toBeGreaterThan(2);
    for (const [target, rel, text] of links) {
      expect([text, target, rel]).toEqual([text, "_blank", "noopener"]);
      expect(text).toMatch(/\(opens in a new tab\)$/);
    }
  });
});

describe("site footer", () => {
  it("opens the external links of the header and the footer in a new tab, and says so", async () => {
    const { page } = await site();
    const links = await page.$$eval("header a[href^='http'], footer a[href^='http']", (as) =>
      as.map((a) => [a.getAttribute("target"), a.getAttribute("rel"), a.textContent?.trim()]),
    );
    expect(links.length).toBe(7);
    for (const [target, rel, text] of links) {
      expect([text, target, rel]).toEqual([text, "_blank", "noopener"]);
      expect(text).toMatch(/\(opens in a new tab\)$/);
    }
  });

  it("opens the demo of the header in a new tab, and says so", async () => {
    const { page } = await site();
    const [target, rel, text] = await page.$eval("#site-nav a[href='demo/index.html']", (a) => [
      a.getAttribute("target"),
      a.getAttribute("rel"),
      a.textContent?.trim(),
    ]);
    expect([target, rel]).toEqual(["_blank", "noopener"]);
    expect(text).toBe("demo (opens in a new tab)");
  });

  it("names the version link for screen readers by what it opens", async () => {
    const { page } = await site();
    const version = JSON.parse(readFileSync("package.json", "utf8")).version;
    const link = page.getByRole("link", {
      name: `v${version} release notes (opens in a new tab)`,
      exact: true,
    });
    expect(await link.count()).toBe(1);
    // on screen only the version shows: the rest is clipped to a 1 px box
    const box = await link.locator(".sr-only").boundingBox();
    expect(box!.width * box!.height).toBeLessThanOrEqual(1);
  });
});

describe("site header", () => {
  it("shows the section links on a desktop and a menu button on a phone", async () => {
    const { page } = await site();
    expect(await page.isVisible("#site-nav")).toBe(true);
    expect(await page.isVisible("#menu")).toBe(false);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.isVisible("#site-nav")).toBe(false);
    expect(await page.isVisible("#menu")).toBe(true);
  });

  it("keeps the header at the top while the page scrolls, and a section link stops below it", async () => {
    const { page } = await site();
    await page.click('#site-nav a[href="#start"]');
    // the scroll is smooth and takes longer than the default 1 s poll: wait until it ends at the bottom
    // of the header
    await expect.poll(() => topOf(page, "start"), { timeout: 5000 }).toBe(64);
    expect((await page.locator(".site-bar").boundingBox())!.y).toBe(0);
    expect(await page.isVisible('#site-nav a[href="#ask"]')).toBe(true);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.click("#menu");
    await page.click('#site-nav a[href="#dashboard"]');
    await expect.poll(() => topOf(page, "dashboard"), { timeout: 5000 }).toBe(64);
    expect((await page.locator(".site-bar").boundingBox())!.y).toBe(0);
    expect(await page.isVisible("#menu")).toBe(true);
  });

  it("opens the phone menu and closes it with Escape, a link or the button", async () => {
    const { page } = await site({ viewport: { width: 390, height: 844 } });
    await page.click("#menu");
    expect(await page.getAttribute("#menu", "aria-expanded")).toBe("true");
    expect(await page.$$eval("#site-nav a", (links) => links.length)).toBe(8);
    await page.keyboard.press("Escape");
    expect(await page.isVisible("#site-nav")).toBe(false);
    expect(await focused(page)).toBe("menu");
    await page.click("#menu");
    await page.click('#site-nav a[href="#tools"]');
    expect(await page.isVisible("#site-nav")).toBe(false);
    expect(await page.evaluate(() => location.hash)).toBe("#tools");
    await page.click("#menu");
    await page.click("#menu");
    expect(await page.getAttribute("#menu", "aria-label")).toBe("Menu");
  });

  it("follows the system mode, and keeps a toggled mode only while it differs from the system", async () => {
    const { page } = await site({ colorScheme: "dark" });
    expect(await background(page)).toBe(DARK);
    await page.click("#mode");
    expect([await theme(page), await background(page)]).toEqual(["light", WHITE]);
    expect(await page.evaluate(() => localStorage.getItem("mode"))).toBe("light");
    // the next visit gets the saved choice before the page script runs: Chromium can start a reload
    // before it stores the write of the click, and then the new page reads no choice (flaky in CI)
    await page.context().addInitScript(() => localStorage.setItem("mode", "light"));
    await page.reload({ waitUntil: "load" });
    expect(await theme(page)).toBe("light");
    // the system turns light: the saved choice now matches it, so the page follows the system again
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => theme(page)).toBe(null);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => background(page)).toBe(DARK);
    expect(await page.evaluate(() => localStorage.getItem("mode"))).toBe(null);
  });
});

describe("site sections", () => {
  it("moves between the sport tabs with the arrow keys, Home and End, with one Tab stop", async () => {
    const { page } = await site();
    await page.focus("#tab-running");
    await page.keyboard.press("ArrowRight");
    expect([await focused(page), await page.textContent("#sportname")]).toEqual([
      "tab-strength",
      "strength",
    ]);
    await page.keyboard.press("End");
    expect([await focused(page), await page.textContent("#sportname")]).toEqual([
      "tab-every",
      "every activity",
    ]);
    expect(await page.getAttribute("#ask-panel", "aria-labelledby")).toBe("tab-every");
    await page.keyboard.press("ArrowRight");
    expect(await focused(page)).toBe("tab-running");
    await page.keyboard.press("Home");
    expect(await focused(page)).toBe("tab-running");
    expect(
      await page.$$eval(
        ".picker [role=tab]",
        (tabs) => tabs.filter((t) => (t as HTMLElement).tabIndex === 0).length,
      ),
    ).toBe(1);
  });

  it("keeps the same height for every sport, on a desktop and on a phone", async () => {
    const { page } = await site();
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const heights = new Set<number>();
      for (const tab of await page.$$(".picker [role=tab]")) {
        await tab.click();
        heights.add(await page.$eval("#ask", (e) => Math.round(e.getBoundingClientRect().height)));
      }
      expect([width, heights.size]).toEqual([width, 1]);
    }
  });

  it("pins the coach prompts to the bottom on a wide page, and keeps them after the questions on a phone", async () => {
    const { page } = await site();
    const place = () =>
      page.$eval(".qs-set.on", (set) => {
        const coach = set.querySelector(".coach");
        if (!coach) return null;
        const top = coach.querySelector("p")!.getBoundingClientRect().top;
        return {
          toBottom: Math.round(
            set.getBoundingClientRect().bottom - coach.getBoundingClientRect().bottom,
          ),
          fromAbove: Math.round(top - coach.previousElementSibling!.getBoundingClientRect().bottom),
        };
      });
    for (const width of [1440, 900]) {
      await page.setViewportSize({ width, height: 900 });
      for (const sport of ["running", "strength", "every"]) {
        await page.click(`.picker [data-sport=${sport}]`);
        const at = await place();
        expect([width, sport, at?.toBottom]).toEqual([width, sport, 0]);
        expect(at?.fromAbove).toBeGreaterThanOrEqual(32);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const sport of ["running", "strength", "every"]) {
      await page.click(`.picker [data-sport=${sport}]`);
      expect([sport, (await place())?.fromAbove]).toEqual([sport, 32]);
    }
  });

  it("shows the coach prompts of each sport with its questions only", async () => {
    const { page } = await site();
    const shown = () =>
      page.$$eval(".qs-set.on .coach td code", (c) => c.map((x) => x.textContent));
    expect(await shown()).toEqual(["run-review", "race-readiness"]);
    await page.click(".picker [data-sport=strength]");
    expect(await shown()).toEqual(["strength-review"]);
    await page.click(".picker [data-sport=cycling]");
    expect(await shown()).toEqual(["ride-review"]);
    await page.click(".picker [data-sport=every]");
    expect(await shown()).toEqual(["train-today", "week-review", "block-review", "year-review"]);
    await page.click(".picker [data-sport=padel]");
    expect(await shown()).toEqual([]);
    expect(await page.isVisible(".coach")).toBe(false);
    await page.click(".picker [data-sport=running]");
    expect(await shown()).toEqual(["run-review", "race-readiness"]);
  });

  it("selects the sport of a hero cell, with its note for the questions written for the page", async () => {
    const { page } = await site();
    await page.click(".wall .f-padel");
    expect(await page.textContent("#sportname")).toBe("padel");
    expect(await page.textContent(".qs-set.on .qs-note")).toContain("written for this page");
    await page.click(".wall .f-every");
    expect(await page.textContent("#sportname")).toBe("every activity");
    expect(await page.textContent(".qs-set.on .qs-note")).toContain(
      "Any activity your Garmin records",
    );
    await page.click(".wall .f-strength");
    expect(await page.$(".qs-set.on .qs-note")).toBeNull();
    // the ride questions come from the README: no note
    await page.click(".wall .f-cycling");
    expect(await page.$(".qs-set.on .qs-note")).toBeNull();
  });

  it("shows one client pane at a time, and the arrow keys move between the clients", async () => {
    const { page } = await site();
    const visible = () =>
      page.$$eval(".clientpane", (panes) =>
        panes.filter((p) => (p as HTMLElement).offsetParent).map((p) => p.id),
      );
    expect(await visible()).toEqual(["c-desktop"]);
    await page.focus("#t-desktop");
    await page.keyboard.press("ArrowRight");
    expect([await focused(page), await visible()]).toEqual(["t-code", ["c-code"]]);
    await page.click("#t-codex");
    expect(await visible()).toEqual(["c-codex"]);
  });

  it("shows the dashboard as a page file or in the chat, one view at a time", async () => {
    const { page, errors } = await site();
    const visible = () =>
      page.$$eval(".shot .view", (views) =>
        views.filter((v) => (v as HTMLElement).offsetParent).map((v) => v.id),
      );
    expect(await visible()).toEqual(["v-file"]);
    const gif = await page.locator("#v-file img").boundingBox();
    await page.click("#t-chat");
    expect(await visible()).toEqual(["v-chat"]);
    // the image of the page in a chat is there, and the view keeps the shape of the GIF
    const img = page.locator("#v-chat img");
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1520);
    const chat = await page.locator("#v-chat .chat").boundingBox();
    expect(Math.abs(chat!.height - gif!.height)).toBeLessThan(2);
    await page.keyboard.press("ArrowLeft");
    expect([await focused(page), await visible()]).toEqual(["t-file", ["v-file"]]);
    expect(errors).toEqual([]);
  });

  it("shows a still image with reduced motion and the GIF otherwise", async () => {
    for (const [reducedMotion, name] of [
      ["reduce", "dashboard.webp"],
      ["no-preference", "dashboard.gif"],
    ] as const) {
      const { page, errors } = await site({ reducedMotion });
      const img = page.locator("#v-file img");
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() => img.evaluate((i: HTMLImageElement) => i.currentSrc.split("/").pop()))
        .toBe(name);
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1000);
      expect(errors).toEqual([]);
    }
  });

  it("copies the install command and tells screen readers", async () => {
    const { page } = await site({ permissions: ["clipboard-read", "clipboard-write"] });
    await page.click(".install .copy");
    // the clipboard answers later: the announcement follows it
    await expect.poll(() => page.textContent("#copy-status")).toBe("Copied to the clipboard.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      await page.textContent("#npx"),
    );
  });
});

describe("site demo", () => {
  it("has its own title, description and canonical link", async () => {
    const html = readFileSync(join(ROOT, "demo/index.html"), "utf8");
    expect(html).toContain("<title>Demo dashboard - garmin-personal-mcp</title>");
    expect(html).toMatch(/<meta name="description" content="A demo of the training dashboard/);
    expect(html).toMatch(/<link rel="canonical" href="https:\/\/[^"]+\/demo\/" \/>/);
    const { page, errors } = await site();
    await page.goto(`${base}demo/index.html`, { waitUntil: "load" });
    expect(errors).toEqual([]);
  });

  it("shows a page updated for a year: the workout trend has every session, with its form", async () => {
    const { page, errors } = await site();
    await page.goto(`${base}demo/index.html#running`, { waitUntil: "load" });
    const tile = "[data-id=workoutTrend]";
    await page.waitForSelector(tile);
    // every repeated run has its laps: no session is left out
    expect(await page.textContent(tile)).not.toContain("left out");
    // the widget starts with the newest repeated run: keep Track Intervals only
    await page.click(`${tile} >> text=/^Track Intervals/`);
    const others = page.locator(`${tile} [aria-label='Workouts to compare'] [aria-pressed=true]`, {
      hasNotText: /^Track Intervals/,
    });
    while ((await others.count()) > 0) await others.first().click();
    expect(await page.textContent(`${tile} h3`)).toBe("Track Intervals");
    // the 10 newest sessions, the others behind "Show all"
    expect(await page.$$eval(`${tile} table.data tbody tr:not([hidden])`, (r) => r.length)).toBe(
      10,
    );
    expect(await page.textContent(`${tile} .btn.more`)).toMatch(/^Show all \d+$/);
    // the running form of the reps, from the laps
    const head = await page.$$eval(`${tile} table.data th`, (h) => h.map((x) => x.textContent));
    const gct = await page.$$eval(
      `${tile} table.data tbody tr`,
      (r, c) => r.map((x) => x.children[c].textContent),
      head.indexOf("Ground contact"),
    );
    for (const v of gct) expect(v).toMatch(/^\d+ ms$/);
    expect(errors).toEqual([]);
  });

  it("shows the Year tab with a resting HR in each month and the Recovery trend, and its note names both", async () => {
    const { page, errors } = await site();
    await page.goto(`${base}demo/index.html#year`, { waitUntil: "load" });
    const tile = "[data-id=yearRecovery]";
    await page.waitForSelector(`${tile} canvas`);
    // the HRV and the resting HR each have a chart
    expect(await page.$$(`${tile} canvas`)).toHaveLength(2);
    expect((await page.$$("[data-id=yearRecords] canvas")).length).toBeGreaterThan(0);
    const rows = await page.$$eval(`${tile} table.data tbody tr`, (r) =>
      r.map((x) => x.textContent),
    );
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.join()).not.toContain("n/a");
    expect(await page.textContent("[data-id=yearTotals]")).not.toContain("n/a");
    expect(await page.textContent(".demo-note")).toContain(
      "The Year tab and the Recovery trend are off on a new page",
    );
    await page.click("[data-tab=recovery]");
    await page.waitForSelector("[data-id=recoveryTrend] canvas");
    expect(errors).toEqual([]);
  });
});
