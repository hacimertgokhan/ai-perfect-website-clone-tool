import path from "node:path";
import { ensureDir, sleep } from "./lib.mjs";

const DANGEROUS_ACTION = /buy|purchase|pay|checkout|order|book|reserve|subscribe|submit|send|publish|post|upload|delete|remove|destroy|logout|sign\s*out|invite|confirm|accept|agree|save|create|update/i;

export async function installBrowserInstrumentation(page) {
  await page.addInitScript(() => {
    const audit = {
      elementIds: new WeakMap(),
      elements: new Map(),
      nextElementId: 1,
      listeners: [],
      listenerCounts: {},
      mutatedElements: new WeakSet(),
    };
    const idFor = (element) => {
      if (!(element instanceof Element)) return null;
      if (!audit.elementIds.has(element)) {
        const id = `element-${audit.nextElementId++}`;
        audit.elementIds.set(element, id);
        audit.elements.set(id, element);
      }
      return audit.elementIds.get(element);
    };
    const describe = (target) => {
      if (target === window) return { auditId: "window", selector: "window" };
      if (target === document) return { auditId: "document", selector: "document" };
      if (!(target instanceof Element)) return { auditId: null, selector: target?.constructor?.name || "unknown" };
      const classes = typeof target.className === "string" ? target.className.trim().split(/\s+/).filter(Boolean).slice(0, 3) : [];
      return {
        auditId: idFor(target),
        selector: target.id
          ? `#${CSS.escape(target.id)}`
          : `${target.tagName.toLowerCase()}${classes.map((name) => `.${CSS.escape(name)}`).join("")}`,
      };
    };
    const originalAddEventListener = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function auditAddEventListener(type, listener, options) {
      const key = String(type);
      audit.listenerCounts[key] = (audit.listenerCounts[key] || 0) + 1;
      if (audit.listeners.length < 5000) {
        audit.listeners.push({ type: key, capture: typeof options === "boolean" ? options : Boolean(options?.capture), ...describe(this) });
      }
      return originalAddEventListener.call(this, type, listener, options);
    };
    Object.defineProperty(window, "__cloneAudit", { value: audit, configurable: false });
    Object.defineProperty(window, "__cloneAuditIdFor", { value: idFor, configurable: false });
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.target instanceof Element) audit.mutatedElements.add(mutation.target);
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open", "aria-expanded", "aria-selected", "data-state"] });
  });
}

export async function collectInstrumentation(page) {
  return page.evaluate(() => ({
    listeners: window.__cloneAudit?.listeners || [],
    listenerCounts: window.__cloneAudit?.listenerCounts || {},
  }));
}

