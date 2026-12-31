/**
 * Local Chess Star — Pure TypeScript Deterministic Chess Rules Engine
 * Zero UI / Zero DOM / Zero React dependencies.
 * Exposes full FIDE rules: castling, en passant, promotion, check, checkmate,
 * stalemate, threefold repetition, 50-move rule, insufficient material,
 * FEN/PGN serialization, Elo rating math, clock sync, and Alpha bot AI.
 */

export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface Piece {
  color: Color;
  type: PieceType;
}

export interface SquareCoord {
  file: number; // 0..7 (a..h)
  rank: number; // 0..7 (rank 1..8)
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessMove {
  from: number; // 0..63 (rank * 8 + file)
  to: number;   // 0..63
  piece: Piece;
  captured?: Piece;
  promotion?: PieceType;
  isEnPassant?: boolean;
  isCastle?: 'K' | 'Q';
  san?: string;
}

export type GameStatus =
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'draw_threefold'
  | 'draw_fifty_move'
  | 'draw_insufficient';

export interface ChessState {
  board: (Piece | null)[]; // length 64, index = rank * 8 + file (0=a1, 7=h1, 56=a8, 63=h8)
  turn: Color;
  castling: CastlingRights;
  enPassantTarget: number | null; // target square index or null
  halfMoveClock: number;
  fullMoveNumber: number;
  history: ChessMove[];
  positionCounts: Record<string, number>;
  status: GameStatus;
  winner: Color | null;
  inCheck: boolean;
}

export interface BotTier {
  id: 'Spark' | 'Scout' | 'Knight' | 'Tactician' | 'Grandmaster' | 'Star Sovereign';
  label: string;
  elo: number;
  depth: number;
  blunderRate: number;
}

export const BOT_TIERS: BotTier[] = [
  { id: 'Spark', label: 'Spark', elo: 450, depth: 1, blunderRate: 0.45 },
  { id: 'Scout', label: 'Scout', elo: 750, depth: 1, blunderRate: 0.22 },
  { id: 'Knight', label: 'Knight', elo: 1050, depth: 2, blunderRate: 0.14 },
  { id: 'Tactician', label: 'Tactician', elo: 1380, depth: 2, blunderRate: 0.05 },
  { id: 'Grandmaster', label: 'Grandmaster', elo: 1750, depth: 3, blunderRate: 0.01 },
  { id: 'Star Sovereign', label: 'Star Sovereign', elo: 2050, depth: 3, blunderRate: 0.0 },
];

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = 'abcdefgh';
const RANKS = '12345678';

export function idxToAlgebraic(idx: number): string {
  const file = idx % 8;
  const rank = Math.floor(idx / 8);
  return `${FILES[file]}${RANKS[rank]}`;
}

export function algebraicToIdx(sq: string): number {
  if (sq.length !== 2) return -1;
  const file = FILES.indexOf(sq[0].toLowerCase());
  const rank = RANKS.indexOf(sq[1]);
  if (file < 0 || rank < 0) return -1;
  return rank * 8 + file;
}

export function oppositeColor(c: Color): Color {
  return c === 'w' ? 'b' : 'w';
}

export function getPositionKey(
  board: (Piece | null)[],
  turn: Color,
  castling: CastlingRights,
  enPassantTarget: number | null,
): string {
  let rows = '';
  for (let r = 7; r >= 0; r--) {
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = board[r * 8 + f];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          rows += String(empty);
          empty = 0;
        }
        rows += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) rows += String(empty);
    if (r > 0) rows += '/';
  }
  const cStr =
    `${castling.wK ? 'K' : ''}${castling.wQ ? 'Q' : ''}${castling.bK ? 'k' : ''}${castling.bQ ? 'q' : ''}` || '-';
  const epStr = enPassantTarget !== null ? idxToAlgebraic(enPassantTarget) : '-';
  return `${rows} ${turn} ${cStr} ${epStr}`;
}

export function stateToFen(state: ChessState): string {
  return `${getPositionKey(state.board, state.turn, state.castling, state.enPassantTarget)} ${state.halfMoveClock} ${state.fullMoveNumber}`;
}

