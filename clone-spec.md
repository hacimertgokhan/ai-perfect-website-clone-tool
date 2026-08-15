# Cloudflare.com Home — Clone Spec

Measured from `https://www.cloudflare.com/` at viewport `1440x1000` using Playwright. Capture stored in `.clone-audit/playwright/`.

## Route Map

- `/` — primary marketing home (cloned)
- `/products`, `/solutions`, `/plans`, `/resource-hub` — same-origin nav targets, not cloned

## Page Sections (visual order)

1. **Header / Nav** — sticky white nav: Cloudflare logo + cloud mark, Products ▾, Solutions ▾, Resources ▾, Pricing; right cluster: "Under attack?" (with shield icon), Login (ghost button), Contact sales (ghost button), search icon button
2. **Hero (orange panel)** — pill banner "Connect 2026 · The Agentic Conference of the Year · Oct 19–21 · Register", H1 "Everything we learned from powering 20% of the Internet—yours by default", subtitle "One platform for your apps, agents, and workforce. Build, secure, and scale without managing infrastructure.", primary CTA "Start building for free", faint dotted radial glow at bottom center
3. **Region: Earth** — H2 + tagline, 3D globe still (`/static/globe.png` with 3D canvas fallback), three feature columns: Run everywhere / Run anywhere / Run at massive scale
4. **Cloudflare powers 45% of the Fortune 500** — pill tabs (Shopify, Character.AI, Intercom, DoorDash, Discord, Zendesk, Lovable, npm…), testimonial card with quote + author avatar, "And thousands more…" + scrolling logo cloud (Delivery Hero, SoFi, Workday, Colgate-Palmolive, Indeed, Labcorp, NCR…)
5. **Why choose Cloudflare** — two-column comparison: left white "Fighting infra with "cloud"" (chaotic incident cluster + origin DDoS + open incidents), right orange "Shipping with Cloudflare" with check chip "Pushed 64 new updates today"
6. **Pay only when your code runs** — (Not to keep servers warm.) Pill tabs: Network & CDN (active) / SASE / Zero Trust / Compute & Storage. "Pay for clean traffic" copy + visitor traffic visual (CDN/DDoS/SSL/WAF/Bot icons). 4 pricing cards: Free $0, Pro $20, Business $200, Contract Custom
7. **Tailored to your team** — Card grid: GitHub-style deploy log mock on left, "One network for users, apps, and data" orange callout on right. Below: 3-column feature grid (Fits into your existing workflows / Fast path to AI adoption / Secure by default) + AI agent launcher mock + chat prompt input mock
8. **Build without boundaries** — Orange CTA panel with floating card/asset icons, "Join thousands of developers who've eliminated infrastructure complexity and deployed globally with Cloudflare. Start building for free — no credit card required." Two buttons: white "Start building for free" + outline orange "View docs"
9. **Compliance strip** — orange band: "Deploy to 330+ cities instantly · Defend against the Internet's biggest DDoS attacks · Predictable pricing without surprises · Identity-aware Zero Trust access"
10. **Footer** — CLOUDflare wordmark, 4-column links (Getting started / Public internet / Resources / Solutions) + 4-column (Careers / Project Galileo / Apps innovation report / SASE and SASE platform) + (Partners / Athenian Project / Cloudflare Radar / Cloudflare AI Cloud) + (Find a partner / Project Fairshot / Case studies / AI Security) + (Pricing / Status / Frontline Development Platform / Multi-Tenant Platform Development) + (Status / Events / Blog / Web Security Platform) + (Domain name search / / / ) + (Company / Compliance / Developers / ) + (About / Compliance resources / Documentation / ) + (Careers / Trust hub / Learning center / ) + (Investors / Data Protection / Community / ) + (Press / Responsible AI / ) + (Legal / Transparency report / ) + (Global network / Report abuse / ) + bottom: © 2026 Cloudflare Inc. · Privacy policy · Report security issues · Terms of use · Trademark · Do not sell my choices

