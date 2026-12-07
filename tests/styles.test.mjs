import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { modules } from '../scripts/build.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('dist/index.css');
test('all individual CSS modules are exposed and aggregate without duplication', () => {
  const pkg = JSON.parse(read('package.json'));
  for (const name of modules) {
    assert.equal(pkg.exports['./' + name + '.css'], './dist/' + name + '.css');
    assert.equal(read('dist/' + name + '.css'), read('src/' + name + '.css'));
  }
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
});
