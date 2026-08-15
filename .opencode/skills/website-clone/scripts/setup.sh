#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

npm ci --prefix "$SCRIPT_DIR" --no-audit --no-fund
npm exec --prefix "$SCRIPT_DIR" -- playwright install chromium
npm exec --prefix "$SCRIPT_DIR" -- puppeteer browsers install chrome-headless-shell
