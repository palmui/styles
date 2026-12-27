# Palm UI Styles

Token-driven CSS for native HTML and framework components. No JavaScript, framework runtime, remote fonts or global reset.

## Use

This README targets the 0.1.0 source package and its compatible [token package](https://github.com/palmui/tokens). Registry availability is not assumed. With Node.js 20.19+, pack both from trusted, pinned checkouts (`npm pack`) and install the matching archives:

```sh
npm install /path/to/palmui-tokens-0.1.0.tgz /path/to/palmui-styles-0.1.0.tgz
```

```ts
import '@palmui/tokens/palm.css';
import '@palmui/styles/index.css';
```

```html
<section class="palm-ui" data-palm-theme="midnight">
  <button type="button" class="palm-ui-button palm-ui-button--primary">Save</button>
</section>
```

Scope typography with `.palm-ui`. Import tokens before the aggregate stylesheet, or choose individual modules under `@palmui/styles/`:

| CSS module | Styles |
| --- | --- |
| `base.css`, `tones.css` | Typography, accessibility utilities and semantic tones |
| `button.css`, `button-effects.css`, `link.css` | Buttons, icon buttons, hover effects and links |
| `field.css`, `selection.css` | Inputs, native select, textarea, labels, counters, checkbox, radio and switch |
| `surface.css` | Cards, badges, alerts, dividers, keyboard keys and skeletons |
| `avatar.css`, `profile-card.css` | Avatars, groups and profile card presentation |
| `breadcrumb.css`, `progress.css` | Breadcrumbs, progress and spinner presentation |

For modular imports, load tones before tonal buttons, cards or badges, and button effects after button styles. Interactive packages provide their own component-specific CSS and behavior.

## Buttons and effects

Use `palm-ui-button` with `--primary`, `--secondary`, `--outline`, `--ghost`, `--text`, `--danger` or `--tone` modifiers (for example `palm-ui-button--outline`). Size modifiers include `--sm` and `--lg`; `--block` expands a button.

Opt into hover motion with `data-effect`: none, `fill-up`, `fill-down`, `fill-left`, `fill-right`, `fill-center-x`, `fill-center-y`, `scale-fill`, `radial-fill`, `inset-to-outline`, `soft-shadow-lift`, `hard-shadow-lift`, `shadow-press`, `shadow-slide`, `glow`, `border-wipe-right`, `ring-pulse`, `shadow-pulse`, `underline-from-left`, `underline-from-right`, and `underline-from-center`. Underline effects are for text buttons without a tone; underline and radial-fill effects are excluded from IconButton's supported API. Filled variants retain their semantic foreground and background; transparent variants retain their border and transparency at rest. Disabled and aria-disabled controls stop decorative hover transitions. Use native `disabled` where possible; an application using `aria-disabled` must prevent activation itself.

Breadcrumb disclosure menus stay within the breadcrumb trail’s inline boundaries. Where scoped CSS anchors are supported, they align with the summary when space permits; otherwise they open below the summary at the trail’s inline start. Consumers retain native details activation and own Escape/focus-return behavior.

Native selection styles do not implement a custom combobox. Dynamic progress values and loading state are supplied by the renderer. Theme, density and radius are controlled by the token package.

[Interactive examples](https://palmui.github.io/) · [Button guide](https://github.com/palmui/palmui.github.io/blob/main/docs/components/button.md)

License: UNLICENSED. See [third-party notices](THIRD_PARTY_NOTICES.md) for included licensed material.
