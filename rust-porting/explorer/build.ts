// Builds every page GitHub Pages serves: the explorer (../index.html) and one page per article graphic
// (../<slug>/index.html, from ../pages/<slug>.js and ../pages/shell.html), with the model and its inputs inlined.
//   node explorer/build.ts
//
// The model's TypeScript modules are bundled without a toolchain: Node strips the types, each module
// becomes a function scope in __m, and imports become reads from __m. The page sees three names:
// PathModel, pace and params. Rules this relies on (model/*.ts keep to them): imports are one per
// line, `import type` lines carry types only, and exports are `export function|const` or `export {..} from`.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import module from 'node:module';
import { params } from '../model/inputs.ts';

process.removeAllListeners('warning');   // stripTypeScriptTypes is marked experimental in Node 22
const here = new URL('./', import.meta.url), root = new URL('../', here), modelDir = new URL('model/', root);
const read = (u: URL) => readFileSync(u, 'utf8');

function bundle(entry: string): string {
  const order: string[] = [], seen = new Set<string>();
  const sources = new Map<string, string>();
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const ts = read(new URL(`${name}.ts`, modelDir));
    for (const m of ts.matchAll(/^(?:import|export) (?!type ).*from '\.\/(\w+)\.ts';$/gm)) visit(m[1]);
    sources.set(name, ts);
    order.push(name);
  };
  visit(entry);
  const parts = order.map(name => {
    let js = module.stripTypeScriptTypes(sources.get(name)!);
    const names: string[] = [];
    js = js.replace(/^import \{([^}]*)\} from '\.\/(\w+)\.ts';$/gm, (_, list, from) => `const {${list.replace(/\s+as\s+/g, ': ')}} = __m[${JSON.stringify(from)}];`)
      .replace(/^export \{([^}]*)\} from '\.\/(\w+)\.ts';$/gm, (_, list, from) => {
        names.push(...list.split(',').map((s: string) => s.trim()));
        return `const {${list}} = __m[${JSON.stringify(from)}];`;
      })
      .replace(/^export (function|const|let) (\w+)/gm, (_, kw, n) => { names.push(n); return `${kw} ${n}`; });
    if (/^\s*(import|export)\b/m.test(js)) throw new Error(`${name}.ts: an import or export the bundler does not handle`);
    return `__m[${JSON.stringify(name)}] = (() => {\n${js}\nreturn {${names.join(', ')}};\n})();`;
  });
  return `const {PathModel, pace, params} = (() => {\nconst __m = {};\n${parts.join('\n')}\nreturn __m[${JSON.stringify(entry)}];\n})();`;
}

const model = bundle('facade');
const inputs = JSON.stringify(params());
const fill = (html: string) => html.replace('/*MODEL*/', () => model).replace('/*PARAMS*/null', () => inputs);

const index = fill(read(new URL('template.html', here)));
writeFileSync(new URL('index.html', root), index);
console.log('index.html', index.length, 'bytes');

const pages = new URL('pages/', root), shell = read(new URL('shell.html', pages));
for (const file of readdirSync(pages).filter(f => f.endsWith('.js')).sort()) {
  const js = read(new URL(file, pages)), slug = file.slice(0, -3);
  const meta = JSON.parse(/^\/\/ meta: (\{.*\})$/m.exec(js)![1]);
  const out = fill(shell.replace('/*PAGE*/', () => js)).replaceAll('{{title}}', meta.title).replaceAll('{{desc}}', meta.desc).replaceAll('{{slug}}', slug);
  mkdirSync(new URL(`${slug}/`, root), { recursive: true });
  writeFileSync(new URL(`${slug}/index.html`, root), out);
  console.log(`${slug}/index.html`, out.length, 'bytes');
}
