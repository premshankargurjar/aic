// Tests for the review step of aic-manager v0.6.7: the public summary comes along, and can never harm the review itself.
//   node tests/workers/prepare.mjs && node tests/workers/manager-review.test.mjs
import { reviewWork } from './.build/manager.mjs';
let pass = 0, fail = 0, answer = '', prompt = '', calls = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const env = { AI: { run: async (_m, o) => { calls++; prompt = JSON.stringify(o.messages); return { response: answer }; } } };
const cfg = { lang: 'hi', maxWords: 350, cfModel: 'm' }, B = { name: 'Agent B', key: 'B', brain: 'cfai', ai: 'cfai' };
const job = { title: 'T', task: 'X', rules: { lang: 'hi', maxWords: 350 }, result: 'R' };
const run = async (a) => { answer = a; calls = 0; return reviewWork(cfg, env, B, job); };
let v = await run('{"pass": true, "score": 8, "reason": "ठीक", "public_hi": "एक  छोटा\\nसार।", "public_en": "A short note."}');
ok(v.pass && v.score === 8 && v.reason === 'ठीक' && v.pub.hi === 'एक छोटा सार।' && v.pub.en === 'A short note.' && calls === 1, 'summary, with one AI call: ' + JSON.stringify(v));
ok(prompt.includes('public_en') && prompt.includes('must not influence your decision'), 'the prompt');
v = await run('{"pass": true, "score": 8, "reason": "ठीक"}'); ok(v.pass && v.pub.hi === '' && v.pub.en === '', 'no summary: the review counts');
v = await run('{"pass": false, "score": 3, "reason": "अधूरा", "public_hi": "टूटा हुआ सार'); ok(!v.pass && v.score === 3 && v.reason === 'अधूरा' && v.pub.hi === '', 'cut off inside the summary: the review counts');
v = await run('{"pass": true, "score": 7, "reason": "ok", "public_hi": "उसने "यह" कहा", "public_en": "x"}'); ok(v.pass && v.score === 7, 'a stray quote in the summary');
v = await run('{"pass": true, "score": 4, "reason": "ok", "public_hi": 7}'); ok(!v.pass && v.pub.hi === '', 'low score still fails; a number is no summary');
let threw = false; try { await run('{"pass": true, "sco'); } catch { threw = true; } ok(threw, 'a broken review is still an error, never a pass');
console.log('pass', pass, 'fail', fail); if (fail) process.exit(1);
