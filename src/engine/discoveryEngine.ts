/**
 * Local Chess Star — Pure TypeScript Hybrid Discovery Ranking & Privacy Fuzz Engine
 * Zero UI dependencies. Ranks hyper-local feed highlights deterministically
 * and applies explicit privacy-safe coordinate fuzzing for Radar proximity.
 */

import type { BotTier } from './chessEngine';

export type FeedEventType = 'checkmate' | 'hex_flip' | 'meetup' | 'evolution';

export interface FeedEvent {
  id: string;
  type: FeedEventType;
  title: string;
  subtitle: string;
  actor: string;
  actorElo: number;
  club: string;
  distanceMeters: number;
  timestampMs: number;
  engagement: number;
  challengeable: boolean;
  suggestedBotTier?: BotTier['id'];
  score?: number;
}

export interface NearbyRadarNode {
  id: string;
  kind: 'player' | 'table' | 'club';
  name: string;
  subtitle: string;
  elo?: number;
  club?: string;
  offsetLat: number;
  offsetLng: number;
  distanceMeters: number;
  statusText: string;
  openSeats?: number;
}

const TYPE_WEIGHT: Record<FeedEventType, number> = {
  hex_flip: 1.35,
  meetup: 1.25,
  checkmate: 1.15,
  evolution: 1.0,
};

/**
 * Deterministic hybrid ranker combining event priority, recency decay,
 * distance proximity, club affinity, and engagement.
 */
export function rankDiscoveryFeed(
  events: FeedEvent[],
  userClub: string,
  nowMs = Date.now(),
): FeedEvent[] {
  return events
    .map((event) => {
      const ageHours = Math.max(0.1, (nowMs - event.timestampMs) / 3600000);
      const recency = 1 / (1 + ageHours * 0.22);
      const proximity = 1 / (1 + event.distanceMeters / 1200);
      const engagementScore = Math.min(1.5, event.engagement / 40);
      const clubBoost = event.club === userClub ? 0.28 : 0;
      const typeWeight = TYPE_WEIGHT[event.type];

      const score = Number(
        ((recency * 0.38 + proximity * 0.32 + engagementScore * 0.2 + clubBoost * 0.1) * typeWeight * 100).toFixed(2),
      );
      return { ...event, score };
    })
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || b.timestampMs - a.timestampMs || a.id.localeCompare(b.id));
}

/**
 * Privacy-safe deterministic coordinate fuzzing so exact user GPS is never exposed.
 */
export function fuzzCoordinates(
  lat: number,
  lng: number,
  radiusMeters: number,
  seedKey = 'player',
): { lat: number; lng: number } {
  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) % 10000;
  }
  const angle = (hash / 10000) * Math.PI * 2;
  const distFactor = 0.55 + ((hash % 45) / 100);
  const metersOffset = Math.max(50, radiusMeters) * distFactor;
  const dLat = (metersOffset * Math.cos(angle)) / 111320;
  const dLng = (metersOffset * Math.sin(angle)) / (111320 * Math.cos((lat * Math.PI) / 180));
  return {
    lat: Number((lat + dLat).toFixed(5)),
    lng: Number((lng + dLng).toFixed(5)),
  };
}