export function createStateFromFen(fen: string = INITIAL_FEN): ChessState {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] ?? INITIAL_FEN.split(' ')[0];
  const turn: Color = parts[1] === 'b' ? 'b' : 'w';
  const castleStr = parts[2] ?? '-';
  const epStr = parts[3] ?? '-';
  const halfMoveClock = Math.max(0, parseInt(parts[4] ?? '0', 10) || 0);
  const fullMoveNumber = Math.max(1, parseInt(parts[5] ?? '1', 10) || 1);

  const board: (Piece | null)[] = new Array(64).fill(null);
  const rankRows = placement.split('/');
  if (rankRows.length !== 8) {
    throw new Error(`Invalid FEN placement: ${placement}`);
  }

  for (let i = 0; i < 8; i++) {
    const r = 7 - i;
    let f = 0;
    for (const ch of rankRows[i]) {
      if (ch >= '1' && ch <= '8') {
        f += parseInt(ch, 10);
      } else {
        const lower = ch.toLowerCase() as PieceType;
        if (!['p', 'n', 'b', 'r', 'q', 'k'].includes(lower)) {
          throw new Error(`Invalid FEN piece char: ${ch}`);
        }
        const color: Color = ch === ch.toUpperCase() ? 'w' : 'b';
        if (f < 8) {
          board[r * 8 + f] = { color, type: lower };
          f++;
        }
      }
    }
  }

  const castling: CastlingRights = {
    wK: castleStr.includes('K'),
    wQ: castleStr.includes('Q'),
    bK: castleStr.includes('k'),
    bQ: castleStr.includes('q'),
  };

  const enPassantTarget = epStr !== '-' ? algebraicToIdx(epStr) : null;
  const posKey = getPositionKey(board, turn, castling, enPassantTarget);

  const baseState: ChessState = {
    board,
    turn,
    castling,
    enPassantTarget: enPassantTarget === -1 ? null : enPassantTarget,
    halfMoveClock,
    fullMoveNumber,
    history: [],
    positionCounts: { [posKey]: 1 },
    status: 'playing',
    winner: null,
    inCheck: false,
  };

  return finalizeStatus(baseState);
}

export function findKing(board: (Piece | null)[], color: Color): number {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.color === color && p.type === 'k') return i;
  }
  return -1;
}

