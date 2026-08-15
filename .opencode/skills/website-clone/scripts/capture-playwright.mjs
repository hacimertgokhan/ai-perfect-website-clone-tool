#!/usr/bin/env node
import path from "node:path";
import { chromium } from "playwright";
import {
  captureMotionTimeline,
  capturePointerAndStates,
  captureLoadTimeline,
  collectInstrumentation,
  installBrowserInstrumentation,
} from "./browser-observer.mjs";
import {
  DEFAULT_VIEWPORTS,
  assertHttpUrl,
  ensureDir,
  parseArgs,
  parseViewport,
  safeRouteName,
  sanitizeHeaders,
  sanitizeJson,
  sanitizeUrl,
  sleep,
  unique,
  writeJson,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
if (!args.url) {
  console.error("Usage: capture-playwright.mjs --url https://example.com [--out .clone-audit] [--routes /,/pricing]");
  process.exit(1);
}

const baseUrl = assertHttpUrl(args.url);
const outputRoot = path.resolve(args.out || ".clone-audit", "playwright");
const delay = Math.max(0, Number(args.delay || 1200));
const maxPages = Math.max(1, Number(args["max-pages"] || 20));
const motionSteps = Math.max(4, Number(args["motion-steps"] || 20));
const frameDelay = Math.max(16, Number(args["frame-delay"] || 80));
const maxScrollers = Math.max(1, Number(args["max-scrollers"] || 5));
const maxInteractions = Math.max(1, Number(args["max-interactions"] || 40));
const interactionSteps = Math.max(2, Number(args["interaction-steps"] || 8));
const loadDuration = Math.max(500, Number(args["load-duration"] || 3000));
const loadInterval = Math.max(16, Number(args["load-interval"] || 100));
const customViewport = parseViewport(args.viewport);
const viewports = customViewport ? [customViewport] : DEFAULT_VIEWPORTS;
const requestedRoutes = (args.routes || `${baseUrl.pathname}${baseUrl.search}`)
  .split(",")
  .map((route) => route.trim())
  .filter(Boolean);
const browser = await chromium.launch({ headless: !args.headed });
const network = [];
const endpoints = [];
const pendingResponses = new Set();
const pageRecords = [];
const discoveredRoutes = new Set(requestedRoutes);
let activeInteraction = null;
const requestInteractions = new WeakMap();

await ensureDir(outputRoot);

function targetForRoute(route) {
  return new URL(route, baseUrl).toString();
}

async function waitForPage(page) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
  await page.evaluate(async () => {
    if (document.fonts?.ready) await document.fonts.ready;
    const pendingImages = [...document.images]
      .filter((image) => !image.complete)
      .map((image) => new Promise((resolve) => {
        image.addEventListener("load", resolve, { once: true });
        image.addEventListener("error", resolve, { once: true });
      }));
    await Promise.all(pendingImages);
  });
  await sleep(delay);
}

