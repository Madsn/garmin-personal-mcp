import { addDays } from "../../dates";
import { type Activity, groupOf, mondayOf } from "../../analytics/calc";
import type { Totals } from "../../analytics/metrics";
import { h } from "../dom";
import { en } from "../i18n/en";
import type { Key, T } from "../i18n";
import { icon } from "../icons";
import type { Ctx } from "../registry";
import { store } from "../theme";

/** Small building blocks that the built-in widgets share. */

/** The name of a board in the page language; every SDK sport has a text, so the key shows only for unknown data. */
export const typeName = (t: T, g: string) => (`type.${g}` in en ? t(`type.${g}` as Key) : g);

/** A word from Garmin: its text when the catalogue knows it, else Garmin's word. */
export function garminWord(
  ctx: Ctx,
  group: "hrvStatus" | "lapType" | "teLabel",
  word: string,
): string {
  const key = `${group}.${word}`;
  return key in en ? ctx.t(key as Key) : word.replaceAll("_", " ");
}

/** A formatted value with its unit, e.g. "12.3 km"; the missing-value text alone when there is no value. */
export const withUnit = (ctx: Ctx, text: string, unit: string) =>
  text === ctx.fmt.na ? text : `${text}${unit}`;

/** A KPI tile: label, big value, and an optional line under it. */
export function kpi(
  label: string,
  value: string,
  ...sub: (Node | string | false | undefined)[]
): HTMLElement {
  return h(
    "div",
    { class: "kpi" },
    h("div", { class: "kpi-label" }, label),
    h("div", { class: "kpi-value" }, value),
    ...sub.map((s) => s && h("div", { class: "kpi-sub" }, s)),
  );
}

export const kpiRow = (...tiles: HTMLElement[]) => h("div", { class: "kpis" }, ...tiles);

/**
 * "Show all" for a long widget: `extra` stays hidden until the button opens it, without drawing the
 * page again. The choice stays in this browser, for each board and widget.
 */
export function showAll(ctx: Ctx, extra: HTMLElement[], total: number): HTMLElement | false {
  if (extra.length === 0) return false;
  const key = `garmin-open:${ctx.board}:${ctx.id}`;
  const ids = extra.map((el, i) => (el.id ||= `open-${ctx.board}-${ctx.id}-${i}`));
  const button = h("button", { class: "btn more", "aria-controls": ids.join(" ") });
  const set = (open: boolean) => {
    for (const el of extra) el.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    button.textContent = open ? ctx.t("act.less") : ctx.t("act.more", { n: total });
  };
  button.addEventListener("click", () => {
    const open = button.getAttribute("aria-expanded") !== "true";
    set(open);
    if (open) store.set(key, "1");
    else store.remove(key);
  });
  set(store.get(key) === "1");
  return button;
}

/**
 * A change in %, or in points for a metric that is itself a percent, with an arrow. Only a metric
 * where one direction is better (HRV up, resting HR down) is green or red, with "better" or "worse"
 * for screen readers; a change of volume is neither.
 */
export function delta(
  ctx: Ctx,
  pct: number | null,
  better?: "up" | "down",
  points = false,
): HTMLElement {
  // no base to compare with (e.g. no sessions before) is not missing data: show nothing
  if (pct === null) return h("span", {});
  const cls = better ? ctx.calc.changeClass(pct, better === "up") : "same";
  const flat = Math.abs(pct) < 0.5;
  return h(
    "span",
    { class: `delta ${better ? cls : ""}` },
    flat ? "" : pct > 0 ? "▲ " : "▼ ",
    points
      ? ctx.t("delta.points", { n: ctx.fmt.num(Math.abs(pct), 0) })
      : ctx.fmt.pct(Math.abs(pct)).replace("+", ""),
    cls !== "same" && h("span", { class: "sr-only" }, ` (${ctx.t(`delta.${cls}`)})`),
  );
}

/**
 * The last 7 days against the mean week of the 4 before them. Nothing when the base is empty or starts
 * before the data: part of 4 weeks divided by 4 reads as a rise.
 */
export function vsFourWeeks(
  ctx: Ctx,
  now: number,
  before: number,
  end: string,
  label: Key,
): HTMLElement | false {
  const pct = ctx.calc.fourWeekChange(now, before, end, ctx.data.prevStart);
  return pct !== null && h("span", {}, delta(ctx, pct), " ", ctx.t(label));
}

