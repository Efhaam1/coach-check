// Replays a move list, checks every move is legal, and prints the engine eval after each ply.
// Usage: node src/replay.mjs games/game01-moves.txt [nodes]
import fs from 'node:fs';
import { Chess } from 'chess.js';
import { Engine } from './engine.mjs';

const [file, nodesArg] = process.argv.slice(2);
const moves = fs.readFileSync(file, 'utf8').trim().split(/\s+/);
const nodes = Number(nodesArg || 400_000);

const game = new Chess();
const rows = [];
for (const [i, san] of moves.entries()) {
  const fenBefore = game.fen();
  try { game.move(san); } catch {
    console.error(`ILLEGAL at ply ${i + 1}: ${san}\nFEN: ${fenBefore}`);
    process.exit(1);
  }
  rows.push({ ply: i + 1, move: `${Math.floor(i / 2) + 1}${i % 2 ? '...' : '.'}${san}`, fenBefore, fenAfter: game.fen() });
}
console.log(`All ${moves.length} moves legal.`);

const eng = new Engine();
await eng.init();
let prev = (await eng.analyse(new Chess().fen(), { nodes, multipv: 1 }))[0];
for (const r of rows) {
  const before = (await eng.analyse(r.fenBefore, { nodes, multipv: 1 }))[0];
  const after = game.isGameOver() && r.ply === rows.length ? null : (await eng.analyse(r.fenAfter, { nodes, multipv: 1 }))[0];
  r.evalAfter = after ? after.score : 'end';
  r.best = before.san[0];
  r.bestEval = before.score;
  const swing = after ? (after.cp - before.cp) * (r.ply % 2 ? 1 : -1) : 0; // negative = mover lost value
  console.log(`${r.move.padEnd(12)} eval ${String(r.evalAfter).padStart(7)}  best ${String(r.best).padEnd(7)} (${before.score})  ${swing < -150 ? 'SWING ' + (swing / 100).toFixed(1) : ''}`);
  prev = after;
}
fs.writeFileSync(file.replace(/-moves\.txt$/, '-evals.json'), JSON.stringify(rows));
eng.quit();