async function collectPage(page) {
  return page.evaluate(() => {
    const cleanText = (value) => value?.replace(/\s+/g, " ").trim().slice(0, 500) || "";
    const elements = [...document.querySelectorAll("body *")];
    const visible = elements.filter((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    });
    const colors = new Map();
    const fonts = new Map();
    const radii = new Map();
    const shadows = new Map();
    const transitions = [];
    for (const element of visible.slice(0, 5000)) {
      const style = getComputedStyle(element);
      for (const value of [style.color, style.backgroundColor, style.borderTopColor]) {
        if (value && value !== "rgba(0, 0, 0, 0)") colors.set(value, (colors.get(value) || 0) + 1);
      }
      const fontKey = [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight, style.letterSpacing].join(" | ");
      fonts.set(fontKey, (fonts.get(fontKey) || 0) + 1);
      if (style.borderRadius !== "0px") radii.set(style.borderRadius, (radii.get(style.borderRadius) || 0) + 1);
      if (style.boxShadow !== "none") shadows.set(style.boxShadow, (shadows.get(style.boxShadow) || 0) + 1);
      if (style.transitionDuration !== "0s") {
        transitions.push({
          tag: element.tagName.toLowerCase(),
          id: element.id || null,
          className: typeof element.className === "string" ? element.className.slice(0, 300) : "",
          property: style.transitionProperty,
          duration: style.transitionDuration,
          delay: style.transitionDelay,
          timing: style.transitionTimingFunction,
        });
      }
    }
    const assets = [...document.querySelectorAll("img, source, video, audio, link[rel~='icon'], link[rel='preload'], script[src]")].map((element) => ({
      tag: element.tagName.toLowerCase(),
      src: element.currentSrc || element.src || element.href || element.getAttribute("srcset") || "",
      srcset: element.getAttribute("srcset") || null,
      type: element.getAttribute("type"),
      media: element.getAttribute("media"),
      width: element.videoWidth || element.naturalWidth || element.clientWidth || null,
      height: element.videoHeight || element.naturalHeight || element.clientHeight || null,
      poster: element.poster || null,
    })).filter((asset) => asset.src || asset.poster);
    const animations = document.getAnimations({ subtree: true }).map((animation) => {
      const effect = animation.effect;
      const target = effect?.target;
      return {
        id: animation.id || null,
        playState: animation.playState,
        playbackRate: animation.playbackRate,
        currentTime: animation.currentTime,
        timing: effect?.getTiming?.() || null,
        keyframes: effect?.getKeyframes?.() || [],
        target: target ? {
          tag: target.tagName.toLowerCase(),
          id: target.id || null,
          className: typeof target.className === "string" ? target.className.slice(0, 300) : "",
        } : null,
      };
    });
    const links = [...document.querySelectorAll("a[href]")].map((link) => ({
      href: link.href,
      text: cleanText(link.textContent),
      target: link.target || null,
    }));
    const controls = [...document.querySelectorAll("button, input, select, textarea, [role='button'], [role='tab'], [aria-expanded]")].map((element) => ({
      tag: element.tagName.toLowerCase(),
      type: element.getAttribute("type"),
      role: element.getAttribute("role"),
      name: element.getAttribute("aria-label") || cleanText(element.textContent) || element.getAttribute("name") || "",
      expanded: element.getAttribute("aria-expanded"),
      disabled: "disabled" in element ? element.disabled : element.getAttribute("aria-disabled"),
    }));
    const meta = Object.fromEntries([...document.querySelectorAll("meta[name], meta[property]")].map((element) => [
      element.getAttribute("name") || element.getAttribute("property"),
      element.content,
    ]));
    const countMap = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }));
    return {
      url: location.href,
      title: document.title,
      lang: document.documentElement.lang || null,
      meta,
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      document: { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight },
      headings: [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((heading) => ({ level: heading.tagName, text: cleanText(heading.textContent) })),
      landmarks: [...document.querySelectorAll("header,nav,main,section,article,aside,footer")].map((element) => ({ tag: element.tagName.toLowerCase(), id: element.id || null, label: element.getAttribute("aria-label"), text: cleanText(element.textContent) })),
      links,
      controls,
      assets,
      styles: { colors: countMap(colors), fonts: countMap(fonts), radii: countMap(radii), shadows: countMap(shadows), transitions: transitions.slice(0, 1000) },
      animations,
      cssVariables: Object.fromEntries([...getComputedStyle(document.documentElement)].filter((name) => name.startsWith("--")).map((name) => [name, getComputedStyle(document.documentElement).getPropertyValue(name).trim()])),
    };
  });
}

