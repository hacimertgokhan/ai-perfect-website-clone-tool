# Website Clone Skill

An [opencode](https://opencode.ai) skill that recreates authorized websites as maintainable local applications with high visual and behavioral fidelity — measure first, implement second, compare continuously.

## What it does

Point the skill at a public or owned URL and it produces a reproducible artifact set (`.clone-audit/`) and a local rebuild:

- **Measurement** — Playwright + Puppeteer capture DOM, runtime styles, network, scroll, hover, focus, motion (CSS / WAAPI / canvas / video), and load animations across multiple viewports.
- **Asset recovery** — Same-origin download into a local `public/assets/` tree, with query strings and credentials stripped.
- **Mock API** — MSW or equivalent interceptors driven by sanitized fixture contracts instead of any live backend.
- **Implementation** — A maintainable rebuild (Vite + React + TS by default, static HTML/CSS/JS for truly static pages) that follows the measured design system rather than guessed tokens.
- **Comparison** — `pixelmatch`-based diff against the captured reference at every target viewport.

## Requirements

- Node.js **20+**
- Network access to the target origin
- ~500 MB disk for bundled Playwright + Puppeteer browsers

## Install

```bash
bash .opencode/skills/website-clone/scripts/setup.sh
```

Installs Playwright Chromium, Puppeteer's headless shell, and the helper dependencies into the skill's local `scripts/node_modules/`.

## Capture

```bash
node .opencode/skills/website-clone/scripts/capture-playwright.mjs \
  --url https://example.com \
  --out .clone-audit \
  --routes /,/pricing

node .opencode/skills/website-clone/scripts/capture-puppeteer.mjs \
  --url https://example.com \
  --out .clone-audit

node .opencode/skills/website-clone/scripts/download-assets.mjs \
  --manifest .clone-audit/playwright/pages.json \
  --out public/assets
```

Common flags:

| Flag | Purpose |
|------|---------|
| `--viewport 1440x1000` | Override the primary viewport |
| `--routes /,/about` | Comma-separated same-origin routes |
| `--max-pages 20` | Route capture limit |
| `--delay 1200` | Post-load settle time (ms) |
| `--motion-steps 20` | Forward + reverse samples per scroll axis |
| `--max-scrollers 5` | Window plus nested scroll containers |
| `--max-interactions 40` | Hover/focus/safe-click targets per state type |
| `--interaction-steps 8` | Transition frames after each interaction |
| `--load-duration 3000` | Initial load animation capture duration |
| `--headed` | Show browser during capture |

## Compare

```bash
node .opencode/skills/website-clone/scripts/compare-images.mjs \
  --reference .clone-audit/playwright/screenshots/home-1440x1000-full.png \
  --actual .clone-audit/local/screenshots/home-1440x1000-full.png \
  --output .clone-audit/diff/home-1440x1000.png
```

## Workflow

1. **Inspect** the destination stack (framework, Tailwind version, lint/test/build scripts).
2. **Capture** at `1440x1000`, `1024x768`, `390x844`, plus widths around measured breakpoints. Record both normal motion and `prefers-reduced-motion: reduce`.
3. **Inventory** `manifest.json`, `network.json`, `endpoints.json`, `pages.json`, and Puppeteer's `runtime.json` / `stylesheets.json` into `clone-spec.md`.
4. **Recover assets** with descriptive filenames and stripped query signatures.
5. **Mock the backend** with sanitized fixtures covering loading / success / empty / error / pagination states.
6. **Rebuild** in fidelity order — shell → layout → breakpoints → typography → media → controls → motion → fine details.
7. **Recreate motion** with the same trigger, property, keyframes, easing, and reduced-motion fallback as measured.
8. **Compare** viewports and iterate: fonts → viewport/background → containers → section heights → positioning → wrap → assets → spacing → borders/shadows → animation timing.
9. **Verify** every route, interaction, keyboard path, error/empty mock, and lint/typecheck/tests/build.

See `references/motion-schema.md` and `references/mock-api.md` for the two non-obvious contracts.

## Boundaries

The skill refuses to:

- Bypass auth, CAPTCHAs, paywalls, robots controls, rate limits, or anti-bot systems.
- Collect credentials, cookies, API keys, payment data, or any secrets.
- Submit transactional actions (purchase, publish, delete, invite, send, upload).
- Reuse third-party trademarks, copyrighted media, or proprietary copy without confirming rights; original placeholders of correct dimensions are substituted when rights are unclear.
- Copy minified proprietary source, hidden business logic, private APIs, or tracking scripts.
- Crawl past the target origin without explicit authorization.

If scope or authorization is unclear, the skill asks one short question before capturing.

## Layout

```
.opencode/skills/website-clone/
├── SKILL.md               # full skill spec
├── scripts/
│   ├── setup.sh           # installs browsers + deps
│   ├── capture-playwright.mjs
│   ├── capture-puppeteer.mjs
│   ├── browser-observer.mjs
│   ├── download-assets.mjs
│   ├── compare-images.mjs
│   ├── lib.mjs
│   └── test/
└── references/
    ├── motion-schema.md
    └── mock-api.md
```

Audit output is written to `.clone-audit/` and should be excluded from production bundles and `.gitignore` unless explicitly preserved.

## License

MIT — see [`LICENSE`](./LICENSE).
