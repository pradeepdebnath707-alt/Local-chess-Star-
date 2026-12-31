import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bot,
  Compass,
  Copy,
  Flag,
  Radar,
  RotateCcw,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BOT_TIERS,
  calculateEloDelta,
  chooseAlphaMove,
  computeMaterialAdvantage,
  createStateFromFen,
  exportPgn,
  getCapturedPieces,
  getLegalMoves,
  idxToAlgebraic,
  stateToFen,
  tickClock,
  type BotTier,
  type ChessState,
  type PieceType,
} from '../engine/chessEngine';
import { executeBridgeCommand, LCS_BRIDGE_VERSION } from '../engine/bridge';
import { createSeedRadarNodes, type MatchmakingCandidate } from '../engine/discoveryEngine';
import type { ScanRangeMeters } from '../lib/firebase';
import { ChessPieceSvg } from './ChessPieces';
import { TactileButton } from './TactilePrimitives';
import { sfxCapture, sfxCheck, sfxMove, sfxVictory } from '../utils/sound';

export type PlayMode = 'quick' | 'ranked' | 'alpha';

export interface ActiveMatchConfig {
  mode: PlayMode;
  opponentName: string;
  opponentElo: number;
  botTier: BotTier['id'];
}

export interface MatchCompletedPayload {
  mode: PlayMode;
  opponentName: string;
  result: 'win' | 'loss' | 'draw';
  eloDelta: number;
  influenceEarned: number;
  xpEarned: number;
  amberEarned: number;
  pgn: string;
  fen: string;
}

function CapturedDock({
  pieces,
  color,
  advantage,
}: {
  pieces: PieceType[];
  color: 'w' | 'b';
  advantage: number;
}) {
  return (
    <div className="flex items-center gap-0.5 h-[18px] min-w-0 overflow-x-auto overflow-y-hidden pr-1">
      {pieces.length === 0 ? (
        <span className="text-[10px] text-[var(--ink-muted)] truncate leading-none">
          No captures yet
        </span>
      ) : (
        pieces.map((p, idx) => (
          <div
            key={`${p}-${idx}`}
            className="w-[14px] h-[14px] shrink-0 flex items-center justify-center overflow-hidden"
          >
            <ChessPieceSvg piece={{ color, type: p }} size="14px" />
          </div>
        ))
      )}
      {advantage > 0 && (
        <span className="ml-1 text-[10px] font-mono-num font-bold text-emerald-700 dark:text-emerald-400 shrink-0 leading-none">
          +{advantage}
        </span>
      )}
    </div>
  );
}

