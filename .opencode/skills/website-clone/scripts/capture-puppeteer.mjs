#!/usr/bin/env node
import path from "node:path";
import puppeteer from "puppeteer";
import {
  assertHttpUrl,
  ensureDir,
  parseArgs,
  parseViewport,
  sanitizeHeaders,
  sanitizeJson,
  sanitizeUrl,
  sleep,
  writeJson,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
if (!args.url) {
  console.error("Usage: capture-puppeteer.mjs --url https://example.com [--out .clone-audit] [--viewport 1440x1000]");
  process.exit(1);
}

const target = assertHttpUrl(args.url);
const outputRoot = path.resolve(args.out || ".clone-audit", "puppeteer");
const viewport = parseViewport(args.viewport) || { width: 1440, height: 1000 };
const delay = Math.max(0, Number(args.delay || 1200));
const browser = await puppeteer.launch({ headless: !args.headed, defaultViewport: viewport });
const page = await browser.newPage();
const client = await page.createCDPSession();
const network = [];
const endpoints = [];
const pendingResponses = new Set();
const styleSheetHeaders = [];

await ensureDir(outputRoot);
await client.send("Network.enable");
await client.send("DOM.enable");
client.on("CSS.styleSheetAdded", ({ header }) => styleSheetHeaders.push(header));
await client.send("CSS.enable");

page.on("request", (request) => {
  network.push({
    phase: "request",
    method: request.method(),
    resourceType: request.resourceType(),
    url: sanitizeUrl(request.url()),
    headers: sanitizeHeaders(request.headers()),
  });
});
page.on("response", (response) => {
  const capture = (async () => {
    const request = response.request();
    const headers = response.headers();
    network.push({
      phase: "response",
      status: response.status(),
      url: sanitizeUrl(response.url()),
      headers: sanitizeHeaders(headers),
    });
    const responseUrl = new URL(response.url());
    const isDataRequest = ["xhr", "fetch"].includes(request.resourceType());
    const isJson = String(headers["content-type"] || "").includes("json");
    if (responseUrl.origin === target.origin && isDataRequest && isJson) {
      const body = await response.json().catch(() => null);
      let requestBody = request.postData() || null;
      if (requestBody) {
        try { requestBody = JSON.parse(requestBody); } catch {}
      }
      endpoints.push({
        method: request.method(),
        url: sanitizeUrl(response.url()),
        status: response.status(),
        requestBody: sanitizeJson(requestBody),
        responseBody: sanitizeJson(body),
      });
    }
  })();
  pendingResponses.add(capture);
  capture.finally(() => pendingResponses.delete(capture));
});

try {
  await page.goto(target.toString(), { waitUntil: "networkidle2", timeout: 45000 });
  await page.evaluate(async () => document.fonts?.ready);
  await sleep(delay);

  const { root } = await client.send("DOM.getDocument", { depth: 1, pierce: true });
  const flattened = await client.send("DOM.getFlattenedDocument", { depth: -1, pierce: true });

  const styleSheets = [];
  for (const header of styleSheetHeaders) {
    const text = await client.send("CSS.getStyleSheetText", { styleSheetId: header.styleSheetId }).catch(() => ({ text: "" }));
    styleSheets.push({
      sourceURL: sanitizeUrl(header.sourceURL || "inline"),
      origin: header.origin,
      disabled: header.disabled,
      length: header.length,
      text: text.text.slice(0, 2_000_000),
    });
  }

  const runtime = await page.evaluate(() => {
    const selectorFor = (element) => {
      if (!element) return null;
      if (element.id) return `#${CSS.escape(element.id)}`;
      const classes = typeof element.className === "string" ? element.className.trim().split(/\s+/).slice(0, 3) : [];
      return `${element.tagName.toLowerCase()}${classes.map((name) => `.${CSS.escape(name)}`).join("")}`;
    };
    const performanceEntries = performance.getEntriesByType("resource").map((entry) => ({
      name: entry.name,
      initiatorType: entry.initiatorType,
      duration: entry.duration,
      transferSize: entry.transferSize,
      decodedBodySize: entry.decodedBodySize,
    }));
    const animations = document.getAnimations({ subtree: true }).map((animation) => ({
      id: animation.id || null,
      target: selectorFor(animation.effect?.target),
      playState: animation.playState,
      currentTime: animation.currentTime,
      playbackRate: animation.playbackRate,
      timing: animation.effect?.getTiming?.() || null,
      keyframes: animation.effect?.getKeyframes?.() || [],
    }));
    const eventAttributes = [...document.querySelectorAll("*")].flatMap((element) =>
      [...element.attributes]
        .filter((attribute) => attribute.name.startsWith("on"))
        .map((attribute) => ({ selector: selectorFor(element), event: attribute.name, value: attribute.value.slice(0, 300) })),
    );
    const scripts = [...document.scripts].map((script) => ({
      src: script.src || null,
      type: script.type || "classic",
      async: script.async,
      defer: script.defer,
      inlineLength: script.src ? 0 : script.textContent.length,
    }));
    const styleLinks = [...document.querySelectorAll("link[rel='stylesheet']")].map((link) => ({ href: link.href, media: link.media || null }));
    return {
      url: location.href,
      title: document.title,
      performanceEntries,
      animations,
      eventAttributes,
      scripts,
      styleLinks,
      mediaQueries: [...document.styleSheets].flatMap((sheet) => {
        try {
          return [...sheet.cssRules].filter((rule) => rule instanceof CSSMediaRule).map((rule) => rule.conditionText);
        } catch {
          return [];
        }
      }),
    };
  });

  runtime.performanceEntries = runtime.performanceEntries.map((entry) => ({ ...entry, name: sanitizeUrl(entry.name) }));
  runtime.scripts = runtime.scripts.map((script) => ({ ...script, src: script.src ? sanitizeUrl(script.src) : null }));
  runtime.styleLinks = runtime.styleLinks.map((link) => ({ ...link, href: sanitizeUrl(link.href) }));

  await Promise.allSettled([...pendingResponses]);

  await page.screenshot({ path: path.join(outputRoot, `full-${viewport.width}x${viewport.height}.png`), fullPage: true });
  await writeJson(path.join(outputRoot, "manifest.json"), {
    capturedAt: new Date().toISOString(),
    target: sanitizeUrl(target.toString()),
    viewport,
    documentNodeId: root.nodeId,
    flattenedNodeCount: flattened.nodes.length,
  });
  await writeJson(path.join(outputRoot, "network.json"), network);
  await writeJson(path.join(outputRoot, "endpoints.json"), endpoints);
  await writeJson(path.join(outputRoot, "runtime.json"), runtime);
  await writeJson(path.join(outputRoot, "stylesheets.json"), styleSheets);
} finally {
  await client.detach().catch(() => {});
  await browser.close();
}

console.log(`Puppeteer capture written to ${outputRoot}`);