/** A table; numeric columns align right. */
export function table(
  head: string[],
  rows: (Node | string)[][],
  numeric: number[] = [],
): HTMLElement {
  const cls = (i: number) => (numeric.includes(i) ? "num" : undefined);
  return h(
    "table",
    { class: "data" },
    h("thead", {}, h("tr", {}, ...head.map((x, i) => h("th", { class: cls(i), scope: "col" }, x)))),
    h(
      "tbody",
      {},
      ...rows.map((r) => h("tr", {}, ...r.map((c, i) => h("td", { class: cls(i) }, c)))),
    ),
  );
}

/** How many rows of a list show before "Show all", on every board. */
export const LIST_ROWS = 10;

/** The first LIST_ROWS items stay in view; the button opens the others. */
export const showRest = (ctx: Ctx, items: HTMLElement[]) =>
  showAll(ctx, items.slice(LIST_ROWS), items.length);

/** A table with a row for each session, for any board: spread it into `append`. */
export function sessionTable(
  ctx: Ctx,
  ...args: Parameters<typeof table>
): [HTMLElement, HTMLElement | false] {
  const tbl = table(...args);
  return [tbl, showRest(ctx, [...tbl.querySelectorAll<HTMLElement>("tbody tr")])];
}

/** The type of an activity with its icon (decorative) and label. */
export function typeCell(ctx: Ctx, a: Activity): HTMLElement {
  const g = groupOf(a);
  return h("span", { class: `type type-${g}` }, icon(g), typeName(ctx.t, g));
}

/** A week label; the last week is marked with * while it is in progress. */
export function weekLabel(ctx: Ctx, monday: string): string {
  const open =
    monday === mondayOf(ctx.data.end) && new Date(`${ctx.data.end}T00:00:00Z`).getUTCDay() !== 0;
  return `${ctx.fmt.day(monday)}${open ? "*" : ""}`;
}

/** The last day of the window: Sunday of its last week, or the end of the data. */
export function windowEnd(ctx: Ctx): string {
  const sunday = addDays(ctx.to, 6);
  return sunday < ctx.data.end ? sunday : ctx.data.end;
}

/** The two ends of a date range; the first has no year when both ends are in the same year. */
export function rangeDays(
  fmt: Pick<Ctx["fmt"], "day" | "longDay">,
  from: string,
  to: string,
): readonly [string, string] {
  return [from.slice(0, 4) === to.slice(0, 4) ? fmt.day(from) : fmt.longDay(from), fmt.longDay(to)];
}

/** Every activity the page has: this period and the one before (compact, for comparisons). */
export function everyActivity(ctx: Ctx): Activity[] {
  return [...ctx.data.activities, ...ctx.data.previousActivities];
}

/** Activities of a type ("all" for every type) between two days. */
export function between(
  acts: Activity[],
  from: string,
  to: string,
  type: string = "all",
): Activity[] {
  return acts.filter((a) => {
    const d = typeof a.start === "string" ? a.start.slice(0, 10) : "";
    return d >= from && d <= to && (type === "all" || groupOf(a) === type);
  });
}

export type { Totals };

/** The max HR of the default zones, for estimated loads. */
export const maxHR = (ctx: Ctx) => ctx.calc.zonesOf(ctx.data.zones).maxHR;

export const totals = (ctx: Ctx, acts: Activity[]): Totals => ctx.calc.totalsOf(acts, maxHR(ctx));

/** The load of a total; n/a when there are sessions and none of them has a load. */
export const loadText = (ctx: Ctx, t: Totals) =>
  t.sessions > 0 && t.loadKnown === 0 ? ctx.fmt.na : ctx.fmt.num(t.load);

/** A colour with alpha, from a theme token in #rrggbb. */
export function alpha(color: string, a: number): string {
  // a token can be in the short form
  const hex = color.replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, "#$1$1$2$2$3$3");
  return /^#[0-9a-f]{6}$/i.test(hex)
    ? `${hex}${Math.round(a * 255)
        .toString(16)
        .padStart(2, "0")}`
    : color;
}

/** Buttons that pick one option of a widget; the choice stays while the page is open. */
const choices = new Map<string, string>();
export function picker(
  ctx: Ctx,
  name: string,
  options: [value: string, label: string][],
  label: string,
): [string, HTMLElement] {
  const key = `${ctx.board}/${ctx.id}/${name}`;
  const value = choices.get(key) ?? options[0][0];
  const bar = h(
    "div",
    { class: "picker", role: "group", "aria-label": label },
    ...options.map(([v, text]) =>
      h(
        "button",
        {
          class: "chip small",
          "aria-pressed": String(v === value),
          onclick: () => {
            choices.set(key, v);
            ctx.refresh();
          },
        },
        text,
      ),
    ),
  );
  return [value, bar];
}

export const note = (text: string) => h("p", { class: "muted small note" }, text);