## Typography

- Primary: **FT Kunst Grotesk** (proprietary, Cloudflare). Substitute: **Inter** (closest free alternative — same grotesque style, similar x-height)
- Mono: **Apercu Mono Pro** (proprietary). Substitute: **JetBrains Mono**
- Body weight: 400 / 500
- Headings weight: 500
- Type scale (measured):
  - H1 hero / footer H1: 56px / line 55.44px / letter-spacing -1.4px
  - H2 large: 48px / line 48px / letter-spacing -1.2px
  - H3 medium: 32px / line 32px / letter-spacing -0.8px (testimonial)
  - H4 small: 18px / line 21.6px / letter-spacing -0.45px (feature titles)
  - Body: 16px / line 24px
  - Small: 14px / line 20px
- Casing: sentence case; buttons sentence case

## Color Tokens

- `--cf-orange`: `#FF5E1F` (primary brand, CTAs, hero gradient base)
- `--cf-orange-bright`: `#FF7A3D` (button hover)
- `--cf-orange-deep`: `#E54A0F` (active states)
- `--cf-orange-glow`: rgba(255, 94, 31, 0.35) (radial hero glow)
- `--cf-text`: `#262626` (primary text)
- `--cf-text-muted`: `#707070` (secondary text)
- `--cf-text-on-orange`: `#FFFFFF`
- `--cf-bg`: `#FFFFFF`
- `--cf-bg-soft`: `#FAFAF7` (testimonial card)
- `--cf-border`: `rgba(38,38,38,0.08)` (cards)
- `--cf-border-strong`: `#E5E5E5`
- `--cf-orange-pill-bg`: `rgba(255,255,255,0.15)` (pill on orange)

## Spacing

- Page horizontal padding: 24px outer
- Container max-width: 1320px
- Section vertical padding: 80–120px
- Card border-radius: 24px (large), 12px (small)
- Button border-radius: 999px (pill)

## Breakpoints (planned)

- 1440 (target) → 1024 → 768 → 390 (mobile)

## Motion (observed)

- Hero orange radial glow — subtle radial gradient with low opacity
- "Fighting infra" — visual layered chaos (animated incident pills in screenshot only — static in clone)
- Pricing card hover — slight shadow lift (not implemented in screenshot, common pattern)
- Tab pills — background color transition

## API

- No public data endpoints required. Static marketing page.

## Asset Inventory

| Asset | Source | Local destination | Status |
|---|---|---|---|
| Cloudflare logo SVG | `cdn-cgi/image` or inline | inline SVG | replace with original Cloudflare mark (public brand) |
| Hero radial bg | CSS gradient | none | inline CSS |
| Globe still | `/static/globe.png` | `public/assets/globe.png` | download |
| Hero poster | `/static/hero-poster.avif` | optional — skip (decorative) | not used |
| Customer logo placeholders | `/companies/{id}.png` | replace with text logos (third-party trademarks) | replace |
| Duncan Davidson photo | `/people/duncan-davidson.png` | replace with placeholder avatar | replace |
| FT Kunst Grotesk font | `/fonts/Kunst%20Grotesk*.woff2` | proprietary — substitute with Inter | substitute |
| Apercu Mono Pro | proprietary — substitute with JetBrains Mono | substitute |

## Decisions & Deviations

- Use Inter (Google Fonts) as FT Kunst Grotesk substitute — same grotesque family
- Use JetBrains Mono as Apercu Mono substitute
- Replace third-party customer logos (Shopify, SoFi, Workday etc.) with text-only wordmarks (no third-party trademark reuse)
- Replace testimonial avatar with generic avatar placeholder
- Replace globe 3D canvas with the still PNG
- Skip Twitter/tracker pixel requests
- Hero CTA links to `#` (no real signup)
- "Connect 2026" banner kept as-is (current marketing content)
