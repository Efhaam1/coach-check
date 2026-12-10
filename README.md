# coach-check

A small, engine-backed check for AI chess-coach explanations. It catches two kinds of claim that went
wrong when I tested a live AI coach by hand:

1. **Material that comes back.** "This loses a rook" when a fork wins the rook straight back. The check
   counts material at the end of the forcing line, not after one recapture.
2. **Mate past the horizon.** A forced mate described as "pressure" or "advantage". The check re-searches
   deeper, but only when the position is already decisive, and flags explanations that don't mention
   mate.

Code decides every verdict. Spotting claims in the text is rule based in this demo. In production a
language model would extract claims to JSON, and the same code would judge them.

## Run it

```
npm install
node src/run-cases.mjs        # checks every recorded coach explanation in cases/coach-cases.json
```

Result on the 10 recorded explanations: **4 flagged (3 false material claims and 1 explanation that leaves out a forced mate), 4 correct claims passed, 2 marked
"needs a human"** (pawn counts that change further down the line). No false alarms.

The deep re-check adds about 0.6–1.3 s per checked explanation, measured with Stockfish 18's
single-thread WebAssembly build on a laptop.

## Files

- `src/verify.mjs`: the check
- `src/run-cases.mjs`: runs it on all cases
- `cases/coach-cases.json`: the coach's exact words, with the moves
- `evals/positions.json`: test positions with expected facts and plain assertions
- `games/`: the games the positions come from
- `src/depth.mjs`, `src/horizon.mjs`: show when a fast search misses what a deep one finds
- `src/engine.mjs`, `src/board.mjs`: Stockfish wrapper and board facts (chess.js)

## Limits

A spot check from two games, not an error rate. It checks facts (material, mate), not whether an
explanation teaches well.

## Licence

MIT for this code. Stockfish is used through the `stockfish` npm package (GPL-3.0) as a dependency, not
copied into this repository.

## Credits

Diagram pieces in `report/coach-report.html`: the cburnett set by Colin M.L. Burnett, CC BY-SA 3.0.
