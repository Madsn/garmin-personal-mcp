import { statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { Config } from "./config";
import { otherUsersHaveAccess, shellArg } from "./key-file";
import { log } from "./log";

const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
/** Where the user creates a new personal API key. */
export const KEY_PAGE_URL = "https://connect.garmin.com/app/settings/personalApiToken";
const EXERCISE_CATALOGUE_URL = "https://connect.garmin.com/web-data/exercises/Exercises.json";
/** Re-obtain the token a bit before the documented 24h validity. */
const DEFAULT_TOKEN_TTL_MS = 23 * 3600_000;
/** A longer token lifetime is not real; above it, the default applies. */
const MAX_TOKEN_TTL_S = 30 * 24 * 3600;

/** The text of a fetch error and its cause: undici gives the reason (ENOTFOUND, a TLS error) only in the cause. */
function failure(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e);
  const cause =
    e instanceof Error ? (e.cause as { message?: unknown; code?: unknown } | undefined) : undefined;
  const why =
    typeof cause?.message === "string" && cause.message !== ""
      ? cause.message
      : typeof cause?.code === "string"
        ? cause.code
        : "";
  return why === "" || why === message ? message : `${message} (${why})`;
}

export class GarminApiError extends Error {
  override name = "GarminApiError";

  /** `status` is the HTTP status of an answer from Garmin; a network or token failure has none. An OK answer with bad content has 200. */
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Garmin refuses the key, or it cannot be a key: another key is necessary. */
export class KeyRefusedError extends GarminApiError {
  override name = "KeyRefusedError";
}

/** The key, and where it comes from: the fix for a refused key is different for each source. */
type ApiKey =
  | { readonly key: string; readonly from: "given" }
  | { readonly key: string; readonly from: "env" }
  | { readonly key: string; readonly from: "file"; readonly file: string };

/**
 * Minimal client for the Garmin Connect Personal API.
 *
 * Flow: personal API key -> POST token endpoint -> OAuth2 access token (valid 24h, no refresh token)
 * -> "Authorization: Bearer ..." on every call. The token is kept in memory and re-obtained when it
 * expires or when a call answers 401. Neither the key nor the token is ever logged or returned.
 */
export class GarminApiClient {
  #token: string | undefined;
  #expiresAt = 0;
  #pending: Promise<string> | undefined;

  /** `givenKey` is a key to use before it is saved; without it, the environment or the key file. */
  constructor(
    private readonly config: Config,
    private readonly givenKey?: string,
  ) {}

  /** Asks Garmin for a token with the key. It throws the reason, without the key, on a failure. */
  async testKey(): Promise<void> {
    await this.#requestToken();
  }

  /** GET a JSON resource. `path` must start with "/" (e.g. "/hrv-service/hrv/2026-10-25"). */
  async getJson(path: string, query: Record<string, string | undefined> = {}): Promise<unknown> {
    const body = await this.#get(path, query, "application/json");
    try {
      return JSON.parse(new TextDecoder().decode(body));
    } catch {
      throw new GarminApiError(`Response is not JSON: ${this.#preview(body, this.#token)}`, 200);
    }
  }

  /** GET a binary resource (e.g. activity file download). */
  getBytes(path: string, query: Record<string, string | undefined> = {}): Promise<Uint8Array> {
    return this.#get(path, query, "*/*");
  }

  /**
   * GET Garmin's exercise catalogue (primary and secondary muscles per exercise), a public static
   * file of the Garmin Connect web app. Sent without the token: it is another host and needs none.
   */
  async getExerciseCatalogue(): Promise<Uint8Array> {
    let resp: Response;
    try {
      resp = await fetch(EXERCISE_CATALOGUE_URL, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(60_000),
      });
    } catch (e) {
      throw new GarminApiError(`Network error reading the exercise catalogue: ${failure(e)}`);
    }
    if (!resp.ok) {
      throw new GarminApiError(`GET exercise catalogue -> HTTP ${resp.status}`);
    }
    try {
      return new Uint8Array(await resp.arrayBuffer());
    } catch (e) {
      throw new GarminApiError(`Network error reading the exercise catalogue: ${failure(e)}`);
    }
  }