/** A cell of a heat grid. */
export interface HeatCell {
  /** The colour step 0-4, or "na" for a gap: a week that holds a session without the value. */
  level: number | "na";
  /** What the cell is, e.g. a day or a row and week: the first line of the tip. */
  label: string;
  /** Its value, e.g. "45 min": the second line of the tip. */
  value: string;
  /** More tip lines, in small text. */
  more?: () => string[];
  /** The number in the cell, when the grid has room for it. */
  text?: string;
  /** A calendar day. */
  date?: string;
  /** 0-1: on a grid too narrow for its text, the cell shows a bar this high in place of the text. */
  bar?: number;
}

/** The narrowest cell, in px, that shows an 11 px digit in full. */
const TIGHT_CELL = 14;

/** A row of a heat grid; a null cell is a day after the data. */
export interface HeatRow {
  label: string;
  cells: (HeatCell | null)[];
  total?: string;
}

/**
 * Rows × columns of coloured cells, with a tip, one tab stop and arrow keys, and a less/more key. The
 * cells shrink to the tile, so every column shows. Up and down move one cell along the columns, left
 * and right one column, past the rows that "Show all" hides. Without a foot row, up and down go on
 * into the next column; with one, such as the days of each week of the calendar, they stop at the
 * column's ends. Rows
 * after LIST_ROWS wait behind "Show all"; the foot row, e.g. the total of each week, always shows.
 */
