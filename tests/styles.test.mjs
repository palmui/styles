import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
// This is the documented consumer entry-point contract. Do not import the
// build script: it writes dist and can hide broken or missing build output.
const modules = ['base','tones','link','button','button-effects','field','selection','surface','avatar','breadcrumb','progress','profile-card'];
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('dist/index.css');
test('all individual CSS modules are exposed and aggregate without duplication', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.name, '@palmui/styles');
  assert.equal(pkg.style, './dist/index.css');
  assert.equal(pkg.exports['.'], './dist/index.css');
  const cssExports = Object.keys(pkg.exports).filter(key => key.endsWith('.css')).sort();
  assert.deepEqual(cssExports, ['index', ...modules].map(name => './' + name + '.css').sort());
  for (const name of modules) {
    const artifact = read('dist/' + name + '.css');
    assert.equal(pkg.exports['./' + name + '.css'], './dist/' + name + '.css');
    assert.equal(import.meta.resolve(pkg.name + '/' + name + '.css'), new URL('../dist/' + name + '.css', import.meta.url).href);
    assert.ok(artifact.trim().length > 0, name + ' has CSS');
    assert.equal(artifact, read('src/' + name + '.css'));
  }
  assert.equal(import.meta.resolve(pkg.name), new URL('../dist/index.css', import.meta.url).href);
  assert.equal(import.meta.resolve(pkg.name + '/index.css'), new URL('../dist/index.css', import.meta.url).href);
  assert.equal(css, modules.map(name => read('src/' + name + '.css')).join('\n'));
});
test('base is opt-in and does not apply global html/body rules', () => {
  assert.match(read('src/base.css'), /:where\(\.palm-ui\)/);
  assert.doesNotMatch(css, /(^|\n)\s*(?:html|body|:root|\*)\s*[{,]/);
});
test('static primitives are retained without complex component styles', () => {
  for (const name of ['button', 'input', 'textarea', 'select', 'choice', 'switch', 'checkbox', 'radio', 'link', 'card', 'badge', 'alert', 'avatar', 'breadcrumb', 'progress', 'spinner']) {
    assert.ok(css.includes('.palm-ui-' + name), name);
  }
  assert.doesNotMatch(css, /\.palm-ui-(?:dialog|drawer|tab|tag-input|nav-menu|popover|tone-picker|tour)(?:\b|__)/);
  assert.doesNotMatch(css, /@import|https?:\/\/|#[0-9a-f]{3,8}\b/i);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /forced-colors: active/);
});
test('all mandatory shared CSS variables exist in tokens or styles', () => {
  const require = createRequire(import.meta.url);
  const path = process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css');
  const tokens = readFileSync(path, 'utf8');
  const definitions = new Set([...tokens.matchAll(/(--palm-[\w-]+)\s*:/g), ...css.matchAll(/(--palm-[\w-]+)\s*:/g)].map(m => m[1]));
  const external = new Set(['--palm-ui-progress-value', '--palm-ui-progress-buffer', '--palm-ui-spinner-duration', '--palm-ui-spinner-index']);
  const missing = [...css.matchAll(/var\((--palm-[\w-]+)\s*\)/g)].map(m => m[1]).filter(name => !definitions.has(name) && !external.has(name));
  assert.deepEqual([...new Set(missing)], []);
});

test('progress and spinner accessibility overrides belong to the shared CSS contract', () => {
  const css = read('src/progress.css');
  assert.match(css, /\.palm-ui-progress \*, \.palm-ui-spinner \* \{ animation: none !important; transition: none !important; \}/);
  assert.match(css, /\.palm-ui-progress\[data-indeterminate\] \.palm-ui-progress__fill \{\s*inset-inline: 32% auto;\s*inline-size: 35%;\s*transform: none;/);
  assert.match(css, /stroke: Highlight; forced-color-adjust: none/);
  assert.ok(css.includes('data-variant="sweeping-arc"'));
  assert.ok(!css.includes('data-variant="youtube"'));
});

test('button effects are an opt-in module of the shared styles and do not require a framework', () => {
  const effects = read('src/button-effects.css');
  for (const effect of ['scale-fill','inset-to-outline','fill-up','fill-down','fill-left','fill-right','fill-center-x','fill-center-y','soft-shadow-lift','glow','border-wipe-right','shadow-pulse','hard-shadow-lift','shadow-press','shadow-slide','ring-pulse','radial-fill','underline-from-left','underline-from-right','underline-from-center']) {
    assert.ok(effects.includes('data-effect="' + effect + '"'), effect);
  }
  for (const legacy of ['volt', 'phenomenon', 'brutalist', 'bloom', 'shadow-grow', 'hard-shadow', 'pulse', 'fill-x', 'fill-y', 'underline-left', 'underline-right', 'underline-center', 'border-draw']) assert.ok(!effects.includes('data-effect="' + legacy + '"'), legacy);
  assert.match(effects, /prefers-reduced-motion: reduce/);
  assert.match(effects, /forced-colors: active/);
  assert.match(effects, /:not\(:disabled, \[aria-disabled="true"\]\)/);
  assert.doesNotMatch(read('src/button.css'), /\[data-effect/);
  assert.match(read('src/button.css'), /\.palm-ui-button__loader/);
  assert.match(read('licenses/Colorion-MIT-LICENSE.txt'), /MIT License/);
});

test('native selection styles own the complete checkbox variants and visible mixed state', () => {
  const css = read('src/selection.css');
  assert.match(css, /data-variant="bounce"/);
  assert.match(css, /\.palm-ui-checkbox__input:indeterminate \+ \.palm-ui-checkbox__mixed/);
  assert.match(css, /:not\(\[data-variant="bounce"\]\)/);
  assert.match(css, /palm-ui-checkbox-tick-in/);
  assert.match(css, /\.palm-ui-checkbox__tick, \.palm-ui-checkbox\[data-variant="bounce"\] \.palm-ui-checkbox__mixed \{ stroke: HighlightText;/);
  assert.match(read('licenses/aqua.css-MIT-LICENSE.txt'), /MIT License/);
});

test('profile card is a token-driven presentation composition of existing card and button primitives', () => {
  const profile = read('src/profile-card.css');
  assert.match(profile, /\.palm-ui-card\.palm-ui-profile-card/);
  assert.match(profile, /\.palm-ui-profile-card__media img/);
  assert.match(profile, /\.palm-ui-profile-card__actions/);
  assert.match(profile, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(profile, /@import|https?:\/\//i);
});

test('disabled and aria-disabled buttons stop in-flight hover transitions', () => {
  const button = read('src/button.css');
  const effects = read('src/button-effects.css');
  assert.match(button, /\.palm-ui-button:disabled, \.palm-ui-button\[aria-disabled="true"\] \{[^}]*transition: none;/);
  assert.match(button, /@media \(hover: hover\) \{\s*\.palm-ui-icon-button:not\(:disabled, \[aria-disabled="true"\]\):hover/);
  const inactive = effects.slice(effects.indexOf('/* Availability can change'), effects.indexOf('@media (prefers-reduced-motion: reduce)'));
  for (const selector of [
    '.palm-ui-button[data-effect]:is(:disabled, [aria-disabled="true"])',
    '.palm-ui-button[data-effect]:is(:disabled, [aria-disabled="true"])::before',
    '.palm-ui-button[data-effect]:is(:disabled, [aria-disabled="true"])::after',
    '.palm-ui-button[data-effect]:is(:disabled, [aria-disabled="true"]) .palm-ui-button__label::after',
  ]) assert.ok(inactive.includes(selector), selector);
  assert.match(inactive, /transition: none;\s*animation: none;/);
  assert.doesNotMatch(inactive, /__loader|__spinner/);
});
