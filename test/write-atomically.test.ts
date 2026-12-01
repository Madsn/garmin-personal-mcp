import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeAtomically } from "../src/tools";

vi.mock("node:fs/promises", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return { ...fs, rename: vi.fn(fs.rename) };
});

const realRename = (await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises"))
  .rename;
const platform = Object.getOwnPropertyDescriptor(process, "platform");

function onPlatform(p: NodeJS.Platform): void {
  Object.defineProperty(process, "platform", { value: p, configurable: true });
}

function fsError(code: string): Error {
  return Object.assign(new Error(code), { code });
}

/** Lets the real file calls run until the first rename, or until the write ends without one. */
async function firstRename(write: Promise<void>): Promise<void> {
  const state = { settled: false };
  const mark = (): void => {
    state.settled = true;
  };
  write.then(mark, mark);
  while (vi.mocked(rename).mock.calls.length === 0 && !state.settled) {
    await new Promise((done) => setImmediate(done));
  }
}

const dirs: string[] = [];

function setup(): { dir: string; target: string } {
  const dir = mkdtempSync(join(tmpdir(), "garmin-write-"));
  dirs.push(dir);
  const target = join(dir, "page.html");
  writeFileSync(target, "old");
  return { dir, target };
}

beforeEach(() => {
  // only the wait is faked: the real file calls before the first rename still need real time
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  vi.useRealTimers();
  vi.mocked(rename).mockReset();
  vi.mocked(rename).mockImplementation(realRename);
  if (platform) Object.defineProperty(process, "platform", platform);
});

describe("writeAtomically rename retry", () => {
  it("retries a held file on Windows and writes it", async () => {
    onPlatform("win32");
    const { dir, target } = setup();
    vi.mocked(rename)
      .mockRejectedValueOnce(fsError("EPERM"))
      .mockRejectedValueOnce(fsError("EPERM"));
    const p = writeAtomically(target, "new");
    await firstRename(p);
    await vi.runAllTimersAsync();
    await p;
    expect(rename).toHaveBeenCalledTimes(3);
    expect(readFileSync(target, "utf8")).toBe("new");
    expect(readdirSync(dir)).toEqual(["page.html"]);
  });

  it("gives up after 5 tries on Windows, throws the last error and removes the temp file", async () => {
    onPlatform("win32");
    const { dir, target } = setup();
    const last = Object.assign(new Error("try 5"), { code: "EBUSY" });
    vi.mocked(rename)
      .mockRejectedValueOnce(Object.assign(new Error("try 1"), { code: "EBUSY" }))
      .mockRejectedValueOnce(Object.assign(new Error("try 2"), { code: "EBUSY" }))
      .mockRejectedValueOnce(Object.assign(new Error("try 3"), { code: "EBUSY" }))
      .mockRejectedValueOnce(Object.assign(new Error("try 4"), { code: "EBUSY" }))
      .mockRejectedValueOnce(last);
    const p = writeAtomically(target, "new");
    const done = expect(p).rejects.toBe(last);
    await firstRename(p);
    await vi.runAllTimersAsync();
    await done;
    expect(rename).toHaveBeenCalledTimes(5);
    expect(readFileSync(target, "utf8")).toBe("old");
    expect(readdirSync(dir)).toEqual(["page.html"]);
  });

  it("waits 50, 100, 150 and 200 ms between tries", async () => {
    onPlatform("win32");
    const { target } = setup();
    vi.mocked(rename).mockRejectedValue(fsError("EACCES"));
    const p = writeAtomically(target, "new");
    const done = expect(p).rejects.toThrow("EACCES");
    await firstRename(p);
    const steps: [number, number][] = [
      [0, 1],
      [49, 1],
      [1, 2],
      [99, 2],
      [1, 3],
      [149, 3],
      [1, 4],
      [199, 4],
      [1, 5],
    ];
    for (const [ms, calls] of steps) {
      await vi.advanceTimersByTimeAsync(ms);
      expect(rename).toHaveBeenCalledTimes(calls);
    }
    await done;
  });

  it.each(["EPERM", "EBUSY", "EACCES"])("retries %s on Windows", async (code) => {
    onPlatform("win32");
    const { target } = setup();
    vi.mocked(rename).mockRejectedValueOnce(fsError(code));
    const p = writeAtomically(target, "new");
    await firstRename(p);
    await vi.runAllTimersAsync();
    await p;
    expect(rename).toHaveBeenCalledTimes(2);
    expect(readFileSync(target, "utf8")).toBe("new");
  });

  it("does not retry another error on Windows", async () => {
    onPlatform("win32");
    const { dir, target } = setup();
    const err = fsError("ENOENT");
    vi.mocked(rename).mockRejectedValueOnce(err);
    await expect(writeAtomically(target, "new")).rejects.toBe(err);
    expect(rename).toHaveBeenCalledTimes(1);
    expect(readdirSync(dir)).toEqual(["page.html"]);
  });

  it.each(["darwin", "linux"] as const)("does not retry on %s", async (p) => {
    onPlatform(p);
    const { dir, target } = setup();
    const err = fsError("EPERM");
    vi.mocked(rename).mockRejectedValueOnce(err);
    await expect(writeAtomically(target, "new")).rejects.toBe(err);
    expect(rename).toHaveBeenCalledTimes(1);
    expect(readdirSync(dir)).toEqual(["page.html"]);
  });

  it("does not retry an error without a code", async () => {
    onPlatform("win32");
    const { target } = setup();
    const err = new Error("x");
    vi.mocked(rename).mockRejectedValueOnce(err);
    await expect(writeAtomically(target, "new")).rejects.toBe(err);
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it("does not retry a thrown non-error", async () => {
    onPlatform("win32");
    const { target } = setup();
    vi.mocked(rename).mockRejectedValueOnce("EPERM");
    await expect(writeAtomically(target, "new")).rejects.toBe("EPERM");
    expect(rename).toHaveBeenCalledTimes(1);
  });
});
