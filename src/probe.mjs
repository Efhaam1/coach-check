// Deep check of chosen moves in a position reached from a move list.
// Usage: node src/probe.mjs <movesfile> <plyCount> <candidate SAN,...> [nodes]
import fs from 'node:fs';
import { Chess } from 'chess.js';
import { Engine } from './engine.mjs';

const [file, plyArg, candArg, nodesArg] = process.argv.slice(2);
const moves = fs.readFileSync(file, 'utf8').trim().split(/\s+/).slice(0, Number(plyArg));
const nodes = Number(nodesArg || 3_000_000);
const g = new Chess();
moves.forEach((m) => g.move(m));
const fen = g.fen();
console.log('FEN', fen);
console.log(g.ascii());

const eng = new Engine();
await eng.init();
const top = await eng.analyse(fen, { nodes, multipv: 3 });
console.log('Engine top lines (White POV):');
top.forEach((l) => console.log(`  ${String(l.score).padStart(7)}  ${l.san.join(' ')}`));
for (const san of (candArg || '').split(',').filter(Boolean)) {
  const c = new Chess(fen);
  c.move(san);
  const r = (await eng.analyse(c.fen(), { nodes, multipv: 1 }))[0];
  console.log(`  after ${san.padEnd(6)} ${String(r.score).padStart(7)}  reply ${r.san.join(' ')}`);
}
eng.quit();
