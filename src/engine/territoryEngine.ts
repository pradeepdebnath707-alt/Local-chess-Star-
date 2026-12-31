/**
 * Local Chess Star — Pure TypeScript Hex-Zone Territory State Machine
 * Zero UI dependencies. Implements H3-style axial hex coordinates (q, r),
 * Influence Points claim / reinforce / flip math, contested zone rules,
 * weekly season countdown, and club leaderboard aggregation.
 */

export type HexOwnership = 'player' | 'rival' | 'neutral';

export interface HexZone {
  id: string;
  name: string;
  q: number;
  r: number;
  ownerClub: string;
  ownerHandle: string;
  ownership: HexOwnership;
  influence: number;         // current holding club influence
  rivalInfluence: number;    // competing club pressure
  defenseBonus: number;      // % extra defense from adjacent owned hexes
  landmark: string;
  lastFlippedAt: number;
  contested: boolean;
}

export interface ClubStanding {
  clubName: string;
  zonesOwned: number;
  totalInfluence: number;
  contestedZones: number;
}

const AXIAL_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export function hexDistance(aq: number, ar: number, bq: number, br: number): number {
  return (Math.abs(aq - bq) + Math.abs(aq + ar - bq - br) + Math.abs(ar - br)) / 2;
}

export function axialToPixel(q: number, r: number, size: number): { x: number; y: number } {
  const x = size * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r);
  const y = size * (1.5 * r);
  return { x, y };
}

export function getNeighbors(zone: HexZone, all: HexZone[]): HexZone[] {
  return AXIAL_DIRS.map(([dq, dr]) => all.find((z) => z.q === zone.q + dq && z.r === zone.r + dr)).filter(
    (z): z is HexZone => Boolean(z),
  );
}

export function computeDefenseBonuses(zones: HexZone[]): HexZone[] {
  return zones.map((zone) => {
    const adjacentOwned = getNeighbors(zone, zones).filter(
      (n) => n.ownerClub === zone.ownerClub && zone.ownership !== 'neutral',
    ).length;
    const contested =
      zone.ownership !== 'neutral' &&
      zone.rivalInfluence > 0 &&
      zone.rivalInfluence >= zone.influence * 0.65;
    return {
      ...zone,
      defenseBonus: adjacentOwned * 10,
      contested,
    };
  });
}

export interface HexActionResult {
  zones: HexZone[];
  flipped: boolean;
  message: string;
  cost: number;
}

export function applyInfluenceAction(
  zones: HexZone[],
  zoneId: string,
  playerClub: string,
  playerHandle: string,
  points: number,
  nowMs = Date.now(),
): HexActionResult {
  const target = zones.find((z) => z.id === zoneId);
  if (!target || points <= 0) {
    return { zones, flipped: false, message: 'No valid zone selected.', cost: 0 };
  }

  let flipped = false;
  let message = '';

  const updated = zones.map((z) => {
    if (z.id !== zoneId) return z;

    if (z.ownership === 'neutral') {
      flipped = true;
      message = `Claimed ${z.name} for ${playerClub}`;
      return {
        ...z,
        ownership: 'player' as const,
        ownerClub: playerClub,
        ownerHandle: playerHandle,
        influence: points,
        rivalInfluence: 0,
        lastFlippedAt: nowMs,
      };
    }

    if (z.ownership === 'player') {
      const nextInf = z.influence + points;
      const cooledRival = Math.max(0, z.rivalInfluence - Math.round(points * 0.35));
      message = `Reinforced ${z.name} (+${points} Influence)`;
      return {
        ...z,
        influence: nextInf,
        rivalInfluence: cooledRival,
      };
    }

    // Rival zone: attack / flip calculation accounting for defenseBonus
    const effectiveDamage = Math.max(5, Math.round(points * (1 - Math.min(0.4, z.defenseBonus / 100))));
    const remaining = z.influence - effectiveDamage;
    if (remaining <= 0) {
      flipped = true;
      const overflow = Math.max(15, Math.abs(remaining) + 15);
      message = `Flipped ${z.name} from ${z.ownerClub}!`;
      return {
        ...z,
        ownership: 'player' as const,
        ownerClub: playerClub,
        ownerHandle: playerHandle,
        influence: overflow,
        rivalInfluence: Math.round(points * 0.4),
        lastFlippedAt: nowMs,
      };
    }

    message = `Pressured ${z.name} (-${effectiveDamage} rival hold)`;
    return {
      ...z,
      influence: remaining,
      rivalInfluence: z.rivalInfluence + effectiveDamage,
    };
  });

  return {
    zones: computeDefenseBonuses(updated),
    flipped,
    message,
    cost: points,
  };
}