export function heatGrid(
  ctx: Ctx,
  opts: {
    label: string;
    rows: HeatRow[];
    /** The tab stop: row, column. */
    focus: [number, number];
    /** Column labels; an empty string leaves a column without one. */
    head?: string[];
    /** The labels are sparse, such as months: a phone shows every other one, not only the last. */
    sparseHead?: boolean;
    /** A colour token for the cells; the default is "good". */
    color?: string;
    /** A last row that "Show all" never hides. */
    foot?: HeatRow;
    /** The text of each of the 5 colour steps, in place of less and more. */
    steps?: string[];
  },
): (HTMLElement | false)[] {
  const { head } = opts;
  const rows = opts.foot ? [...opts.rows, opts.foot] : opts.rows;
  const cols = Math.max(0, ...rows.map((r) => r.cells.length));
  // a foot row with text in a grid without it, such as the days of each week, keeps its cells square
  const numbers = opts.rows.some((r) => r.cells.some((c) => c?.text !== undefined));
  const hasTotals = rows.some((r) => r.total !== undefined);
  const tip = h("div", { class: "cal-tip", role: "status", hidden: true });
  let shown: HTMLElement | undefined;
  // in viewport coordinates: a tile body clips what is absolute inside it
  const place = () => {
    if (tip.hidden || !shown?.isConnected) return;
    const box = shown.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const view = document.documentElement;
    const below = box.bottom + 6;
    const top = below + height <= view.clientHeight - 8 ? below : box.top - 6 - height;
    tip.style.left = `${Math.max(8, Math.min(box.left, view.clientWidth - width - 8))}px`;
    tip.style.top = `${Math.max(8, top)}px`;
    // a focus can scroll the page: follow the cell for as long as the tip shows
    window.addEventListener("scroll", place, { capture: true, once: true, passive: true });
  };
  const show = (el: HTMLElement, cell: HeatCell) => {
    tip.replaceChildren(
      h("strong", {}, cell.label),
      h("div", {}, cell.value),
      ...(cell.more?.() ?? []).map((x) => h("div", { class: "small" }, x)),
    );
    tip.hidden = false;
    shown = el;
    place();
  };
  // cells count down the columns: up and down step 1, left and right a column
  const index = (r: number, c: number) => c * rows.length + r;
  const grid = h("div", {
    class: `cal${cols > 26 ? " dense" : ""}${numbers ? " numbers" : ""}${opts.sparseHead ? " sparse-head" : ""}`,
    role: "group",
    "aria-label": opts.label,
    style: `grid-template-columns: auto repeat(${cols}, minmax(0, ${numbers ? "48px" : "20px"}))${hasTotals ? " auto" : ""};${opts.color ? ` --heat: ${ctx.color(opts.color)}` : ""}`,
    onkeydown: (e: KeyboardEvent) => {
      const cell = (e.target as HTMLElement).closest<HTMLElement>(".cal-cell[data-i]");
      if (!cell) return;
      if (e.key === "Escape") {
        // Escape here closes the tip, it does not reset the zoom or leave edit mode
        if (!tip.hidden) e.stopPropagation();
        tip.hidden = true;
        return;
      }
      const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -rows.length, ArrowRight: rows.length }[
        e.key
      ];
      if (step === undefined) return;
      e.preventDefault();
      const box = e.currentTarget as HTMLElement;
      const at = (i: number) => box.querySelector<HTMLElement>(`[data-i="${i}"]`);
      const from = Number(cell.dataset.i);
      let i = from + step;
      while (at(i)?.closest("[hidden]")) i += step;
      const next = at(i);
      if (!next) return;
      const column = (n: number) => Math.floor(n / rows.length);
      if (opts.foot && Math.abs(step) === 1 && column(i) !== column(from)) return;
      cell.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    },
  });
  // counted back from the last label: a phone shows every other one of a sparse head
  const labelled = (head ?? []).map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  const alt = new Set(labelled.filter((_, k) => (labelled.length - 1 - k) % 2 === 1));
  if (head)
    grid.append(
      h(
        "div",
        { class: "cal-row cal-head muted small", "aria-hidden": "true" },
        h("span", {}),
        ...head.map((x, i) =>
          h("span", { class: i === cols - 1 ? "end" : alt.has(i) ? "alt" : undefined }, x),
        ),
        hasTotals && h("span", { class: "cal-total" }, ctx.t("pc.total")),
      ),
    );
  const lines = rows.map((row, r) =>
    h(
      "div",
      { class: row === opts.foot ? "cal-row cal-foot" : "cal-row" },
      h("span", { class: "cal-label muted small", title: row.label }, row.label),
      ...row.cells.map((cell, c) => {
        if (!cell) return h("span", { class: "cal-cell out" });
        const el: HTMLElement = h(
          "button",
          {
            class: `cal-cell ${cell.level === "na" ? "na" : `l${cell.level}`}${cell.bar === undefined ? "" : " bar"}`,
            style: cell.bar === undefined ? undefined : `--bar: ${Math.round(cell.bar * 100)}%`,
            "data-i": index(r, c),
            "data-date": cell.date,
            tabindex: r === opts.focus[0] && c === opts.focus[1] ? "0" : "-1",
            "aria-label": `${cell.label}: ${cell.value}`,
            onpointerenter: () => show(el, cell),
            onfocus: () => show(el, cell),
            onclick: () => show(el, cell),
            onpointerleave: () => (tip.hidden = true),
            onblur: () => (tip.hidden = true),
          },
          cell.text,
        );
        return el;
      }),
      hasTotals && h("span", { class: "cal-total small" }, row.total ?? ""),
    ),
  );
  grid.append(...lines);
  // a digit needs a cell of TIGHT_CELL px: in a narrower one the foot shows bars
  if (opts.foot?.cells.some((c) => c?.bar !== undefined)) {
    const probe = lines.at(-1)!.querySelector<HTMLElement>(".cal-cell");
    new ResizeObserver(() => {
      if (probe) grid.classList.toggle("tight", probe.offsetWidth < TIGHT_CELL);
    }).observe(grid);
  }
  const gaps = rows.some((r) => r.cells.some((c) => c?.level === "na"));
  const legend = h(
    "div",
    { class: "cal-legend muted small", "aria-hidden": "true" },
    ...(opts.steps
      ? opts.steps.map((x, l) =>
          h("span", { class: "cal-step" }, h("span", { class: `cal-cell l${l}` }), x),
        )
      : [
          ctx.t("cal.less"),
          ...[0, 1, 2, 3, 4].map((l) => h("span", { class: `cal-cell l${l}` })),
          ctx.t("cal.more"),
        ]),
    gaps && h("span", { class: "cal-cell na" }),
    gaps && ctx.fmt.na,
  );
  if (opts.color) legend.style.setProperty("--heat", ctx.color(opts.color));
  const more = showRest(ctx, lines.slice(0, opts.rows.length));
  // "Show less" can hide the tab stop: give it to the first row of its column, which always shows
  if (more)
    more.addEventListener("click", () => {
      const stop = grid.querySelector<HTMLElement>('.cal-cell[tabindex="0"]');
      const first = index(0, Math.floor(Number(stop?.dataset.i) / rows.length));
      const to = grid.querySelector<HTMLElement>(`[data-i="${first}"]`);
      if (!stop?.closest("[hidden]") || !to) return;
      stop.tabIndex = -1;
      to.tabIndex = 0;
    });
  return [h("div", { class: "cal-wrap" }, grid, tip), legend, more];
}

/** Week labels for a heat grid: each one when they fit, else about 5, the last week always. */
export function weekHeads(ctx: Ctx, weeks: string[], each: boolean): string[] {
  const step = each ? 1 : Math.ceil(weeks.length / 5);
  return weeks.map((w, i) => ((weeks.length - 1 - i) % step === 0 ? weekLabel(ctx, w) : ""));
}