async function visualSnapshot(page, label) {
  return page.evaluate((snapshotLabel) => {
    const audit = window.__cloneAudit;
    const idFor = window.__cloneAuditIdFor || ((element) => element.id || element.tagName.toLowerCase());
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim().slice(0, 200);
    const customProperties = (style) => Object.fromEntries(
      [...style]
        .filter((name) => name.startsWith("--"))
        .slice(0, 80)
        .map((name) => [name, style.getPropertyValue(name).trim().slice(0, 300)]),
    );
    const animatedTargets = new Set(document.getAnimations({ subtree: true }).map((animation) => animation.effect?.target).filter(Boolean));
    const elements = [];
    for (const element of [...document.querySelectorAll("*")].slice(0, 8000)) {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const rendered = rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
      const inViewport = rect.bottom >= -100 && rect.top <= innerHeight + 100 && rect.right >= -100 && rect.left <= innerWidth + 100;
      const interactive = element.matches("a,button,input,select,textarea,summary,[tabindex],[role],[aria-expanded],[aria-haspopup]");
      const visuallyDynamic = animatedTargets.has(element)
        || audit?.mutatedElements.has(element)
        || style.transform !== "none"
        || style.opacity !== "1"
        || style.filter !== "none"
        || style.clipPath !== "none"
        || style.maskImage !== "none"
        || style.position === "fixed"
        || style.position === "sticky"
        || style.transitionDuration.split(",").some((duration) => duration.trim() !== "0s")
        || style.animationName !== "none"
        || style.willChange !== "auto";
      if (!rendered || (!inViewport && !visuallyDynamic) || (!inViewport && elements.length > 2500)) continue;
      if (!interactive && !visuallyDynamic && !element.matches("html,body,header,nav,main,section,article,aside,footer,canvas,video")) continue;
      const pseudoStyle = (pseudo) => {
        const computed = getComputedStyle(element, pseudo);
        if (!computed.content || computed.content === "none" || computed.content === "normal") return null;
        return {
          content: computed.content,
          opacity: computed.opacity,
          transform: computed.transform,
          background: computed.background,
          color: computed.color,
          borderRadius: computed.borderRadius,
          boxShadow: computed.boxShadow,
          filter: computed.filter,
          clipPath: computed.clipPath,
        };
      };
      elements.push({
        auditId: idFor(element),
        tag: element.tagName.toLowerCase(),
        id: element.id || null,
        className: typeof element.className === "string" ? clean(element.className) : "",
        role: element.getAttribute("role"),
        text: interactive ? clean(element.textContent) : "",
        rect: {
          x: Number(rect.x.toFixed(2)), y: Number(rect.y.toFixed(2)),
          width: Number(rect.width.toFixed(2)), height: Number(rect.height.toFixed(2)),
          top: Number(rect.top.toFixed(2)), right: Number(rect.right.toFixed(2)),
          bottom: Number(rect.bottom.toFixed(2)), left: Number(rect.left.toFixed(2)),
        },
        style: {
          display: style.display,
          visibility: style.visibility,
          position: style.position,
          zIndex: style.zIndex,
          opacity: style.opacity,
          transform: style.transform,
          transformOrigin: style.transformOrigin,
          translate: style.translate,
          rotate: style.rotate,
          scale: style.scale,
          filter: style.filter,
          backdropFilter: style.backdropFilter,
          clipPath: style.clipPath,
          maskImage: style.maskImage,
          background: style.background,
          color: style.color,
          borderColor: style.borderColor,
          borderRadius: style.borderRadius,
          boxShadow: style.boxShadow,
          overflow: style.overflow,
          transitionProperty: style.transitionProperty,
          transitionDuration: style.transitionDuration,
          transitionDelay: style.transitionDelay,
          transitionTimingFunction: style.transitionTimingFunction,
          animationName: style.animationName,
          animationDuration: style.animationDuration,
          animationDelay: style.animationDelay,
          animationTimingFunction: style.animationTimingFunction,
          animationIterationCount: style.animationIterationCount,
          willChange: style.willChange,
        },
        cssVariables: visuallyDynamic ? customProperties(style) : {},
        pseudo: { before: pseudoStyle("::before"), after: pseudoStyle("::after") },
      });
      if (elements.length >= 3500) break;
    }
    const animations = document.getAnimations({ subtree: true }).slice(0, 2000).map((animation) => {
      const effect = animation.effect;
      const timing = effect?.getComputedTiming?.() || {};
      return {
        id: animation.id || null,
        target: effect?.target ? idFor(effect.target) : null,
        playState: animation.playState,
        currentTime: animation.currentTime,
        startTime: animation.startTime,
        playbackRate: animation.playbackRate,
        progress: timing.progress,
        currentIteration: timing.currentIteration,
        duration: timing.duration,
        endTime: timing.endTime,
        specifiedTiming: effect?.getTiming?.() || null,
        keyframes: effect?.getKeyframes?.() || [],
      };
    });
    return {
      label: snapshotLabel,
      time: performance.now(),
      scroll: { x: scrollX, y: scrollY, maxX: Math.max(document.documentElement.scrollWidth - innerWidth, 0), maxY: Math.max(document.documentElement.scrollHeight - innerHeight, 0) },
      viewport: { width: innerWidth, height: innerHeight },
      activeElement: document.activeElement instanceof Element ? idFor(document.activeElement) : null,
      elements,
      animations,
      canvases: [...document.querySelectorAll("canvas")].map((canvas) => {
        const rect = canvas.getBoundingClientRect();
        let context = "2d-or-unknown";
        try {
          if (canvas.getContext("webgl2")) context = "webgl2";
          else if (canvas.getContext("webgl")) context = "webgl";
        } catch {}
        return { auditId: idFor(canvas), width: canvas.width, height: canvas.height, context, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } };
      }),
    };
  }, label);
}

