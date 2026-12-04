import { describe, expect, it } from "vitest";
import { otherUsersHaveAccess, shellArg } from "../src/key-file";

describe("otherUsersHaveAccess", () => {
  it.each([
    ["owner read and write", 0o600],
    ["owner read only", 0o400],
    ["owner read, write and execute", 0o700],
    ["no permission", 0o000],
    ["a regular file, owner only", 0o100600],
  ])("is false for %s (%o)", (_, mode) => {
    expect(otherUsersHaveAccess(mode)).toBe(false);
  });

  it.each([
    ["group read", 0o640],
    ["other read", 0o604],
    ["group write only", 0o620],
    ["other write only", 0o602],
    ["group execute only", 0o610],
    ["other execute only", 0o601],
    ["all bits", 0o777],
    ["a regular file, group read", 0o100640],
  ])("is true for %s (%o)", (_, mode) => {
    expect(otherUsersHaveAccess(mode)).toBe(true);
  });
});

describe("shellArg", () => {
  it.each([
    [
      "a plain absolute path",
      "/home/u/.config/garmin-mcp/api-key",
      "/home/u/.config/garmin-mcp/api-key",
    ],
    ["a home path", "~/.config/api-key", "~/.config/api-key"],
    ["a space", "/home/u/my keys/api-key", "'/home/u/my keys/api-key'"],
    ["a single quote", "/home/u/it's/api-key", "'/home/u/it'\\''s/api-key'"],
    ["a command substitution", "/home/u/$(id)/api-key", "'/home/u/$(id)/api-key'"],
    ["a home path with a space", "~/my keys/api-key", "~/'my keys/api-key'"],
    ["a tilde that is not a home path", "~u/my keys", "'~u/my keys'"],
    ["an empty path", "", "''"],
  ])("quotes %s", (_, path, expected) => {
    expect(shellArg(path)).toBe(expected);
  });
});
