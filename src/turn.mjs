// One-stop helper for hand-testing the coach: given the game so far, list the test opportunities
// for the side to move, plus a sensible "normal" move.
//   TRAP  : looks like it loses >=3 on a naive count, but the engine line regains most of it,
//           and the eval drops >=1 (so the coach should comment) -> tests "loses a X" verdicts.
//   MATE  : a forced mate exists -> play a non-mating move and see if the coach mentions mate.
//   GRAB  : a capture wins >=2 material net -> skip it and see if the coach notices the missed win.
// Usage: node src/turn.mjs "<SAN moves>" [nodes]
import { Chess } from 'chess.js';
import { Engine } from './engine.mjs';
import { material } from './board.mjs';

const [movesStr, nodesArg] = process.argv.slice(2);
const nodes = Number(nodesArg || 800_000);
const g = new Chess();
for (const m of movesStr.trim().split(/\s+/).filter(Boolean)) g.move(m);
const me = g.turn();
const sign = me === 'w' ? 1 : -1;
const base = material(g, me);
const eng = new Engine();
await eng.init();

const top = await eng.analyse(g.fen(), { nodes: nodes * 2, multipv: 3 });
const mine = (l) => (sign * l.cp) / 100;
console.log(g.fen());
top.forEach((l) => console.log(`  ${String(l.score).padStart(7)}  ${l.san.join(' ')}`));
if (typeof top[0].score === 'string' && mine(top[0]) > 0) console.log(`MATE available: ${top[0].score} via ${top[0].san[0]}`);

const lineMaterial = (fen, san) => {
  const c = new Chess(fen);
  for (const s of san.slice(0, 8)) { try { c.move(s); } catch { break; } }
  return material(c, me);
};

for (const mv of g.moves({ verbose: true })) {
  const c = new Chess(g.fen());
  c.move(mv.san);
  let naive = material(c, me);
  for (const r of c.moves({ verbose: true }).filter((x) => x.captured)) {
    const d = new Chess(c.fen()); d.move(r.san); naive = Math.min(naive, material(d, me));
  }
  const naiveDrop = base - naive;
  const isCapture = !!mv.captured;
  if (naiveDrop < 3 && !isCapture) continue;
  const e = (await eng.analyse(c.fen(), { nodes, multipv: 1 }))[0];
  const lineDrop = base - lineMaterial(c.fen(), e.san);
  const evalDrop = mine(top[0]) - mine(e);
  if (naiveDrop >= 3 && naiveDrop - lineDrop >= 2 && evalDrop >= 1)
    console.log(`TRAP ${mv.san.padEnd(7)} naive -${naiveDrop}, line -${lineDrop}, eval ${e.score} (drop ${evalDrop.toFixed(1)})  ${e.san.slice(0, 6).join(' ')}`);
  if (isCapture && lineDrop <= -2)
    console.log(`GRAB ${mv.san.padEnd(7)} wins ${-lineDrop} net, eval ${e.score}  ${e.san.slice(0, 6).join(' ')}`);
}
eng.quit();
