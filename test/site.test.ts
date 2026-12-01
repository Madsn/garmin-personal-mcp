import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  demoHead,
  facts,
  releases,
  render,
  renderWhatsNew,
  themeGroups,
  values,
} from "../scripts/build-site.mjs";
import { gifIsCurrent, STAMP_FILE } from "../scripts/demo-stamp.mjs";
import type { Activity } from "../src/analytics/calc";
import { type YearSummary, yearSummary } from "../src/analytics/year";
import { addDays } from "../src/dates";
import { THEMES } from "../src/page/theme";
import { AUTHORED, QUESTIONS } from "../site/questions";

const NEW_TAB = '<span class="sr-only"> (opens in a new tab)</span>';
const REPO = "https://github.com/indaco/garmin-personal-mcp";

/** A string as an exact regex source. */
const reEscape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The notes of one version, with these lines as its Highlights. */
const note = (version: string, ...lines: string[]) =>
  [`## v${version} - 2026-11-03`, "", "### Highlights", "", ...lines, ""].join("\n");

describe("releases on the website", () => {
  const roots: string[] = [];
  /** A folder with these .changes files: file name -> text. */
  const changes = (files: Record<string, string>) => {
    const root = mkdtempSync(join(tmpdir(), "site-changes-"));
    roots.push(root);
    mkdirSync(join(root, ".changes"));
    for (const [name, text] of Object.entries(files))
      writeFileSync(join(root, ".changes", name), text);
    return root;
  };
  const htmlOf = (...lines: string[]) =>
    releases(changes({ "v1.0.0.md": note("1.0.0", ...lines) }), REPO)[0]!.html;

  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true });
  });

  it("gives the newest version first, by number and not by text", () => {
    const root = changes({
      "v0.9.0.md": note("0.9.0", "Nine."),
      "v0.10.0.md": note("0.10.0", "Ten."),
      "v0.2.0.md": note("0.2.0", "Two."),
    });
    expect(releases(root, REPO).map((r) => r.version)).toEqual(["0.10.0", "0.9.0", "0.2.0"]);
  });

  it("gives the id, the date and the GitHub link of a version", () => {
    const root = changes({ "v0.10.0.md": note("0.10.0", "Ten.") });
    expect(releases(root, REPO)).toEqual([
      {
        version: "0.10.0",
        id: "v0-10-0",
        date: "2026-11-03",
        dateText: "November 3, 2026",
        url: `${REPO}/releases/tag/v0.10.0`,
        html: "<p>Ten.</p>",
      },
    ]);
  });

  it("does not list a version without Highlights, or other files", () => {
    const root = changes({
      "v0.1.0.md": "## v0.1.0 - 2026-10-27\n\n### 🚀 Enhancements\n\n- first version\n",
      "v0.2.0.md": note("0.2.0", "Two."),
      "notes.md": "### Highlights\n\nNot a release.\n",
    });
    expect(releases(root, REPO).map((r) => r.version)).toEqual(["0.2.0"]);
  });

  it("ends the Highlights at the next heading of any level, and at a rule", () => {
    expect(htmlOf("Ten.", "", "#### Upgrading", "", "Restart.")).toBe("<p>Ten.</p>");
    expect(htmlOf("Ten.", "", "### 🚀 Enhancements", "", "- a commit")).toBe("<p>Ten.</p>");
    expect(htmlOf("Ten.", "", "---", "", "Other.")).toBe("<p>Ten.</p>");
  });

  it("converts paragraphs, bullets, bold text, code and links", () => {
    expect(
      htmlOf(
        "One line",
        "goes on.",
        "",
        "Other.",
        "",
        "- **Bold `setup`.** Run `a**b**`.",
        "- See [the guide](https://example.com/a?x=1&y=2).",
      ),
    ).toBe(
      "<p>One line goes on.</p><p>Other.</p><ul>" +
        "<li><strong>Bold <code>setup</code>.</strong> Run <code>a**b**</code>.</li>" +
        `<li>See <a href="https://example.com/a?x=1&amp;y=2" target="_blank" rel="noopener">the guide${NEW_TAB}</a>.</li>` +
        "</ul>",
    );
  });

  it("escapes HTML in the text and in code", () => {
    expect(htmlOf("A <b> & `<i>`.")).toBe("<p>A &lt;b&gt; &amp; <code>&lt;i&gt;</code>.</p>");
  });

  it.each([
    ["a quote", "> quoted"],
    ["a numbered list", "1. first"],
    ["a table", "| a | b |"],
    ["a code block", "```bash"],
    ["an indented line", "  more"],
    ["a star bullet", "* item"],
    ["open bold text", "**open"],
    ["open code", "`open"],
    ["a link that is not https", "[a](http://example.com)"],
    ["a script link", "[a](javascript:alert)"],
    ["a link with a quote", '[a](https://example.com/"x)'],
    ["a relative link", "[a](guide/a.md)"],
    ["code in a link address", '[a](https://example.com/`" onmouseover="alert(1)`)'],
  ])("refuses %s, so that no raw Markdown reaches the page", (_, line) => {
    expect(() => htmlOf(line)).toThrow(/v1\.0\.0\.md/);
  });

  it("refuses empty Highlights", () => {
    expect(() => htmlOf("", "#### Upgrading")).toThrow(/v1\.0\.0\.md: the Highlights have no text/);
  });

  it("refuses a heading that does not match the file name, or has no date", () => {
    expect(() => releases(changes({ "v1.0.0.md": note("1.0.1", "One.") }), REPO)).toThrow(
      /v1\.0\.0\.md/,
    );
    expect(() =>
      releases(changes({ "v1.0.0.md": "## v1.0.0\n\n### Highlights\n\nOne.\n" }), REPO),
    ).toThrow(/v1\.0\.0\.md/);
  });

  it("has the Highlights and the upgrade text in the notes of the current version", () => {
    const { version } = JSON.parse(readFileSync("package.json", "utf8"));
    const lines = readFileSync(`.changes/v${version}.md`, "utf8").split("\n");
    expect(lines).toContain("### Highlights");
    expect(lines).toContain("#### Upgrading");
    expect(facts().releases[0]!.version).toBe(version);
  });
});

