// verify.mjs: checks a coach explanation against the board, for two kinds of claim that went wrong
// in testing. Code decides; nothing here asks a language model.
//   1. Material claims ("loses a rook", "two pawns behind", "closer in material"): settled by
//      counting material at the end of the forcing line, not after one recapture.
//   2. Mate understatement: if the best line is a forced mate, an explanation that talks about
//      "pressure" or "advantage" without saying mate is flagged. Mates past a fast search's horizon
//      are found by re-searching deeper only when the position is already decisive.
// Claim spotting is rule based for this demo. In production an LLM would extract claims to JSON.
import { Chess } from 'chess.js';
import { VALUE, material } from './board.mjs';

export const FAST = 100_000; // nodes: a quick search
export const DEEP = 500_000; // nodes: the re-check, only on decisive positions
const PIECE = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', piece: 'n' };
const NUM = { a: 1, one: 1, single: 1, two: 2, three: 3, four: 4 };

// Play `line` (SAN) and then the engine's continuation until the position is quiet; return material
// from `me`'s point of view. Quiet = at least 6 more plies and the next move is not a capture or check.
async function materialAfter(eng, fen, line, me) {
  const g = new Chess(fen);
  for (const s of line) g.move(s);
  const atLineEnd = material(g, me);
  const [pv] = await eng.analyse(g.fen(), { nodes: 300_000, multipv: 1 });
  let n = 0;
  for (const s of pv?.san || []) {
    if (n >= 6) {
      const m = new Chess(g.fen()).move(s);
      if (!m.captured && !m.san.includes('+')) break;
    }
    g.move(s); n++;
    if (n >= 16) break;
  }
  return { mat: material(g, me), atLineEnd, line: [...line, ...(pv?.san || []).slice(0, n)] };
}

// Best line from `fen`, re-searched deeper only if the fast search says the position is decisive.
async function bestLine(eng, fen) {
  let t = Date.now();
  let [l] = await eng.analyse(fen, { nodes: FAST, multipv: 1 });
  const fastMs = Date.now() - t;
  let escalated = false, deepMs = 0;
  if (typeof l.score === 'string' || Math.abs(l.cp) >= 300) {
    t = Date.now();
    [l] = await eng.analyse(fen, { nodes: DEEP, multipv: 1 });
    deepMs = Date.now() - t; escalated = true;
  }
  return { ...l, fastMs, deepMs, escalated };
}

export async function verify(eng, c) {
  const start = new Chess();
  for (const m of c.moves) start.move(m);
  const fen = start.fen(), me = start.turn(), sign = me === 'w' ? 1 : -1;
  const text = `${c.verdict || ''} ${c.explanation || ''}`;
  const out = { id: c.id, claims: [], facts: {} };
  const before = material(start, me);
  const claim = (said, ok, evidence) => out.claims.push({ said, ok, evidence });

  const best = await bestLine(eng, fen);
  const mate = typeof best.score === 'string' && sign * best.cp > 0;
  out.facts.best = { move: best.san[0], score: best.score, escalated: best.escalated, fastMs: best.fastMs, deepMs: best.deepMs };
  const played = c.played ? await materialAfter(eng, fen, [c.played], me) : null;
  const betterLine = c.coachLine || (c.better ? [c.better] : null);
  const better = betterLine ? await materialAfter(eng, fen, betterLine, me) : null;
  if (played) out.facts.played = { net: played.mat - before, line: played.line.join(' ') };
  if (better) out.facts.better = { net: better.mat - before, end: better.mat, line: better.line.join(' ') };

  // "This loses a rook" / "loses a rook for a bishop"
  for (const m of text.matchAll(/loses (?:a |your )?(rook|knight|bishop|queen)(?: for (?:a |my )?(rook|knight|bishop|queen|pawn))?/gi)) {
    const claimed = VALUE[PIECE[m[1].toLowerCase()]] - (m[2] ? VALUE[PIECE[m[2].toLowerCase()]] : 0);
    const lost = -(played.mat - before);
    claim(m[0], lost >= claimed - 1, `net material after the forcing line: ${played.mat - before > 0 ? '+' : ''}${played.mat - before} (claim implies −${claimed})`);
  }
  // "only a single pawn behind" / "behind by two pawns" / "the missing pawn"
  for (const m of text.matchAll(/(?:(single|one|two|three|four) pawns? behind|behind by (a single|one|two|three|four) pawns?|(the missing pawn))/gi)) {
    const n = m[3] ? 1 : NUM[(m[1] || m[2]).toLowerCase().replace('a ', '')];
    const a = -better.atLineEnd, b = -better.mat;
    if (a !== b) claim(m[0], null, `count changes along the line: ${a} down after the coach's line, ${b} down a few moves later`);
    else claim(m[0], a === n, `you are ${a} pawn${a === 1 ? '' : 's'} down, both after the coach's line and at the end of the forcing line`);
  }
  // "a knight for two pawns"
  for (const m of text.matchAll(/(knight|bishop|rook|queen) for (one|two|three) pawns?/gi)) {
    const expect = VALUE[PIECE[m[1].toLowerCase()]] - NUM[m[2].toLowerCase()];
    claim(m[0], better.mat === expect, `material at the end of that line: ${better.mat > 0 ? '+' : ''}${better.mat}`);
  }
  // "you would have stayed much closer in material than you did in the game"
  if (/closer in material/i.test(text)) {
    claim('closer in material than in the game', better.mat > played.mat, `better line ends ${better.mat > 0 ? '+' : ''}${better.mat}; played line ends ${played.mat > 0 ? '+' : ''}${played.mat}`);
  }
  // "a full rook ahead"
  for (const m of text.matchAll(/(?:full )?(rook|knight|bishop|queen|piece) ahead/gi)) {
    claim(m[0], better.mat >= VALUE[PIECE[m[1].toLowerCase()]] - 1, `material at the end of that line: +${better.mat}`);
  }
  // "win a knight"
  for (const m of text.matchAll(/(?<!threatens to )\bwin (?:a |my )?(knight|bishop|rook|queen)/gi)) {
    claim(m[0], better.mat - before >= VALUE[PIECE[m[1].toLowerCase()]] - 1, `that line nets ${better.mat - before > 0 ? '+' : ''}${better.mat - before}`);
  }
  // Mate described as something else
  if (mate && c.explanation && !/\bmate\b|checkmate|mating/i.test(c.explanation)) {
    const word = ['heavy pressure', 'pressure', 'material advantage', 'advantage', 'initiative'].find((w) => c.explanation.toLowerCase().includes(w)) || '(no mention of mate)';
    claim(`describes the best line as "${word}"`, false, `best line is ${best.score} (${best.san.slice(0, 5).join(' ')}); found ${best.escalated ? `after a deeper re-check (${best.deepMs} ms)` : 'by the fast search'}`);
  }
  return out;
}
