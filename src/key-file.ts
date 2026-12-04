/** The mode gives group or other users a permission. An ACL is not seen. Windows has no modes: the caller skips it there. */
export function otherUsersHaveAccess(mode: number): boolean {
  return (mode & 0o077) !== 0;
}

/** A path for a POSIX shell. `~/` stays outside the quotes, or the shell does not expand it. */
export function shellArg(path: string): string {
  if (/^[\w./~-]+$/.test(path)) return path;
  const tilde = path.startsWith("~/") ? "~/" : "";
  return `${tilde}'${path.slice(tilde.length).replaceAll("'", `'\\''`)}'`;
}
