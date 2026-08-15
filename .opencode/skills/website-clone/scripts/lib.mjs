import fs from "node:fs/promises";
import path from "node:path";

export const DEFAULT_VIEWPORTS = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "tablet", width: 1024, height: 768 },
  { name: "mobile", width: 390, height: 844 },
];

export function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith("--")) continue;
    const key = item.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      index += 1;
    }
  }
  return args;
}

export function parseViewport(value) {
  if (!value) return null;
  const match = /^(\d+)x(\d+)$/.exec(value);
  if (!match) throw new Error(`Invalid viewport "${value}". Expected WIDTHxHEIGHT.`);
  return { name: "custom", width: Number(match[1]), height: Number(match[2]) };
}

export function safeRouteName(route) {
  if (route === "/") return "home";
  return route
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .slice(0, 100) || "home";
}

export function sanitizeUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    for (const key of [...url.searchParams.keys()]) {
      if (/token|key|secret|auth|session|signature|sig|credential/i.test(key)) {
        url.searchParams.set(key, "[redacted]");
      }
    }
    url.username = "";
    url.password = "";
    return url.toString();
  } catch {
    return rawUrl;
  }
}

export function sanitizeHeaders(headers = {}) {
  const blocked = /authorization|cookie|set-cookie|proxy-authorization|x-api-key|csrf|token/i;
  return Object.fromEntries(
    Object.entries(headers)
      .filter(([key]) => !blocked.test(key))
      .map(([key, value]) => [key, String(value).slice(0, 1000)]),
  );
}

export function sanitizeJson(value, depth = 0) {
  if (depth > 20) return "[max-depth]";
  if (Array.isArray(value)) return value.slice(0, 500).map((item) => sanitizeJson(item, depth + 1));
  if (!value || typeof value !== "object") {
    return typeof value === "string" && value.length > 10_000 ? `${value.slice(0, 10_000)}[truncated]` : value;
  }
  const blocked = /password|passwd|token|secret|authorization|cookie|session|credential|api.?key|csrf|email|phone|address|card|iban|ssn|customer|account|user(id|name)?|owner/i;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, blocked.test(key) ? "[redacted]" : sanitizeJson(item, depth + 1)]),
  );
}

export async function ensureDir(directory) {
  await fs.mkdir(directory, { recursive: true });
}

export async function writeJson(file, value) {
  await ensureDir(path.dirname(file));
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function unique(values) {
  return [...new Set(values)];
}

export function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function assertHttpUrl(value) {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol)) throw new Error("Only http(s) targets are supported.");
  return url;
}
