import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Bell,
  Check,
  CheckCircle2,
  Cloud,
  Crown,
  Download,
  ExternalLink,
  Eye,
  Flame,
  Lightbulb,
  LogOut,
  MessageSquare,
  Moon,
  Search,
  Send,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  computeMasteryBars,
  COSMETIC_SHOP,
  resolveAlphaMood,
  resolveAlphaTier,
  resolveLeague,
  VERIFIED_PUZZLES,
} from '../engine/progressionEngine';
import {
  algebraicToIdx,
  createStateFromFen,
  makeMove,
  makeUciMove,
  type ChessState,
} from '../engine/chessEngine';
import { runAllEngineTests, type EngineTestResult } from '../engine/engineTests';
import { executeBridgeCommand, LCS_BRIDGE_VERSION } from '../engine/bridge';
import {
  getRelationshipLabel,
  type PeerProfile,
  type SocialAction,
  type SocialCounts,
} from '../engine/socialEngine';
import { ANDROID_SPEC_FILES, downloadAndroidSpecZip } from '../android/specGenerator';
import type {
  AvatarAssets,
  AvatarColorway,
  AvatarRig,
  DirectMessageItem,
  FacialSculptState,
  PrivacyControls,
  SavedResearchItem,
  SocialGraphState,
} from '../lib/firebase';
import { ChessPieceSvg } from './ChessPieces';
import { ProgressRing, TactileButton } from './TactilePrimitives';

const ALPHA_YOUNG = '/src/assets/images/alpha_spark_scout_1798700192638.jpg';
const ALPHA_ELDER = '/src/assets/images/alpha_grandmaster_1798700192471.jpg';

interface SearchResultPayload {
  topic: string;
  reportMarkdown: string;
  thoughtSteps: string[];
  searchQueries: string[];
  citations: Array<{ title: string; url: string }>;
  modelUsed: string;
}

const PRIVACY_TOGGLE_DEFS: Array<{
  key: keyof PrivacyControls;
  label: string;
  icon: typeof Eye;
}> = [
  { key: 'discoverable', label: 'Discoverable', icon: Eye },
  { key: 'exactClub', label: 'Exact Club', icon: Shield },
  { key: 'autoAcceptFriends', label: 'Auto-Accept Friends', icon: Users },
  { key: 'matchAlerts', label: 'Match Alerts', icon: Bell },
];

const AVATAR_ASSET_DEFS: Array<{
  key: keyof AvatarAssets;
  label: string;
  slot: string;
}> = [
  { key: 't2Fox', label: 'T2 Fox', slot: 'Crown Ears' },
  { key: 'varsityJacket', label: 'Varsity Jacket', slot: 'Torso Layer' },
  { key: 'cyberVisor', label: 'Cyber Visor', slot: 'Optical Band' },
];

const OPENING_OPTIONS = [
  'Sicilian Defense',
  'London System',
  'Queen’s Gambit',
  'Italian Game',
  'Caro-Kann',
  'French Defense',
];

const TIME_CONTROL_OPTIONS = ['1+0', '3+2', '5+3', '10+0', '15+10'];

const COLORWAY_MAP: Record<
  AvatarColorway,
  { label: string; primary: string; secondary: string; trim: string; ink: string }
> = {
  emerald: { label: 'Emerald', primary: '#10B981', secondary: '#047857', trim: '#F59E0B', ink: '#042F2E' },
  amber: { label: 'Amber', primary: '#F59E0B', secondary: '#B45309', trim: '#10B981', ink: '#451A03' },
  obsidian: { label: 'Obsidian', primary: '#1E293B', secondary: '#0F172A', trim: '#10B981', ink: '#F8FAFC' },
  crimson: { label: 'Crimson', primary: '#E11D48', secondary: '#9F1239', trim: '#F59E0B', ink: '#FFF1F2' },
  ivory: { label: 'Ivory', primary: '#F1F5F9', secondary: '#94A3B8', trim: '#047857', ink: '#0F172A' },
};

const FACIAL_SLIDER_DEFS: Array<{ key: keyof FacialSculptState; label: string }> = [
  { key: 'brows', label: 'Brows' },
  { key: 'lips', label: 'Lips' },
  { key: 'nose', label: 'Nose' },
  { key: 'jawline', label: 'Jawline' },
];

