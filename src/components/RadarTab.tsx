import { useEffect, useMemo, useState } from 'react';
import { APIProvider, Map as GoogleMap, AdvancedMarker, Pin, useMap } from '@vis.gl/react-google-maps';
import { Compass, Eye, EyeOff, MapPin, Radar, ShieldCheck, Swords, Users } from 'lucide-react';
import { createSeedRadarNodes, type NearbyRadarNode } from '../engine/discoveryEngine';
import { executeBridgeCommand, LCS_BRIDGE_VERSION } from '../engine/bridge';
import type { BotTier } from '../engine/chessEngine';
import type { ScanRangeMeters } from '../lib/firebase';
import { TactileButton } from './TactilePrimitives';

const DEFAULT_CENTER = { lat: 37.7749, lng: -122.4194 };
const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

function MapZoomSync({ scanRangeMeters }: { scanRangeMeters: ScanRangeMeters }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.setZoom(scanRangeMeters === 500 ? 15 : scanRangeMeters === 5000 ? 12 : 13);
  }, [map, scanRangeMeters]);
  return null;
}

export function RadarTab({
  radarOptIn,
  onToggleOptIn,
  scanRangeMeters,
  onChangeScanRange,
  fuzzRadiusMeters,
  onChangeFuzzRadius,
  onChallenge,
  quotaExceeded,
}: {
  radarOptIn: boolean;
  onToggleOptIn: () => void;
  scanRangeMeters: ScanRangeMeters;
  onChangeScanRange: (range: ScanRangeMeters) => void;
  fuzzRadiusMeters: number;
  onChangeFuzzRadius: (r: number) => void;
  onChallenge: (name: string, elo: number, tier: BotTier['id']) => void;
  quotaExceeded: boolean;
}) {
  const [selectedKind, setSelectedKind] = useState<'all' | 'player' | 'table' | 'club'>('all');
  const [activeNode, setActiveNode] = useState<NearbyRadarNode | null>(null);

  const allNodes = useMemo(() => createSeedRadarNodes(), []);

  // Coordinate fuzzing computed strictly via JSON-RPC core engine bridge
  const fuzzedSelf = useMemo(() => {
    const resp = executeBridgeCommand({
      jsonrpc: '2.0',
      id: `fuzz-${fuzzRadiusMeters}`,
      version: LCS_BRIDGE_VERSION,
      method: 'radar.fuzzCoords',
      params: {
        lat: DEFAULT_CENTER.lat,
        lng: DEFAULT_CENTER.lng,
        radiusMeters: fuzzRadiusMeters,
        seedKey: 'local-player',
      },
    });
    return (resp.result as { lat: number; lng: number }) ?? DEFAULT_CENTER;
  }, [fuzzRadiusMeters]);

  // Range & category filtering computed strictly via JSON-RPC core engine bridge
  const nodes = useMemo<NearbyRadarNode[]>(() => {
    const resp = executeBridgeCommand({
      jsonrpc: '2.0',
      id: `filter-${scanRangeMeters}-${selectedKind}`,
      version: LCS_BRIDGE_VERSION,
      method: 'radar.filterNodes',
      params: {
        nodes: allNodes,
        scanRangeMeters,
        kind: selectedKind,
      },
    });
    const data = resp.result as { nodes?: NearbyRadarNode[] } | undefined;
    return data?.nodes ?? [];
  }, [allNodes, scanRangeMeters, selectedKind]);

  const mapMarkers = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        position: {
          lat: DEFAULT_CENTER.lat + node.offsetLat,
          lng: DEFAULT_CENTER.lng + node.offsetLng,
        },
      })),
    [nodes],
  );

  const suggestTier = (elo = 1200): BotTier['id'] => {
    if (elo < 900) return 'Scout';
    if (elo < 1200) return 'Knight';
    if (elo < 1500) return 'Tactician';
    return 'Grandmaster';
  };

  return (
    <div className="space-y-3">
      {/* Header Row */}
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-extrabold tracking-tight leading-tight">
            Proximity Radar
          </h2>
          <p className="text-[11px] font-mono-num text-[var(--ink-muted)] mt-0.5 truncate">
            {fuzzedSelf.lat}, {fuzzedSelf.lng} · ±{fuzzRadiusMeters}m fuzz
          </p>
        </div>
        <span className="text-[11px] font-mono-num font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
          {nodes.length} active
        </span>
      </div>

      {/* Explicit Dynamic Scan Range Toggle: 500m / 2km / 5km */}
      <div className="tactile-card rounded-2xl p-2 grid grid-cols-3 gap-1.5">
        <TactileButton
          size="sm"
          variant={scanRangeMeters === 500 ? 'emerald' : 'neutral'}
          onClick={() => onChangeScanRange(500)}
          className="w-full px-1.5"
        >
          <Radar size={13} />
          <span>500m</span>
        </TactileButton>
        <TactileButton
          size="sm"
          variant={scanRangeMeters === 2000 ? 'emerald' : 'neutral'}
          onClick={() => onChangeScanRange(2000)}
          className="w-full px-1.5"
        >
          <Radar size={13} />
          <span>2km</span>
        </TactileButton>
        <TactileButton
          size="sm"
          variant={scanRangeMeters === 5000 ? 'amber' : 'neutral'}
          onClick={() => onChangeScanRange(5000)}
          className="w-full px-1.5"
        >
          <Compass size={13} />
          <span>5km</span>
        </TactileButton>
      </div>

      {/* Fixed-Height Map Container (Zero Resize on Filter/Selection) */}
      <div className="tactile-card rounded-2xl overflow-hidden relative h-[280px] w-full shrink-0">
        {MAPS_API_KEY && !quotaExceeded ? (
          <APIProvider apiKey={MAPS_API_KEY} language="en" region="US">
            <div className="relative w-full h-[280px]">
              <GoogleMap
                defaultCenter={fuzzedSelf}
                defaultZoom={scanRangeMeters === 500 ? 15 : scanRangeMeters === 5000 ? 12 : 13}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                disableDefaultUI={true}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                <MapZoomSync scanRangeMeters={scanRangeMeters} />

                {/* Privacy-fuzzed player marker */}
                <AdvancedMarker
                  position={fuzzedSelf}
                  title={`Fuzzed zone (${fuzzRadiusMeters}m fuzz)`}
                >
                  <Pin background="#10B981" glyphColor="#042F2E" borderColor="#047857" />
                </AdvancedMarker>

                {/* Nearby players, tables, and clubs within scan range */}
                {mapMarkers.map((node) => {
                  const bg =
                    node.kind === 'player' ? '#10B981' : node.kind === 'table' ? '#F59E0B' : '#0F172A';
                  const border =
                    node.kind === 'player' ? '#047857' : node.kind === 'table' ? '#B45309' : '#334155';
                  return (
                    <AdvancedMarker
                      key={node.id}
                      position={node.position}
                      title={`${node.name} (${node.distanceMeters}m)`}
                      onClick={() => setActiveNode(node)}
                    >
                      <Pin background={bg} glyphColor="#FFFFFF" borderColor={border} />
                    </AdvancedMarker>
                  );
                })}
              </GoogleMap>

              {/* Non-blocking subtle emerald/amber radar sweep ring */}
              {radarOptIn && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                  <div
                    className={`rounded-full border-2 relative transition-transform ${
                      scanRangeMeters === 5000
                        ? 'w-56 h-56 border-amber-400/50'
                        : scanRangeMeters === 500
                          ? 'w-32 h-32 border-emerald-400/65'
                          : 'w-44 h-44 border-emerald-500/45'
                    }`}
                  >
                    <div
                      className="absolute inset-0 rounded-full animate-radar-sweep"
                      style={{
                        background:
                          scanRangeMeters === 5000
                            ? 'conic-gradient(from 0deg, rgba(245,158,11,0.22) 0deg, rgba(245,158,11,0) 70deg, transparent 360deg)'
                            : 'conic-gradient(from 0deg, rgba(16,185,129,0.24) 0deg, rgba(16,185,129,0) 70deg, transparent 360deg)',
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-1 rounded-lg bg-slate-950/75 text-white text-[10px] font-mono-num">
                {scanRangeMeters === 5000
                  ? 'Range: 5.0 km'
                  : scanRangeMeters === 500
                    ? 'Range: 500m'
                    : 'Range: 2.0 km'}
              </div>
            </div>
          </APIProvider>
        ) : (
          /* Tactile fallback radar view when Maps API key is unavailable or over quota */
          <div className="w-full h-[280px] bg-[#0d1929] text-white relative overflow-hidden flex items-center justify-center p-4">
            <div
              className={`relative rounded-full border flex items-center justify-center ${
                scanRangeMeters === 5000
                  ? 'w-56 h-56 border-amber-400/40'
                  : scanRangeMeters === 500
                    ? 'w-36 h-36 border-emerald-400/55'
                    : 'w-48 h-48 border-emerald-500/35'
              }`}
            >
              <div className="w-32 h-32 rounded-full border border-emerald-500/25" />
              <div className="w-16 h-16 rounded-full border border-emerald-500/35" />
              {radarOptIn && (
                <div
                  className="absolute inset-0 rounded-full animate-radar-sweep pointer-events-none"
                  style={{
                    background:
                      scanRangeMeters === 5000
                        ? 'conic-gradient(from 0deg, rgba(245,158,11,0.26) 0deg, rgba(245,158,11,0) 80deg, transparent 360deg)'
                        : 'conic-gradient(from 0deg, rgba(16,185,129,0.28) 0deg, rgba(16,185,129,0) 80deg, transparent 360deg)',
                  }}
                />
              )}
              <div className="absolute w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white shadow-md" />
              {nodes.map((n, idx) => {
                const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2 + 0.4;
                const ratio = Math.min(1, n.distanceMeters / scanRangeMeters);
                const dist = 28 + ratio * 66;
                const x = Math.cos(angle) * dist;
                const y = Math.sin(angle) * dist;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setActiveNode(n)}
                    style={{ transform: `translate(${x}px, ${y}px)` }}
                    className={`absolute px-1.5 py-0.5 rounded-md text-[9px] font-bold cursor-pointer border ${
                      n.kind === 'player'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : n.kind === 'table'
                          ? 'bg-amber-400 text-amber-950 border-amber-200'
                          : 'bg-slate-700 text-white border-slate-500'
                    }`}
                  >
                    {n.name.split(' ')[0]}
                  </button>
                );
              })}
            </div>
            <p className="absolute top-2.5 left-2.5 text-[10px] font-mono-num text-slate-200">
              {scanRangeMeters === 5000 ? '5.0 km' : scanRangeMeters === 500 ? '500m' : '2.0 km'} tactical radar
            </p>
            <p className="absolute bottom-2 left-2.5 right-2.5 text-[10px] text-slate-300 truncate">
              {quotaExceeded ? 'Maps quota reached — local overlay active.' : 'Privacy-fuzzed local radar active.'}
            </p>
          </div>
        )}

        {/* Selected Pin Floating Sheet inside Fixed Map Bounds */}
        {activeNode && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 tactile-card rounded-xl p-2.5 space-y-2 z-10 bg-[var(--card)]/95 backdrop-blur-md">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-sm truncate">{activeNode.name}</h3>
                <p className="text-[10px] text-[var(--ink-muted)] truncate">
                  {activeNode.subtitle} · {activeNode.distanceMeters}m
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveNode(null)}
                className="text-[10px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>
            <TactileButton
              size="sm"
              variant={activeNode.kind === 'table' ? 'amber' : 'emerald'}
              className="w-full"
              onClick={() =>
                onChallenge(
                  activeNode.name,
                  activeNode.elo ?? 1220,
                  suggestTier(activeNode.elo ?? 1220),
                )
              }
            >
              <Swords size={13} />
              <span>{activeNode.kind === 'player' ? 'Challenge Player' : 'Start Local Match'}</span>
            </TactileButton>
          </div>
        )}
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--card-alt)] border border-[var(--border)]">
        {(['all', 'player', 'table', 'club'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => setSelectedKind(kind)}
            className={`min-h-[34px] flex-1 px-2 text-[11px] font-semibold rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
              selectedKind === kind
                ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            {kind === 'all' ? 'All' : kind === 'player' ? 'Players' : kind === 'table' ? 'Tables' : 'Clubs'}
          </button>
        ))}
      </div>

      {/* Privacy Fuzz Radius Slider Card */}
      <div className="tactile-card rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-display font-bold text-sm">
            <ShieldCheck size={16} className="text-emerald-500" />
            <span>Location Privacy</span>
          </div>
          <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
            {radarOptIn ? 'Visible (Fuzzed)' : 'Stealth'}
          </span>
        </div>

        <TactileButton
          variant={radarOptIn ? 'emerald' : 'neutral'}
          size="sm"
          className="w-full"
          onClick={onToggleOptIn}
        >
          {radarOptIn ? <Eye size={14} /> : <EyeOff size={14} />}
          <span>{radarOptIn ? 'Beacon Opted In' : 'Enable Radar Visibility'}</span>
        </TactileButton>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--ink-muted)]">Privacy fuzz radius</span>
            <span className="font-mono-num font-bold">{fuzzRadiusMeters}m</span>
          </div>
          <input
            type="range"
            min={150}
            max={1200}
            step={50}
            value={fuzzRadiusMeters}
            onChange={(e) => onChangeFuzzRadius(Number(e.target.value))}
            className="w-full accent-emerald-500 cursor-pointer"
            aria-label="Privacy fuzz radius in meters"
          />
          <p className="text-[10px] font-mono-num text-[var(--ink-muted)]">
            Fuzzed coords: {fuzzedSelf.lat}, {fuzzedSelf.lng}
          </p>
        </div>
      </div>

      {/* Nearby Active Nodes List */}
      <div className="tactile-card rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center justify-between text-sm font-display font-bold">
          <span>
            Nearby ({scanRangeMeters === 5000 ? '5km' : scanRangeMeters === 500 ? '500m' : '2km'})
          </span>
          <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">{nodes.length} found</span>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {nodes.map((node) => (
            <button
              key={node.id}
              type="button"
              onClick={() => setActiveNode(node)}
              className="w-full text-left py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5 cursor-pointer hover:opacity-85 transition-opacity"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    node.kind === 'player'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : node.kind === 'table'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-[var(--card-alt)] text-[var(--ink)]'
                  }`}
                >
                  {node.kind === 'player' ? (
                    <Swords size={14} />
                  ) : node.kind === 'table' ? (
                    <MapPin size={14} />
                  ) : (
                    <Users size={14} />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{node.name}</p>
                  <p className="text-[10px] text-[var(--ink-muted)] truncate">
                    {node.distanceMeters >= 1000
                      ? `${(node.distanceMeters / 1000).toFixed(1)} km`
                      : `${node.distanceMeters}m`}{' '}
                    · {node.subtitle}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono-num font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                {node.elo ? node.elo : `${node.openSeats ?? 1} open`}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
