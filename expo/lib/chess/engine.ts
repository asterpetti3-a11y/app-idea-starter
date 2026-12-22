// Chess rules: board, move generation, check and draws. Pure TypeScript, no React Native imports.

export type Color = 0 | 1;
export const P = 1;
export const N = 2;
export const B = 3;
export const R = 4;
export const Q = 5;
export const K = 6;

export interface Position {
  /** 64 squares, index = rank * 8 + file, rank 0 is White's home rank. 0 is empty. */
  b: number[];
  turn: Color;
  /** Bits: 1 White short, 2 White long, 4 Black short, 8 Black long. */
  castle: number;
  ep: number;
  half: number;
  full: number;
}

export interface Move {
  from: number;
  to: number;
  piece: number;
  captured: number;
  promo: number;
  flag: number;
}

export const FLAG_EP = 1;
export const FLAG_CASTLE_K = 2;
export const FLAG_CASTLE_Q = 3;
export const FLAG_DOUBLE = 4;

export const colorOf = (p: number): Color => (p >> 3) as Color;
export const typeOf = (p: number): number => p & 7;
export const makePiece = (type: number, color: Color): number => type | (color << 3);
export const fileOf = (s: number): number => s & 7;
export const rankOf = (s: number): number => s >> 3;

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const KNIGHT_STEPS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

export const KNIGHT_T: number[][] = [];
export const KING_T: number[][] = [];
/** RAYS[sq][dir]: squares along a direction; directions 0-3 are straight, 4-7 diagonal. */
export const RAYS: number[][][] = [];
const CASTLE_MASK: number[] = [];

for (let s = 0; s < 64; s++) {
  const f = s & 7;
  const r = s >> 3;
  const jump = (steps: number[][]) =>
    steps
      .map(([df, dr]) => [f + df, r + dr])
      .filter(([nf, nr]) => nf >= 0 && nf < 8 && nr >= 0 && nr < 8)
      .map(([nf, nr]) => nr * 8 + nf);
  KNIGHT_T.push(jump(KNIGHT_STEPS));
  KING_T.push(jump(DIRS));
  RAYS.push(
    DIRS.map(([df, dr]) => {
      const ray: number[] = [];
      let nf = f + df;
      let nr = r + dr;
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        ray.push(nr * 8 + nf);
        nf += df;
        nr += dr;
      }
      return ray;
    }),
  );
  CASTLE_MASK.push(15);
}
CASTLE_MASK[4] = 15 & ~3;
CASTLE_MASK[0] = 15 & ~2;
CASTLE_MASK[7] = 15 & ~1;
CASTLE_MASK[60] = 15 & ~12;
CASTLE_MASK[56] = 15 & ~8;
CASTLE_MASK[63] = 15 & ~4;

/** The castling rights left after something moves from, lands on or is swapped at `sq`. */
export function castleAfterTouch(castle: number, sq: number): number {
  return castle & CASTLE_MASK[sq];
}

/** Whether `by` attacks `sq`. */
export function attacked(b: number[], sq: number, by: Color): boolean {
  const f = sq & 7;
  const pawn = makePiece(P, by);
  const pr = sq + (by === 0 ? -8 : 8);
  if (pr >= 0 && pr < 64) {
    if (f > 0 && b[pr - 1] === pawn) return true;
    if (f < 7 && b[pr + 1] === pawn) return true;
  }
  const knight = makePiece(N, by);
  for (const s of KNIGHT_T[sq]) if (b[s] === knight) return true;
  const king = makePiece(K, by);
  for (const s of KING_T[sq]) if (b[s] === king) return true;
  const rays = RAYS[sq];
  for (let d = 0; d < 8; d++) {
    for (const s of rays[d]) {
      const p = b[s];
      if (!p) continue;
      if (p >> 3 === by) {
        const t = p & 7;
        if (t === Q || t === (d < 4 ? R : B)) return true;
      }
      break;
    }
  }
  return false;
}

export function findKing(b: number[], color: Color): number {
  return b.indexOf(makePiece(K, color));
}