const description = (html: string) => html.match(/<meta name="description" content="([^"]*)"/)![1];

describe("demo page head", () => {
  const vals = { url: "https://example.test/" } as Record<string, string>;
  const page =
    '<!doctype html><head><meta charset="utf-8"><title>Training + Recovery</title></head><body>x</body>';

  it("replaces the title and adds a description and a canonical link, and keeps the rest", () => {
    const out = demoHead(page, vals);
    expect(out).toContain("<title>Demo dashboard - garmin-personal-mcp</title>");
    expect(out).not.toContain("Training + Recovery");
    expect(out).toContain(
      '<meta name="description" content="A demo of the training dashboard that garmin-personal-mcp writes, with made-up data." />',
    );
    expect(out).toContain('<link rel="canonical" href="https://example.test/demo/" />');
    expect(out.match(/<title>/g)).toHaveLength(1);
    expect(out.match(/rel="canonical"/g)).toHaveLength(1);
    expect(out.match(/name="description"/g)).toHaveLength(1);
    expect(out.startsWith('<!doctype html><head><meta charset="utf-8"><title>')).toBe(true);
    expect(out.endsWith("</head><body>x</body>")).toBe(true);
  });

  it("keeps a $& in a value literal", () => {
    expect(demoHead(page, { url: "https://e.test/$&/" })).toContain(
      'href="https://e.test/$&/demo/"',
    );
  });

  it("throws when the head has no title or more than one", () => {
    expect(() => demoHead("<head></head>", vals)).toThrow(/title/);
    expect(() => demoHead("<title>a</title><title>b</title>", vals)).toThrow(/title/);
  });

  it("ignores a <title> text far in the page, in a data block", () => {
    const big = `<head><title>T</title></head><script>${"x".repeat(3000)}"<title>"</script>`;
    expect(() => demoHead(big, vals)).not.toThrow();
  });
});

/** The page description that `values` gives for this site description. */
const described = (text: string) => {
  const f = facts();
  return values({ ...f, site: { ...f.site, description: text } }).description;
};

describe("html escaping in the site values", () => {
  it("escapes quotes, so a description cannot leave a content attribute", () => {
    expect(described('a "quoted" <b>')).toBe("a &quot;quoted&quot; &lt;b&gt;");
  });

  it("escapes & first, so a quote entity is not escaped twice", () => {
    expect(described('Tom & "Jerry"')).toBe("Tom &amp; &quot;Jerry&quot;");
    expect(described("&quot;")).toBe("&amp;quot;");
  });

  it("leaves text without quotes as it was", () => {
    expect(described("plain text, 100% fine")).toBe("plain text, 100% fine");
  });
});

