import { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Shield, Trophy, Zap } from 'lucide-react';
import {
  axialToPixel,
  buildClubLeaderboard,
  getWeeklyResetCountdown,
  type HexZone,
} from '../engine/territoryEngine';
import { TactileButton } from './TactilePrimitives';

const KING_ART = '/src/assets/images/territory_king_piece_1798700194016.jpg';

function hexCornerPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export function TerritoryTab({
  zones,
  influencePoints,
  playerClub,
  onSpendInfluence,
}: {
  zones: HexZone[];
  influencePoints: number;
  playerClub: string;
  onSpendInfluence: (zoneId: string, amount: number) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(zones[0]?.id ?? '');
  const [spendAmount, setSpendAmount] = useState<number>(20);

  const selectedZone = zones.find((z) => z.id === selectedId) ?? zones[0];
  const standings = useMemo(() => buildClubLeaderboard(zones), [zones]);
  const resetCountdown = useMemo(() => getWeeklyResetCountdown(), []);

  const ownedCount = zones.filter((z) => z.ownership === 'player').length;
  const contestedCount = zones.filter((z) => z.contested).length;

  const HEX_SIZE = 48;
  const positioned = useMemo(() => {
    return zones.map((z) => {
      const p = axialToPixel(z.q, z.r, HEX_SIZE);
      return { zone: z, x: p.x + 250, y: p.y + 185 };
    });
  }, [zones]);

  return (
    <div className="space-y-3.5">
      {/* Header Row */}
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-extrabold tracking-tight leading-tight">
            Territory Wars
          </h2>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 truncate">
            {ownedCount} owned · {contestedCount} contested · Reset {resetCountdown.days}d {resetCountdown.hours}h
          </p>
        </div>
        <div className="text-right shrink-0">
          <span className="text-[10px] text-[var(--ink-muted)] block leading-none">Influence</span>
          <span className="font-mono-num font-bold text-base text-emerald-700 dark:text-emerald-400">
            {influencePoints} IP
          </span>
        </div>
      </div>

      {/* Fixed-Aspect Hex Grid Canvas */}
      <div className="tactile-card rounded-2xl p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Shield size={12} className="text-emerald-500" />
              Owned
            </span>
            <span className="inline-flex items-center gap-1">
              <AlertTriangle size={12} className="text-amber-500" />
              Contested
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono-num">
            <Clock size={11} className="text-amber-500" />
            {resetCountdown.days}d
          </span>
        </div>

        <div className="w-full h-[230px] flex items-center justify-center overflow-hidden rounded-xl bg-[var(--card-alt)]/50">
          <svg viewBox="0 0 540 370" className="w-full h-full select-none" role="img" aria-label="Hex-zone territory map">
            {positioned.map(({ zone, x, y }) => {
              const isSelected = selectedZone?.id === zone.id;
              const fill = zone.contested
                ? '#F59E0B'
                : zone.ownership === 'player'
                  ? '#10B981'
                  : zone.ownership === 'rival'
                    ? '#334155'
                    : 'var(--card-alt)';
              const stroke = isSelected
                ? '#FFFFFF'
                : zone.contested
                  ? '#B45309'
                  : zone.ownership === 'player'
                    ? '#047857'
                    : 'var(--border)';
              const textColor =
                zone.ownership === 'neutral' ? 'var(--ink)' : zone.contested ? '#451A03' : '#FFFFFF';

              return (
                <g
                  key={zone.id}
                  onClick={() => setSelectedId(zone.id)}
                  className={`cursor-pointer ${zone.contested ? 'animate-contested-hex' : ''}`}
                >
                  <polygon
                    points={hexCornerPoints(x, y, HEX_SIZE - 3)}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected ? 4 : 2.5}
                    strokeLinejoin="round"
                  />
                  <text
                    x={x}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={textColor}
                    style={{ fontFamily: 'Outfit, sans-serif' }}
                  >
                    {zone.name.split(' ')[0]}
                  </text>
                  <text
                    x={x}
                    y={y + 11}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={textColor}
                    style={{ fontFamily: 'JetBrains Mono, monospace' }}
                  >
                    {zone.ownership === 'neutral'
                      ? 'OPEN'
                      : zone.contested
                        ? `! ${zone.influence}`
                        : `${zone.influence}`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Selected Hex Inspector */}
      {selectedZone && (
        <div className="tactile-card rounded-2xl overflow-hidden">
          <div className="relative h-24 w-full overflow-hidden bg-slate-900">
            <img
              src={KING_ART}
              alt="Emerald carved chess king on hexagonal basalt tile"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
            <div className="absolute bottom-2.5 left-3.5 right-3.5 text-white">
              <p className="text-[11px] text-emerald-300 font-semibold leading-none">
                {selectedZone.contested
                  ? 'Contested Zone'
                  : selectedZone.ownership === 'player'
                    ? 'Owned Territory'
                    : selectedZone.ownership === 'rival'
                      ? 'Rival Hold'
                      : 'Unclaimed Block'}
              </p>
              <h3 className="font-display font-bold text-base leading-tight mt-0.5 truncate">
                {selectedZone.name}
              </h3>
            </div>
          </div>

          <div className="p-3.5 space-y-3">
            <p className="text-[11px] text-[var(--ink-muted)] truncate">
              {selectedZone.landmark} · Holder: {selectedZone.ownerClub}
            </p>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[var(--card-alt)] p-2">
                <span className="text-[10px] text-[var(--ink-muted)] block">Hold</span>
                <span className="font-mono-num font-bold text-xs">{selectedZone.influence}</span>
              </div>
              <div className="rounded-xl bg-[var(--card-alt)] p-2">
                <span className="text-[10px] text-[var(--ink-muted)] block">Pressure</span>
                <span className="font-mono-num font-bold text-xs">{selectedZone.rivalInfluence}</span>
              </div>
              <div className="rounded-xl bg-[var(--card-alt)] p-2">
                <span className="text-[10px] text-[var(--ink-muted)] block">Defense</span>
                <span className="font-mono-num font-bold text-xs">+{selectedZone.defenseBonus}%</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[20, 40, 80].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setSpendAmount(amt)}
                  className={`min-h-[36px] rounded-xl text-xs font-mono-num font-bold border cursor-pointer transition-colors ${
                    spendAmount === amt
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--card-alt)] border-[var(--border)] text-[var(--ink)]'
                  }`}
                >
                  {amt} IP
                </button>
              ))}
            </div>

            <TactileButton
              variant={selectedZone.ownership === 'player' ? 'emerald' : 'amber'}
              size="sm"
              className="w-full"
              disabled={influencePoints < spendAmount}
              onClick={() => onSpendInfluence(selectedZone.id, spendAmount)}
            >
              <Zap size={15} />
              <span>
                {selectedZone.ownership === 'neutral'
                  ? `Claim Zone (${spendAmount} IP)`
                  : selectedZone.ownership === 'player'
                    ? `Reinforce (${spendAmount} IP)`
                    : `Attack / Flip (${spendAmount} IP)`}
              </span>
            </TactileButton>
          </div>
        </div>
      )}

      {/* Club Standings */}
      <div className="tactile-card rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center gap-2 font-display font-bold text-sm">
          <Trophy size={15} className="text-amber-500" />
          <span>Local Club Standings</span>
        </div>
        <div className="divide-y divide-[var(--border)]">
          {standings.map((club, idx) => (
            <div key={club.clubName} className="py-2 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono-num font-bold text-[var(--ink-muted)] w-4">{idx + 1}.</span>
                <span
                  className={`font-semibold truncate ${
                    club.clubName === playerClub ? 'text-emerald-700 dark:text-emerald-400' : ''
                  }`}
                >
                  {club.clubName}
                </span>
              </div>
              <span className="font-mono-num font-bold shrink-0">
                {club.zonesOwned} hex · {club.totalInfluence} IP
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