try {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      recordVideo: { dir: path.join(outputRoot, "video"), size: { width: viewport.width, height: viewport.height } },
      reducedMotion: "no-preference",
      serviceWorkers: "block",
    });
    await context.tracing.start({ screenshots: true, snapshots: true, sources: false });
    const page = await context.newPage();
    await installBrowserInstrumentation(page);
    page.on("request", (request) => {
      requestInteractions.set(request, activeInteraction);
      network.push({
        phase: "request",
        viewport: viewport.name,
        method: request.method(),
        resourceType: request.resourceType(),
        url: sanitizeUrl(request.url()),
        headers: sanitizeHeaders(request.headers()),
        interaction: activeInteraction,
      });
    });
    page.on("response", (response) => {
      const capture = (async () => {
        const request = response.request();
        const headers = await response.allHeaders().catch(() => ({}));
        network.push({
          phase: "response",
          viewport: viewport.name,
          status: response.status(),
          url: sanitizeUrl(response.url()),
          headers: sanitizeHeaders(headers),
        });
        const responseUrl = new URL(response.url());
        const isDataRequest = ["xhr", "fetch"].includes(request.resourceType());
        const isJson = String(headers["content-type"] || "").includes("json");
        if (responseUrl.origin === baseUrl.origin && isDataRequest && isJson) {
          const body = await response.json().catch(() => null);
          let requestBody = request.postData() ?? null;
          if (requestBody) {
            try { requestBody = JSON.parse(requestBody); } catch {}
          }
          endpoints.push({
            method: request.method(),
            url: sanitizeUrl(response.url()),
            status: response.status(),
            requestBody: sanitizeJson(requestBody),
            responseBody: sanitizeJson(body),
            interaction: requestInteractions.get(request) || null,
          });
        }
      })();
      pendingResponses.add(capture);
      capture.finally(() => pendingResponses.delete(capture));
    });

    const routes = requestedRoutes.slice(0, maxPages);
    for (let routeIndex = 0; routeIndex < routes.length && routeIndex < maxPages; routeIndex += 1) {
      const route = routes[routeIndex];
      const target = targetForRoute(route);
      if (new URL(target).origin !== baseUrl.origin) continue;
      activeInteraction = `${route}:load-timeline`;
      const initialRouteName = safeRouteName(new URL(target).pathname);
      const initialStem = `${initialRouteName}-${viewport.width}x${viewport.height}`;
      const screenshotDir = path.join(outputRoot, "screenshots");
      await ensureDir(screenshotDir);
      const loadTimeline = await captureLoadTimeline(page, {
        url: target,
        screenshotDir,
        stem: initialStem,
        duration: loadDuration,
        interval: loadInterval,
      });
      await waitForPage(page);
      activeInteraction = null;
      const data = await collectPage(page);
      const routeName = safeRouteName(new URL(page.url()).pathname);
      const stem = `${routeName}-${viewport.width}x${viewport.height}`;
      data.loadTimeline = loadTimeline;
      await page.screenshot({ path: path.join(screenshotDir, `${stem}-full.png`), fullPage: true });
      activeInteraction = `${stem}:scroll-motion`;
      data.motionTimeline = await captureMotionTimeline(page, { screenshotDir, stem, steps: motionSteps, frameDelay, maxScrollers });
      activeInteraction = `${stem}:pointer-hover-focus-click`;
      data.interactionStates = await capturePointerAndStates(page, {
        screenshotDir,
        stem,
        frameDelay: Math.max(frameDelay, 120),
        maxInteractions,
        interactionSteps,
        onInteraction: (label) => { activeInteraction = label; },
      });
      activeInteraction = null;
      data.eventListeners = await collectInstrumentation(page);
      for (const link of data.links) {
        try {
          const linked = new URL(link.href);
          if (linked.origin === baseUrl.origin) {
            const discovered = `${linked.pathname}${linked.search}`;
            discoveredRoutes.add(discovered);
            if (!routes.includes(discovered) && routes.length < maxPages) routes.push(discovered);
          }
        } catch {}
      }
      data.url = sanitizeUrl(data.url);
      data.links = data.links.map((link) => ({ ...link, href: sanitizeUrl(link.href) }));
      data.assets = data.assets.map((asset) => ({
        ...asset,
        src: asset.src ? sanitizeUrl(asset.src) : asset.src,
        poster: asset.poster ? sanitizeUrl(asset.poster) : asset.poster,
      }));
      data.accessibilityTree = await page.locator("body").ariaSnapshot().catch(() => null);
      pageRecords.push({ route, viewport, ...data });
      await writeJson(path.join(outputRoot, "pages", `${stem}.json`), data);
    }

    await context.tracing.stop({ path: path.join(outputRoot, `trace-${viewport.name}.zip`) });
    await context.close();
  }

  const reducedContext = await browser.newContext({
    viewport: { width: viewports[0].width, height: viewports[0].height },
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const reducedPage = await reducedContext.newPage();
  await reducedPage.goto(targetForRoute(requestedRoutes[0]), { waitUntil: "domcontentloaded", timeout: 45000 });
  await waitForPage(reducedPage);
  await reducedPage.screenshot({ path: path.join(outputRoot, "screenshots", `reduced-motion-${viewports[0].width}x${viewports[0].height}.png`), fullPage: true });
  await reducedContext.close();

  await Promise.allSettled([...pendingResponses]);

  await writeJson(path.join(outputRoot, "manifest.json"), {
    capturedAt: new Date().toISOString(),
    target: sanitizeUrl(baseUrl.toString()),
    viewports,
    requestedRoutes,
    motionSteps,
    frameDelay,
    maxScrollers,
    maxInteractions,
    interactionSteps,
    loadDuration,
    loadInterval,
    pageCount: pageRecords.length,
  });
  await writeJson(path.join(outputRoot, "network.json"), network);
  await writeJson(path.join(outputRoot, "endpoints.json"), endpoints);
  await writeJson(path.join(outputRoot, "routes.json"), unique([...discoveredRoutes]).slice(0, maxPages));
  await writeJson(path.join(outputRoot, "pages.json"), pageRecords);
} finally {
  await browser.close();
}

console.log(`Playwright capture written to ${outputRoot}`);