export function kingAttacked(b: number[], color: Color): boolean {
  const k = findKing(b, color);
  return k < 0 || attacked(b, k, (1 - color) as Color);
}

export function inCheck(pos: Position): boolean {
  return kingAttacked(pos.b, pos.turn);
}

const PROMOS = [Q, R, B, N];

export function pseudoMoves(pos: Position, capturesOnly = false): Move[] {
  const { b, turn } = pos;
  const out: Move[] = [];
  const them = (1 - turn) as Color;
  for (let s = 0; s < 64; s++) {
    const p = b[s];
    if (!p || p >> 3 !== turn) continue;
    const t = p & 7;
    if (t === P) {
      const dir = turn === 0 ? 8 : -8;
      const r = s >> 3;
      const f = s & 7;
      const promoting = r === (turn === 0 ? 6 : 1);
      const fwd = s + dir;
      if (b[fwd] === 0 && (!capturesOnly || promoting)) {
        if (promoting) {
          for (const promo of PROMOS) out.push({ from: s, to: fwd, piece: p, captured: 0, promo, flag: 0 });
        } else {
          out.push({ from: s, to: fwd, piece: p, captured: 0, promo: 0, flag: 0 });
          if (r === (turn === 0 ? 1 : 6) && b[fwd + dir] === 0) {
            out.push({ from: s, to: fwd + dir, piece: p, captured: 0, promo: 0, flag: FLAG_DOUBLE });
          }
        }
      }
      for (let df = -1; df <= 1; df += 2) {
        const nf = f + df;
        if (nf < 0 || nf > 7) continue;
        const to = fwd + df;
        const tp = b[to];
        if (tp && tp >> 3 !== turn) {
          if (promoting) {
            for (const promo of PROMOS) out.push({ from: s, to, piece: p, captured: tp, promo, flag: 0 });
          } else out.push({ from: s, to, piece: p, captured: tp, promo: 0, flag: 0 });
        } else if (to === pos.ep && pos.ep >= 0 && !tp) {
          out.push({ from: s, to, piece: p, captured: makePiece(P, them), promo: 0, flag: FLAG_EP });
        }
      }
    } else if (t === N || t === K) {
      for (const to of t === N ? KNIGHT_T[s] : KING_T[s]) {
        const tp = b[to];
        if (tp ? tp >> 3 !== turn : !capturesOnly) out.push({ from: s, to, piece: p, captured: tp, promo: 0, flag: 0 });
      }
    } else {
      const rays = RAYS[s];
      const d0 = t === B ? 4 : 0;
      const d1 = t === R ? 4 : 8;
      for (let d = d0; d < d1; d++) {
        for (const to of rays[d]) {
          const tp = b[to];
          if (!tp) {
            if (!capturesOnly) out.push({ from: s, to, piece: p, captured: 0, promo: 0, flag: 0 });
            continue;
          }
          if (tp >> 3 !== turn) out.push({ from: s, to, piece: p, captured: tp, promo: 0, flag: 0 });
          break;
        }
      }
    }
  }
  if (!capturesOnly && pos.castle) {
    const home = turn === 0 ? 0 : 56;
    const king = makePiece(K, turn);
    const rook = makePiece(R, turn);
    const shortBit = turn === 0 ? 1 : 4;
    const longBit = turn === 0 ? 2 : 8;
    if (b[home + 4] === king && !attacked(b, home + 4, them)) {
      if (
        pos.castle & shortBit &&
        b[home + 7] === rook &&
        !b[home + 5] &&
        !b[home + 6] &&
        !attacked(b, home + 5, them) &&
        !attacked(b, home + 6, them)
      ) {
        out.push({ from: home + 4, to: home + 6, piece: king, captured: 0, promo: 0, flag: FLAG_CASTLE_K });
      }
      if (
        pos.castle & longBit &&
        b[home] === rook &&
        !b[home + 1] &&
        !b[home + 2] &&
        !b[home + 3] &&
        !attacked(b, home + 3, them) &&
        !attacked(b, home + 2, them)
      ) {
        out.push({ from: home + 4, to: home + 2, piece: king, captured: 0, promo: 0, flag: FLAG_CASTLE_Q });
      }
    }
  }
  return out;
}

