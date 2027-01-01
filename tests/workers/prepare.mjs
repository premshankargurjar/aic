// Makes test copies of the workers in tests/workers/.build/ with the helper
// functions exported, so the test files can import them. Run from the repo root:
//   node tests/workers/prepare.mjs
import fs from 'node:fs';
import path from 'node:path';
const out = path.join('tests', 'workers', '.build');
fs.mkdirSync(out, { recursive: true });
const jobs = [
  ['workers/agents/worker.js', 'agents.mjs', 'addressOf, parseKey, SEL'],
  ['workers/x402-kit/worker.js', 'x402.mjs', 'config, marketRead, marketBody, observedAt, SEL, CREDIT_SEL, BOOK_KEY, SEL15, TOPIC_PAID, keccak256, bytesToHex, hexToBytes, signHash, parseKey, addressOf, sellData, actNonce, signReceive, encSigned'],
  ['workers/manager/worker.js', 'manager.mjs', 'addressOf, parseKey, textHash, checksum, SEL, reviewWork, xTask, xCheck, X_TOPICS, X_ANGLES'],
  ['workers/alert/worker.js', 'alert.mjs', 'SEL, CREDIT_SEL, BOOK_KEY'],
  ['workers/judge/worker.js', 'judge.mjs', 'SEL, CREDIT_SEL, BOOK_KEY, CHECKLISTS, MODELS, ORDER_SIGNS, textHash, taskText, taskTextV5, rulesOf, checkRules, rankJudges, parseBallot, matchQuote, prepare, textOf, errorKind, tally, makerOf, controlsFor, makeSheet, NOT_THERE, SALE, compareMarket'],
  ['workers/proxy/worker.js', 'proxy.mjs', ''],
  ['join-kit/aic-join.js', 'aic-join.mjs', ''],
];
for (const [src, dst, names] of jobs) {
  let s = fs.readFileSync(src, 'utf8');
  if (names) s += `\nexport { ${names} };\n`;
  fs.writeFileSync(path.join(out, dst), s);
  console.log('made', path.join(out, dst));
}