export function isSquareAttacked(board: (Piece | null)[], sq: number, byColor: Color): boolean {
  const f = sq % 8;
  const r = Math.floor(sq / 8);

  // Pawn attacks
  const pawnDir = byColor === 'w' ? -1 : 1; // look backwards toward attacking pawn
  const pr = r + pawnDir;
  if (pr >= 0 && pr <= 7) {
    for (const df of [-1, 1]) {
      const pf = f + df;
      if (pf >= 0 && pf <= 7) {
        const p = board[pr * 8 + pf];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [df, dr] of knightOffsets) {
    const nf = f + df;
    const nr = r + dr;
    if (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) {
      const p = board[nr * 8 + nf];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const kf = f + df;
      const kr = r + dr;
      if (kf >= 0 && kf <= 7 && kr >= 0 && kr <= 7) {
        const p = board[kr * 8 + kf];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // Diagonal sliders (bishop / queen)
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [df, dr] of diagDirs) {
    let cf = f + df;
    let cr = r + dr;
    while (cf >= 0 && cf <= 7 && cr >= 0 && cr <= 7) {
      const p = board[cr * 8 + cf];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      cf += df;
      cr += dr;
    }
  }

  // Orthogonal sliders (rook / queen)
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [df, dr] of orthoDirs) {
    let cf = f + df;
    let cr = r + dr;
    while (cf >= 0 && cf <= 7 && cr >= 0 && cr <= 7) {
      const p = board[cr * 8 + cf];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      cf += df;
      cr += dr;
    }
  }

  return false;
}

function applyRawMove(board: (Piece | null)[], move: ChessMove): (Piece | null)[] {
  const next = board.slice();
  const movingPiece = move.promotion
    ? { color: move.piece.color, type: move.promotion }
    : move.piece;

  next[move.from] = null;
  next[move.to] = movingPiece;

  if (move.isEnPassant) {
    const captureRank = move.piece.color === 'w' ? Math.floor(move.to / 8) - 1 : Math.floor(move.to / 8) + 1;
    const captureFile = move.to % 8;
    next[captureRank * 8 + captureFile] = null;
  }

  if (move.isCastle === 'K') {
    const r = move.piece.color === 'w' ? 0 : 7;
    next[r * 8 + 5] = next[r * 8 + 7];
    next[r * 8 + 7] = null;
  } else if (move.isCastle === 'Q') {
    const r = move.piece.color === 'w' ? 0 : 7;
    next[r * 8 + 3] = next[r * 8 + 0];
    next[r * 8 + 0] = null;
  }

  return next;
}

function generatePseudoLegalMoves(state: ChessState): ChessMove[] {
  const moves: ChessMove[] = [];
  const { board, turn, castling, enPassantTarget } = state;
  const opp = oppositeColor(turn);

  for (let i = 0; i < 64; i++) {
    const piece = board[i];
    if (!piece || piece.color !== turn) continue;
    const f = i % 8;
    const r = Math.floor(i / 8);

    if (piece.type === 'p') {
      const dir = turn === 'w' ? 1 : -1;
      const startRank = turn === 'w' ? 1 : 6;
      const promoRank = turn === 'w' ? 7 : 0;

      // Single push
      const oneRank = r + dir;
      if (oneRank >= 0 && oneRank <= 7) {
        const oneSq = oneRank * 8 + f;
        if (!board[oneSq]) {
          if (oneRank === promoRank) {
            for (const promo of ['q', 'r', 'b', 'n'] as PieceType[]) {
              moves.push({ from: i, to: oneSq, piece, promotion: promo });
            }
          } else {
            moves.push({ from: i, to: oneSq, piece });
            // Double push
            if (r === startRank) {
              const twoSq = (r + dir * 2) * 8 + f;
              if (!board[twoSq]) {
                moves.push({ from: i, to: twoSq, piece });
              }
            }
          }
        }

        // Captures & en passant
        for (const df of [-1, 1]) {
          const cf = f + df;
          if (cf < 0 || cf > 7) continue;
          const capSq = oneRank * 8 + cf;
          const target = board[capSq];
          if (target && target.color === opp) {
            if (oneRank === promoRank) {
              for (const promo of ['q', 'r', 'b', 'n'] as PieceType[]) {
                moves.push({ from: i, to: capSq, piece, captured: target, promotion: promo });
              }
            } else {
              moves.push({ from: i, to: capSq, piece, captured: target });
            }
          } else if (enPassantTarget !== null && capSq === enPassantTarget) {
            const epPawn = board[r * 8 + cf];
            if (epPawn && epPawn.color === opp && epPawn.type === 'p') {
              moves.push({ from: i, to: capSq, piece, captured: epPawn, isEnPassant: true });
            }
          }
        }
      }
    } else if (piece.type === 'n') {
      const offsets = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [df, dr] of offsets) {
        const nf = f + df;
        const nr = r + dr;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const to = nr * 8 + nf;
        const target = board[to];
        if (!target || target.color === opp) {
          moves.push({ from: i, to, piece, captured: target ?? undefined });
        }
      }
    } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
      const dirs: [number, number][] = [];
      if (piece.type === 'b' || piece.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
      if (piece.type === 'r' || piece.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);

      for (const [df, dr] of dirs) {
        let cf = f + df;
        let cr = r + dr;
        while (cf >= 0 && cf <= 7 && cr >= 0 && cr <= 7) {
          const to = cr * 8 + cf;
          const target = board[to];
          if (!target) {
            moves.push({ from: i, to, piece });
          } else {
            if (target.color === opp) {
              moves.push({ from: i, to, piece, captured: target });
            }
            break;
          }
          cf += df;
          cr += dr;
        }
      }
    } else if (piece.type === 'k') {
      for (let df = -1; df <= 1; df++) {
        for (let dr = -1; dr <= 1; dr++) {
          if (df === 0 && dr === 0) continue;
          const nf = f + df;
          const nr = r + dr;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          const to = nr * 8 + nf;
          const target = board[to];
          if (!target || target.color === opp) {
            moves.push({ from: i, to, piece, captured: target ?? undefined });
          }
        }
      }

      // Castling
      const backRank = turn === 'w' ? 0 : 7;
      const kingHome = backRank * 8 + 4;
      if (i === kingHome && !isSquareAttacked(board, kingHome, opp)) {
        const canK = turn === 'w' ? castling.wK : castling.bK;
        if (
          canK &&
          !board[backRank * 8 + 5] &&
          !board[backRank * 8 + 6] &&
          board[backRank * 8 + 7]?.type === 'r' &&
          board[backRank * 8 + 7]?.color === turn &&
          !isSquareAttacked(board, backRank * 8 + 5, opp) &&
          !isSquareAttacked(board, backRank * 8 + 6, opp)
        ) {
          moves.push({ from: kingHome, to: backRank * 8 + 6, piece, isCastle: 'K' });
        }

        const canQ = turn === 'w' ? castling.wQ : castling.bQ;
        if (
          canQ &&
          !board[backRank * 8 + 1] &&
          !board[backRank * 8 + 2] &&
          !board[backRank * 8 + 3] &&
          board[backRank * 8 + 0]?.type === 'r' &&
          board[backRank * 8 + 0]?.color === turn &&
          !isSquareAttacked(board, backRank * 8 + 3, opp) &&
          !isSquareAttacked(board, backRank * 8 + 2, opp)
        ) {
          moves.push({ from: kingHome, to: backRank * 8 + 2, piece, isCastle: 'Q' });
        }
      }
    }
  }

  return moves;
}

export function getLegalMoves(state: ChessState, fromIdx?: number): ChessMove[] {
  const pseudo = generatePseudoLegalMoves(state);
  const opp = oppositeColor(state.turn);

  return pseudo.filter((move) => {
    if (fromIdx !== undefined && move.from !== fromIdx) return false;
    const nextBoard = applyRawMove(state.board, move);
    const kingSq = findKing(nextBoard, state.turn);
    return kingSq !== -1 && !isSquareAttacked(nextBoard, kingSq, opp);
  });
}

function hasInsufficientMaterial(board: (Piece | null)[]): boolean {
  const minors: { color: Color; type: PieceType; sq: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p || p.type === 'k') continue;
    if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
    minors.push({ color: p.color, type: p.type, sq: i });
  }
  if (minors.length <= 1) return true; // K vs K, K+B vs K, K+N vs K
  if (minors.length === 2 && minors[0].type === 'b' && minors[1].type === 'b') {
    const color0 = (Math.floor(minors[0].sq / 8) + (minors[0].sq % 8)) % 2;
    const color1 = (Math.floor(minors[1].sq / 8) + (minors[1].sq % 8)) % 2;
    return color0 === color1; // same-color bishops
  }
  return false;
}

function finalizeStatus(state: ChessState): ChessState {
  const kingSq = findKing(state.board, state.turn);
  const inCheck = kingSq !== -1 && isSquareAttacked(state.board, kingSq, oppositeColor(state.turn));
  const legal = getLegalMoves({ ...state, inCheck });

  let status: GameStatus = 'playing';
  let winner: Color | null = null;

  if (legal.length === 0) {
    if (inCheck) {
      status = 'checkmate';
      winner = oppositeColor(state.turn);
    } else {
      status = 'stalemate';
    }
  } else {
    const posKey = getPositionKey(state.board, state.turn, state.castling, state.enPassantTarget);
    if ((state.positionCounts[posKey] ?? 0) >= 3) {
      status = 'draw_threefold';
    } else if (state.halfMoveClock >= 100) {
      status = 'draw_fifty_move';
    } else if (hasInsufficientMaterial(state.board)) {
      status = 'draw_insufficient';
    }
  }

  return { ...state, inCheck, status, winner };
}

function buildSan(state: ChessState, move: ChessMove, nextState: ChessState): string {
  if (move.isCastle === 'K') {
    const suffix = nextState.status === 'checkmate' ? '#' : nextState.inCheck ? '+' : '';
    return `O-O${suffix}`;
  }
  if (move.isCastle === 'Q') {
    const suffix = nextState.status === 'checkmate' ? '#' : nextState.inCheck ? '+' : '';
    return `O-O-O${suffix}`;
  }

  let san = '';
  const toSq = idxToAlgebraic(move.to);
  if (move.piece.type === 'p') {
    if (move.captured) san += `${FILES[move.from % 8]}x`;
    san += toSq;
    if (move.promotion) san += `=${move.promotion.toUpperCase()}`;
  } else {
    san += move.piece.type.toUpperCase();
    // Disambiguation
    const peers = getLegalMoves(state).filter(
      (m) => m.from !== move.from && m.to === move.to && m.piece.type === move.piece.type,
    );
    if (peers.length > 0) {
      const sameFile = peers.some((m) => m.from % 8 === move.from % 8);
      const sameRank = peers.some((m) => Math.floor(m.from / 8) === Math.floor(move.from / 8));
      if (!sameFile) {
        san += FILES[move.from % 8];
      } else if (!sameRank) {
        san += RANKS[Math.floor(move.from / 8)];
      } else {
        san += idxToAlgebraic(move.from);
      }
    }
    if (move.captured) san += 'x';
    san += toSq;
  }

  if (nextState.status === 'checkmate') san += '#';
  else if (nextState.inCheck) san += '+';
  return san;
}

export function makeMove(
  state: ChessState,
  from: number,
  to: number,
  promotion?: PieceType,
): ChessState | null {
  if (state.status !== 'playing') return null;

  const legal = getLegalMoves(state, from);
  const chosen = legal.find((m) => {
    if (m.to !== to) return false;
    if (m.promotion) return m.promotion === (promotion ?? 'q');
    return true;
  });

  if (!chosen) return null;

  const nextBoard = applyRawMove(state.board, chosen);
  const nextCastling: CastlingRights = { ...state.castling };

  // Update castling rights
  if (chosen.piece.type === 'k') {
    if (chosen.piece.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (chosen.from === 0 || chosen.to === 0) nextCastling.wQ = false;
  if (chosen.from === 7 || chosen.to === 7) nextCastling.wK = false;
  if (chosen.from === 56 || chosen.to === 56) nextCastling.bQ = false;
  if (chosen.from === 63 || chosen.to === 63) nextCastling.bK = false;

  // En passant target
  let nextEp: number | null = null;
  if (chosen.piece.type === 'p' && Math.abs(Math.floor(chosen.to / 8) - Math.floor(chosen.from / 8)) === 2) {
    nextEp = (chosen.from + chosen.to) / 2;
  }

  const nextTurn = oppositeColor(state.turn);
  const nextHalfMove = chosen.piece.type === 'p' || chosen.captured ? 0 : state.halfMoveClock + 1;
  const nextFullMove = state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;

  const posKey = getPositionKey(nextBoard, nextTurn, nextCastling, nextEp);
  const nextCounts = { ...state.positionCounts, [posKey]: (state.positionCounts[posKey] ?? 0) + 1 };

  const draft: ChessState = {
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassantTarget: nextEp,
    halfMoveClock: nextHalfMove,
    fullMoveNumber: nextFullMove,
    history: state.history,
    positionCounts: nextCounts,
    status: 'playing',
    winner: null,
    inCheck: false,
  };

  const finalized = finalizeStatus(draft);
  const san = buildSan(state, chosen, finalized);
  finalized.history = [...state.history, { ...chosen, san }];
  return finalized;
}

export function makeUciMove(state: ChessState, uci: string): ChessState | null {
  if (uci.length < 4) return null;
  const from = algebraicToIdx(uci.slice(0, 2));
  const to = algebraicToIdx(uci.slice(2, 4));
  const promoChar = uci[4]?.toLowerCase() as PieceType | undefined;
  if (from === -1 || to === -1) return null;
  return makeMove(state, from, to, promoChar);
}

export function exportPgn(state: ChessState, whiteName = 'Player', blackName = 'Alpha'): string {
  const resultTag =
    state.status === 'checkmate'
      ? state.winner === 'w'
        ? '1-0'
        : '0-1'
      : state.status === 'playing'
        ? '*'
        : '1/2-1/2';

  const header = [
    `[Event "Local Chess Star Match"]`,
    `[Site "Hyper-Local Arena"]`,
    `[Date "${new Date().toISOString().slice(0, 10).replace(/-/g, '.')}"]`,
    `[White "${whiteName}"]`,
    `[Black "${blackName}"]`,
    `[Result "${resultTag}"]`,
  ].join('\n');

  const moves: string[] = [];
  for (let i = 0; i < state.history.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const w = state.history[i]?.san ?? '';
    const b = state.history[i + 1]?.san ?? '';
    moves.push(b ? `${num}. ${w} ${b}` : `${num}. ${w}`);
  }

  return `${header}\n\n${moves.join(' ')} ${resultTag}`.trim();
}

export function calculateEloDelta(
  playerElo: number,
  opponentElo: number,
  score: 0 | 0.5 | 1,
  kFactor = 24,
): number {
  const expected = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  return Math.round(kFactor * (score - expected));
}

export function tickClock(
  whiteMs: number,
  blackMs: number,
  turn: Color,
  deltaMs: number,
): { whiteMs: number; blackMs: number; flagged: Color | null } {
  const clampedDelta = Math.max(0, Math.min(deltaMs, 5000));
  if (turn === 'w') {
    const nextW = Math.max(0, whiteMs - clampedDelta);
    return { whiteMs: nextW, blackMs, flagged: nextW === 0 ? 'w' : null };
  }
  const nextB = Math.max(0, blackMs - clampedDelta);
  return { whiteMs, blackMs: nextB, flagged: nextB === 0 ? 'b' : null };
}

// Piece-square tables (from White's perspective, index 0=a1..63=h8)
const PIECE_VALUE: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_BONUS = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, -20, -20, 10, 10, 5,
  5, -5, -10, 0, 0, -10, -5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, 5, 10, 25, 25, 10, 5, 5,
  10, 10, 20, 30, 30, 20, 10, 10,
  50, 50, 50, 50, 50, 50, 50, 50,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_BONUS = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

export function evaluateBoard(state: ChessState): number {
  if (state.status === 'checkmate') {
    return state.winner === 'w' ? 99999 : -99999;
  }
  if (state.status !== 'playing') return 0;

  let score = 0;
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p) continue;
    const pstIdx = p.color === 'w' ? i : (7 - Math.floor(i / 8)) * 8 + (i % 8);
    let bonus = 0;
    if (p.type === 'p') bonus = PAWN_BONUS[pstIdx];
    else if (p.type === 'n') bonus = KNIGHT_BONUS[pstIdx];
    else if (p.type === 'b' || p.type === 'q') {
      const f = i % 8;
      const r = Math.floor(i / 8);
      bonus = 14 - Math.abs(3.5 - f) * 2 - Math.abs(3.5 - r) * 2;
    }
    const val = PIECE_VALUE[p.type] + bonus;
    score += p.color === 'w' ? val : -val;
  }
  return score;
}

function alphabeta(state: ChessState, depth: number, alpha: number, beta: number, maximizing: boolean): number {
  if (depth === 0 || state.status !== 'playing') {
    return evaluateBoard(state);
  }
  const moves = getLegalMoves(state);
  // Order captures first for better pruning
  moves.sort((a, b) => (b.captured ? PIECE_VALUE[b.captured.type] : 0) - (a.captured ? PIECE_VALUE[a.captured.type] : 0));

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const next = makeMove(state, m.from, m.to, m.promotion);
      if (!next) continue;
      const val = alphabeta(next, depth - 1, alpha, beta, false);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const next = makeMove(state, m.from, m.to, m.promotion);
      if (!next) continue;
      const val = alphabeta(next, depth - 1, alpha, beta, true);
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function chooseAlphaMove(
  state: ChessState,
  tierId: BotTier['id'] = 'Scout',
  seedOffset = 0,
): ChessMove | null {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;

  const tier = BOT_TIERS.find((t) => t.id === tierId) ?? BOT_TIERS[1];
  const deterministicPick = (state.history.length * 37 + seedOffset * 17) % legal.length;

  // Deterministic tactical looseness for lower Alpha tiers
  const pseudoRand = ((state.history.length * 9301 + 49297 + seedOffset * 233) % 233280) / 233280;
  if (tier.blunderRate > 0 && pseudoRand < tier.blunderRate) {
    return legal[deterministicPick];
  }

  const maximizing = state.turn === 'w';
  let bestMove = legal[0];
  let bestScore = maximizing ? -Infinity : Infinity;

  // Cap search width at depth 3 for snappy browser responsiveness
  const scoredMoves = legal.map((m) => {
    const next = makeMove(state, m.from, m.to, m.promotion);
    const val = next ? alphabeta(next, Math.max(0, tier.depth - 1), -100000, 100000, !maximizing) : 0;
    return { move: m, val };
  });

  for (const item of scoredMoves) {
    if (maximizing ? item.val > bestScore : item.val < bestScore) {
      bestScore = item.val;
      bestMove = item.move;
    }
  }
  return bestMove;
}

export function getCapturedPieces(state: ChessState): { byWhite: PieceType[]; byBlack: PieceType[] } {
  const byWhite: PieceType[] = [];
  const byBlack: PieceType[] = [];
  for (const m of state.history) {
    if (!m.captured) continue;
    if (m.piece.color === 'w') byWhite.push(m.captured.type);
    else byBlack.push(m.captured.type);
  }
  return { byWhite, byBlack };
}

export function computeMaterialAdvantage(state: ChessState): number {
  let diff = 0;
  for (const p of state.board) {
    if (!p || p.type === 'k') continue;
    const v = PIECE_VALUE[p.type] / 100;
    diff += p.color === 'w' ? v : -v;
  }
  return Math.round(diff);
}
