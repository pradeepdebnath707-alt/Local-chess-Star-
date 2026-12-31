/**
 * Local Chess Star — Versioned JSON-RPC 2.0 Engine Bridge
 * Mirrors the exact native Android (Kotlin/Java) <-> TypeScript Core contract.
 * Zero UI imports.
 */

import {
  calculateEloDelta,
  chooseAlphaMove,
  createStateFromFen,
  exportPgn,
  getLegalMoves,
  makeMove,
  stateToFen,
  type BotTier,
  type ChessState,
  type PieceType,
} from './chessEngine';
import { applyInfluenceAction, buildClubLeaderboard, type HexZone } from './territoryEngine';
import {
  rankDiscoveryFeed,
  fuzzCoordinates,
  filterRadarNodesByRange,
  filterMatchmakingCandidates,
  evaluateAlphaAlerts,
  type FeedEvent,
  type NearbyRadarNode,
} from './discoveryEngine';
import {
  applySocialAction,
  computeSocialCounts,
  type PeerProfile,
  type SocialAction,
} from './socialEngine';
import { resolveAlphaRank } from './progressionEngine';

export const LCS_BRIDGE_VERSION = '1.0.0';

export interface BridgeRequest {
  jsonrpc: '2.0';
  id: string;
  version: string;
  method:
    | 'chess.newGame'
    | 'chess.legalMoves'
    | 'chess.makeMove'
    | 'chess.chooseBotMove'
    | 'chess.exportPgn'
    | 'chess.eloDelta'
    | 'territory.applyInfluence'
    | 'territory.leaderboard'
    | 'discovery.rankFeed'
    | 'radar.fuzzCoords'
    | 'radar.filterNodes'
    | 'matchmaking.findCandidates'
    | 'alpha.evaluateAlerts'
    | 'alpha.resolveRank'
    | 'social.applyAction'
    | 'social.computeCounts';
  params: Record<string, unknown>;
}

export interface BridgeResponse {
  jsonrpc: '2.0';
  id: string;
  version: string;
  result?: unknown;
  error?: { code: number; message: string };
}

export function executeBridgeCommand(req: BridgeRequest): BridgeResponse {
  try {
    switch (req.method) {
      case 'chess.newGame': {
        const fen = typeof req.params.fen === 'string' ? req.params.fen : undefined;
        const state = createStateFromFen(fen);
        return { jsonrpc: '2.0', id: req.id, version: LCS_BRIDGE_VERSION, result: { state, fen: stateToFen(state) } };
      }
      case 'chess.legalMoves': {
        const state = req.params.state as ChessState;
        const from = typeof req.params.from === 'number' ? req.params.from : undefined;
        return { jsonrpc: '2.0', id: req.id, version: LCS_BRIDGE_VERSION, result: { moves: getLegalMoves(state, from) } };
      }
      case 'chess.makeMove': {
        const state = req.params.state as ChessState;
        const next = makeMove(
          state,
          req.params.from as number,
          req.params.to as number,
          req.params.promotion as PieceType | undefined,
        );
        if (!next) {
          return {
            jsonrpc: '2.0',
            id: req.id,
            version: LCS_BRIDGE_VERSION,
            error: { code: -32001, message: 'Illegal move rejected by deterministic core engine.' },
          };
        }
        return { jsonrpc: '2.0', id: req.id, version: LCS_BRIDGE_VERSION, result: { state: next, fen: stateToFen(next) } };
      }
      case 'chess.chooseBotMove': {
        const state = req.params.state as ChessState;
        const tier = (req.params.tier as BotTier['id']) ?? 'Scout';
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: { move: chooseAlphaMove(state, tier) },
        };
      }
      case 'chess.exportPgn': {
        const state = req.params.state as ChessState;
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: { pgn: exportPgn(state, req.params.white as string, req.params.black as string) },
        };
      }
      case 'chess.eloDelta': {
        const delta = calculateEloDelta(
          req.params.playerElo as number,
          req.params.opponentElo as number,
          req.params.score as 0 | 0.5 | 1,
        );
        return { jsonrpc: '2.0', id: req.id, version: LCS_BRIDGE_VERSION, result: { delta } };
      }
      case 'territory.applyInfluence': {
        const result = applyInfluenceAction(
          req.params.zones as HexZone[],
          req.params.zoneId as string,
          req.params.playerClub as string,
          req.params.playerHandle as string,
          req.params.points as number,
        );
        return { jsonrpc: '2.0', id: req.id, version: LCS_BRIDGE_VERSION, result };
      }
      case 'territory.leaderboard': {
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: { standings: buildClubLeaderboard(req.params.zones as HexZone[]) },
        };
      }
      case 'discovery.rankFeed': {
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: {
            events: rankDiscoveryFeed(req.params.events as FeedEvent[], req.params.userClub as string),
          },
        };
      }
      case 'radar.fuzzCoords': {
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: fuzzCoordinates(
            req.params.lat as number,
            req.params.lng as number,
            req.params.radiusMeters as number,
            req.params.seedKey as string,
          ),
        };
      }
      case 'radar.filterNodes': {
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: {
            nodes: filterRadarNodesByRange(
              req.params.nodes as NearbyRadarNode[],
              req.params.scanRangeMeters as number,
              (req.params.kind as 'all' | 'player' | 'table' | 'club') ?? 'all',
            ),
          },
        };
      }
      case 'matchmaking.findCandidates': {
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: {
            candidates: filterMatchmakingCandidates(
              req.params.nodes as NearbyRadarNode[],
              req.params.radiusMeters as number,
              req.params.playerElo as number,
              typeof req.params.maxEloSpread === 'number' ? req.params.maxEloSpread : 450,
            ),
          },
        };
      }
      case 'alpha.evaluateAlerts': {
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: evaluateAlphaAlerts({
            playerElo: req.params.playerElo as number,
            lastResult: (req.params.lastResult as 'win' | 'loss' | 'draw' | null) ?? null,
            streak: (req.params.streak as number) ?? 0,
            radiusMeters: req.params.radiusMeters as number,
            contestedZoneName: (req.params.contestedZoneName as string | null) ?? null,
            nodes: req.params.nodes as NearbyRadarNode[],
          }),
        };
      }
      case 'alpha.resolveRank': {
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: resolveAlphaRank(
            req.params.elo as number,
            req.params.alphaXp as number,
          ),
        };
      }
      case 'social.applyAction': {
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: {
            peers: applySocialAction(
              req.params.peers as PeerProfile[],
              req.params.peerId as string,
              req.params.action as SocialAction,
            ),
          },
        };
      }
      case 'social.computeCounts': {
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          result: computeSocialCounts(req.params.peers as PeerProfile[]),
        };
      }
      default:
        return {
          jsonrpc: '2.0',
          id: req.id,
          version: LCS_BRIDGE_VERSION,
          error: { code: -32601, message: `Unknown bridge method: ${req.method}` },
        };
    }
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id: req.id,
      version: LCS_BRIDGE_VERSION,
      error: { code: -32000, message: err instanceof Error ? err.message : 'Engine bridge error' },
    };
  }
}