function changedState(before, after) {
  const beforeElements = new Map(before.elements.map((element) => [element.auditId, element]));
  const changes = [];
  for (const element of after.elements) {
    const previous = beforeElements.get(element.auditId);
    if (!previous) {
      changes.push({ auditId: element.auditId, change: "appeared", after: element });
      continue;
    }
    const styleChanges = {};
    for (const [property, value] of Object.entries(element.style)) {
      if (previous.style[property] !== value) styleChanges[property] = { before: previous.style[property], after: value };
    }
    const rectChanges = {};
    for (const [property, value] of Object.entries(element.rect)) {
      if (Math.abs((previous.rect[property] || 0) - value) >= 0.25) rectChanges[property] = { before: previous.rect[property], after: value };
    }
    const variableChanges = {};
    for (const key of new Set([...Object.keys(previous.cssVariables), ...Object.keys(element.cssVariables)])) {
      if (previous.cssVariables[key] !== element.cssVariables[key]) variableChanges[key] = { before: previous.cssVariables[key], after: element.cssVariables[key] };
    }
    const pseudoChanged = JSON.stringify(previous.pseudo) !== JSON.stringify(element.pseudo);
    if (Object.keys(styleChanges).length || Object.keys(rectChanges).length || Object.keys(variableChanges).length || pseudoChanged) {
      changes.push({ auditId: element.auditId, tag: element.tag, id: element.id, className: element.className, styleChanges, rectChanges, variableChanges, pseudoChanges: pseudoChanged ? { before: previous.pseudo, after: element.pseudo } : null });
    }
  }
  return changes.slice(0, 2000);
}

async function animationFrame(page, delay) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await sleep(delay);
}

async function discoverScrollers(page, maxScrollers) {
  return page.evaluate((limit) => {
    const idFor = window.__cloneAuditIdFor;
    const nested = [...document.querySelectorAll("body *")].map((element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      const maxY = Math.max(element.scrollHeight - element.clientHeight, 0);
      const maxX = Math.max(element.scrollWidth - element.clientWidth, 0);
      const canY = maxY > 2 && /(auto|scroll|overlay)/.test(style.overflowY);
      const canX = maxX > 2 && /(auto|scroll|overlay)/.test(style.overflowX);
      return { auditId: idFor(element), maxY, maxX, canY, canX, area: rect.width * rect.height, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } };
    }).filter((item) => item.canY || item.canX).sort((a, b) => b.area - a.area).slice(0, Math.max(0, limit - 1));
    return [{ auditId: "window", maxY: Math.max(document.documentElement.scrollHeight - innerHeight, 0), maxX: Math.max(document.documentElement.scrollWidth - innerWidth, 0), canY: true, canX: true }, ...nested];
  }, maxScrollers);
}

async function setScrollerProgress(page, scroller, axis, progress, useWheel) {
  if (scroller.auditId === "window") {
    const current = await page.evaluate((selectedAxis) => selectedAxis === "y" ? scrollY : scrollX, axis);
    const target = Math.round((axis === "y" ? scroller.maxY : scroller.maxX) * progress);
    if (useWheel) await page.mouse.wheel(axis === "x" ? target - current : 0, axis === "y" ? target - current : 0);
    await page.evaluate(({ selectedAxis, value }) => scrollTo({ left: selectedAxis === "x" ? value : scrollX, top: selectedAxis === "y" ? value : scrollY, behavior: "instant" }), { selectedAxis: axis, value: target });
    return;
  }
  await page.evaluate(({ auditId, selectedAxis, ratio }) => {
    const element = window.__cloneAudit?.elements.get(auditId);
    if (!element) return;
    const target = Math.round((selectedAxis === "y" ? element.scrollHeight - element.clientHeight : element.scrollWidth - element.clientWidth) * ratio);
    if (selectedAxis === "y") element.scrollTop = target;
    else element.scrollLeft = target;
    element.dispatchEvent(new Event("scroll", { bubbles: false }));
  }, { auditId: scroller.auditId, selectedAxis: axis, ratio: progress });
}

