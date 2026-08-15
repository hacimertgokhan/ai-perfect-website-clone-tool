import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve(process.argv[2], "playwright");
const pages = JSON.parse(await fs.readFile(path.join(root, "pages.json"), "utf8"));
const endpoints = JSON.parse(await fs.readFile(path.join(root, "endpoints.json"), "utf8"));
const page = pages[0];
const samples = page.motionTimeline.timelines.flatMap((timeline) => timeline.samples);
const stateChanges = page.interactionStates.states.flatMap((state) => state.changes || []);
const pointerChanges = page.interactionStates.pointerPath.flatMap((state) => state.changes || []);

const assertions = {
  loadTimeline: page.loadTimeline.samples.length >= 2,
  forwardScroll: samples.some((sample) => sample.direction === "forward" && sample.progress === 1),
  reverseScroll: samples.some((sample) => sample.direction === "reverse"),
  nestedScroller: page.motionTimeline.timelines.some((timeline) => timeline.scroller.auditId !== "window" && timeline.axis === "x"),
  scrollChanges: samples.some((sample) => sample.changesFromPrevious.length > 0),
  pointerChanges: pointerChanges.length > 0,
  hoverOrFocusChanges: stateChanges.length > 0,
  clickEndpoint: endpoints.some((endpoint) => endpoint.url.includes("/api/preview") && endpoint.interaction?.includes(":click:")),
  endpointRedaction: endpoints.some((endpoint) => endpoint.responseBody?.userId === "[redacted]"),
  eventListeners: (page.eventListeners.listenerCounts.pointermove || 0) > 0 && (page.eventListeners.listenerCounts.scroll || 0) > 0,
};

const failures = Object.entries(assertions).filter(([, passed]) => !passed).map(([name]) => name);
console.log(JSON.stringify(assertions, null, 2));
if (failures.length) throw new Error(`Smoke assertions failed: ${failures.join(", ")}`);
