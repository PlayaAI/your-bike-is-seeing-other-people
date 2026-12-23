import { chromium } from 'playwright';
const jobs = JSON.parse(process.argv[2]);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => { if (m.type() !== 'debug' && !/GPU stall|vite/.test(m.text())) console.log('[c]', m.text().slice(0, 900)); }); p.on('pageerror', (e) => console.log('[e]', e.message, e.stack?.slice(0, 400)));
await p.goto('http://localhost:5199/lab.html'); await p.waitForFunction('window.ready', null, { timeout: 120000 });
for (const j of jobs) { const t = Date.now(); const url = await p.evaluate(async (j) => { if (j.pre) eval(j.pre); await (window as any).lab.go(j); return (document.getElementById('c') as HTMLCanvasElement).toDataURL('image/jpeg', .9); }, j); (await import('node:fs')).writeFileSync(`/tmp/shots/${j.name}.jpg`, Buffer.from(url.split(',')[1], 'base64')); console.log(j.name, Date.now() - t, 'ms'); }
if (process.env.TRIS) console.log(JSON.stringify(await p.evaluate('window.tris()')));
await b.close();
