// node tools/export.mjs 60              -> export/i-robot.mp4 (loading + act) and export/i-robot-loop.mp4 (act only)
// node tools/export.mjs preview         -> preview.png for shared links
// node tools/export.mjs stills 0,1.4 <dir>   -> PNG frames for checking
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const [mode = '60', times, dir] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '..'), prof = mkdtempSync(path.join(tmpdir(), 'irobot-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', '--remote-debugging-port=0', '--no-first-run', `--user-data-dir=${prof}`, 'about:blank']);
const ws = await new Promise((ok, no) => { let s = ''; chrome.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(new WebSocket(m[0])); }); chrome.on('exit', () => no(new Error(s))); });
await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)(m); wait.delete(m.id); } };
const send = (method, params = {}, sessionId) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
async function page() {
  const { result: { targetId } } = await send('Target.createTarget', { url: `file://${root}/index.html?export` });
  const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
  const ev = async x => { const m = await send('Runtime.evaluate', { expression: x }, sessionId); if (m.result.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails)); return m.result.result.value; };
  for (let i = 0; i < 50 && !await ev("typeof window.frame === 'function' && document.fonts.size > 0 && [...document.fonts].every(f => f.status === 'loaded')"); i++) await new Promise(r => setTimeout(r, 100));
  return { ev, png: async (t, size = '1920,1080') => Buffer.from((await ev(`frame(${t},${size})`)).split(',')[1], 'base64') };
}
const run = async (args, feed) => {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise(r => ff.on('close', r));
  if (feed) await feed(ff.stdin); ff.stdin.end();
  const code = await done; if (code) throw new Error('ffmpeg ' + code);
};
try {
  if (mode === 'stills') { const p = await page(); for (const t of times.split(',')) writeFileSync(path.join(dir, `${t}.png`), await p.png(+t)); }
  else if (mode === 'preview') writeFileSync(path.join(root, 'preview.png'), await (await page()).png(4.5, '1200,630,1.6'));
  else {
    // four pieces rendered side by side, then joined without re-encoding
    const fps = +mode, first = await page(), a = Math.round(await first.ev('INTRO.length') * fps), n = Math.round(await first.ev('ACT.length') * fps);
    const cuts = [0, a, a + Math.round(n / 3), a + Math.round(2 * n / 3), a + n], file = i => path.join(prof, `part${i}.mp4`);
    await Promise.all([0, 1, 2, 3].map(async i => {
      const p = i ? await page() : first;
      await run(['-f', 'image2pipe', '-framerate', fps, '-i', '-', '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', file(i)], async pipe => {
        for (let f = cuts[i]; f < cuts[i + 1]; f++) if (!pipe.write(await p.png(f / fps))) await new Promise(r => pipe.once('drain', r));
      });
    }));
    for (const [name, parts] of [['i-robot', [0, 1, 2, 3]], ['i-robot-loop', [1, 2, 3]]]) {
      const list = path.join(prof, name + '.txt'); writeFileSync(list, parts.map(i => `file '${file(i)}'`).join('\n'));
      await run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', path.join(root, `export/${name}.mp4`)]);
    }
  }
} finally { const gone = new Promise(r => chrome.once('exit', r)); chrome.removeAllListeners('exit'); chrome.on('exit', () => {}); ws.close(); chrome.kill(); await new Promise(r => setTimeout(r, 800)); rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); }
process.exit(0);