export function createSeedFeedEvents(userClub = 'Emerald Rooks', nowMs = Date.now()): FeedEvent[] {
  return [
    {
      id: 'evt_flip_01',
      type: 'hex_flip',
      title: 'Clocktower Row is contested',
      subtitle: 'Amber Knights pushed 68 pressure points against Eastside Library. One ranked win flips the block.',
      actor: 'Riya_K',
      actorElo: 1410,
      club: 'Amber Knights',
      distanceMeters: 420,
      timestampMs: nowMs - 1000 * 60 * 18,
      engagement: 34,
      challengeable: true,
      suggestedBotTier: 'Tactician',
    },
    {
      id: 'evt_mate_02',
      type: 'checkmate',
      title: 'Back-rank mate in 19 moves',
      subtitle: 'Closed out an open blitz game on the north stone tables using the London System.',
      actor: 'MarcusV',
      actorElo: 1280,
      club: 'Slate Gambit',
      distanceMeters: 680,
      timestampMs: nowMs - 1000 * 60 * 48,
      engagement: 29,
      challengeable: true,
      suggestedBotTier: 'Knight',
    },
    {
      id: 'evt_meet_03',
      type: 'meetup',
      title: 'Saturday Morning Blitz & Coffee',
      subtitle: 'Six outdoor boards reserved at Morning Roast patio. All ratings welcome, clocks provided.',
      actor: 'Plaza Host',
      actorElo: 1520,
      club: userClub,
      distanceMeters: 310,
      timestampMs: nowMs - 1000 * 60 * 95,
      engagement: 48,
      challengeable: false,
    },
    {
      id: 'evt_evo_04',
      type: 'evolution',
      title: 'Alpha evolved to Tactician tier',
      subtitle: 'NadiaP defended Plaza Central three evenings in a row to unlock the amber visor crest.',
      actor: 'NadiaP',
      actorElo: 1560,
      club: userClub,
      distanceMeters: 850,
      timestampMs: nowMs - 1000 * 60 * 165,
      engagement: 22,
      challengeable: true,
      suggestedBotTier: 'Grandmaster',
    },
    {
      id: 'evt_mate_05',
      type: 'checkmate',
      title: 'Knight fork swung South Commons',
      subtitle: 'Spotted Nc7+ in time trouble to win the queen and secure 24 Influence Points.',
      actor: 'Kai_T',
      actorElo: 1120,
      club: 'Amber Knights',
      distanceMeters: 940,
      timestampMs: nowMs - 1000 * 60 * 240,
      engagement: 19,
      challengeable: true,
      suggestedBotTier: 'Scout',
    },
  ];
}

export function createSeedRadarNodes(): NearbyRadarNode[] {
  return [
    {
      id: 'rad_p1',
      kind: 'player',
      name: 'Riya_K',
      subtitle: 'Amber Knights · Blitz 5+3',
      elo: 1410,
      club: 'Amber Knights',
      offsetLat: 0.0031,
      offsetLng: 0.0042,
      distanceMeters: 420,
      statusText: 'Open for challenge',
    },
    {
      id: 'rad_t1',
      kind: 'table',
      name: 'Plaza Stone Tables',
      subtitle: '3 active boards · 1 seat open',
      offsetLat: 0.0012,
      offsetLng: -0.0021,
      distanceMeters: 210,
      statusText: 'Live meetup',
      openSeats: 1,
    },
    {
      id: 'rad_c1',
      kind: 'club',
      name: 'Eastside Library Club',
      subtitle: 'Weekly Swiss · Tuesdays 18:30',
      offsetLat: -0.0028,
      offsetLng: 0.0051,
      distanceMeters: 640,
      statusText: '24 members nearby',
    },
    {
      id: 'rad_p2',
      kind: 'player',
      name: 'MarcusV',
      subtitle: 'Slate Gambit · Rapid 10+0',
      elo: 1280,
      club: 'Slate Gambit',
      offsetLat: -0.0042,
      offsetLng: -0.0033,
      distanceMeters: 590,
      statusText: 'Looking for rated game',
    },
    {
      id: 'rad_t2',
      kind: 'table',
      name: 'Morning Roast Patio',
      subtitle: 'Outdoor clock table · Quiet shade',
      offsetLat: 0.0048,
      offsetLng: -0.0015,
      distanceMeters: 510,
      statusText: '2 seats open',
      openSeats: 2,
    },
    {
      id: 'rad_p3',
      kind: 'player',
      name: 'NadiaP',
      subtitle: 'Emerald Rooks · Classical 15+10',
      elo: 1560,
      club: 'Emerald Rooks',
      offsetLat: 0.0096,
      offsetLng: 0.0084,
      distanceMeters: 1450,
      statusText: 'Defending central hex',
    },
    {
      id: 'rad_t3',
      kind: 'table',
      name: 'Harbor Chess Pavilion',
      subtitle: 'Waterfront boards · 2 seats open',
      offsetLat: 0.0175,
      offsetLng: -0.0142,
      distanceMeters: 2650,
      statusText: 'Widen 5km table',
      openSeats: 2,
    },
    {
      id: 'rad_p4',
      kind: 'player',
      name: 'DevonR',
      subtitle: 'Amber Knights · Blitz 3+2',
      elo: 1340,
      club: 'Amber Knights',
      offsetLat: -0.0221,
      offsetLng: 0.0195,
      distanceMeters: 3400,
      statusText: 'Open for cross-district match',
    },
    {
      id: 'rad_c2',
      kind: 'club',
      name: 'Twin Peaks Gambit Club',
      subtitle: 'Weekend Swiss · Saturdays 14:00',
      offsetLat: -0.0285,
      offsetLng: -0.0235,
      distanceMeters: 4400,
      statusText: '38 members nearby',
    },
  ];
}