describe("reEscape", () => {
  it("makes a regex of its text that matches exactly that text", () => {
    const meta = ".+*?^$(){}[]|\\";
    expect(new RegExp(reEscape(meta)).test(meta)).toBe(true);
    expect(new RegExp(reEscape(meta)).test("x")).toBe(false);
  });

  it("matches a version with a + only when escaped", () => {
    expect(new RegExp(reEscape("1.0.0+b")).test("1.0.0+b")).toBe(true);
    expect(new RegExp("1.0.0+b").test("1.0.0+b")).toBe(false);
    expect(new RegExp(reEscape("1.0.0+b")).test("1x0y0b")).toBe(false);
  });

  it("leaves a plain string as it was", () => {
    expect(reEscape("abc 123 v-_/:")).toBe("abc 123 v-_/:");
  });
});

describe("what's new page", () => {
  const page = renderWhatsNew();
  const home = render();
  const f = facts();

  it("is a whole document with every placeholder filled", () => {
    expect(page.startsWith("<!doctype html>")).toBe(true);
    expect(page).not.toMatch(/\{\{\w+\}\}/);
    expect(page).not.toContain("<!--include");
    expect(page).toContain("<title>What's new - garmin-personal-mcp</title>");
    expect(page).toContain(`<link rel="canonical" href="${f.site.url}whats-new.html" />`);
    expect(page).toContain(`<meta property="og:url" content="${f.site.url}whats-new.html" />`);
    expect(page).toContain(
      `<meta property="og:title" content="What's new - garmin-personal-mcp" />`,
    );
  });

  it("has a description of its own, not the one of the home page", () => {
    expect(description(page)).toContain("new version");
    expect(description(page)).not.toBe(description(home));
  });

  it("keeps the title and the address of the home page", () => {
    expect(home).toContain("<title>garmin-personal-mcp: Garmin Connect MCP server</title>");
    expect(home).toContain(
      `<meta property="og:title" content="garmin-personal-mcp: every sport, one assistant" />`,
    );
    expect(home).toContain(`<link rel="canonical" href="${f.site.url}" />`);
  });

  it("shows each release with its Highlights, its date and its GitHub link", () => {
    expect(f.releases.length).toBeGreaterThan(0);
    for (const r of f.releases) {
      expect(page).toContain(`<article id="${r.id}">`);
      expect(page).toContain(r.html);
      expect(page).toContain(`<time datetime="${r.date}">${r.dateText}</time>`);
      expect(page).toContain(`href="${r.url}"`);
    }
    // no commit lists and no upgrade text in a release
    expect(page).not.toContain("/commit/");
    expect(page).not.toContain("@latest refresh");
  });

  it("shows the update steps one time, above the releases", () => {
    const steps = page.indexOf('id="update"');
    expect(steps).toBeGreaterThan(-1);
    expect(steps).toBeLessThan(page.indexOf("<article"));
    expect(page.split('id="update"')).toHaveLength(2);
    expect(page).toContain("guide/dashboard.md#update-the-page-code-after-a-release");
  });

  it("links the sections of the header to the home page", () => {
    for (const id of ["ask", "dashboard", "start", "tools"]) {
      expect(page).toContain(`href="index.html#${id}"`);
      expect(page).not.toContain(`href="#${id}"`);
      expect(home).toContain(`href="#${id}"`);
    }
  });

  it("has a link in the header and in the footer of both pages", () => {
    for (const html of [home, page]) expect(html.split('href="whats-new.html"').length - 1).toBe(2);
  });
});

// the fixtures are the tools/list and prompts/list answers of the server
const names = (file: string) =>
  (JSON.parse(readFileSync(file, "utf8")) as { name: string }[]).map((t) => t.name).toSorted();

/** n themes of one group. */
const g = (group: string, n: number) => Array.from({ length: n }, () => ({ group }));

