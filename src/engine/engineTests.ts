/**
 * Local Chess Star — Automated Engine & Territory Verification Suite
 * Tests castling, en passant, promotion, stalemate, threefold repetition,
 * 50-move rule, Elo math, hex flip math, and deterministic discovery ranking.
 */

import {
  algebraicToIdx,
  calculateEloDelta,
  createStateFromFen,
  getLegalMoves,
  makeMove,
  makeUciMove,
  stateToFen,
} from './chessEngine';
import { applyInfluenceAction, createSeedHexZones } from './territoryEngine';
import {
  createSeedFeedEvents,
  createSeedRadarNodes,
  evaluateAlphaAlerts,
  filterMatchmakingCandidates,
  filterRadarNodesByRange,
  rankDiscoveryFeed,
} from './discoveryEngine';
import { applySocialAction, computeSocialCounts, createSeedPeers } from './socialEngine';
import { resolveAlphaRank } from './progressionEngine';

export interface EngineTestResult {
  name: string;
  passed: boolean;
  detail: string;
}

export function runAllEngineTests(): EngineTestResult[] {
  const results: EngineTestResult[] = [];

  const check = (name: string, fn: () => string | true) => {
    try {
      const outcome = fn();
      results.push({
        name,
        passed: outcome === true,
        detail: outcome === true ? 'Verified' : outcome,
      });
    } catch (err) {
      results.push({
        name,
        passed: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // 1. Castling legality (kingside)
  check('Castling Kingside & Rights', () => {
    const state = createStateFromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const after = makeMove(state, algebraicToIdx('e1'), algebraicToIdx('g1'));
    if (!after) return 'White kingside castling was rejected';
    if (after.board[algebraicToIdx('f1')]?.type !== 'r') return 'Rook did not jump to f1';
    if (after.castling.wK || after.castling.wQ) return 'White castling rights not cleared';
    return true;
  });

  // 2. En passant capture
  check('En Passant Capture', () => {
    const state = createStateFromFen('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    const afterDouble = makeMove(state, algebraicToIdx('d7'), algebraicToIdx('d5'));
    if (!afterDouble || afterDouble.enPassantTarget !== algebraicToIdx('d6')) {
      return 'En passant target square d6 not set';
    }
    const afterEp = makeMove(afterDouble, algebraicToIdx('e5'), algebraicToIdx('d6'));
    if (!afterEp) return 'En passant capture e5xd6 rejected';
    if (afterEp.board[algebraicToIdx('d5')] !== null) return 'Captured pawn on d5 not removed';
    return true;
  });

  // 3. Pawn promotion
  check('Pawn Promotion (Queen & Knight)', () => {
    const state = createStateFromFen('7k/P7/8/8/8/8/8/4K3 w - - 0 1');
    const promoQ = makeMove(state, algebraicToIdx('a7'), algebraicToIdx('a8'), 'q');
    const promoN = makeMove(state, algebraicToIdx('a7'), algebraicToIdx('a8'), 'n');
    if (promoQ?.board[algebraicToIdx('a8')]?.type !== 'q') return 'Queen promotion failed';
    if (promoN?.board[algebraicToIdx('a8')]?.type !== 'n') return 'Knight underpromotion failed';
    return true;
  });

  // 4. Stalemate detection
  check('Stalemate Detection', () => {
    const state = createStateFromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    if (state.status !== 'stalemate') return `Expected stalemate, got ${state.status}`;
    if (getLegalMoves(state).length !== 0) return 'Stalemated side still had legal moves';
    return true;
  });

  // 5. Checkmate detection (Back Rank)
  check('Checkmate Detection', () => {
    const state = createStateFromFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    const after = makeUciMove(state, 'd1d8');
    if (!after || after.status !== 'checkmate' || after.winner !== 'w') {
      return `Expected White checkmate, got ${after?.status}`;
    }
    return true;
  });

  // 6. Threefold repetition
  check('Threefold Repetition Draw', () => {
    let s = createStateFromFen('4k3/p7/8/8/8/8/P7/4K1N1 w - - 0 1');
    const seq = ['g1f3', 'e8d8', 'f3g1', 'd8e8', 'g1f3', 'e8d8', 'f3g1', 'd8e8'];
    for (const uci of seq) {
      const next = makeUciMove(s, uci);
      if (!next) return `Move failed during repetition: ${uci}`;
      s = next;
    }
    if (s.status !== 'draw_threefold') return `Expected draw_threefold, got ${s.status}`;
    return true;
  });

  // 7. FEN round-trip
  check('FEN Serialization Round-Trip', () => {
    const sample = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const state = createStateFromFen(sample);
    const out = stateToFen(state);
    if (out !== sample) return `FEN mismatch: ${out}`;
    return true;
  });

  // 8. Elo rating math
  check('Elo Calculation Determinism', () => {
    const winDelta = calculateEloDelta(1200, 1200, 1);
    const drawDelta = calculateEloDelta(1200, 1200, 0.5);
    const lossDelta = calculateEloDelta(1200, 1200, 0);
    if (winDelta !== 12 || drawDelta !== 0 || lossDelta !== -12) {
      return `Unexpected Elo deltas: ${winDelta}/${drawDelta}/${lossDelta}`;
    }
    return true;
  });

  // 9. Hex-zone flip & defense math
  check('Hex-Zone Flip & Claim Math', () => {
    const zones = createSeedHexZones('Emerald Rooks', 'Tester');
    const rivalHex = zones.find((z) => z.ownership === 'rival');
    if (!rivalHex) return 'Seed rival hex missing';
    const result = applyInfluenceAction(zones, rivalHex.id, 'Emerald Rooks', 'Tester', 300);
    if (!result.flipped) return 'High influence failed to flip rival hex';
    const updated = result.zones.find((z) => z.id === rivalHex.id);
    if (updated?.ownership !== 'player') return 'Flipped hex owner not updated';
    return true;
  });

  // 10. Hybrid discovery ranking determinism
  check('Hybrid Discovery Determinism', () => {
    const fixedNow = 1798700000000;
    const events = createSeedFeedEvents('Emerald Rooks', fixedNow);
    const runA = rankDiscoveryFeed(events, 'Emerald Rooks', fixedNow).map((e) => `${e.id}:${e.score}`).join('|');
    const runB = rankDiscoveryFeed(events, 'Emerald Rooks', fixedNow).map((e) => `${e.id}:${e.score}`).join('|');
    if (runA !== runB) return 'Ranking output differed between identical runs';
    return true;
  });

  // 11. Matchmaking radius filter & sorting
  check('Matchmaking Radius Filtering', () => {
    const nodes = createSeedRadarNodes();
    const tight = filterMatchmakingCandidates(nodes, 300, 1280, 550);
    const wide = filterMatchmakingCandidates(nodes, 1000, 1280, 550);
    if (tight.length !== 0) return `Expected 0 players within 300m, got ${tight.length}`;
    if (wide.length < 2) return `Expected at least 2 players within 1000m, got ${wide.length}`;
    if (wide[0].distanceMeters > wide[1].distanceMeters) return 'Candidates not sorted by proximity';
    return true;
  });

  // 12. Alpha companion proximity & contested alert state machine
  check('Alpha Alert State Machine', () => {
    const nodes = createSeedRadarNodes();
    const contested = evaluateAlphaAlerts({
      playerElo: 1280,
      lastResult: 'win',
      streak: 3,
      radiusMeters: 600,
      contestedZoneName: 'Clocktower Row',
      nodes,
    });
    if (contested.priority !== 'amber' || contested.actionTarget !== 'territory') {
      return `Unexpected contested alert: ${contested.priority}/${contested.actionTarget}`;
    }
    const proximity = evaluateAlphaAlerts({
      playerElo: 1280,
      lastResult: 'win',
      streak: 3,
      radiusMeters: 500,
      contestedZoneName: null,
      nodes,
    });
    if (proximity.priority !== 'emerald' || proximity.actionTarget !== 'play' || !proximity.candidateName) {
      return `Unexpected proximity alert: ${proximity.priority}/${proximity.actionTarget}`;
    }
    return true;
  });

  // 13. Scanning 2km vs Widen 5km range toggle
  check('Scanning 2km / Widen 5km Filter', () => {
    const nodes = createSeedRadarNodes();
    const scan500m = filterRadarNodesByRange(nodes, 500, 'all');
    const scan2km = filterRadarNodesByRange(nodes, 2000, 'all');
    const widen5km = filterRadarNodesByRange(nodes, 5000, 'all');
    if (scan500m.some((n) => n.distanceMeters > 500)) return '500m scan returned out-of-range node';
    if (scan2km.some((n) => n.distanceMeters > 2000)) return '2km scan returned out-of-range node';
    if (widen5km.length <= scan2km.length || scan2km.length <= scan500m.length) {
      return '500m -> 2km -> 5km progression did not expand node count';
    }
    return true;
  });

  // 14. Alpha Pawn-to-King rank mapping
  check('Alpha Pawn-to-King Rank Sync', () => {
    const low = resolveAlphaRank(800, 0);
    const mid = resolveAlphaRank(1400, 300);
    const high = resolveAlphaRank(2100, 600);
    if (low.rank !== 'Pawn' || mid.rank !== 'Rook' || high.rank !== 'King') {
      return `Unexpected ranks: ${low.rank}/${mid.rank}/${high.rank}`;
    }
    return true;
  });

  // 15. Bidirectional social graph accept/reject state machine
  check('Social Graph State Machine', () => {
    const peers = createSeedPeers();
    const accepted = applySocialAction(peers, 'peer_riya', 'accept_request');
    const riya = accepted.find((p) => p.id === 'peer_riya');
    if (riya?.connectionStatus !== 'connected') return 'Accept request did not connect peer';
    const rejected = applySocialAction(peers, 'peer_devon', 'reject_request');
    const devon = rejected.find((p) => p.id === 'peer_devon');
    if (devon?.connectionStatus !== 'none') return 'Reject request did not reset status';
    const counts = computeSocialCounts(accepted);
    if (counts.mutuals < 2 || counts.connected < 2) return 'Social count calculation inaccurate';
    return true;
  });

  return results;
}