/** The square a capture empties: the target, or the pawn passed en passant. */
export function captureSquare(m: Move): number {
  if (m.flag === FLAG_EP) return m.to + (colorOf(m.piece) === 0 ? -8 : 8);
  return m.captured ? m.to : -1;
}

export function makeMove(pos: Position, m: Move): Position {
  const b = pos.b.slice();
  const turn = pos.turn;
  b[m.from] = 0;
  b[m.to] = m.promo ? makePiece(m.promo, turn) : m.piece;
  if (m.flag === FLAG_EP) b[m.to + (turn === 0 ? -8 : 8)] = 0;
  else if (m.flag === FLAG_CASTLE_K) {
    b[m.to - 1] = b[m.to + 1];
    b[m.to + 1] = 0;
  } else if (m.flag === FLAG_CASTLE_Q) {
    b[m.to + 1] = b[m.to - 2];
    b[m.to - 2] = 0;
  }
  return {
    b,
    turn: (1 - turn) as Color,
    castle: pos.castle & CASTLE_MASK[m.from] & CASTLE_MASK[m.to],
    ep: m.flag === FLAG_DOUBLE ? (m.from + m.to) >> 1 : -1,
    half: (m.piece & 7) === P || m.captured ? 0 : pos.half + 1,
    full: pos.full + turn,
  };
}

export function legalMoves(pos: Position): Move[] {
  const us = pos.turn;
  return pseudoMoves(pos).filter((m) => !kingAttacked(makeMove(pos, m).b, us));
}

export function insufficientMaterial(b: number[]): boolean {
  let minors = 0;
  for (const p of b) {
    const t = p & 7;
    if (t === P || t === R || t === Q) return false;
    if (t === N || t === B) minors++;
  }
  return minors <= 1;
}

const FEN_LETTERS = " pnbrqk";

export function fromFen(fen: string): Position {
  const [rows, side, castling, ep, half, full] = fen.trim().split(/\s+/);
  const b = new Array<number>(64).fill(0);
  rows.split("/").forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else {
        const type = FEN_LETTERS.indexOf(ch.toLowerCase());
        b[(7 - i) * 8 + f] = makePiece(type, ch === ch.toLowerCase() ? 1 : 0);
        f++;
      }
    }
  });
  let castle = 0;
  if (castling?.includes("K")) castle |= 1;
  if (castling?.includes("Q")) castle |= 2;
  if (castling?.includes("k")) castle |= 4;
  if (castling?.includes("q")) castle |= 8;
  return {
    b,
    turn: side === "b" ? 1 : 0,
    castle,
    ep: ep && ep !== "-" ? (Number(ep[1]) - 1) * 8 + (ep.charCodeAt(0) - 97) : -1,
    half: Number(half ?? 0),
    full: Number(full ?? 1),
  };
}

export function toFen(pos: Position): string {
  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let row = "";
    let gap = 0;
    for (let f = 0; f < 8; f++) {
      const p = pos.b[r * 8 + f];
      if (!p) {
        gap++;
        continue;
      }
      if (gap) row += gap;
      gap = 0;
      const ch = FEN_LETTERS[p & 7];
      row += p >> 3 ? ch : ch.toUpperCase();
    }
    rows.push(row + (gap || ""));
  }
  const c = `${pos.castle & 1 ? "K" : ""}${pos.castle & 2 ? "Q" : ""}${pos.castle & 4 ? "k" : ""}${pos.castle & 8 ? "q" : ""}`;
  const ep = pos.ep >= 0 ? String.fromCharCode(97 + (pos.ep & 7)) + ((pos.ep >> 3) + 1) : "-";
  return `${rows.join("/")} ${pos.turn ? "b" : "w"} ${c || "-"} ${ep} ${pos.half} ${pos.full}`;
}

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of legalMoves(pos)) n += perft(makeMove(pos, m), depth - 1);
  return n;
}