export function buildClubLeaderboard(zones: HexZone[]): ClubStanding[] {
  const byClub: Record<string, ClubStanding> = {};
  for (const z of zones) {
    if (z.ownership === 'neutral') continue;
    if (!byClub[z.ownerClub]) {
      byClub[z.ownerClub] = {
        clubName: z.ownerClub,
        zonesOwned: 0,
        totalInfluence: 0,
        contestedZones: 0,
      };
    }
    byClub[z.ownerClub].zonesOwned += 1;
    byClub[z.ownerClub].totalInfluence += z.influence;
    if (z.contested) byClub[z.ownerClub].contestedZones += 1;
  }
  return Object.values(byClub).sort(
    (a, b) => b.zonesOwned - a.zonesOwned || b.totalInfluence - a.totalInfluence,
  );
}

export function getWeeklyResetCountdown(nowMs = Date.now()): { days: number; hours: number; minutes: number } {
  const now = new Date(nowMs);
  const nextMonday = new Date(now);
  const day = now.getUTCDay();
  const daysUntil = (8 - day) % 7 || 7;
  nextMonday.setUTCDate(now.getUTCDate() + daysUntil);
  nextMonday.setUTCHours(0, 0, 0, 0);
  const diffMs = Math.max(0, nextMonday.getTime() - nowMs);
  const days = Math.floor(diffMs / 86400000);
  const hours = Math.floor((diffMs % 86400000) / 3600000);
  const minutes = Math.floor((diffMs % 3600000) / 60000);
  return { days, hours, minutes };
}

export function createSeedHexZones(playerClub = 'Emerald Rooks', playerHandle = 'You'): HexZone[] {
  const now = Date.now();
  const specs: Array<{
    q: number;
    r: number;
    name: string;
    landmark: string;
    ownership: HexOwnership;
    ownerClub: string;
    ownerHandle: string;
    influence: number;
    rivalInfluence: number;
  }> = [
    { q: 0, r: 0, name: 'Plaza Central', landmark: 'Stone Chess Tables', ownership: 'player', ownerClub: playerClub, ownerHandle: playerHandle, influence: 120, rivalInfluence: 40 },
    { q: 1, r: 0, name: 'Market Square', landmark: 'Morning Roast Cafe', ownership: 'player', ownerClub: playerClub, ownerHandle: playerHandle, influence: 85, rivalInfluence: 62 },
    { q: 1, r: -1, name: 'Clocktower Row', landmark: 'Eastside Library', ownership: 'rival', ownerClub: 'Amber Knights', ownerHandle: 'Riya_K', influence: 95, rivalInfluence: 68 },
    { q: 0, r: -1, name: 'Botanic Gate', landmark: 'Conservatory Lawn', ownership: 'player', ownerClub: playerClub, ownerHandle: playerHandle, influence: 110, rivalInfluence: 25 },
    { q: -1, r: 0, name: 'Foundry Walk', landmark: 'Brickworks Atrium', ownership: 'neutral', ownerClub: 'Unclaimed', ownerHandle: 'Open', influence: 0, rivalInfluence: 0 },
    { q: -1, r: 1, name: 'Harbor Steps', landmark: 'Riverfront Pavilion', ownership: 'rival', ownerClub: 'Slate Gambit', ownerHandle: 'MarcusV', influence: 70, rivalInfluence: 20 },
    { q: 0, r: 1, name: 'South Commons', landmark: 'Bandstand Terrace', ownership: 'rival', ownerClub: 'Amber Knights', ownerHandle: 'Kai_T', influence: 60, rivalInfluence: 48 },
    { q: 2, r: -1, name: 'Cedar Ridge', landmark: 'Overlook Bench', ownership: 'neutral', ownerClub: 'Unclaimed', ownerHandle: 'Open', influence: 0, rivalInfluence: 0 },
    { q: 2, r: 0, name: 'Station Arcade', landmark: 'Concourse Hall', ownership: 'rival', ownerClub: 'Slate Gambit', ownerHandle: 'NadiaP', influence: 80, rivalInfluence: 55 },
    { q: 1, r: 1, name: 'Arts District', landmark: 'Sculpture Courtyard', ownership: 'neutral', ownerClub: 'Unclaimed', ownerHandle: 'Open', influence: 0, rivalInfluence: 0 },
    { q: -2, r: 1, name: 'Canal Bridge', landmark: 'Towpath Kiosk', ownership: 'neutral', ownerClub: 'Unclaimed', ownerHandle: 'Open', influence: 0, rivalInfluence: 0 },
    { q: -1, r: -1, name: 'University Quad', landmark: 'Oak Lawn Tables', ownership: 'rival', ownerClub: 'Amber Knights', ownerHandle: 'Dev_S', influence: 105, rivalInfluence: 72 },
  ];

  const baseZones: HexZone[] = specs.map((s, idx) => ({
    id: `hex_${s.q}_${s.r}`.replace(/-/g, 'n'),
    ...s,
    defenseBonus: 0,
    lastFlippedAt: now - (idx + 1) * 3600000 * 3,
    contested: false,
  }));

  return computeDefenseBonuses(baseZones);
}
