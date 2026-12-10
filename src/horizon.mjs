// Scan a game for "horizon" positions: where a fast search and a deep search disagree on the
// outcome class (mate found only deep, or a big eval swing). These are where an engine-on-a-budget
// coach is most likely to describe the position wrongly.
// Usage: node src/horizon.mjs <movesfile> [fastNodes] [deepNodes]
import fs from 'node:fs';
import { Chess } from 'chess.js';
import { Engine } from './engine.mjs';

const [file, fastArg, deepArg] = process.argv.slice(2);
const fast = Number(fastArg || 50_000);
const deep = Number(deepArg || 2_000_000);
const moves = fs.readFileSync(file, 'utf8').trim().split(/\s+/);
const g = new Chess();
const eng = new Engine();
await eng.init();
const cls = (l) => (typeof l.score === 'string' ? (l.cp > 0 ? 'W-mates' : 'B-mates') : l.cp >= 150 ? 'W-better' : l.cp <= -150 ? 'B-better' : 'equal');
let n = 0;
for (const [i, m] of moves.entries()) {
  g.move(m);
  if (g.isGameOver()) break;
  const [f] = await eng.analyse(g.fen(), { nodes: fast, multipv: 1 });
  const [d] = await eng.analyse(g.fen(), { nodes: deep, multipv: 1 });
  const swing = Math.abs(f.cp - d.cp) / 100;
  if (cls(f) !== cls(d) || (swing >= 1.5 && typeof d.score !== 'string')) {
    n++;
    console.log(`after ${Math.floor(i / 2) + 1}${i % 2 ? '...' : '.'}${m}: fast ${f.score} [${f.san.slice(0, 4).join(' ')}]  deep ${d.score} [${d.san.slice(0, 4).join(' ')}]  ${g.fen()}`);
  }
}
console.log(`${n} disagreements in ${moves.length} positions (fast ${fast} vs deep ${deep} nodes)`);
eng.quit();
