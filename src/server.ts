import { readFile } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/server";
import { version } from "../package.json";
import { GarminApiClient } from "./api-client";
import type { Config } from "./config";
import { GarminDashboard, registerDashboard } from "./dashboard";
import { DashboardWriter, registerDashboardWriter } from "./dashboard-page";
import { registerPrompts } from "./prompts";
import { AutoRefresh, registerSchedule } from "./schedule";
import { GarminTools, registerTools } from "./tools";
import { pageYear, registerYearReview } from "./year-review";

/** The page template; the build writes it next to dist/index.js. */
const template = () => readFile(new URL("./dashboard.html", import.meta.url), "utf8");

export type Parts = ReturnType<typeof createParts>;

/** The tools, the dashboard data and the page writer, wired to one API client. */
export function createParts(config: Config) {
  const api = new GarminApiClient(config);
  const tools = new GarminTools(api, config.dataDir);
  const dashboard = new GarminDashboard(tools, api, config.dataDir);
  const auto = new AutoRefresh(config);
  const writer = new DashboardWriter(
    (weeks, workouts, recoveryHistory) =>
      dashboard.getDashboardData(weeks, workouts, recoveryHistory),
    config.dataDir,
    template,
    auto,
    (settings) => pageYear(dashboard, settings),
    config.pagesInDataDir,
  );
  return { tools, dashboard, writer, auto };
}

/** The environment variable that lets the HTTP transport register the tools that write files or schedule jobs. */
export const ALLOW_WRITE_TOOLS_ENV = "GARMIN_MCP_HTTP_ALLOW_WRITE_TOOLS";

/**
 * A new MCP server on shared parts: the API client, its token and the download de-duplication
 * live in the parts, so many servers (one for each HTTP request) share them. `writeTools` false
 * leaves out writeDashboard, editDashboard and scheduleDashboardRefresh, which write a file at any
 * path or add a cron or Task Scheduler job.
 */
export function registerParts(parts: Parts, writeTools = true): McpServer {
  const { tools, dashboard, writer, auto } = parts;
  const server = new McpServer({ name: "garmin-personal", version });
  registerTools(server, tools);
  registerDashboard(server, dashboard);
  registerDashboardWriter(server, writer, writeTools);
  registerYearReview(server, dashboard, writer);
  if (writeTools) registerSchedule(server, auto);
  registerPrompts(server, () => dashboard.load(), writeTools);
  return server;
}

/** The garmin-personal MCP server with its tools and prompts. */
export function createServer(config: Config): McpServer {
  return registerParts(createParts(config));
}

/**
 * The server factory of the HTTP transport. The SDK calls it for each request, so the parts are
 * made once here. The write and schedule tools need GARMIN_MCP_HTTP_ALLOW_WRITE_TOOLS=1.
 */
export function createHttpFactory(
  config: Config,
  env: NodeJS.ProcessEnv = process.env,
): () => McpServer {
  // the token holder reads and writes pages in the data dir only
  const parts = createParts({ ...config, pagesInDataDir: true });
  const writeTools = env[ALLOW_WRITE_TOOLS_ENV]?.trim() === "1";
  return () => registerParts(parts, writeTools);
}
