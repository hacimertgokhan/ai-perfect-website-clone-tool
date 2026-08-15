#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { ensureDir, parseArgs, sanitizeUrl, writeJson } from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
if (!args.manifest || !args.out) {
  console.error("Usage: download-assets.mjs --manifest .clone-audit/playwright/pages.json --out public/assets [--max-mb 50]");
  process.exit(1);
}

const manifestPath = path.resolve(args.manifest);
const outputRoot = path.resolve(args.out);
const maxBytes = Math.max(1, Number(args["max-mb"] || 50)) * 1024 * 1024;
const records = JSON.parse(await fs.readFile(manifestPath, "utf8"));
const candidates = [...new Set(records.flatMap((record) => record.assets || []).flatMap((asset) => [asset.src, asset.poster]).filter(Boolean))];
const downloaded = [];

await ensureDir(outputRoot);

for (const rawUrl of candidates) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    continue;
  }
  if (!/^https?:$/.test(url.protocol) || /\[redacted\]/.test(url.toString())) continue;
  const response = await fetch(url, { redirect: "follow", headers: { "user-agent": "website-clone-audit/1.0" } }).catch(() => null);
  if (!response?.ok) {
    downloaded.push({ url: sanitizeUrl(url.toString()), status: response?.status || "network-error" });
    continue;
  }
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > maxBytes) {
    downloaded.push({ url: sanitizeUrl(url.toString()), status: "skipped-too-large", bytes: declaredLength });
    continue;
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > maxBytes) {
    downloaded.push({ url: sanitizeUrl(url.toString()), status: "skipped-too-large", bytes: bytes.length });
    continue;
  }
  const contentType = response.headers.get("content-type")?.split(";")[0] || "application/octet-stream";
  if (!/^(image|video|audio|font)\//.test(contentType) && !/woff|font|octet-stream/.test(contentType)) {
    downloaded.push({ url: sanitizeUrl(url.toString()), status: "skipped-content-type", contentType });
    continue;
  }
  const extensionByType = {
    "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/avif": ".avif",
    "image/svg+xml": ".svg", "image/gif": ".gif", "video/mp4": ".mp4", "video/webm": ".webm",
    "audio/mpeg": ".mp3", "audio/ogg": ".ogg", "font/woff": ".woff", "font/woff2": ".woff2",
  };
  const sourceExtension = path.extname(url.pathname).slice(0, 10);
  const extension = sourceExtension || extensionByType[contentType] || ".bin";
  const baseName = path.basename(url.pathname, path.extname(url.pathname)).replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 80) || "asset";
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);
  const filename = `${baseName}-${hash}${extension}`;
  await fs.writeFile(path.join(outputRoot, filename), bytes);
  downloaded.push({ url: sanitizeUrl(url.toString()), status: "downloaded", file: filename, bytes: bytes.length, contentType });
}

await writeJson(path.join(outputRoot, "assets-manifest.json"), downloaded);
console.log(`Downloaded ${downloaded.filter((item) => item.status === "downloaded").length} assets to ${outputRoot}`);