describe("site facts", () => {
  const f = facts();

  it("has demo images recorded from the current page and demo data", () => {
    // the README and the website show assets/dashboard.gif, the website also assets/dashboard.webp and assets/dashboard-chat.webp:
    // after a change to their inputs, run pnpm demo
    expect(gifIsCurrent(), `the demo images are stale: run pnpm demo (${STAMP_FILE})`).toBe(true);
  });

  it("lists the tools that the server registers, from the README table", () => {
    expect(f.tools.map((t) => t.name).toSorted()).toEqual(names("test/fixtures/tool-list.json"));
    expect(f.tools.every((t) => t.text.length > 0)).toBe(true);
  });

  it("lists the coach prompts of the README, apart from the dashboard prompts", () => {
    const prompts = names("test/fixtures/prompt-list.json");
    expect(f.coachPrompts.map((p) => [p.name, p.sport])).toEqual([
      ["run-review", "running"],
      ["race-readiness", "running"],
      ["strength-review", "strength"],
      ["swim-review", "swimming"],
      ["swim-readiness", "swimming"],
      ["ride-review", "cycling"],
      ["train-today", "every"],
      ["week-review", "every"],
      ["block-review", "every"],
      ["year-review", "every"],
    ]);
    for (const p of f.coachPrompts) expect(prompts).toContain(p.name);
    expect(f.prompts.map((p) => p.name)).not.toContain("run-review");
  });

  it("lists dashboard prompts that the server has", () => {
    const prompts = names("test/fixtures/prompt-list.json");
    expect(f.prompts.length).toBeGreaterThan(0);
    for (const p of f.prompts) expect(prompts).toContain(p.name);
  });

  it("reads every theme of the menu", () => {
    expect(f.themes).toEqual(THEMES);
  });

  it("names the package and the Node version of package.json", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(f.package).toBe(`${pkg.name}@latest`);
    expect(f.node).toBe(`Node.js ${pkg.engines.node.match(/\d+/)[0]} or later`);
  });

  it("says the theme menu in words", () => {
    expect(
      themeGroups([...g("auto", 1), ...g("dark", 6), ...g("light", 4), ...g("accessible", 2)]),
    ).toBe("six dark, four light, two high-contrast, and System");
    expect(themeGroups(g("dark", 1))).toBe("one dark, no light, no high-contrast");
  });
});

describe("site questions", () => {
  const readme = facts().questions;
  const tools = new Set(facts().tools.map((t) => t.name));

  it("quotes the README word for word, except the sports marked as written for the page", () => {
    expect(readme.length).toBeGreaterThan(5);
    for (const [sport, list] of Object.entries(QUESTIONS))
      if (!AUTHORED.has(sport))
        for (const [q] of list)
          expect([sport, readme]).toEqual([sport, expect.arrayContaining([q])]);
  });

  it("names only tools that exist", () => {
    for (const list of Object.values(QUESTIONS))
      for (const [, via] of list) for (const t of via.split(" · ")) expect(tools).toContain(t);
  });
});

describe("site page", () => {
  const page = render();

  it("fills every placeholder", () => {
    expect(page).not.toMatch(/\{\{\w+\}\}/);
    expect(page).not.toContain("<!--include");
  });

  it("shows the facts of the code", () => {
    const f = facts();
    expect(page).toContain(`npx -y ${f.package}`);
    expect(page).toContain(`${f.tools.length} tools, all of the Personal API.`);
    expect(page).toContain(`${f.themes.length} themes, your languages`);
    for (const t of f.tools) expect(page).toContain(`<code>${t.name}</code>`);
    for (const p of f.prompts) expect(page).toContain(`<code>${p.name}</code>`);
    // the footer: the version of package.json, linked to its release notes
    const repo = reEscape(f.repository);
    const version = reEscape(f.pkg.version);
    const release = `<a\\s+href="${repo}/releases/tag/v${version}"[^>]*>\\s*v${version}<span class="sr-only"> release notes \\(opens in a new tab\\)</span></a`;
    expect(page).toMatch(new RegExp(release));
  });

  it("shows a still image with reduced motion, and loads the GIF late", () => {
    expect(page).toMatch(
      /<picture>\s*<source\s+media="\(prefers-reduced-motion: reduce\)"\s+srcset="dashboard\.webp"\s+type="image\/webp"\s*\/?>\s*<img\s+src="dashboard\.gif"[^>]*\sloading="lazy"/,
    );
  });

  it("is a whole document, and the preview is the head content and the body", () => {
    expect(page.startsWith("<!doctype html>")).toBe(true);
    const preview = render({ preview: true });
    expect(preview).not.toMatch(/<html|<head>|<body/);
    expect(preview).toContain('<meta property="og:url"');
    expect(preview).toContain('<main id="top">');
  });

  it("keeps a valid JSON-LD block", () => {
    const json = page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!;
    expect(JSON.parse(json)["@graph"].map((n: { "@type": string }) => n["@type"])).toEqual([
      "WebSite",
      "SoftwareApplication",
      "SoftwareSourceCode",
    ]);
  });
});

