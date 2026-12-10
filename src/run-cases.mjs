// Runs verify.mjs over every recorded coach explanation and prints what it flags.
// Usage: node src/run-cases.mjs   (writes report/verify-results.json)
import fs from 'node:fs';
import { Engine } from './engine.mjs';
import { verify } from './verify.mjs';

const cases = JSON.parse(fs.readFileSync('cases/coach-cases.json', 'utf8'));
const eng = new Engine();
await eng.init();
const results = [];
for (const c of cases) {
  c.moves = fs.readFileSync(`games/${c.game}-moves.txt`, 'utf8').trim().split(/\s+/).slice(0, c.ply);
  const r = await verify(eng, c);
  results.push(r);
  console.log(`\n${r.id}  (best ${r.facts.best.move} ${r.facts.best.score}${r.facts.best.escalated ? `, re-checked deep in ${r.facts.best.deepMs} ms` : ''})`);
  if (!r.claims.length) console.log('   no material or mate claims to check');
  for (const k of r.claims) console.log(`   ${k.ok === null ? 'HUMAN' : k.ok ? 'OK   ' : 'FLAG '}  "${k.said}"  ->  ${k.evidence}`);
}
eng.quit();
const all = results.flatMap((r) => r.claims);
console.log(`\n${all.length} claims checked: ${all.filter((k) => k.ok === true).length} OK, ${all.filter((k) => k.ok === false).length} flagged, ${all.filter((k) => k.ok === null).length} need a human`);
fs.writeFileSync('report/verify-results.json', JSON.stringify(results, null, 1));
