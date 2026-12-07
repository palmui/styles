import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
export const modules = Object.freeze(["base","tones","link","button","button-effects","field","selection","surface","avatar","breadcrumb","progress","profile-card"]);
export function build() {
  mkdirSync(new URL('dist/', root), { recursive: true });
  const result = modules.map(name => {
    const css = readFileSync(new URL('src/' + name + '.css', root), 'utf8');
    writeFileSync(new URL('dist/' + name + '.css', root), css);
    return css;
  });
  writeFileSync(new URL('dist/index.css', root), result.join('\n'));
}
build();