export function filterRadarNodesByRange(
  nodes: NearbyRadarNode[],
  scanRangeMeters: number,
  kind: 'all' | 'player' | 'table' | 'club' = 'all',
): NearbyRadarNode[] {
  return nodes
    .filter((node) => node.distanceMeters <= scanRangeMeters)
    .filter((node) => (kind === 'all' ? true : node.kind === kind))
    .sort((a, b) => a.distanceMeters - b.distanceMeters || a.id.localeCompare(b.id));
}

export interface MatchmakingCandidate {
  id: string;
  name: string;
  elo: number;
  club: string;
  distanceMeters: number;
  suggestedBotTier: BotTier['id'];
  ratingDelta: number;
}

export interface AlphaAlertState {
  mood: 'proud' | 'focused' | 'encouraging' | 'curious';
  priority: 'amber' | 'emerald' | 'neutral';
  headline: string;
  detail: string;
  actionTarget: 'play' | 'territory' | 'radar';
  candidateName?: string;
  candidateElo?: number;
  candidateTier?: BotTier['id'];
}

function tierForElo(elo: number): BotTier['id'] {
  if (elo < 700) return 'Spark';
  if (elo < 950) return 'Scout';
  if (elo < 1250) return 'Knight';
  if (elo < 1550) return 'Tactician';
  if (elo < 1850) return 'Grandmaster';
  return 'Star Sovereign';
}

export function filterMatchmakingCandidates(
  nodes: NearbyRadarNode[],
  radiusMeters: number,
  playerElo: number,
  maxEloSpread = 450,
): MatchmakingCandidate[] {
  return nodes
    .filter((n) => n.kind === 'player' && n.distanceMeters <= radiusMeters)
    .map((n) => {
      const elo = n.elo ?? 1200;
      return {
        id: n.id,
        name: n.name,
        elo,
        club: n.club ?? 'Independent',
        distanceMeters: n.distanceMeters,
        suggestedBotTier: tierForElo(elo),
        ratingDelta: Math.abs(elo - playerElo),
      };
    })
    .filter((c) => c.ratingDelta <= maxEloSpread)
    .sort((a, b) => a.distanceMeters - b.distanceMeters || a.ratingDelta - b.ratingDelta);
}

export function evaluateAlphaAlerts(params: {
  playerElo: number;
  lastResult: 'win' | 'loss' | 'draw' | null;
  streak: number;
  radiusMeters: number;
  contestedZoneName: string | null;
  nodes: NearbyRadarNode[];
}): AlphaAlertState {
  const candidates = filterMatchmakingCandidates(params.nodes, params.radiusMeters, params.playerElo, 550);
  const closest = candidates[0];

  if (params.contestedZoneName) {
    return {
      mood: 'focused',
      priority: 'amber',
      headline: `${params.contestedZoneName} is contested`,
      detail: closest
        ? `Defend your club hex or challenge ${closest.name} (${closest.distanceMeters}m away, Elo ${closest.elo}).`
        : 'Win a match to deploy Influence Points and secure the border.',
      actionTarget: 'territory',
      candidateName: closest?.name,
      candidateElo: closest?.elo,
      candidateTier: closest?.suggestedBotTier,
    };
  }

  if (closest) {
    return {
      mood: params.lastResult === 'win' || params.streak >= 3 ? 'proud' : 'curious',
      priority: 'emerald',
      headline: `${closest.name} spotted ${closest.distanceMeters}m away`,
      detail: `Elo ${closest.elo} · ${closest.club}. Queue ready inside your ${params.radiusMeters}m radar filter.`,
      actionTarget: 'play',
      candidateName: closest.name,
      candidateElo: closest.elo,
      candidateTier: closest.suggestedBotTier,
    };
  }

  if (params.lastResult === 'loss') {
    return {
      mood: 'encouraging',
      priority: 'neutral',
      headline: 'Alpha recommends a warm-up drill',
      detail: 'Expand your radar radius or sharpen vision with a daily mate-in-1 puzzle.',
      actionTarget: 'radar',
    };
  }

  return {
    mood: params.streak >= 3 ? 'proud' : 'focused',
    priority: 'emerald',
    headline: `Radar clear within ${params.radiusMeters}m`,
    detail: 'Expand the matchmaking radius slider to pair with nearby park and club players.',
    actionTarget: 'radar',
  };
}

