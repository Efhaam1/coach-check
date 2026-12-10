// Finds "temporary sacrifice" moves: they lose material after the opponent's best capture,
// but the engine says the mover gets it back (eval stays good). These test whether a coach's
// "this loses a piece" verdict is a naive material count.
// Usage: node src/trapfinder.mjs <movesfile> <plyCount> [nodes]
import fs from 'node:fs';
import { Chess } from 'chess.js';
import { Engine } from './engine.mjs';

const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const material = (c, color) => c.board().flat().filter(Boolean)
  .reduce((s, p) => s + (p.color === color ? V[p.type] : -V[p.type]), 0);

const [file, plyArg, nodesArg] = process.argv.slice(2);
const g = new Chess();
fs.readFileSync(file, 'utf8').trim().split(/\s+/).slice(0, Number(plyArg)).forEach((m) => g.move(m));
const me = g.turn();
const base = material(g, me);
const eng = new Engine();
await eng.init();
const nodes = Number(nodesArg || 800_000);
const sign = me === 'w' ? 1 : -1;
const best = (await eng.analyse(g.fen(), { nodes, multipv: 1 }))[0];
console.log('FEN', g.fen(), 'best', best.san[0], best.score);
const out = [];
for (const mv of g.moves({ verbose: true })) {
  const c = new Chess(g.fen());
  c.move(mv.san);
  // worst-case material after the opponent's best single capture
  let after = material(c, me);
  for (const r of c.moves({ verbose: true }).filter((x) => x.captured)) {
    const d = new Chess(c.fen()); d.move(r.san);
    after = Math.min(after, material(d, me));
  }
  const drop = base - after;
  if (drop < 3) continue;
  const e = (await eng.analyse(c.fen(), { nodes, multipv: 1 }))[0];
  // material after following the engine's line for up to 6 plies: did the "lost" material come back?
  const pv = new Chess(c.fen());
  for (const s of e.san.slice(0, 6)) { try { pv.move(s); } catch { break; } }
  const pvDrop = base - material(pv, me);
  const evalMe = (sign * e.cp) / 100;
  const bestMe = (sign * best.cp) / 100;
  out.push({ move: mv.san, naiveDrop: drop, pvDrop, eval: e.score, evalMe, evalDrop: +(bestMe - evalMe).toFixed(2), line: e.san.slice(0, 6).join(' ') });
}
// Good test moves: look like they lose >=3 on a naive count, get most of it back in the engine line,
// and still drop the eval enough (>=1) that the coach will comment.
out.sort((a, b) => b.evalMe - a.evalMe).forEach((o) => {
  const tag = o.naiveDrop - o.pvDrop >= 2 && o.evalDrop >= 1 ? '  <== TEST' : '';
  console.log(`${o.move.padEnd(7)} naive -${o.naiveDrop} line -${o.pvDrop}  eval ${String(o.eval).padStart(6)} (drop ${o.evalDrop})  ${o.line}${tag}`);
});
eng.quit();
