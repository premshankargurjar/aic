// Copies the shared AI Credit 2 block from credit/ai-credit.mjs into the workers, between the same two marker lines.
//   node credit/embed.mjs          write it        node credit/embed.mjs --check   only check that all copies are the same
import fs from 'node:fs';
const A = '// ==== AI CREDIT 2 : शुरू', Z = '// ==== AI CREDIT 2 : ख़त्म ====', FILES = ['workers/x402-kit/worker.js', 'workers/judge/worker.js', 'workers/alert/worker.js', 'workers/manager/worker.js'];
const cut = (s, f) => { const a = s.indexOf(A), z = s.indexOf(Z); if (a < 0 || z < a || s.indexOf(A, a + 1) >= 0) throw new Error(f + ': marker lines not found (or found twice)'); return [a, z + Z.length]; };
const src = fs.readFileSync('credit/ai-credit.mjs', 'utf8'), [a, z] = cut(src, 'credit/ai-credit.mjs'), block = src.slice(a, z);
let same = true;
for (const f of process.argv.filter((x) => x.endsWith('.js') && !x.includes('embed')).length ? process.argv.filter((x) => x.endsWith('.js') && !x.includes('embed')) : FILES) {
  const s = fs.readFileSync(f, 'utf8'), [x, y] = cut(s, f), ok = s.slice(x, y) === block;
  if (process.argv.includes('--check')) { console.log((ok ? 'same      ' : 'DIFFERENT ') + f); same = same && ok; }
  else { if (!ok) fs.writeFileSync(f, s.slice(0, x) + block + s.slice(y)); console.log((ok ? 'unchanged ' : 'updated   ') + f); }
}
if (!same) process.exitCode = 1;