  async #get(
    path: string,
    query: Record<string, string | undefined>,
    accept: string,
  ): Promise<Uint8Array> {
    if (!path.startsWith("/") || path.includes("://") || path.includes("..")) {
      throw new Error("path must be a relative API path starting with '/'");
    }
    const url = this.config.baseUrl + path + toQueryString(query);
    let resp = await this.#send(url, path, accept);
    if (resp.status === 401) {
      log("INFO", `401 from ${path}, refreshing token and retrying once`);
      this.#token = undefined;
      resp = await this.#send(url, path, accept);
    }
    if (resp.status === 406 && accept !== "*/*") {
      log("INFO", `406 from ${path} with Accept ${accept}, retrying with */*`);
      resp = await this.#send(url, path, "*/*");
    }
    let body: Uint8Array;
    try {
      body = new Uint8Array(await resp.arrayBuffer());
    } catch (e) {
      throw new GarminApiError(`Network error reading ${path}: ${failure(e)}`);
    }
    if (!resp.ok) {
      throw new GarminApiError(
        `GET ${path} -> HTTP ${resp.status}: ${this.#preview(body, this.#token)}`,
        resp.status,
      );
    }
    return body;
  }

  async #send(url: string, path: string, accept: string): Promise<Response> {
    const token = await this.#accessToken();
    try {
      return await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: accept },
        signal: AbortSignal.timeout(60_000),
      });
    } catch (e) {
      throw new GarminApiError(`Network error calling ${path}: ${this.#scrub(failure(e), token)}`);
    }
  }

  /** The cached token, or a new one; concurrent callers share one token request. */
  #accessToken(): Promise<string> {
    if (this.#token && Date.now() < this.#expiresAt) {
      return Promise.resolve(this.#token);
    }
    this.#pending ??= this.#requestToken().finally(() => {
      this.#pending = undefined;
    });
    return this.#pending;
  }

  async #requestToken(): Promise<string> {
    const source = await this.#apiKey();
    const apiKey = source.key;
    let resp: Response;
    let text: string;
    try {
      resp = await fetch(this.config.baseUrl + TOKEN_PATH, {
        method: "POST",
        headers: { Authorization: `ApiKey ${apiKey}`, Accept: "*/*" },
        signal: AbortSignal.timeout(30_000),
      });
      text = await resp.text();
    } catch (e) {
      throw new GarminApiError(`Network error obtaining token: ${this.#scrub(failure(e), apiKey)}`);
    }
    const contentType = resp.headers.get("Content-Type") ?? "none";
    if (!resp.ok) {
      // the assistant shows this text to the user: it must tell how to recover
      const refused = resp.status === 401 || resp.status === 403;
      const fix = refused
        ? `the personal API key is incorrect, expired or revoked. ${replaceKey(source)}`
        : "the Garmin token service did not answer correctly. Try again later.";
      throw new (refused ? KeyRefusedError : GarminApiError)(
        `Token request failed: HTTP ${resp.status} (Content-Type: ${contentType}, body: ` +
          `${this.#preview(text, apiKey)}) - ${fix}`,
      );
    }
    const body = text.trim();
    if (!body) {
      throw new GarminApiError(`Token response is empty (Content-Type: ${contentType})`);
    }
    if (!body.startsWith("{")) {
      // Plain-text token, possibly wrapped in quotes
      const plain = body.replace(/^"|"$/g, "");
      if (!isHeaderSafe(plain)) {
        throw new GarminApiError(`Token response is not a token (Content-Type: ${contentType})`);
      }
      this.#token = plain;
      this.#expiresAt = Date.now() + DEFAULT_TOKEN_TTL_MS;
      log(
        "INFO",
        `Obtained Garmin access token (plain text, ${contentType}), valid until ${new Date(this.#expiresAt).toISOString()}`,
      );
      return this.#token;
    }
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(body);
    } catch {
      // the parse message quotes the text around the error, which can be part of the token
      throw new GarminApiError(
        `Token response is not valid JSON (Content-Type: ${contentType}, ${body.length} characters)`,
      );
    }
    const token = firstText(json, "access_token", "accessToken", "token");
    if (!token) {
      throw new GarminApiError(
        `Token response has no access token field (Content-Type: ${contentType}). Fields: ${Object.keys(json).join(" ")}`,
      );
    }
    if (!isHeaderSafe(token)) {
      throw new GarminApiError(`Token response is not a token (Content-Type: ${contentType})`);
    }
    const expiresIn = asLong(json.expires_in) ?? asLong(json.expiresIn) ?? 0;
    this.#token = token;
    this.#expiresAt =
      Date.now() +
      (expiresIn > 120 && expiresIn <= MAX_TOKEN_TTL_S
        ? (expiresIn - 60) * 1000
        : DEFAULT_TOKEN_TTL_MS);
    log(
      "INFO",
      `Obtained Garmin access token, valid until ${new Date(this.#expiresAt).toISOString()}`,
    );
    return token;
  }

  /** The text of a fetch error without the key or the token: some fetch errors quote a header. */
  #scrub(message: string, ...secrets: (string | undefined)[]): string {
    return secrets.reduce<string>((m, s) => (s ? m.replaceAll(s, "***") : m), message);
  }

  /** The start of a body for an error message, without the secret: a server can echo the request. */
  #preview(body: Uint8Array | string, secret: string | undefined): string {
    const s = typeof body === "string" ? body : new TextDecoder().decode(body);
    return preview(this.#scrub(s, secret));
  }

  async #apiKey(): Promise<ApiKey> {
    if (this.givenKey !== undefined) {
      if (!isHeaderSafe(this.givenKey)) {
        throw new KeyRefusedError(
          "The key has spaces, line breaks or other characters that a key cannot have",
        );
      }
      return { key: this.givenKey, from: "given" };
    }
    const env = process.env.GARMIN_PERSONAL_API_KEY?.trim();
    if (env) {
      if (!isHeaderSafe(env)) {
        throw new GarminApiError(
          "GARMIN_PERSONAL_API_KEY has spaces, line breaks or other characters that a key cannot have",
        );
      }
      return { key: env, from: "env" };
    }
    const file = this.config.apiKeyFile;
    let key: string;
    try {
      key = (await readFile(file, "utf8")).trim();
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === "ENOENT")
        throw new GarminApiError(`No API key: set GARMIN_PERSONAL_API_KEY or create ${file}`);
      throw new GarminApiError(
        `API key file cannot be read (${code ?? "unknown error"}): ${file}. Check its permissions, or set GARMIN_PERSONAL_API_KEY.`,
      );
    }
    if (!key) {
      throw new GarminApiError(`API key file is empty: ${file}`);
    }
    if (!isHeaderSafe(key)) {
      throw new GarminApiError(
        `The API key file has more than the key (spaces, line breaks or other characters): ${file}`,
      );
    }
    warnIfReadable(file);
    return { key, from: "file", file };
  }
}

