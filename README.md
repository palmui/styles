# Palm UI Styles

Framework-independent, token-driven CSS foundation. No JavaScript, framework runtime, remote fonts or global reset.

```ts
import '@palmui/tokens/palm.css';
import '@palmui/styles/index.css';
```

```html
<section class="palm-ui" data-palm-theme="midnight">
  <button type="button" class="palm-ui-button palm-ui-button--primary">Save</button>
</section>
```

Import the tokens first, then the aggregate or individual modules. For modular imports, include tones before tonal buttons/cards/badges. Scope typography explicitly with `.palm-ui`. Theme, radius and density belong to the token package.

Modules: `base.css`, `tones.css`, `link.css`, `button.css`, `button-effects.css`, `field.css`, `selection.css`, `surface.css`, `avatar.css`, `breadcrumb.css`, `progress.css`. Interactive components own their specific CSS and behavior; do not copy it here. The native select styles are not a custom combobox implementation. The selection module includes native radio, switch and both outline/bounce checkbox styles. Button effects are available in the aggregate or as an optional module loaded after `button.css`. Use the native `disabled` attribute for disabled HTML buttons; when deliberately using a focusable `aria-disabled` button, its application must prevent activation (CSS does not implement disabled behavior). Dynamic progress and spinner values are supplied by their renderer.

Before npm publication, use pinned Git revisions or packaged tarballs. Run `npm run build`, then `PALM_TOKENS_CSS=/path/to/tokens/dist/palm.css npm test` (or install the token peer dependency). No release or open-source license has been assigned.

Visual parity and full accessibility require browser tests in consuming libraries and the gallery.

The optional `@palmui/styles/profile-card.css` module contains the presentation of a profile card, composed from the shared card and button primitives. It is included in `index.css` and does not provide application state or behavior.

Button hover effects use the shared CSS contract. Disabled and aria-disabled controls immediately stop decorative entry/exit transitions, including pseudo-elements, even if availability changes while hovered or keyboard-focused. Loading retains its separate indicator; reduced-motion disables its rotation. The original resting geometry and enabled motion are unchanged.

The independent Chromium suite (`npm run test:browser`) exercises every public Button and IconButton hover preset, actual mouse/keyboard/touch input, interrupted transitions, directional clipping, edge hit areas, reduced motion and forced colors. It uses the generated tokens for all eight themes. Set `PALM_TOKENS_CSS` to a built token stylesheet and install Playwright Chromium before running locally. Playwright is a development dependency only.

### Effect compatibility

All published effects remain available for the supported variants; the three underline presets intentionally apply only to text buttons and are excluded from IconButton. Filled variants (`primary`, `secondary`, `danger`, semantic tones) keep their own foreground and background colors throughout inset-to-outline; the animated inset layer recedes over the variant's hover surface. Transparent variants (`outline`, `ghost`, `text`) keep their resting transparency and existing border; inset-to-outline transitions into a contour using their foreground. The `scale-fill` preset scales the fill layer from the center; the `radial-fill` preset reveals a circular surface from its center; `shadow-press` moves the button toward its hard shadow as the shadow contracts. The spinner's `sweeping-arc` variant animates the arc length and rotation without a track. `soft-shadow-lift` and `hard-shadow-lift` lift the button with soft and hard shadows respectively; `shadow-pulse` expands and fades a shadow without moving the button. Colored shadow/ring effects use tone-aware edge colors. A text button without an effect has simple hover underlining. For design consistency, prefer fills and scale-fill on filled buttons, border-draw/inset-to-outline on outline, scale-fill or a gentle fill on ghost, and underline on text. Dramatic hard-shadow-lift/shadow-press/shadow-pulse effects remain opt-in rather than defaults. The Chromium variant matrix checks all 406 supported appearance/effect combinations in each of eight themes, using real pointer hover and checking semantic colors, border preservation, text contrast and geometry. This is a targeted contrast check, not a complete WCAG conformance audit.