export function ProfileTab({
  playerName,
  clubName,
  elo,
  wins,
  losses,
  draws,
  dailyXp,
  dailyGoal,
  streak,
  freezeShields,
  amber,
  alphaXp,
  equippedGear,
  unlockedGear,
  solvedPuzzleIds,
  hexesOwned,
  lastResult,
  theme,
  privacyControls,
  onTogglePrivacy,
  avatarAssets,
  onToggleAvatarAsset,
  avatarRig,
  onChangeAvatarRig,
  avatarColorway,
  onChangeAvatarColorway,
  facialSculpt,
  onChangeFacialSculpt,
  bio,
  onChangeBio,
  favoriteOpenings,
  onToggleOpening,
  preferredTimeControls,
  onToggleTimeControl,
  otpVerified,
  onOpenOtpGate,
  alphaRank,
  peers,
  onSocialAction,
  socialGraph,
  onToggleFollow,
  onToggleConnect,
  onChallengePeer,
  messages,
  onSendMessage,
  onToggleTheme,
  signedInUser,
  onSignOut,
  onBuyGear,
  onEquipGear,
  onBuyFreezeShield,
  onSolvePuzzle,
  savedResearch,
  onSaveResearch,
  onDeleteResearch,
  onToast,
}: {
  playerName: string;
  clubName: string;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
  dailyXp: number;
  dailyGoal: number;
  streak: number;
  freezeShields: number;
  amber: number;
  alphaXp: number;
  equippedGear: string;
  unlockedGear: string[];
  solvedPuzzleIds: string[];
  hexesOwned: number;
  lastResult: 'win' | 'loss' | 'draw' | null;
  theme: 'light' | 'dark';
  privacyControls: PrivacyControls;
  onTogglePrivacy: (key: keyof PrivacyControls) => void;
  avatarAssets: AvatarAssets;
  onToggleAvatarAsset: (key: keyof AvatarAssets) => void;
  avatarRig: AvatarRig;
  onChangeAvatarRig: (rig: AvatarRig) => void;
  avatarColorway: AvatarColorway;
  onChangeAvatarColorway: (cw: AvatarColorway) => void;
  facialSculpt: FacialSculptState;
  onChangeFacialSculpt: (next: FacialSculptState) => void;
  bio: string;
  onChangeBio: (bio: string) => void;
  favoriteOpenings: string[];
  onToggleOpening: (opening: string) => void;
  preferredTimeControls: string[];
  onToggleTimeControl: (tc: string) => void;
  otpVerified: boolean;
  onOpenOtpGate: () => void;
  alphaRank: { rank: string; coachTone: string; progressPct: number; minElo: number; maxElo: number };
  peers: PeerProfile[];
  onSocialAction: (peerId: string, action: SocialAction) => void;
  socialGraph: SocialGraphState;
  onToggleFollow: () => void;
  onToggleConnect: () => void;
  onChallengePeer: (peerName?: string, peerElo?: number) => void;
  messages: DirectMessageItem[];
  onSendMessage: (peerName: string, body: string) => Promise<void>;
  onToggleTheme: () => void;
  signedInUser: { uid: string; displayName: string | null; email: string | null } | null;
  onSignOut: () => void;
  onBuyGear: (gearId: string, cost: number) => void;
  onEquipGear: (gearId: string) => void;
  onBuyFreezeShield: () => void;
  onSolvePuzzle: (puzzleId: string, xp: number, amberGain: number) => void;
  savedResearch: SavedResearchItem[];
  onSaveResearch: (topic: string, markdown: string) => Promise<void>;
  onDeleteResearch: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [section, setSection] = useState<'alpha' | 'progression' | 'specs'>('alpha');
  const [socialTab, setSocialTab] = useState<'followers' | 'following' | 'mutuals' | 'requests'>('requests');
  const [messagePeer, setMessagePeer] = useState('Riya_K');
  const [messageDrawerOpen, setMessageDrawerOpen] = useState(false);
  const [draftMessage, setDraftMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Alpha Web-Grounded Research state
  const [researchTopic, setResearchTopic] = useState('Best counter to London System for 1200 Elo players');
  const [researching, setResearching] = useState(false);
  const [researchError, setResearchError] = useState('');
  const [activeReport, setActiveReport] = useState<SearchResultPayload | null>(null);

  // Interactive Micro-Puzzle state
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const currentPuzzle = VERIFIED_PUZZLES[puzzleIdx] ?? VERIFIED_PUZZLES[0];
  const [puzzleState, setPuzzleState] = useState<ChessState>(() => createStateFromFen(currentPuzzle.fen));
  const [puzzleSelected, setPuzzleSelected] = useState<number | null>(null);
  const [puzzleHintLevel, setPuzzleHintLevel] = useState(0);
  const [puzzleStatus, setPuzzleStatus] = useState<'playing' | 'solved' | 'wrong'>('playing');

  // Engine QA Runner state
  const [qaResults, setQaResults] = useState<EngineTestResult[] | null>(null);
  const [previewSpecPath, setPreviewSpecPath] = useState(ANDROID_SPEC_FILES[0].path);

  const alphaSpec = resolveAlphaTier(alphaXp);
  const mood = resolveAlphaMood(lastResult, streak);
  const league = resolveLeague(elo);
  const masteryBars = useMemo(
    () => computeMasteryBars(wins, solvedPuzzleIds.length, hexesOwned),
    [wins, solvedPuzzleIds.length, hexesOwned],
  );

  const alphaArt =
    alphaSpec.tier === 'Tactician' ||
    alphaSpec.tier === 'Grandmaster' ||
    alphaSpec.tier === 'Star Sovereign'
      ? ALPHA_ELDER
      : ALPHA_YOUNG;

  const socialCounts = useMemo<SocialCounts>(() => {
    const resp = executeBridgeCommand({
      jsonrpc: '2.0',
      id: 'social-counts',
      version: LCS_BRIDGE_VERSION,
      method: 'social.computeCounts',
      params: { peers },
    });
    return (
      (resp.result as SocialCounts) ?? {
        followers: 0,
        following: 0,
        mutuals: 0,
        connected: 0,
        pendingRequests: 0,
      }
    );
  }, [peers]);

  const filteredPeers = useMemo(() => {
    if (socialTab === 'followers') return peers.filter((p) => p.followsYou);
    if (socialTab === 'following') return peers.filter((p) => p.isFollowing);
    if (socialTab === 'mutuals') return peers.filter((p) => p.isFollowing && p.followsYou);
    return peers.filter(
      (p) => p.connectionStatus === 'incoming_pending' || p.connectionStatus === 'outgoing_pending',
    );
  }, [peers, socialTab]);

  const palette = COLORWAY_MAP[avatarColorway];
  const rigShoulderSpread = avatarRig === 'male' ? 14 : avatarRig === 'female' ? -10 : 0;
  const rigJawWidth = avatarRig === 'male' ? 6 : avatarRig === 'female' ? -6 : 0;

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftMessage.trim() || sendingMsg) return;
    setSendingMsg(true);
    try {
      await onSendMessage(messagePeer, draftMessage.trim());
      setDraftMessage('');
    } finally {
      setSendingMsg(false);
    }
  };

  const runAlphaResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!researchTopic.trim()) return;
    setResearching(true);
    setResearchError('');
    setActiveReport(null);
    try {
      const res = await fetch('/api/alpha/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: researchTopic.trim(),
          playerElo: elo,
          clubName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Research request failed.');
      setActiveReport(data);
      await onSaveResearch(data.topic, data.reportMarkdown);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Unable to complete Alpha research.');
    } finally {
      setResearching(false);
    }
  };

  const selectPuzzle = (idx: number) => {
    const pz = VERIFIED_PUZZLES[idx];
    setPuzzleIdx(idx);
    setPuzzleState(createStateFromFen(pz.fen));
    setPuzzleSelected(null);
    setPuzzleHintLevel(0);
    setPuzzleStatus(solvedPuzzleIds.includes(pz.id) ? 'solved' : 'playing');
  };

  const handlePuzzleSquare = (sqIdx: number) => {
    if (puzzleStatus === 'solved') return;
    const piece = puzzleState.board[sqIdx];
    if (puzzleSelected === null) {
      if (piece && piece.color === 'w') setPuzzleSelected(sqIdx);
      return;
    }
    if (puzzleSelected === sqIdx) {
      setPuzzleSelected(null);
      return;
    }
    const targetFrom = algebraicToIdx(currentPuzzle.solutionUci.slice(0, 2));
    const targetTo = algebraicToIdx(currentPuzzle.solutionUci.slice(2, 4));
    const attempt = makeMove(puzzleState, puzzleSelected, sqIdx);
    if (!attempt) {
      if (piece && piece.color === 'w') setPuzzleSelected(sqIdx);
      return;
    }
    if (puzzleSelected === targetFrom && sqIdx === targetTo) {
      const solvedState = makeUciMove(puzzleState, currentPuzzle.solutionUci) ?? attempt;
      setPuzzleState(solvedState);
      setPuzzleStatus('solved');
      setPuzzleSelected(null);
      onSolvePuzzle(currentPuzzle.id, currentPuzzle.xpReward, currentPuzzle.amberReward);
    } else {
      setPuzzleStatus('wrong');
      setPuzzleSelected(null);
      window.setTimeout(() => setPuzzleStatus('playing'), 900);
    }
  };

  const handleDownloadSpecs = async () => {
    await downloadAndroidSpecZip();
    onToast('Downloaded local-chess-star-android-specs.zip');
  };

  const activeSpecFile =
    ANDROID_SPEC_FILES.find((f) => f.path === previewSpecPath) ?? ANDROID_SPEC_FILES[0];

  return (
    <div className="space-y-3.5">
      {/* PROFILE HEADER: Identity + 4 Privacy & Graph Toggles + 4 Linked Actions */}
      <div className="tactile-card rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-emerald-500 shrink-0 bg-[#0d1929]">
              <img
                src={alphaArt}
                alt={`Alpha companion at ${alphaSpec.tier} tier`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-extrabold truncate leading-tight">
                {playerName}
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">
                {privacyControls.exactClub ? clubName : 'Hidden Club'} · Elo {elo} · {league.tier}
              </p>
              <p className="text-[10px] font-mono-num text-[var(--ink-muted)] truncate">
                {socialGraph.followerCount} followers · {socialGraph.connectionCount} connections · {wins}W/{losses}L/{draws}D
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="w-9 h-9 rounded-xl bg-[var(--card-alt)] border border-[var(--border)] flex items-center justify-center cursor-pointer"
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            {signedInUser ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="w-9 h-9 rounded-xl bg-[var(--card-alt)] border border-[var(--border)] flex items-center justify-center cursor-pointer"
              >
                <LogOut size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenOtpGate}
                aria-label="Verify and Sync with Google"
                title={otpVerified ? 'Sync with Google' : 'Verify 4-digit OTP & Sync'}
                className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 border border-emerald-700 flex items-center justify-center cursor-pointer"
              >
                <Cloud size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Alpha Rank (Pawn -> King) Progress Strip */}
        <div className="rounded-xl bg-[var(--card-alt)] border border-[var(--border)] px-3 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-display font-bold text-emerald-700 dark:text-emerald-400">
              Alpha Rank: {alphaRank.rank}
            </span>
            <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
              {otpVerified ? 'OTP Verified' : 'Sync Locked'}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--card)] overflow-hidden">
            <div
              className="h-full bg-amber-400 rounded-full"
              style={{ width: `${alphaRank.progressPct}%` }}
            />
          </div>
          <p className="text-[10px] text-[var(--ink-muted)] truncate">{alphaRank.coachTone}</p>
        </div>

        {/* Editable Bio */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <label htmlFor="profile-bio" className="font-display font-bold text-[var(--ink-muted)]">
              Bio
            </label>
            <span className="font-mono-num text-[var(--ink-muted)]">{bio.length}/200</span>
          </div>
          <textarea
            id="profile-bio"
            rows={2}
            maxLength={200}
            value={bio}
            onChange={(e) => onChangeBio(e.target.value)}
            placeholder="Share your club style and blitz availability..."
            className="w-full rounded-xl px-2.5 py-2 bg-[var(--card-alt)] border border-[var(--border)] text-[11px] text-[var(--ink)] resize-none focus:outline-2 focus:outline-emerald-500"
          />
        </div>

        {/* Favorite Openings */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-display font-bold text-[var(--ink-muted)]">
            Favorite Openings
          </p>
          <div className="flex flex-wrap gap-1">
            {OPENING_OPTIONS.map((op) => {
              const active = favoriteOpenings.includes(op);
              return (
                <button
                  key={op}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleOpening(op)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                      : 'bg-[var(--card-alt)] border-[var(--border)] text-[var(--ink-muted)]'
                  }`}
                >
                  {op}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Time Controls */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-display font-bold text-[var(--ink-muted)]">
            Preferred Time Controls
          </p>
          <div className="grid grid-cols-5 gap-1">
            {TIME_CONTROL_OPTIONS.map((tc) => {
              const active = preferredTimeControls.includes(tc);
              return (
                <button
                  key={tc}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleTimeControl(tc)}
                  className={`min-h-[30px] rounded-lg text-[10px] font-mono-num font-bold border cursor-pointer transition-colors ${
                    active
                      ? 'bg-amber-400 text-amber-950 border-amber-600'
                      : 'bg-[var(--card-alt)] border-[var(--border)] text-[var(--ink-muted)]'
                  }`}
                >
                  {tc}
                </button>
              );
            })}
          </div>
        </div>

        {/* Verify & Sync CTA when signed out */}
        {!signedInUser && (
          <TactileButton
            variant="emerald"
            size="sm"
            className="w-full"
            onClick={onOpenOtpGate}
          >
            <Cloud size={14} />
            <span>{otpVerified ? 'Sync Google Account' : 'Verify & Sync (4-Digit OTP)'}</span>
          </TactileButton>
        )}

        {/* 4 Explicit Action Buttons: Follow, Connect, Challenge, Message */}
        <div className="grid grid-cols-4 gap-1.5">
          <TactileButton
            size="sm"
            variant={socialGraph.following ? 'emerald' : 'neutral'}
            onClick={onToggleFollow}
            className="px-1.5 min-h-[40px] flex-col gap-0.5 py-1.5"
          >
            {socialGraph.following ? <Check size={13} /> : <UserPlus size={13} />}
            <span className="text-[10px] leading-none">
              {socialGraph.following ? 'Following' : 'Follow'}
            </span>
          </TactileButton>
          <TactileButton
            size="sm"
            variant={socialGraph.connected ? 'emerald' : 'neutral'}
            onClick={onToggleConnect}
            className="px-1.5 min-h-[40px] flex-col gap-0.5 py-1.5"
          >
            <UserCheck size={13} />
            <span className="text-[10px] leading-none">
              {socialGraph.connected ? 'Connected' : 'Connect'}
            </span>
          </TactileButton>
          <TactileButton
            size="sm"
            variant="amber"
            onClick={() => onChallengePeer('Riya_K', 1410)}
            className="px-1.5 min-h-[40px] flex-col gap-0.5 py-1.5"
          >
            <Swords size={13} />
            <span className="text-[10px] leading-none">Challenge</span>
          </TactileButton>
          <TactileButton
            size="sm"
            variant={messageDrawerOpen ? 'emerald' : 'neutral'}
            onClick={() => setMessageDrawerOpen((open) => !open)}
            className="px-1.5 min-h-[40px] flex-col gap-0.5 py-1.5"
          >
            <MessageSquare size={13} />
            <span className="text-[10px] leading-none">Message</span>
          </TactileButton>
        </div>

        {/* 4 Explicit Privacy & Graph Toggles */}
        <div className="pt-2 border-t border-[var(--border)] space-y-2">
          <p className="text-[11px] font-display font-bold text-[var(--ink-muted)]">
            Privacy & Graph Controls
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {PRIVACY_TOGGLE_DEFS.map(({ key, label, icon: Icon }) => {
              const active = privacyControls[key];
              return (
                <button
                  key={key}
                  type="button"
                  role="switch"
                  aria-checked={active}
                  onClick={() => onTogglePrivacy(key)}
                  className={`min-h-[42px] px-2.5 rounded-xl border text-left flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                      : 'bg-[var(--card-alt)] border-[var(--border)] text-[var(--ink-muted)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Icon size={12} className="shrink-0" />
                    <span className="text-[10px] font-semibold truncate">{label}</span>
                  </span>
                  <span className="text-[9px] font-mono-num font-bold shrink-0">
                    {active ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* BIDIRECTIONAL SOCIAL GRAPH CARD */}
      <div className="tactile-card rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-sm">Social Graph</h3>
          <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
            {socialCounts.mutuals} mutual · {socialCounts.connected} connected
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--card-alt)] border border-[var(--border)]">
          {(
            [
              { id: 'followers', label: 'Followers', count: socialCounts.followers },
              { id: 'following', label: 'Following', count: socialCounts.following },
              { id: 'mutuals', label: 'Mutuals', count: socialCounts.mutuals },
              { id: 'requests', label: 'Requests', count: socialCounts.pendingRequests },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSocialTab(tab.id)}
              className={`min-h-[38px] px-1 rounded-lg flex flex-col items-center justify-center cursor-pointer transition-colors ${
                socialTab === tab.id
                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <span className="font-mono-num text-[11px] font-bold leading-none">{tab.count}</span>
              <span className="text-[9px] font-semibold leading-none mt-1 truncate">{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {filteredPeers.length === 0 ? (
            <p className="text-[11px] text-[var(--ink-muted)] text-center py-2.5">
              No players in this list right now.
            </p>
          ) : (
            filteredPeers.map((peer) => {
              const rel = getRelationshipLabel(peer);
              return (
                <div
                  key={peer.id}
                  className="rounded-xl bg-[var(--card-alt)] border border-[var(--border)] p-2.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-display font-bold truncate">
                        {peer.name} · <span className="font-mono-num">{peer.elo}</span>
                      </p>
                      <p className="text-[10px] text-[var(--ink-muted)] truncate">
                        {peer.club} · {rel}
                      </p>
                      <p className="text-[10px] text-[var(--ink-muted)] mt-0.5 line-clamp-1">
                        {peer.bio}
                      </p>
                    </div>
                    <span className="text-[9px] font-mono-num font-bold uppercase text-emerald-700 dark:text-emerald-400 shrink-0">
                      {peer.connectionStatus === 'connected'
                        ? 'Connected'
                        : peer.connectionStatus === 'incoming_pending'
                          ? 'Request'
                          : peer.connectionStatus === 'outgoing_pending'
                            ? 'Pending'
                            : 'Open'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {peer.connectionStatus === 'incoming_pending' && (
                      <>
                        <TactileButton
                          size="sm"
                          variant="emerald"
                          onClick={() => onSocialAction(peer.id, 'accept_request')}
                        >
                          Accept
                        </TactileButton>
                        <TactileButton
                          size="sm"
                          variant="danger"
                          onClick={() => onSocialAction(peer.id, 'reject_request')}
                        >
                          Reject
                        </TactileButton>
                      </>
                    )}
                    {peer.connectionStatus === 'outgoing_pending' && (
                      <TactileButton
                        size="sm"
                        variant="neutral"
                        onClick={() => onSocialAction(peer.id, 'cancel_request')}
                      >
                        Cancel
                      </TactileButton>
                    )}
                    {peer.connectionStatus === 'connected' && (
                      <TactileButton
                        size="sm"
                        variant="neutral"
                        onClick={() => onSocialAction(peer.id, 'disconnect')}
                      >
                        Disconnect
                      </TactileButton>
                    )}
                    {peer.connectionStatus === 'none' && (
                      <TactileButton
                        size="sm"
                        variant="emerald"
                        onClick={() => onSocialAction(peer.id, 'send_request')}
                      >
                        Connect
                      </TactileButton>
                    )}

                    <TactileButton
                      size="sm"
                      variant={peer.isFollowing ? 'neutral' : 'emerald'}
                      onClick={() => onSocialAction(peer.id, peer.isFollowing ? 'unfollow' : 'follow')}
                    >
                      {peer.isFollowing ? 'Following' : 'Follow'}
                    </TactileButton>

                    <TactileButton
                      size="sm"
                      variant="amber"
                      onClick={() => onChallengePeer(peer.name, peer.elo)}
                    >
                      Challenge
                    </TactileButton>

                    <TactileButton
                      size="sm"
                      variant="neutral"
                      onClick={() => {
                        setMessagePeer(peer.name);
                        setMessageDrawerOpen(true);
                      }}
                    >
                      Message
                    </TactileButton>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* INLINE MESSAGE DRAWER (Local + Cloud History) */}
      {messageDrawerOpen && (
        <div className="tactile-card rounded-2xl p-3.5 space-y-2.5 border-2 border-emerald-500/60">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display font-bold text-sm truncate">Messages · {messagePeer}</h3>
              <p className="text-[10px] text-[var(--ink-muted)]">
                {signedInUser ? 'Synced with cloud history' : 'Saved locally (verify & sync for cloud)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMessageDrawerOpen(false)}
              aria-label="Close message drawer"
              className="w-7 h-7 rounded-lg bg-[var(--card-alt)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X size={14} />
            </button>
          </div>

          <div className="max-h-40 overflow-y-auto space-y-2 rounded-xl bg-[var(--card-alt)] p-2.5">
            {messages.length === 0 ? (
              <p className="text-[11px] text-[var(--ink-muted)] text-center py-3">
                No messages yet. Say hello to start a thread.
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.sender === 'player' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-2.5 py-1.5 text-[11px] leading-snug ${
                      msg.sender === 'player'
                        ? 'bg-emerald-500 text-slate-950 font-medium'
                        : 'bg-[var(--card)] border border-[var(--border)] text-[var(--ink)]'
                    }`}
                  >
                    <p>{msg.body}</p>
                    <span className="block text-[9px] opacity-70 font-mono-num mt-0.5">
                      {msg.sender === 'player' ? 'You' : msg.peerName}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {['5+3 blitz at the plaza?', 'Rematch tonight!', 'Claiming Clocktower Row'].map((quick) => (
              <button
                key={quick}
                type="button"
                onClick={() => setDraftMessage(quick)}
                className="text-[10px] px-2 py-1 rounded-lg bg-[var(--card-alt)] border border-[var(--border)] text-[var(--ink-muted)] cursor-pointer hover:text-[var(--ink)]"
              >
                {quick}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmitMessage} className="flex items-center gap-2">
            <input
              type="text"
              value={draftMessage}
              maxLength={400}
              onChange={(e) => setDraftMessage(e.target.value)}
              placeholder="Write a message..."
              className="flex-1 min-w-0 min-h-[38px] rounded-xl px-3 bg-[var(--card-alt)] border border-[var(--border)] text-xs text-[var(--ink)] focus:outline-2 focus:outline-emerald-500"
            />
            <TactileButton type="submit" variant="emerald" size="sm" disabled={sendingMsg || !draftMessage.trim()}>
              <Send size={13} />
            </TactileButton>
          </form>
        </div>
      )}

      {/* Section Segmented Navigation */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--card-alt)] border border-[var(--border)]">
        {(
          [
            { id: 'alpha', label: 'Avatar & AI' },
            { id: 'progression', label: 'Streaks & Drills' },
            { id: 'specs', label: 'Android QA' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`min-h-[34px] flex-1 px-2 text-[11px] font-semibold rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
              section === tab.id
                ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: AVATAR STUDIO QA + COSMETICS + RESEARCH STUDIO */}
      {section === 'alpha' && (
        <div className="space-y-3.5">
          {/* AVATAR STUDIO QA: Locked 220x220 Square Stage + 3 Hardcoded Non-Floating Asset Toggles */}
          <div className="tactile-card rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-sm">Avatar Studio QA</h3>
                <p className="text-[10px] text-[var(--ink-muted)]">
                  Fixed 220×220 stage · Tier {alphaSpec.tier} · Mood {mood}
                </p>
              </div>
              <span className="text-[10px] font-mono-num font-bold text-amber-600 dark:text-amber-400">
                {amber} Amber
              </span>
            </div>

            {/* Locked Square Non-Stretching Preview Stage */}
            <div
              data-avatar-stage="locked-220"
              style={{ borderColor: palette.primary }}
              className="w-[220px] h-[220px] aspect-square mx-auto shrink-0 relative overflow-hidden rounded-2xl border-2 bg-[#0d1929]"
            >
              <img
                src={alphaArt}
                alt={`Alpha AI mascot — ${alphaSpec.tier}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center select-none pointer-events-none block"
              />

              {/* Layer 0: Rig & Facial Sculpt Overlay (Fixed 220x220 coordinates) */}
              <svg
                viewBox="0 0 220 220"
                preserveAspectRatio="xMidYMid meet"
                aria-label="Facial sculpt and rig overlay"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {/* Brow sculpt lines */}
                <line
                  x1="78"
                  y1={82 - facialSculpt.brows * 0.8}
                  x2="98"
                  y2={84 + facialSculpt.brows * 0.5}
                  stroke={palette.trim}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeOpacity="0.85"
                />
                <line
                  x1="122"
                  y1={84 + facialSculpt.brows * 0.5}
                  x2="142"
                  y2={82 - facialSculpt.brows * 0.8}
                  stroke={palette.trim}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeOpacity="0.85"
                />
                {/* Nose bridge sculpt */}
                <path
                  d={`M110,98 L${110 - facialSculpt.nose * 0.4},118 L${110 + facialSculpt.nose * 0.5},120`}
                  fill="none"
                  stroke={palette.primary}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeOpacity="0.7"
                />
                {/* Lip contour sculpt */}
                <path
                  d={`M${96 - facialSculpt.lips * 0.5},134 Q110,${134 + facialSculpt.lips * 0.9} ${124 + facialSculpt.lips * 0.5},134`}
                  fill="none"
                  stroke={palette.trim}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeOpacity="0.8"
                />
                {/* Jawline contour sculpt */}
                <path
                  d={`M${68 - rigJawWidth - facialSculpt.jawline * 0.6},122 Q110,${162 + facialSculpt.jawline * 0.6} ${152 + rigJawWidth + facialSculpt.jawline * 0.6},122`}
                  fill="none"
                  stroke={palette.primary}
                  strokeWidth="2"
                  strokeOpacity="0.55"
                />
              </svg>

              {/* Layer 1: T2 Fox (Pinned fixed coordinates, tinted by colorway) */}
              {avatarAssets.t2Fox && (
                <svg
                  viewBox="0 0 220 220"
                  preserveAspectRatio="xMidYMid meet"
                  aria-label="T2 Fox overlay"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <polygon points="56,64 70,18 98,52" fill={palette.trim} stroke={palette.secondary} strokeWidth="3" strokeLinejoin="round" />
                  <polygon points="66,58 72,30 88,51" fill="#FEF3C7" />
                  <polygon points="164,64 150,18 122,52" fill={palette.trim} stroke={palette.secondary} strokeWidth="3" strokeLinejoin="round" />
                  <polygon points="154,58 148,30 132,51" fill="#FEF3C7" />
                  <rect x="92" y="24" width="36" height="16" rx="5" fill={palette.primary} stroke={palette.secondary} strokeWidth="2" />
                  <text x="110" y="35" textAnchor="middle" fontSize="9" fontWeight="800" fill={palette.ink} fontFamily="JetBrains Mono, monospace">
                    T2
                  </text>
                </svg>
              )}

              {/* Layer 2: Cyber Visor (Pinned fixed eye-line optical band) */}
              {avatarAssets.cyberVisor && (
                <svg
                  viewBox="0 0 220 220"
                  preserveAspectRatio="xMidYMid meet"
                  aria-label="Cyber Visor overlay"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <rect x="52" y="88" width="116" height="24" rx="8" fill={palette.primary} fillOpacity="0.62" stroke="#FFFFFF" strokeWidth="2" />
                  <line x1="64" y1="95" x2="108" y2="95" stroke="#FFFFFF" strokeWidth="2" strokeOpacity="0.7" />
                  <rect x="148" y="96" width="12" height="8" rx="2" fill={palette.trim} />
                </svg>
              )}

              {/* Layer 3: Varsity Jacket (Retargeted shoulders by Male/Female/Unisex rig) */}
              {avatarAssets.varsityJacket && (
                <svg
                  viewBox="0 0 220 220"
                  preserveAspectRatio="xMidYMid meet"
                  aria-label="Varsity Jacket overlay"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <path
                    d={`M${18 - rigShoulderSpread * 0.5},220 L${38 - rigShoulderSpread},168 L82,162 L110,192 L138,162 L${182 + rigShoulderSpread},168 L${202 + rigShoulderSpread * 0.5},220 Z`}
                    fill="#0F172A"
                    stroke={palette.primary}
                    strokeWidth="3"
                    strokeLinejoin="round"
                  />
                  <path
                    d={`M${36 - rigShoulderSpread},170 L60,166 L48,220 L${22 - rigShoulderSpread * 0.5},220 Z`}
                    fill={palette.primary}
                  />
                  <path
                    d={`M${184 + rigShoulderSpread},170 L160,166 L172,220 L${198 + rigShoulderSpread * 0.5},220 Z`}
                    fill={palette.primary}
                  />
                  <line x1="82" y1="162" x2="110" y2="192" stroke={palette.trim} strokeWidth="4" />
                  <line x1="138" y1="162" x2="110" y2="192" stroke={palette.trim} strokeWidth="4" />
                  <rect x="128" y="188" width="22" height="18" rx="4" fill={palette.trim} stroke={palette.secondary} strokeWidth="1.5" />
                  <text x="139" y="201" textAnchor="middle" fontSize="11" fontWeight="900" fill={palette.ink} fontFamily="Outfit, sans-serif">
                    A
                  </text>
                </svg>
              )}
            </div>

            {/* Rig Retargeting: Male / Female / Unisex */}
            <div className="space-y-1">
              <p className="text-[10px] font-display font-bold text-[var(--ink-muted)]">
                Rig Retargeting
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['male', 'female', 'unisex'] as AvatarRig[]).map((rig) => (
                  <button
                    key={rig}
                    type="button"
                    aria-pressed={avatarRig === rig}
                    onClick={() => onChangeAvatarRig(rig)}
                    className={`min-h-[34px] rounded-xl text-[11px] font-semibold capitalize border cursor-pointer transition-colors ${
                      avatarRig === rig
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                        : 'bg-[var(--card-alt)] border-[var(--border)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {rig}
                  </button>
                ))}
              </div>
            </div>

            {/* Hardcoded Non-Floating Asset Toggle Buttons */}
            <div className="grid grid-cols-3 gap-1.5">
              {AVATAR_ASSET_DEFS.map(({ key, label, slot }) => {
                const active = avatarAssets[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggleAvatarAsset(key)}
                    className={`h-[44px] px-1.5 rounded-xl border flex flex-col items-center justify-center cursor-pointer transition-colors shrink-0 ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                        : 'bg-[var(--card-alt)] border-[var(--border)] text-[var(--ink-muted)]'
                    }`}
                  >
                    <span className="text-[10px] font-display font-bold leading-tight truncate max-w-full">
                      {label}
                    </span>
                    <span className="text-[9px] font-mono-num leading-none mt-0.5">
                      {active ? 'ON' : slot.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Full Colorway Toggles */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-display font-bold text-[var(--ink-muted)]">Colorway</span>
                <span className="font-semibold capitalize">{palette.label}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {(Object.keys(COLORWAY_MAP) as AvatarColorway[]).map((cw) => {
                  const spec = COLORWAY_MAP[cw];
                  const active = avatarColorway === cw;
                  return (
                    <button
                      key={cw}
                      type="button"
                      aria-label={`${spec.label} colorway`}
                      aria-pressed={active}
                      onClick={() => onChangeAvatarColorway(cw)}
                      className={`h-[34px] rounded-xl border-2 flex items-center justify-center cursor-pointer transition-transform ${
                        active ? 'border-amber-400 scale-[1.03]' : 'border-[var(--border)]'
                      }`}
                      style={{ backgroundColor: spec.primary }}
                    >
                      {active && <Check size={13} style={{ color: spec.ink }} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Granular Facial Sculpting Sliders */}
            <div className="space-y-2 pt-1 border-t border-[var(--border)]">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-display font-bold text-[var(--ink-muted)]">
                  Facial Sculpting
                </p>
                <button
                  type="button"
                  onClick={() => onChangeFacialSculpt({ brows: 0, lips: 0, nose: 0, jawline: 0 })}
                  className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 cursor-pointer hover:underline"
                >
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {FACIAL_SLIDER_DEFS.map(({ key, label }) => (
                  <div key={key} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[var(--ink-muted)]">{label}</span>
                      <span className="font-mono-num font-bold">
                        {facialSculpt[key] > 0 ? `+${facialSculpt[key]}` : facialSculpt[key]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-10}
                      max={10}
                      step={1}
                      value={facialSculpt[key]}
                      aria-label={`${label} sculpt`}
                      onChange={(e) =>
                        onChangeFacialSculpt({
                          ...facialSculpt,
                          [key]: Number(e.target.value),
                        })
                      }
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px] font-mono-num">
                <span className="text-[var(--ink-muted)] font-sans">Evolution XP</span>
                <span className="font-bold">
                  {alphaXp} / {alphaSpec.maxXp} XP
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[var(--card-alt)] overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full"
                  style={{
                    width: `${Math.min(100, Math.round(((alphaXp - alphaSpec.minXp) / Math.max(1, alphaSpec.maxXp - alphaSpec.minXp)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Cosmetic Gear Shop */}
          <div className="tactile-card rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 font-display font-bold text-sm">
              <Crown size={15} className="text-amber-500" />
              <span>Cosmetic Shop</span>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {COSMETIC_SHOP.map((item) => {
                const owned = unlockedGear.includes(item.id);
                const equipped = equippedGear === item.id;
                return (
                  <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/40"
                        style={{ backgroundColor: item.accentHex }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{item.name}</p>
                        <p className="text-[10px] text-[var(--ink-muted)]">{item.slot}</p>
                      </div>
                    </div>
                    {owned ? (
                      <TactileButton
                        size="sm"
                        variant={equipped ? 'emerald' : 'neutral'}
                        disabled={equipped}
                        onClick={() => onEquipGear(item.id)}
                      >
                        {equipped ? 'On' : 'Equip'}
                      </TactileButton>
                    ) : (
                      <TactileButton
                        size="sm"
                        variant="amber"
                        disabled={amber < item.costAmber}
                        onClick={() => onBuyGear(item.id, item.costAmber)}
                      >
                        {item.costAmber}
                      </TactileButton>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Alpha Integrated Research Studio (Free Tier) */}
          <div className="tactile-card rounded-2xl p-3.5 space-y-3">
            <div>
              <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                <Sparkles size={15} className="text-emerald-500" />
                <span>Alpha Research Studio</span>
              </h3>
              <p className="text-[10px] text-[var(--ink-muted)] mt-0.5">
                Web-grounded opening & endgame notes (free tier).
              </p>
            </div>

            <form onSubmit={runAlphaResearch} className="space-y-2">
              <input
                type="text"
                value={researchTopic}
                maxLength={240}
                onChange={(e) => setResearchTopic(e.target.value)}
                placeholder="Ask Alpha to research an opening..."
                className="w-full min-h-[40px] rounded-xl px-3 bg-[var(--card-alt)] border border-[var(--border)] text-xs text-[var(--ink)] focus:outline-2 focus:outline-emerald-500"
              />
              <TactileButton type="submit" variant="emerald" size="sm" className="w-full" disabled={researching}>
                <Search size={13} />
                <span>{researching ? 'Researching...' : 'Run Research'}</span>
              </TactileButton>
            </form>

            {researchError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-2.5 text-[11px] text-rose-700 dark:text-rose-300">
                {researchError}
              </div>
            )}

            {activeReport && (
              <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
                <div className="prose prose-sm dark:prose-invert max-w-none text-xs leading-relaxed [&_h2]:font-display [&_h2]:text-sm [&_h2]:font-bold">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {activeReport.reportMarkdown}
                  </ReactMarkdown>
                </div>
                {activeReport.citations.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1 border-t border-[var(--border)]">
                    {activeReport.citations.map((c) => (
                      <a
                        key={c.url}
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        <span>{c.title}</span>
                        <ExternalLink size={10} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Saved Research Dossiers */}
          <div className="tactile-card rounded-2xl p-3.5 space-y-2">
            <h4 className="font-display font-bold text-xs">
              Saved Dossiers ({savedResearch.length})
            </h4>
            {savedResearch.length === 0 ? (
              <p className="text-[11px] text-[var(--ink-muted)]">
                Run a topic above to save notes locally or in the cloud.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {savedResearch.map((item) => (
                  <div key={item.id} className="py-2 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveReport({
                          topic: item.topic,
                          reportMarkdown: item.reportMarkdown,
                          thoughtSteps: [],
                          searchQueries: [],
                          citations: [],
                          modelUsed: 'Saved dossier',
                        })
                      }
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <p className="text-xs font-semibold truncate">{item.topic}</p>
                      <p className="text-[10px] text-[var(--ink-muted)]">
                        {new Date(item.createdAtMs).toLocaleDateString()}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete research dossier"
                      onClick={() => onDeleteResearch(item.id)}
                      className="text-[var(--ink-muted)] hover:text-rose-500 p-1 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STREAKS & DAILY MICRO-PUZZLES */}
      {section === 'progression' && (
        <div className="space-y-3.5">
          <div className="tactile-card rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base">Daily XP Goal</h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                {dailyXp} / {dailyGoal} XP today
              </p>
              <div className="flex items-center gap-3 pt-1 text-xs font-mono-num font-bold">
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <Flame size={14} /> {streak}d
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <Shield size={13} /> {freezeShields} freeze
                </span>
              </div>
            </div>
            <ProgressRing value={dailyXp} max={dailyGoal} size={64} stroke={7} />
          </div>

          <div className="tactile-card rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm inline-flex items-center gap-1.5">
                <Trophy size={14} className="text-amber-500" />
                {league.tier} League
              </span>
              <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                Next: {league.nextThreshold}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[var(--card-alt)] overflow-hidden">
              <div className="h-full bg-amber-400 rounded-full" style={{ width: `${league.progressPct}%` }} />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-[var(--ink-muted)]">Streak Freeze Shield</p>
              <TactileButton size="sm" variant="amber" disabled={amber < 50} onClick={onBuyFreezeShield}>
                Buy (50)
              </TactileButton>
            </div>
          </div>

          <div className="tactile-card rounded-2xl p-3.5 space-y-3">
            <h4 className="font-display font-bold text-sm">Crown Mastery</h4>
            {masteryBars.map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold">{bar.label}</span>
                  <span className="font-mono-num text-amber-600 dark:text-amber-400">
                    Crown {bar.crownLevel} · {bar.value}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[var(--card-alt)] overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${bar.value}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Fixed-Aspect Micro-Puzzle Board */}
          <div className="tactile-card rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-sm truncate">
                  {currentPuzzle.title}
                </h3>
                <p className="text-[10px] text-[var(--ink-muted)]">
                  {currentPuzzle.theme} · +{currentPuzzle.xpReward} XP
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {VERIFIED_PUZZLES.map((pz, idx) => (
                  <button
                    key={pz.id}
                    type="button"
                    onClick={() => selectPuzzle(idx)}
                    className={`w-7 h-7 rounded-lg text-[11px] font-mono-num font-bold cursor-pointer border ${
                      idx === puzzleIdx
                        ? 'bg-emerald-500 text-slate-950 border-emerald-600'
                        : solvedPuzzleIds.includes(pz.id)
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                          : 'bg-[var(--card-alt)] text-[var(--ink)] border-[var(--border)]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-[312px] h-[312px] shrink-0 aspect-square mx-auto grid grid-cols-8 grid-rows-8 rounded-xl overflow-hidden border border-[var(--border)]">
              {[7, 6, 5, 4, 3, 2, 1, 0].map((r) =>
                [0, 1, 2, 3, 4, 5, 6, 7].map((f) => {
                  const sqIdx = r * 8 + f;
                  const piece = puzzleState.board[sqIdx];
                  const isDark = (r + f) % 2 === 0;
                  const isSel = puzzleSelected === sqIdx;
                  return (
                    <button
                      key={sqIdx}
                      type="button"
                      onClick={() => handlePuzzleSquare(sqIdx)}
                      className="w-[39px] h-[39px] min-w-0 min-h-0 overflow-hidden aspect-square flex items-center justify-center shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: isSel
                          ? '#10b981'
                          : isDark
                            ? 'var(--board-dark)'
                            : 'var(--board-light)',
                      }}
                    >
                      {piece && <ChessPieceSvg piece={piece} size="30px" />}
                    </button>
                  );
                }),
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold truncate">
                {puzzleStatus === 'solved' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 size={14} /> Solved
                  </span>
                ) : puzzleStatus === 'wrong' ? (
                  <span className="inline-flex items-center gap-1 text-rose-500">
                    <XCircle size={14} /> Try again
                  </span>
                ) : (
                  <span className="text-[var(--ink-muted)]">White to move</span>
                )}
              </div>
              <TactileButton
                size="sm"
                variant="amber"
                onClick={() => setPuzzleHintLevel((lvl) => Math.min(3, lvl + 1))}
              >
                <Lightbulb size={13} />
                <span>Hint ({puzzleHintLevel}/3)</span>
              </TactileButton>
            </div>

            {puzzleHintLevel > 0 && (
              <div className="rounded-xl bg-[var(--card-alt)] p-2.5 text-[11px] space-y-1">
                {currentPuzzle.hints.slice(0, puzzleHintLevel).map((h, i) => (
                  <p key={i}>
                    <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400">
                      #{i + 1}:
                    </span>{' '}
                    {h}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: NATIVE KOTLIN/JAVA ANDROID SPECS & ENGINE QA */}
      {section === 'specs' && (
        <div className="space-y-3.5">
          <div className="tactile-card rounded-2xl p-3.5 space-y-2.5">
            <h3 className="font-display font-bold text-sm">Native Android (Kotlin / Java) Specs</h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              OS services, Room cache, Compose tokens & JSON-RPC 2.0 bridge contract isolating pure TypeScript game logic.
            </p>
            <TactileButton variant="emerald" size="sm" className="w-full" onClick={handleDownloadSpecs}>
              <Download size={14} />
              <span>Download ZIP</span>
            </TactileButton>
          </div>

          <div className="tactile-card rounded-2xl p-3 space-y-1.5">
            {ANDROID_SPEC_FILES.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setPreviewSpecPath(file.path)}
                className={`w-full text-left px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                  previewSpecPath === file.path
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'hover:bg-[var(--card-alt)] text-[var(--ink)]'
                }`}
              >
                <p className="text-[11px] font-mono-num font-bold truncate">
                  {file.path.split('/').pop()}
                </p>
                <p className="text-[10px] text-[var(--ink-muted)] truncate">{file.summary}</p>
              </button>
            ))}
          </div>

          <div className="tactile-card rounded-2xl overflow-hidden">
            <div className="px-3 py-2 border-b border-[var(--border)] bg-[var(--card-alt)] flex items-center justify-between text-[10px] font-mono-num">
              <span className="truncate font-bold">{activeSpecFile.path.split('/').pop()}</span>
              <span className="text-[var(--ink-muted)] shrink-0">{activeSpecFile.language}</span>
            </div>
            <pre className="p-3 text-[10px] font-mono-num overflow-x-auto max-h-56 leading-relaxed text-[var(--ink)]">
              <code>{activeSpecFile.content}</code>
            </pre>
          </div>

          <div className="tactile-card rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display font-bold text-xs">Pure Engine QA Suite</h4>
              <TactileButton variant="amber" size="sm" onClick={() => setQaResults(runAllEngineTests())}>
                Run Tests
              </TactileButton>
            </div>
            {qaResults && (
              <div className="space-y-1.5">
                {qaResults.map((res) => (
                  <div
                    key={res.name}
                    className="rounded-xl bg-[var(--card-alt)] px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="font-semibold truncate">{res.name}</span>
                    <span
                      className={`font-mono-num font-bold shrink-0 ${
                        res.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                      }`}
                    >
                      {res.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
