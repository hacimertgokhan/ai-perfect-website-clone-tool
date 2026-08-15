# Motion Capture Schema

Record one row per independently moving element or coordinated group.

| Field | Meaning | Example |
| --- | --- | --- |
| `route` | Route where motion appears | `/pricing` |
| `selector` | Stable semantic locator | `section[data-hero] h1` |
| `name` | Human-readable motion name | `hero-title-enter` |
| `trigger` | Load, intersection, scroll, hover, focus, click, route, timer, media | `intersection` |
| `triggerRange` | Threshold or scroll start/end | `top 82% -> top 45%` |
| `initial` | Initial observable properties | `opacity:0; translateY:32px` |
| `keyframes` | Ordered keyframes | `0%, 65%, 100%` |
| `final` | Final observable properties | `opacity:1; translateY:0` |
| `durationMs` | Active duration | `700` |
| `delayMs` | Delay before start | `120` |
| `easing` | CSS easing or sampled curve | `cubic-bezier(.22,1,.36,1)` |
| `iterations` | Count or infinite | `1` |
| `direction` | Normal, reverse, alternate | `normal` |
| `fill` | Fill behavior | `both` |
| `staggerMs` | Delay between children | `70` |
| `transformOrigin` | Origin used by transforms | `50% 100%` |
| `implementationClue` | CSS, WAAPI, rAF, GSAP, Lottie, canvas, video | `WAAPI` |
| `reducedMotion` | Behavior with reduced motion | `show final state immediately` |
| `evidence` | Screenshot/video/trace reference | `video/home-desktop.webm @ 00:04.2` |

## Scroll Motion Sampling

For scroll-linked motion, capture at least 0%, 10%, 25%, 50%, 75%, 90%, and 100% of the local animation range. Record:

- Element bounds and computed transform matrix.
- Opacity, clip path, filter, border radius, and relevant CSS custom properties.
- Sticky/pinned container top and bottom boundaries.
- Scroll direction sensitivity and whether the animation reverses.
- Scrub smoothing or lag between input and rendered position.
- Forward and reverse samples to reveal direction-dependent state and non-reversible entrances.
- Nested horizontal/vertical scrollers, not only the document window.
- Pseudo-element output and CSS custom-property changes.

## Pointer And Interaction Sampling

- Move the pointer through a viewport grid at multiple document scroll positions and record per-step deltas.
- Capture cursor followers, magnetic buttons, card tilt, spotlight masks, parallax, CSS variables, canvas/WebGL frames, and rAF-driven output.
- Discover hover targets from semantic controls, CSS `:hover` selectors, pointer/mouse listeners, `cursor: pointer`, and nonzero transitions.
- Record hover and keyboard focus separately; they are not assumed to be equivalent.
- Sample multiple frames during each hover, focus, and click transition; do not compare only resting before/after states.
- Capture before/after state for tabs, accordions, menus, dialogs, drawers, and safe buttons. Correlate resulting network calls with their trigger.
- Do not automatically invoke transactional, destructive, form-submit, authentication, upload, or external navigation actions.

Do not treat all entrance animations as scroll-linked. Confirm whether progress tracks scroll continuously or starts a time-based animation after intersection.
