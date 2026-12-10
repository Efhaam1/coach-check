// Board facts decided by code (chess.js), never by a language model.
import { Chess } from 'chess.js';

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const SLIDERS = new Set(['b', 'r', 'q']);
const other = (c) => (c === 'w' ? 'b' : 'w');

export function fromMoves(moves) {
  const g = new Chess();
  for (const m of moves) g.move(m);
  return g;
}

export function material(g, color) {
  let s = 0;
  for (const row of g.board()) for (const p of row) if (p) s += p.color === color ? VALUE[p.type] : -VALUE[p.type];
  return s;
}

export function pawns(g, color) {
  return g.board().flat().filter((p) => p && p.type === 'p' && p.color === color).length;
}

// Squares holding `color`'s pieces that `from` attacks (from must be occupied).
export function attackedBy(g, from) {
  const piece = g.get(from);
  if (!piece) return [];
  const out = [];
  for (const row of g.board()) for (const p of row) {
    if (p && p.color !== piece.color && g.attackers(p.square, piece.color).includes(from)) out.push(p.square);
  }
  return out;
}

export const attacks = (g, from, target) => {
  const p = g.get(from);
  return !!p && g.attackers(target, p.color).includes(from);
};

export function defenders(g, square) {
  const p = g.get(square);
  return p ? g.attackers(square, p.color) : [];
}

// A piece is pinned if taking it off the board lets an enemy slider hit the king (absolute pin)
// or a more valuable piece (relative pin) along the line through that square.
export function pin(g, square) {
  const p = g.get(square);
  if (!p) return null;
  const enemy = other(p.color);
  const before = new Map();
  for (const row of g.board()) for (const q of row) if (q && q.color === p.color && q.square !== square) before.set(q.square, g.attackers(q.square, enemy));
  const h = new Chess(g.fen());
  h.remove(square);
  for (const row of h.board()) for (const q of row) {
    if (!q || q.color !== p.color) continue;
    const newAttackers = h.attackers(q.square, enemy).filter((a) => !(before.get(q.square) || []).includes(a) && SLIDERS.has(h.get(a).type));
    for (const a of newAttackers) {
      if (q.type === 'k') return { kind: 'absolute', by: a, to: q.square };
      if (VALUE[q.type] > VALUE[p.type]) return { kind: 'relative', by: a, to: q.square };
    }
  }
  return null;
}

// After `move` (already played on g), does the moved piece attack two or more valuable targets?
export function fork(g, to) {
  const p = g.get(to);
  if (!p) return null;
  const targets = attackedBy(g, to).filter((sq) => {
    const t = g.get(sq);
    return t.type === 'k' || VALUE[t.type] > VALUE[p.type] || defenders(g, sq).length === 0;
  });
  return targets.length >= 2 ? targets : null;
}

// Plays SAN moves on a copy; stops quietly at the first illegal one.
export function play(fen, sans) {
  const g = new Chess(fen);
  const done = [];
  for (const s of sans) {
    try { done.push(g.move(s)); } catch { break; }
  }
  return { g, done };
}