function formatClock(ms: number): string {
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function PlayTab({
  playerName,
  playerElo,
  matchConfig,
  onChangeMatchConfig,
  onMatchCompleted,
  onGoTerritory,
  scanRangeMeters,
  onChangeScanRange,
  alphaRank,
  soundMuted,
  onToggleMute,
  onToast,
}: {
  playerName: string;
  playerElo: number;
  matchConfig: ActiveMatchConfig;
  onChangeMatchConfig: (cfg: ActiveMatchConfig) => void;
  onMatchCompleted: (payload: MatchCompletedPayload) => void;
  onGoTerritory: () => void;
  scanRangeMeters: ScanRangeMeters;
  onChangeScanRange: (range: ScanRangeMeters) => void;
  alphaRank?: { rank: string; coachTone: string; progressPct: number };
  soundMuted: boolean;
  onToggleMute: () => void;
  onToast: (msg: string) => void;
}) {
  const [state, setState] = useState<ChessState>(() => createStateFromFen());
  const [selectedSq, setSelectedSq] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [promotionPending, setPromotionPending] = useState<{ from: number; to: number } | null>(null);
  const [whiteMs, setWhiteMs] = useState(300000);
  const [blackMs, setBlackMs] = useState(300000);
  const [clockRunning, setClockRunning] = useState(false);
  const [summary, setSummary] = useState<MatchCompletedPayload | null>(null);
  const [alphaHint, setAlphaHint] = useState<string>('');
  const [loadingHint, setLoadingHint] = useState(false);
  const [isQueuing, setIsQueuing] = useState(false);
  const [queueSeconds, setQueueSeconds] = useState(0);
  const completedRef = useRef(false);
  const bridgeSeqRef = useRef(0);

  const radarNodes = useMemo(() => createSeedRadarNodes(), []);

  const matchmakingCandidates = useMemo<MatchmakingCandidate[]>(() => {
    const res = executeBridgeCommand({
      jsonrpc: '2.0',
      id: `mm-${scanRangeMeters}-${playerElo}`,
      version: LCS_BRIDGE_VERSION,
      method: 'matchmaking.findCandidates',
      params: {
        nodes: radarNodes,
        radiusMeters: scanRangeMeters,
        playerElo,
        maxEloSpread: 600,
      },
    });
    const data = res.result as { candidates?: MatchmakingCandidate[] } | undefined;
    return data?.candidates ?? [];
  }, [radarNodes, scanRangeMeters, playerElo]);

  const executeMoveViaBridge = useCallback(
    (currentState: ChessState, from: number, to: number, promotion?: PieceType): ChessState | null => {
      bridgeSeqRef.current += 1;
      const res = executeBridgeCommand({
        jsonrpc: '2.0',
        id: `move-${bridgeSeqRef.current}`,
        version: LCS_BRIDGE_VERSION,
        method: 'chess.makeMove',
        params: { state: currentState, from, to, promotion },
      });
      if (res.error) return null;
      const data = res.result as { state?: ChessState } | undefined;
      return data?.state ?? null;
    },
    [],
  );

  const legalFromSelected = useMemo(() => {
    if (selectedSq === null || state.status !== 'playing') return [];
    return getLegalMoves(state, selectedSq);
  }, [selectedSq, state]);

  const lastMove = state.history[state.history.length - 1];
  const captured = useMemo(() => getCapturedPieces(state), [state]);
  const materialDiff = useMemo(() => computeMaterialAdvantage(state), [state]);

  const finishGame = useCallback(
    (finalState: ChessState, overrideWinner?: 'w' | 'b' | 'draw') => {
      if (completedRef.current) return;
      completedRef.current = true;
      setClockRunning(false);

      let result: 'win' | 'loss' | 'draw' = 'draw';
      if (overrideWinner === 'w') result = 'win';
      else if (overrideWinner === 'b') result = 'loss';
      else if (overrideWinner === 'draw') result = 'draw';
      else if (finalState.status === 'checkmate') {
        result = finalState.winner === 'w' ? 'win' : 'loss';
      }

      const score: 0 | 0.5 | 1 = result === 'win' ? 1 : result === 'loss' ? 0 : 0.5;
      const eloDelta =
        matchConfig.mode === 'ranked'
          ? calculateEloDelta(playerElo, matchConfig.opponentElo, score)
          : matchConfig.mode === 'alpha'
            ? Math.round(calculateEloDelta(playerElo, matchConfig.opponentElo, score) * 0.5)
            : 0;

      const influenceEarned = result === 'win' ? 35 : result === 'draw' ? 15 : 8;
      const xpEarned = result === 'win' ? 40 : result === 'draw' ? 20 : 12;
      const amberEarned = result === 'win' ? 24 : result === 'draw' ? 10 : 5;

      const payload: MatchCompletedPayload = {
        mode: matchConfig.mode,
        opponentName: matchConfig.opponentName,
        result,
        eloDelta,
        influenceEarned,
        xpEarned,
        amberEarned,
        pgn: exportPgn(finalState, playerName, matchConfig.opponentName),
        fen: stateToFen(finalState),
      };

      if (result === 'win') sfxVictory();
      setSummary(payload);
      onMatchCompleted(payload);
    },
    [matchConfig, onMatchCompleted, playerElo, playerName],
  );

  useEffect(() => {
    if (state.status !== 'playing' && !completedRef.current) {
      finishGame(state);
    }
  }, [state, finishGame]);

  useEffect(() => {
    if (!clockRunning || state.status !== 'playing') return;
    const timer = window.setInterval(() => {
      if (state.turn === 'w') {
        setWhiteMs((prev) => {
          const ticked = tickClock(prev, blackMs, 'w', 250);
          if (ticked.flagged === 'w') finishGame(state, 'b');
          return ticked.whiteMs;
        });
      } else {
        setBlackMs((prev) => {
          const ticked = tickClock(whiteMs, prev, 'b', 250);
          if (ticked.flagged === 'b') finishGame(state, 'w');
          return ticked.blackMs;
        });
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [clockRunning, state, whiteMs, blackMs, finishGame]);

  useEffect(() => {
    if (state.status !== 'playing' || state.turn !== 'b') return;
    const handle = window.setTimeout(() => {
      const botMove = chooseAlphaMove(state, matchConfig.botTier, state.history.length + 1);
      if (!botMove) return;
      const next = executeMoveViaBridge(state, botMove.from, botMove.to, botMove.promotion);
      if (!next) return;
      if (next.status === 'checkmate' || next.inCheck) sfxCheck();
      else if (botMove.captured) sfxCapture();
      else sfxMove();
      setState(next);
      setClockRunning(true);
    }, 480);
    return () => window.clearTimeout(handle);
  }, [state, matchConfig.botTier, executeMoveViaBridge]);

  const startNewGame = useCallback(
    (override?: ActiveMatchConfig) => {
      if (override) onChangeMatchConfig(override);
      completedRef.current = false;
      setState(createStateFromFen());
      setSelectedSq(null);
      setPromotionPending(null);
      setWhiteMs(300000);
      setBlackMs(300000);
      setClockRunning(false);
      setSummary(null);
      setAlphaHint('');
      setIsQueuing(false);
      setQueueSeconds(0);
    },
    [onChangeMatchConfig],
  );

  useEffect(() => {
    if (!isQueuing) return;
    const interval = window.setInterval(() => {
      setQueueSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isQueuing]);

  useEffect(() => {
    if (!isQueuing || queueSeconds < 2) return;
    if (matchmakingCandidates.length > 0) {
      const top = matchmakingCandidates[0];
      onToast(`Paired with ${top.name} (${top.distanceMeters}m · Elo ${top.elo}).`);
      startNewGame({
        mode: 'ranked',
        opponentName: top.name,
        opponentElo: top.elo,
        botTier: top.suggestedBotTier,
      });
    } else if (queueSeconds >= 4) {
      setIsQueuing(false);
      setQueueSeconds(0);
      onToast('No eligible players in range. Try widening radius to 2km or 5km.');
    }
  }, [isQueuing, queueSeconds, matchmakingCandidates, onToast, startNewGame]);

  const commitMove = (from: number, to: number, promotion?: PieceType) => {
    const next = executeMoveViaBridge(state, from, to, promotion);
    if (!next) return;
    const played = next.history[next.history.length - 1];
    if (next.status === 'checkmate' || next.inCheck) sfxCheck();
    else if (played?.captured) sfxCapture();
    else sfxMove();

    setState(next);
    setSelectedSq(null);
    setPromotionPending(null);
    setClockRunning(true);
  };

  const handleSquareClick = (sqIdx: number) => {
    if (state.status !== 'playing' || state.turn !== 'w') return;
    const piece = state.board[sqIdx];

    if (selectedSq !== null) {
      const matching = legalFromSelected.filter((m) => m.to === sqIdx);
      if (matching.length > 0) {
        const needsPromo = matching.some((m) => m.promotion);
        if (needsPromo) {
          setPromotionPending({ from: selectedSq, to: sqIdx });
        } else {
          commitMove(selectedSq, sqIdx);
        }
        return;
      }
    }

    if (piece && piece.color === 'w') {
      setSelectedSq(sqIdx === selectedSq ? null : sqIdx);
    } else {
      setSelectedSq(null);
    }
  };

  const requestAlphaHint = async () => {
    setLoadingHint(true);
    setAlphaHint('');
    try {
      const res = await fetch('/api/alpha/hint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fen: stateToFen(state),
          pgn: exportPgn(state, playerName, matchConfig.opponentName),
          alphaTier: matchConfig.botTier,
          result: summary ? summary.result : 'ongoing',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reach Alpha coach');
      setAlphaHint(data.hint);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Alpha hint unavailable right now.');
    } finally {
      setLoadingHint(false);
    }
  };

  const copyText = (label: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => onToast(`${label} copied.`));
  };

  const ranks = flipped ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const files = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <div className="space-y-2.5">
      {/* Compact Mode Selector Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-[var(--card-alt)] border border-[var(--border)] flex-1 min-w-0">
          {(
            [
              { id: 'quick', label: 'Quick', opp: 'Local Challenger', elo: 1220, tier: 'Knight' as BotTier['id'] },
              { id: 'ranked', label: 'Ranked', opp: 'Riya_K', elo: 1410, tier: 'Tactician' as BotTier['id'] },
              {
                id: 'alpha',
                label: 'Alpha AI',
                opp: `Alpha ${matchConfig.botTier}`,
                elo: BOT_TIERS.find((t) => t.id === matchConfig.botTier)?.elo ?? 750,
                tier: matchConfig.botTier,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                startNewGame({
                  mode: tab.id,
                  opponentName: tab.opp,
                  opponentElo: tab.elo,
                  botTier: tab.tier,
                })
              }
              className={`min-h-[34px] flex-1 px-2 text-[11px] font-semibold rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                matchConfig.mode === tab.id
                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label="Flip board"
            className="w-9 h-9 rounded-xl bg-[var(--card-alt)] border border-[var(--border)] flex items-center justify-center cursor-pointer hover:opacity-85"
          >
            <ArrowLeftRight size={14} />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label="Toggle sound"
            className="w-9 h-9 rounded-xl bg-[var(--card-alt)] border border-[var(--border)] flex items-center justify-center cursor-pointer hover:opacity-85"
          >
            {soundMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button
            type="button"
            onClick={() => startNewGame()}
            aria-label="New game"
            className="w-9 h-9 rounded-xl bg-[var(--card-alt)] border border-[var(--border)] flex items-center justify-center cursor-pointer hover:opacity-85"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* LOCKED VIEWPORT BOARD COLUMN: Fixed heights eliminate any resize on move */}
      <div className="space-y-2">
        {/* Opponent Clock Bar (Fixed 58px height) */}
        <div className="tactile-card rounded-2xl px-3 h-[58px] flex items-center justify-between gap-2 overflow-hidden shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              {matchConfig.mode === 'alpha' ? <Bot size={16} /> : <Swords size={16} />}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-display font-bold truncate leading-tight">
                {matchConfig.opponentName} · {matchConfig.opponentElo}
              </p>
              <CapturedDock
                pieces={captured.byBlack}
                color="w"
                advantage={materialDiff < 0 ? Math.abs(materialDiff) : 0}
              />
            </div>
          </div>
          <div
            className={`font-mono-num font-bold text-sm px-2.5 py-1 rounded-xl border shrink-0 ${
              state.turn === 'b' && state.status === 'playing'
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                : 'bg-[var(--card-alt)] border-[var(--border)]'
            }`}
          >
            {formatClock(blackMs)}
          </div>
        </div>

        {/* Fixed 1:1 Aspect Square 8x8 Chessboard (Exact 344×344 / 43×43 Pixel Lock) */}
        <div className="tactile-card rounded-2xl p-1.5 relative shrink-0 overflow-hidden">
          <div className="w-[344px] h-[344px] shrink-0 aspect-square mx-auto grid grid-cols-8 grid-rows-8 rounded-xl overflow-hidden border border-[var(--border)]">
            {ranks.map((r) =>
              files.map((f) => {
                const sqIdx = r * 8 + f;
                const piece = state.board[sqIdx];
                const isDark = (r + f) % 2 === 0;
                const isSelected = selectedSq === sqIdx;
                const isLastFrom = lastMove?.from === sqIdx;
                const isLastTo = lastMove?.to === sqIdx;
                const isKingChecked =
                  state.inCheck && piece?.type === 'k' && piece.color === state.turn;
                const legalTarget = legalFromSelected.find((m) => m.to === sqIdx);

                return (
                  <button
                    key={sqIdx}
                    type="button"
                    onClick={() => handleSquareClick(sqIdx)}
                    aria-label={`Square ${idxToAlgebraic(sqIdx)}`}
                    className="chess-square relative w-[43px] h-[43px] min-w-0 min-h-0 aspect-square overflow-hidden flex items-center justify-center shrink-0 cursor-pointer focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-emerald-400"
                    style={{
                      backgroundColor: isKingChecked
                        ? '#e11d48'
                        : isSelected
                          ? '#10b981'
                          : isLastFrom || isLastTo
                            ? isDark
                              ? '#8aa86a'
                              : '#d8df92'
                            : isDark
                              ? 'var(--board-dark)'
                              : 'var(--board-light)',
                    }}
                  >
                    {f === files[0] && (
                      <span
                        className={`absolute top-0.5 left-0.5 text-[8px] font-mono-num font-bold pointer-events-none leading-none ${
                          isDark ? 'text-white/65' : 'text-slate-700/65'
                        }`}
                      >
                        {r + 1}
                      </span>
                    )}
                    {r === ranks[7] && (
                      <span
                        className={`absolute bottom-0.5 right-0.5 text-[8px] font-mono-num font-bold pointer-events-none leading-none ${
                          isDark ? 'text-white/65' : 'text-slate-700/65'
                        }`}
                      >
                        {'abcdefgh'[f]}
                      </span>
                    )}

                    {piece && <ChessPieceSvg piece={piece} size="33px" />}

                    {legalTarget && !piece && (
                      <span className="w-[11px] h-[11px] rounded-full bg-slate-950/30 pointer-events-none shrink-0" />
                    )}
                    {legalTarget && piece && (
                      <span className="absolute inset-[3px] rounded-full border-[3px] border-amber-400/90 pointer-events-none" />
                    )}
                  </button>
                );
              }),
            )}
          </div>

          {promotionPending && (
            <div className="absolute inset-0 bg-slate-950/70 rounded-2xl flex items-center justify-center p-4 z-20">
              <div className="tactile-card rounded-2xl p-4 space-y-2.5 text-center">
                <h4 className="font-display font-bold text-sm">Promote Pawn</h4>
                <div className="grid grid-cols-4 gap-2">
                  {(['q', 'r', 'b', 'n'] as PieceType[]).map((promo) => (
                    <button
                      key={promo}
                      type="button"
                      onClick={() => commitMove(promotionPending.from, promotionPending.to, promo)}
                      className="w-12 h-12 rounded-xl bg-[var(--card-alt)] hover:bg-emerald-500/20 border border-[var(--border)] flex items-center justify-center cursor-pointer"
                    >
                      <ChessPieceSvg piece={{ color: 'w', type: promo }} size="36px" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Player Clock Bar (Fixed 58px height) */}
        <div className="tactile-card rounded-2xl px-3 h-[58px] flex items-center justify-between gap-2 overflow-hidden shrink-0">
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-xs font-display font-bold truncate leading-tight">
              {playerName} · {playerElo}
            </p>
            <CapturedDock
              pieces={captured.byWhite}
              color="b"
              advantage={materialDiff > 0 ? materialDiff : 0}
            />
          </div>
          <div
            className={`font-mono-num font-bold text-sm px-2.5 py-1 rounded-xl border shrink-0 ${
              state.turn === 'w' && state.status === 'playing'
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                : 'bg-[var(--card-alt)] border-[var(--border)]'
            }`}
          >
            {formatClock(whiteMs)}
          </div>
        </div>
      </div>

      {/* Match Status Strip (Fixed 52px height) */}
      <div className="tactile-card rounded-2xl px-3.5 h-[52px] flex items-center justify-between gap-2 overflow-hidden">
        <div className="min-w-0">
          <p className="text-[10px] text-[var(--ink-muted)] leading-none">Status</p>
          <p className="font-display font-bold text-xs truncate mt-0.5">
            {state.status === 'playing'
              ? state.turn === 'w'
                ? state.inCheck
                  ? 'Your turn — Check!'
                  : 'Your turn (White)'
                : `${matchConfig.opponentName} thinking...`
              : state.status === 'checkmate'
                ? `Checkmate — ${state.winner === 'w' ? 'Victory' : 'Defeat'}`
                : state.status === 'stalemate'
                  ? 'Draw by Stalemate'
                  : 'Draw'}
          </p>
        </div>
        {state.status === 'playing' && (
          <TactileButton variant="danger" size="sm" onClick={() => finishGame(state, 'b')}>
            <Flag size={13} />
            <span>Resign</span>
          </TactileButton>
        )}
      </div>

      {/* Matchmaking Queue Bound to Real-Time 500m / 2km / 5km Radius Filter */}
      <div className="tactile-card rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-display font-bold text-xs">
            <Radar size={14} className="text-emerald-500" />
            <span>Matchmaking Queue</span>
          </div>
          <span className="text-[10px] font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
            {matchmakingCandidates.length} in{' '}
            {scanRangeMeters === 5000 ? '5km' : scanRangeMeters === 500 ? '500m' : '2km'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <TactileButton
            size="sm"
            variant={scanRangeMeters === 500 ? 'emerald' : 'neutral'}
            onClick={() => onChangeScanRange(500)}
            className="px-1.5"
          >
            <Radar size={12} />
            <span>500m</span>
          </TactileButton>
          <TactileButton
            size="sm"
            variant={scanRangeMeters === 2000 ? 'emerald' : 'neutral'}
            onClick={() => onChangeScanRange(2000)}
            className="px-1.5"
          >
            <Radar size={12} />
            <span>2km</span>
          </TactileButton>
          <TactileButton
            size="sm"
            variant={scanRangeMeters === 5000 ? 'amber' : 'neutral'}
            onClick={() => onChangeScanRange(5000)}
            className="px-1.5"
          >
            <Compass size={12} />
            <span>5km</span>
          </TactileButton>
        </div>

        <TactileButton
          variant={isQueuing ? 'neutral' : 'emerald'}
          size="sm"
          className="w-full"
          onClick={() => {
            if (isQueuing) {
              setIsQueuing(false);
              setQueueSeconds(0);
            } else {
              setQueueSeconds(0);
              setIsQueuing(true);
            }
          }}
        >
          {isQueuing ? (
            <>
              <X size={13} />
              <span>Searching ({queueSeconds}s)...</span>
            </>
          ) : (
            <>
              <Swords size={13} />
              <span>Find Match</span>
            </>
          )}
        </TactileButton>

        <div className="space-y-1.5">
          {matchmakingCandidates.map((cand) => (
            <div
              key={cand.id}
              className="flex items-center justify-between gap-2 rounded-xl bg-[var(--card-alt)] border border-[var(--border)] px-2.5 py-2"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-display font-bold truncate">
                  {cand.name} · <span className="font-mono-num">{cand.elo}</span>
                </p>
                <p className="text-[10px] text-[var(--ink-muted)] truncate">
                  {cand.distanceMeters >= 1000
                    ? `${(cand.distanceMeters / 1000).toFixed(1)}km`
                    : `${cand.distanceMeters}m`}{' '}
                  · {cand.club}
                </p>
              </div>
              <TactileButton
                variant="amber"
                size="sm"
                onClick={() =>
                  startNewGame({
                    mode: 'ranked',
                    opponentName: cand.name,
                    opponentElo: cand.elo,
                    botTier: cand.suggestedBotTier,
                  })
                }
              >
                Play
              </TactileButton>
            </div>
          ))}
        </div>
      </div>

      {/* Alpha Sparring Tier Selector */}
      <div className="tactile-card rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-display font-bold text-xs">Alpha Sparring Tier</span>
          <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
            Elo {BOT_TIERS.find((t) => t.id === matchConfig.botTier)?.elo}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {BOT_TIERS.map((tier) => (
            <button
              key={tier.id}
              type="button"
              onClick={() =>
                startNewGame({
                  mode: 'alpha',
                  opponentName: `Alpha ${tier.label}`,
                  opponentElo: tier.elo,
                  botTier: tier.id,
                })
              }
              className={`min-h-[34px] px-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer truncate transition-colors ${
                matchConfig.botTier === tier.id
                  ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[var(--card-alt)] border-[var(--border)] text-[var(--ink)]'
              }`}
            >
              {tier.label}
            </button>
          ))}
        </div>
      </div>

      {/* Alpha Live Coach Hint Card */}
      <div className="tactile-card rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-display font-bold text-xs">
              <Sparkles size={14} className="text-amber-500 shrink-0" />
              <span className="truncate">
                Alpha Live Coach{alphaRank ? ` · ${alphaRank.rank}` : ''}
              </span>
            </div>
            {alphaRank && (
              <p className="text-[10px] text-[var(--ink-muted)] truncate mt-0.5">
                {alphaRank.coachTone}
              </p>
            )}
          </div>
          <TactileButton variant="amber" size="sm" disabled={loadingHint} onClick={requestAlphaHint}>
            <span>{loadingHint ? 'Thinking...' : 'Ask Hint'}</span>
          </TactileButton>
        </div>
        <p className="text-[11px] leading-relaxed text-[var(--ink-muted)] whitespace-pre-line">
          {alphaHint || 'Ask Alpha for a live tactical plan or post-game review.'}
        </p>
      </div>

      {/* Moves & Copy FEN/PGN */}
      <div className="tactile-card rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-display font-bold text-xs">Moves ({state.history.length})</span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => copyText('FEN', stateToFen(state))}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Copy size={11} /> FEN
            </button>
            <button
              type="button"
              onClick={() => copyText('PGN', exportPgn(state, playerName, matchConfig.opponentName))}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Copy size={11} /> PGN
            </button>
          </div>
        </div>
        <div className="max-h-32 overflow-y-auto rounded-xl bg-[var(--card-alt)] p-2.5 font-mono-num text-[11px] grid grid-cols-3 gap-y-1">
          {state.history.length === 0 ? (
            <span className="col-span-3 text-[var(--ink-muted)] font-sans">
              Tap a White piece to make your first move.
            </span>
          ) : (
            Array.from({ length: Math.ceil(state.history.length / 2) }).map((_, rowIdx) => {
              const wMove = state.history[rowIdx * 2];
              const bMove = state.history[rowIdx * 2 + 1];
              return (
                <div key={rowIdx} className="contents">
                  <span className="text-[var(--ink-muted)]">{rowIdx + 1}.</span>
                  <span className="font-semibold">{wMove?.san ?? ''}</span>
                  <span className="font-semibold text-[var(--ink-muted)]">{bMove?.san ?? ''}</span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Match Summary Modal scoped cleanly inside 390px locked frame */}
      {summary && (
        <div className="absolute inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="tactile-card rounded-3xl p-5 w-full max-w-[350px] space-y-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  summary.result === 'win'
                    ? 'bg-emerald-500 text-slate-950'
                    : summary.result === 'draw'
                      ? 'bg-amber-400 text-amber-950'
                      : 'bg-[var(--card-alt)] text-[var(--ink)]'
                }`}
              >
                <Trophy size={22} />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-xl font-extrabold">
                  {summary.result === 'win' ? 'Victory!' : summary.result === 'draw' ? 'Solid Draw' : 'Tough Loss'}
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)] truncate">
                  vs {summary.opponentName} · {summary.mode.toUpperCase()}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-[var(--card-alt)] p-2">
                <span className="text-[10px] text-[var(--ink-muted)] block">Elo</span>
                <span className="font-mono-num font-bold text-xs">
                  {summary.eloDelta >= 0 ? `+${summary.eloDelta}` : summary.eloDelta}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--card-alt)] p-2">
                <span className="text-[10px] text-[var(--ink-muted)] block">IP</span>
                <span className="font-mono-num font-bold text-xs text-emerald-600 dark:text-emerald-400">
                  +{summary.influenceEarned}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--card-alt)] p-2">
                <span className="text-[10px] text-[var(--ink-muted)] block">XP</span>
                <span className="font-mono-num font-bold text-xs">+{summary.xpEarned}</span>
              </div>
              <div className="rounded-xl bg-[var(--card-alt)] p-2">
                <span className="text-[10px] text-[var(--ink-muted)] block">Amber</span>
                <span className="font-mono-num font-bold text-xs text-amber-600 dark:text-amber-400">
                  +{summary.amberEarned}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <TactileButton variant="emerald" size="sm" onClick={() => startNewGame()}>
                Play Again
              </TactileButton>
              <TactileButton variant="amber" size="sm" onClick={onGoTerritory}>
                Spend IP
              </TactileButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
