# AI Perfect Website Clone

A pixel-accurate, static recreation of the [Cloudflare.com](https://www.cloudflare.com/) home page, built for learning and portfolio purposes.

## Overview

This project clones the Cloudflare marketing home page with a focus on visual fidelity, responsive layout, and faithful typography. It is a pure front-end build — no backend, no real signup, no third-party tracking.

## Stack

- HTML5
- CSS3 (custom properties, responsive grid)
- Vanilla JavaScript
- Inter (substitute for FT Kunst Grotesk) and JetBrains Mono (substitute for Apercu Mono Pro) via Google Fonts

## Layout

The page is organized into ten sections (see `clone-spec.md` for full details):

1. Header / sticky nav
2. Hero with orange gradient panel
3. Earth region with 3D globe
4. Customer logos + testimonial
5. "Why choose Cloudflare" comparison
6. Pay-per-use pricing tabs
7. Tailored to your team
8. Build without boundaries CTA
9. Compliance strip
10. Footer

## Assets

Local assets live under `public/assets/` (currently `globe.png`). Customer logos, testimonial avatars, and proprietary fonts are replaced with neutral substitutes to avoid trademark issues.

## Running Locally

This is a static site. Open `public/index.html` directly in a browser, or serve it with any static server:

```bash
npx serve public
# or
python3 -m http.server 8000 --directory public
```

## Notes

- Cloudflare wordmark and brand marks are used here only as a study reference; remove them before any commercial use.
- Hero CTAs link to `#` — no real signup flow is wired up.
- The full design spec (route map, typography scale, color tokens, spacing) is documented in `clone-spec.md`.

## License

MIT — see `LICENSE`.# ai-perfect-website-clone-tool
