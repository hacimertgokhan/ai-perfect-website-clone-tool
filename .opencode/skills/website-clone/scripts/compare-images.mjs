#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { ensureDir, parseArgs, writeJson } from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
if (!args.reference || !args.actual || !args.output) {
  console.error("Usage: compare-images.mjs --reference ref.png --actual actual.png --output diff.png");
  process.exit(1);
}

const reference = PNG.sync.read(await fs.readFile(path.resolve(args.reference)));
const actual = PNG.sync.read(await fs.readFile(path.resolve(args.actual)));
if (reference.width !== actual.width || reference.height !== actual.height) {
  throw new Error(`Image dimensions differ: ${reference.width}x${reference.height} vs ${actual.width}x${actual.height}`);
}

const diff = new PNG({ width: reference.width, height: reference.height });
const threshold = Number(args.threshold || 0.1);
const mismatchedPixels = pixelmatch(reference.data, actual.data, diff.data, reference.width, reference.height, {
  threshold,
  includeAA: Boolean(args["include-aa"]),
});
const totalPixels = reference.width * reference.height;
const mismatchRatio = mismatchedPixels / totalPixels;
const output = path.resolve(args.output);

await ensureDir(path.dirname(output));
await fs.writeFile(output, PNG.sync.write(diff));
await writeJson(`${output}.json`, {
  reference: path.resolve(args.reference),
  actual: path.resolve(args.actual),
  output,
  width: reference.width,
  height: reference.height,
  threshold,
  mismatchedPixels,
  totalPixels,
  mismatchRatio,
  mismatchPercent: mismatchRatio * 100,
});

console.log(`Mismatch: ${(mismatchRatio * 100).toFixed(4)}% (${mismatchedPixels}/${totalPixels} pixels)`);
