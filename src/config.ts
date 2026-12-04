import { homedir } from "node:os";
import { join, resolve } from "node:path";

export interface Config {
  /** Personal API host */
  baseUrl: string;
  /** File with the personal API key, used when env GARMIN_PERSONAL_API_KEY is not set */
  apiKeyFile: string;
  /** Folder for .FIT files, the dashboard cache and the exercise catalogue */
  dataDir: string;
  /**
   * Page paths of tools must be inside dataDir: the HTTP transport sets it, so that the token holder
   * reads, writes or schedules no page elsewhere. Not set: any .html path, as over stdio.
   */
  pagesInDataDir?: boolean;
}

/** `~` is the home folder, as the user types it in a shell; no shell reads a client's JSON config. */
export function expandHome(path: string): string {
  return path.replace(/^~(?=$|[/\\])/, () => homedir());
}

/** The absolute path of a variable, or the default under the home folder when it is empty. */
const folder = (value: string | undefined, fallback: string) =>
  value ? resolve(expandHome(value)) : join(homedir(), fallback);

/** Defaults reuse an existing ~/.config/garmin-mcp/api-key and ~/workspace/garmin-data. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    baseUrl: env.GARMIN_BASE_URL || "https://personal.connectapi.garmin.com",
    apiKeyFile: folder(env.GARMIN_API_KEY_FILE, ".config/garmin-mcp/api-key"),
    dataDir: folder(env.GARMIN_DATA_DIR, "workspace/garmin-data"),
  };
}