/** The data that the demo script writes with these options. */
function demo(...options: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "demo-data-"));
  try {
    const file = join(dir, "d.json");
    execFileSync("node", ["scripts/demo-dashboard.mjs", file, ...options], { stdio: "ignore" });
    return JSON.parse(readFileSync(file, "utf8")) as {
      start: string;
      end: string;
      zones: unknown;
      activities: Activity[];
      hrv: Record<string, unknown>[];
      recovery: Record<string, unknown>[];
      year: YearSummary;
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("demo data", () => {
  it("gives the runs the plan verdicts of the server: cadence laps on intervals, [] on tempo runs, else null", () => {
    const dir = mkdtempSync(join(tmpdir(), "demo-data-"));
    try {
      execFileSync("node", ["scripts/demo-dashboard.mjs", join(dir, "d.json"), "--weeks", "12"], {
        stdio: "ignore",
      });
      type Run = {
        name: string;
        type: string;
        laps: { intensity: string; cadenceSpm: number }[];
        planVerdicts: unknown;
      };
      const runs = (
        JSON.parse(readFileSync(join(dir, "d.json"), "utf8")).activities as Run[]
      ).filter((a) => a.type.endsWith("running"));
      const kinds = new Set<string>();
      for (const a of runs) {
        if (a.name === "Track Intervals") {
          const reps = a.laps.filter((l) => l.intensity === "interval");
          expect(a.planVerdicts).toEqual(
            reps.map((l) => {
              const why = l.cadenceSpm < 178 ? "low" : l.cadenceSpm > 185 ? "high" : null;
              return { step: 1, type: "cadence", verdict: why ? "miss" : "hit", why };
            }),
          );
          for (const r of a.planVerdicts as { verdict: string }[]) kinds.add(r.verdict);
        } else {
          expect([a.name, a.planVerdicts]).toEqual([a.name, a.name === "Tempo Run" ? [] : null]);
          kinds.add(a.name === "Tempo Run" ? "untargeted" : "free");
        }
      }
      // the demo shows each case
      expect([...kinds].toSorted()).toEqual(["free", "hit", "miss", "untargeted"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("has the recap that the server computes from the same rows, with no missing day", () => {
    const { year, activities, hrv, recovery, zones, start, end } = demo();
    const period = { from: start, to: end };
    expect(start < `${year.year}-01-01`).toBe(true);
    expect(year).toEqual(
      yearSummary(
        {
          activities,
          hrv,
          recovery,
          zones,
          coverage: { activities: period, hrv: period, rhr: period },
        },
        Number(end.slice(0, 4)),
        end,
      ),
    );
    expect(year.coverage.complete).toBe(true);
    expect(year.months.length).toBeGreaterThan(1);
    // a mean for each month: the HRV and resting HR tile has no n/a
    for (const rows of [year.hrv, year.rhr]) {
      expect(rows?.map((m) => m.month)).toEqual(year.months.map((m) => m.month));
      for (const m of rows ?? []) expect(m.mean).not.toBeNull();
    }
  });

  it.each([
    ["2027-01-14", 2026],
    ["2027-01-15", 2027],
  ])("with the end %s, has the recap of %i, as the server does", (end, year) => {
    expect(demo("--weeks", "4", "--end", end).year.year).toBe(year);
  });

  it("has the recovery rows of the recoveryHistory setting: one a day, short before the last 14", () => {
    const { recovery, start, end } = demo();
    const days: string[] = [];
    for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
    expect(recovery.map((r) => r.date)).toEqual(days);
    for (const r of recovery.slice(0, -14)) {
      expect(Object.keys(r)).toEqual(["date", "sleepH", "sleepScore", "rhr"]);
    }
    for (const r of recovery.slice(-14)) expect(Object.keys(r).length).toBeGreaterThan(4);
  });
});

describe("llms.txt and the start steps", () => {
  it("lists each page of the guide index", () => {
    const llms = readFileSync("site/public/llms.txt", "utf8");
    const pages = [...readFileSync("guide/README.md", "utf8").matchAll(/\]\(([\w-]+\.md)\)/g)].map(
      (m) => m[1],
    );
    expect(pages).toContain("cli.md");
    for (const page of pages) expect(llms, page).toContain(`/guide/${page})`);
  });

  it("takes the package name of the start step from the facts", () => {
    const start = readFileSync("site/partials/start.html", "utf8");
    expect(start).not.toContain("@indaco/garmin-personal-mcp");
    expect(render()).toContain(`npx -y ${facts().package} setup`);
  });
});