/** The key files that the log already names: one warning for each file in a process. */
const warned = new Set<string>();

/** Warns, once, that other users have access to the key file. It never stops the call, and never has the key. */
function warnIfReadable(file: string): void {
  if (process.platform === "win32" || warned.has(file)) return;
  try {
    const mode = statSync(file).mode;
    if (!otherUsersHaveAccess(mode)) return;
    warned.add(file);
    log(
      "WARN",
      `Other users have access to the API key file: ${file}. Run: chmod 600 ${shellArg(file)}`,
    );
  } catch {
    // the key was read: a stat that fails changes nothing
  }
}

/**
 * How to put a new key in place: the server reads a key file again for each token, but not its
 * environment. No default branch: a new source makes tsc report a missing return (TS2366).
 */
function replaceKey(source: ApiKey): string {
  switch (source.from) {
    case "given":
      return `Create a new key at ${KEY_PAGE_URL} and run setup --force.`;
    case "file":
      return `Create a new key at ${KEY_PAGE_URL} and save it in ${source.file}: the next call uses it, no restart is necessary.`;
    case "env":
      return `Create a new key at ${KEY_PAGE_URL}, put it in GARMIN_PERSONAL_API_KEY in the MCP client configuration and restart the client.`;
  }
}

/** A key or token is printable ASCII without spaces; anything else would break the header and show in fetch's error. */
const isHeaderSafe = (s: string) => /^[\x21-\x7e]+$/.test(s);

function toQueryString(query: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v != null && v.trim()) {
      params.append(k, v);
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

function firstText(json: Record<string, unknown>, ...names: string[]): string | undefined {
  for (const n of names) {
    const v = json[n];
    if (typeof v === "string" && v.trim()) {
      return v;
    }
  }
  return undefined;
}

/** A number or numeric text (spaces around it allowed), without its decimals; undefined otherwise or when absurd. */
function asLong(v: unknown): number | undefined {
  const numeric = typeof v === "string" && /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(v);
  const n = Math.trunc(typeof v === "number" ? v : numeric ? Number(v) : NaN);
  return Number.isSafeInteger(n) ? n : undefined;
}

function preview(s: string): string {
  return s.length > 500 ? `${s.slice(0, 500)}...` : s;
}
