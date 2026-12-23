/** Packs the built solo game into one self-contained HTML file: no network, works in a sandboxed frame.
 *  npm run onefile   writes dist-onefile/index.html */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib';
const A = 'dist/assets/', files = readdirSync(A), pick = (e: string) => readFileSync(A + files.find((f) => f.startsWith('index-') && f.endsWith(e))!, 'utf8');
const css = pick('.css').replace(/,\s*url\([^)]*\.woff\)\s*format\("?woff"?\)/g, '').replace(/url\(\.?\/?(?:assets\/)?([^)]+\.woff2)\)/g, (_, f: string) => `url(data:font/woff2;base64,${readFileSync(A + f.replace(/^\.\//, '')).toString('base64')})`);
const models = Object.fromEntries(readdirSync('dist/models').filter((f) => f.endsWith('.glb')).map((f) => [f.replace('.glb', ''), gzipSync(readFileSync('dist/models/' + f), { level: 9 }).toString('base64')]));
const html = readFileSync('dist/index.html', 'utf8').replace(/\s*<script type="module"[^>]*><\/script>/, '').replace(/\s*<link rel="stylesheet"[^>]*>/, () => `\n<style>${css}</style>`).replace('</body>', () => `<script>var YBISOP_MODELS=${JSON.stringify(models)};</script>\n<script type="module">${pick('.js').replace(/<\/script/gi, '<\\/script')}</script>\n</body>`);
mkdirSync('dist-onefile', { recursive: true }); writeFileSync('dist-onefile/index.html', html); console.log(`dist-onefile/index.html ${(html.length / 1048576).toFixed(1)} MB${/url\((?!data:)[^)]*woff/.test(html) ? '  WARNING: a font is still external' : ''}`);