export async function captureMotionTimeline(page, options) {
  const { screenshotDir, stem, steps = 20, frameDelay = 80, maxScrollers = 5 } = options;
  const frameDir = path.join(screenshotDir, "motion", stem);
  await ensureDir(frameDir);
  const scrollers = await discoverScrollers(page, maxScrollers);
  const timelines = [];
  let frameNumber = 0;
  for (const scroller of scrollers) {
    for (const axis of ["y", "x"]) {
      const maximum = axis === "y" ? scroller.maxY : scroller.maxX;
      if (maximum <= 2) continue;
      const samples = [];
      let previous = null;
      const sequence = [
        ...Array.from({ length: steps + 1 }, (_, index) => ({ direction: "forward", progress: index / steps })),
        ...Array.from({ length: steps }, (_, index) => ({ direction: "reverse", progress: (steps - index - 1) / steps })),
      ];
      for (const item of sequence) {
        await setScrollerProgress(page, scroller, axis, item.progress, true);
        await animationFrame(page, frameDelay);
        const label = `${scroller.auditId}-${axis}-${item.direction}-${Math.round(item.progress * 1000)}`;
        const snapshot = await visualSnapshot(page, label);
        const screenshot = `${String(frameNumber++).padStart(4, "0")}-${label}.png`;
        await page.screenshot({ path: path.join(frameDir, screenshot), animations: "allow" });
        samples.push({
          direction: item.direction,
          progress: item.progress,
          screenshot,
          scroll: snapshot.scroll,
          time: snapshot.time,
          animations: snapshot.animations,
          canvases: snapshot.canvases,
          baseline: previous ? null : snapshot.elements,
          changesFromPrevious: previous ? changedState(previous, snapshot) : [],
        });
        previous = snapshot;
      }
      timelines.push({ scroller, axis, maximum, samples });
      await setScrollerProgress(page, scroller, axis, 0, false);
    }
  }
  return { steps, frameDelay, scrollers, timelines };
}

async function interactionCandidates(page, type, limit) {
  return page.evaluate(({ selectedType, maximum }) => {
    const idFor = window.__cloneAuditIdFor;
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim().slice(0, 160);
    const candidates = new Set(document.querySelectorAll(selectedType === "click"
      ? "button,[role='tab'],[aria-expanded],[aria-haspopup],summary"
      : "a,button,input,select,textarea,summary,[tabindex],[role='button'],[role='tab'],[aria-expanded],[aria-haspopup]"));
    if (selectedType === "hover") {
      const visitRules = (rules) => {
        for (const rule of rules || []) {
          if (rule.cssRules) visitRules(rule.cssRules);
          if (!(rule instanceof CSSStyleRule) || !rule.selectorText?.includes(":hover")) continue;
          for (const selector of rule.selectorText.split(",")) {
            const baseSelector = selector
              .replace(/:hover/g, "")
              .replace(/::?(before|after)/g, "")
              .replace(/:(is|where|not|has)\([^)]*\)/g, "")
              .trim();
            if (!baseSelector) continue;
            try { document.querySelectorAll(baseSelector).forEach((element) => candidates.add(element)); } catch {}
          }
        }
      };
      for (const sheet of document.styleSheets) {
        try { visitRules(sheet.cssRules); } catch {}
      }
      for (const listener of window.__cloneAudit?.listeners || []) {
        if (!/^(mouse|pointer|drag)/.test(listener.type) || !listener.auditId) continue;
        const element = window.__cloneAudit.elements.get(listener.auditId);
        if (element) candidates.add(element);
      }
      for (const element of document.querySelectorAll("body *")) {
        const style = getComputedStyle(element);
        if (style.cursor === "pointer" || style.transitionDuration.split(",").some((value) => value.trim() !== "0s")) candidates.add(element);
        if (candidates.size > maximum * 8) break;
      }
    }
    return [...candidates].filter((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (rect.width <= 0 || rect.height <= 0 || style.display === "none" || style.visibility === "hidden" || element.disabled) return false;
      if (selectedType !== "click") return true;
      const insideForm = Boolean(element.closest("form"));
      const link = element.closest("a[href]");
      if (link && !String(link.getAttribute("href") || "").startsWith("#")) return false;
      const buttonType = element.getAttribute("type")?.toLowerCase();
      const explicitlyStateful = element.matches("[role='tab'],[aria-expanded],[aria-haspopup],summary,[aria-controls]");
      return explicitlyStateful || (!insideForm && buttonType === "button");
    }).slice(0, maximum).map((element) => ({
      auditId: idFor(element),
      tag: element.tagName.toLowerCase(),
      text: clean(element.getAttribute("aria-label") || element.textContent || element.getAttribute("name")),
      role: element.getAttribute("role"),
      type: element.getAttribute("type"),
      expanded: element.getAttribute("aria-expanded"),
      hasPopup: element.getAttribute("aria-haspopup"),
    }));
  }, { selectedType: type, maximum: limit });
}

