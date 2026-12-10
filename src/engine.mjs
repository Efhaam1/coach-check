// Minimal UCI wrapper around the stockfish npm package (GPL-3.0, installed as a dependency, not vendored).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Chess } from 'chess.js';

const require = createRequire(import.meta.url);
const ENGINE_JS = path.join(path.dirname(require.resolve('stockfish/package.json')), 'bin', 'stockfish-18-single.js');

export class Engine {
  constructor() {
    this.child = spawn(process.execPath, [ENGINE_JS], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    this.buf = '';
    this.lines = [];
    this.waiter = null;
    this.child.stdout.on('data', (chunk) => {
      this.buf += chunk;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        this.lines.push(line);
        if (this.waiter && this.waiter.test(line)) {
          const w = this.waiter;
          this.waiter = null;
          w.resolve(this.lines.splice(0));
        }
      }
    });
  }

  send(cmd) { this.child.stdin.write(cmd + '\n'); }

  until(test, cmds) {
    return new Promise((resolve) => {
      this.lines = [];
      this.waiter = { test, resolve };
      cmds.forEach((c) => this.send(c));
    });
  }

  async init() {
    await this.until((l) => l === 'uciok', ['uci']);
    await this.until((l) => l === 'readyok', ['setoption name Hash value 64', 'isready']);
  }

  // Returns top-N lines, scores from White's point of view, in pawns (mate as +/-M).
  async analyse(fen, { nodes = 1_500_000, multipv = 3 } = {}) {
    const out = await this.until((l) => l.startsWith('bestmove'), [
      'ucinewgame', `setoption name MultiPV value ${multipv}`, `position fen ${fen}`, `go nodes ${nodes}`,
    ]);
    const best = new Map();
    for (const l of out) {
      const m = l.match(/^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+)(?: (?:lower|upper)bound)?.*? pv (.+)$/);
      if (m && !/bound/.test(l)) best.set(+m[2], { depth: +m[1], kind: m[3], v: +m[4], pv: m[5].split(' ') });
    }
    const whiteToMove = fen.split(' ')[1] === 'w';
    return [...best.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => {
      const sign = whiteToMove ? 1 : -1;
      const c = new Chess(fen);
      const san = [];
      for (const u of r.pv.slice(0, 8)) {
        try { san.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
      }
      const white = r.kind === 'cp' ? (sign * r.v) / 100 : sign * r.v;
      return { depth: r.depth, score: r.kind === 'cp' ? white : `M${white}`, cp: r.kind === 'cp' ? sign * r.v : sign * Math.sign(r.v) * 100000, san };
    });
  }

  quit() { this.send('quit'); this.child.stdin.end(); }
}
