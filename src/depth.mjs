// How does the engine's verdict change with search effort? Shows when a shallow (fast) search would
// miss what a deep one finds. Usage: node src/depth.mjs "<FEN>"
import { Engine } from './engine.mjs';

const fen = process.argv[2];
const eng = new Engine();
await eng.init();
for (const nodes of [20_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 3_000_000, 8_000_000]) {
  const [l] = await eng.analyse(fen, { nodes, multipv: 1 });
  console.log(`${String(nodes).padStart(9)} nodes  depth ${String(l.depth).padStart(2)}  ${String(l.score).padStart(7)}  ${l.san.slice(0, 6).join(' ')}`);
}
eng.quit();