async function revealAndBox(page, auditId) {
  await page.evaluate((id) => window.__cloneAudit?.elements.get(id)?.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }), auditId);
  await animationFrame(page, 40);
  return page.evaluate((id) => {
    const element = window.__cloneAudit?.elements.get(id);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  }, auditId);
}

export async function capturePointerAndStates(page, options) {
  const { screenshotDir, stem, frameDelay = 120, maxInteractions = 40, interactionSteps = 8, onInteraction = () => {} } = options;
  const stateDir = path.join(screenshotDir, "states", stem);
  await ensureDir(stateDir);
  await page.evaluate(() => scrollTo({ top: 0, left: 0, behavior: "instant" }));
  const viewport = page.viewportSize();
  const points = [
    [0.08, 0.08], [0.5, 0.08], [0.92, 0.08],
    [0.08, 0.5], [0.5, 0.5], [0.92, 0.5],
    [0.08, 0.92], [0.5, 0.92], [0.92, 0.92],
  ];
  const pointerPath = [];
  const maxScroll = await page.evaluate(() => Math.max(document.documentElement.scrollHeight - innerHeight, 0));
  let pointerIndex = 0;
  for (const scrollProgress of [0, 0.25, 0.5, 0.75, 1]) {
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), Math.round(maxScroll * scrollProgress));
    await animationFrame(page, 40);
    let previous = await visualSnapshot(page, `pointer-${pointerIndex}-start`);
    for (const [xRatio, yRatio] of points) {
      const x = Math.round(viewport.width * xRatio);
      const y = Math.round(viewport.height * yRatio);
      const label = `${stem}:pointer:${scrollProgress}:${x}:${y}`;
      onInteraction(label);
      await page.mouse.move(x, y, { steps: 12 });
      await animationFrame(page, frameDelay);
      const snapshot = await visualSnapshot(page, `pointer-${pointerIndex}`);
      const changes = changedState(previous, snapshot);
      let screenshot = null;
      if (changes.length || documentHasCanvas(snapshot)) {
        screenshot = `pointer-${String(pointerIndex).padStart(3, "0")}.png`;
        await page.screenshot({ path: path.join(stateDir, screenshot), animations: "allow" });
      }
      pointerPath.push({ x, y, scrollProgress, screenshot, scroll: snapshot.scroll, animations: snapshot.animations, canvases: snapshot.canvases, changes });
      previous = snapshot;
      pointerIndex += 1;
      onInteraction(null);
    }
  }

  const states = [];
  for (const mode of ["hover", "focus", "click"]) {
    const candidates = await interactionCandidates(page, mode, maxInteractions);
    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index];
      if (mode === "click" && DANGEROUS_ACTION.test(candidate.text)) {
        states.push({ mode, candidate, skipped: "potentially destructive or transactional label" });
        continue;
      }
      const box = await revealAndBox(page, candidate.auditId);
      if (!box || box.width <= 0 || box.height <= 0) continue;
      await page.mouse.move(1, 1, { steps: 2 });
      if (mode === "focus") await page.evaluate(() => document.activeElement?.blur?.());
      await animationFrame(page, 30);
      const before = await visualSnapshot(page, `${mode}-${index}-before`);
      onInteraction(`${stem}:${mode}:${candidate.auditId}:${candidate.text}`);
      if (mode === "hover") {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
      } else if (mode === "focus") {
        await page.evaluate((id) => window.__cloneAudit?.elements.get(id)?.focus({ preventScroll: true }), candidate.auditId);
      } else {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      }
      const transitionFrames = [];
      let transitionPrevious = before;
      for (let frame = 0; frame < interactionSteps; frame += 1) {
        await animationFrame(page, Math.max(16, Math.round(frameDelay / interactionSteps)));
        const snapshot = await visualSnapshot(page, `${mode}-${index}-frame-${frame}`);
        const frameChanges = changedState(transitionPrevious, snapshot);
        let frameScreenshot = null;
        if (frameChanges.length || frame === interactionSteps - 1) {
          frameScreenshot = `${mode}-${String(index).padStart(3, "0")}-${candidate.auditId}-frame-${String(frame).padStart(2, "0")}.png`;
          await page.screenshot({ path: path.join(stateDir, frameScreenshot), animations: "allow" });
        }
        transitionFrames.push({
          frame,
          screenshot: frameScreenshot,
          time: snapshot.time,
          animations: snapshot.animations,
          changesFromPrevious: frameChanges,
        });
        transitionPrevious = snapshot;
      }
      const after = transitionPrevious;
      onInteraction(null);
      const changes = changedState(before, after);
      let screenshot = null;
      if (changes.length || mode === "click") {
        screenshot = `${mode}-${String(index).padStart(3, "0")}-${candidate.auditId}.png`;
        await page.screenshot({ path: path.join(stateDir, screenshot), animations: "allow" });
      }
      states.push({ mode, candidate, screenshot, before: { scroll: before.scroll, animations: before.animations }, after: { scroll: after.scroll, animations: after.animations }, transitionFrames, changes });
      if (mode === "click") await page.keyboard.press("Escape").catch(() => {});
      if (mode === "focus") await page.evaluate(() => document.activeElement?.blur?.());
    }
  }
  await page.mouse.move(1, 1, { steps: 2 });
  return { pointerPath, states };
}

function documentHasCanvas(snapshot) {
  return snapshot.canvases.length > 0;
}

export async function captureLoadTimeline(page, options) {
  const { url, screenshotDir, stem, duration = 3000, interval = 100 } = options;
  const loadDir = path.join(screenshotDir, "load", stem);
  await ensureDir(loadDir);
  const samples = [];
  const navigation = page.goto(url, { waitUntil: "commit", timeout: 45000 });
  await navigation;
  const start = Date.now();
  let previous = null;
  let index = 0;
  while (Date.now() - start <= duration) {
    await animationFrame(page, Math.max(16, interval));
    const snapshot = await visualSnapshot(page, `load-${index}`);
    const screenshot = `${String(index).padStart(3, "0")}-${Date.now() - start}ms.png`;
    await page.screenshot({ path: path.join(loadDir, screenshot), animations: "allow" });
    samples.push({
      elapsedMs: Date.now() - start,
      screenshot,
      scroll: snapshot.scroll,
      animations: snapshot.animations,
      canvases: snapshot.canvases,
      baseline: previous ? null : snapshot.elements,
      changesFromPrevious: previous ? changedState(previous, snapshot) : [],
    });
    previous = snapshot;
    index += 1;
  }
  return { duration, interval, samples };
}
