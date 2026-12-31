import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Flame,
  Hexagon,
  Newspaper,
  Sparkles,
  Swords,
  User as UserIcon,
} from 'lucide-react';
import { createSeedHexZones, type HexZone } from './engine/territoryEngine';
import {
  createSeedFeedEvents,
  createSeedRadarNodes,
  type AlphaAlertState,
  type FeedEvent,
} from './engine/discoveryEngine';
import { resolveAlphaTier, type AlphaRankSpec } from './engine/progressionEngine';
import {
  createSeedPeers,
  type PeerProfile,
  type SocialAction,
} from './engine/socialEngine';
import type { BotTier } from './engine/chessEngine';
import { executeBridgeCommand, LCS_BRIDGE_VERSION } from './engine/bridge';
import {
  auth,
  deleteResearchFromCloud,
  loadMessagesFromCloud,
  loadPlayerProfileFromCloud,
  loadResearchFromCloud,
  onAuthStateChanged,
  saveHexClaimToCloud,
  saveMatchToCloud,
  saveMessageToCloud,
  savePlayerProfileToCloud,
  saveResearchToCloud,
  signInWithGoogle,
  signOutPlayer,
  testFirestoreConnection,
  type AvatarAssets,
  type AvatarColorway,
  type AvatarRig,
  type DirectMessageItem,
  type FacialSculptState,
  type PrivacyControls,
  type SavedResearchItem,
  type ScanRangeMeters,
  type SocialGraphState,
  type User,
} from './lib/firebase';
import { setSoundMuted, sfxHexFlip, sfxTick, sfxVictory } from './utils/sound';
import { ErrorBoundary } from './components/TactilePrimitives';
import { TitleScreen } from './components/TitleScreen';
import { RadarTab } from './components/RadarTab';
import { TerritoryTab } from './components/TerritoryTab';
import { PlayTab, type ActiveMatchConfig, type MatchCompletedPayload } from './components/PlayTab';
import { FeedTab } from './components/FeedTab';
import { ProfileTab } from './components/ProfileTab';
import { OtpAuthGate } from './components/OtpAuthGate';

type TabId = 'radar' | 'territory' | 'play' | 'feed' | 'profile';

interface LocalSave {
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
  influencePoints: number;
  alphaXp: number;
  equippedGear: string;
  unlockedGear: string[];
  solvedPuzzleIds: string[];
  theme: 'light' | 'dark';
  radarOptIn: boolean;
  fuzzRadiusMeters: number;
  scanRangeMeters: ScanRangeMeters;
  bio: string;
  favoriteOpenings: string[];
  preferredTimeControls: string[];
  otpVerified: boolean;
  avatarRig: AvatarRig;
  avatarColorway: AvatarColorway;
  facialSculpt: FacialSculptState;
  privacyControls: PrivacyControls;
  avatarAssets: AvatarAssets;
  socialGraph: SocialGraphState;
  lastResult: 'win' | 'loss' | 'draw' | null;
}

const STORAGE_KEY = 'local_chess_star_state_v2';
const MESSAGES_STORAGE_KEY = 'local_chess_star_messages_v1';
const PEERS_STORAGE_KEY = 'local_chess_star_peers_v1';

const DEFAULT_SAVE: LocalSave = {
  playerName: 'Plaza Player',
  clubName: 'Emerald Rooks',
  elo: 1200,
  wins: 3,
  losses: 1,
  draws: 0,
  dailyXp: 40,
  dailyGoal: 100,
  streak: 4,
  freezeShields: 1,
  amber: 120,
  influencePoints: 95,
  alphaXp: 210,
  equippedGear: 'default',
  unlockedGear: ['default'],
  solvedPuzzleIds: [],
  theme: 'dark',
  radarOptIn: true,
  fuzzRadiusMeters: 450,
  scanRangeMeters: 2000,
  bio: 'Tactical blitz player holding Plaza Central tables.',
  favoriteOpenings: ['Sicilian Defense', 'London System'],
  preferredTimeControls: ['3+2', '5+3'],
  otpVerified: false,
  avatarRig: 'unisex',
  avatarColorway: 'emerald',
  facialSculpt: { brows: 0, lips: 0, nose: 0, jawline: 0 },
  privacyControls: {
    discoverable: true,
    exactClub: false,
    autoAcceptFriends: false,
    matchAlerts: true,
  },
  avatarAssets: {
    t2Fox: true,
    varsityJacket: true,
    cyberVisor: false,
  },
  socialGraph: {
    following: false,
    connected: false,
    followerCount: 142,
    connectionCount: 38,
  },
  lastResult: null,
};

const SEED_MESSAGES: DirectMessageItem[] = [
  {
    id: 'msg_seed_1',
    peerName: 'Riya_K',
    sender: 'peer',
    body: 'Up for a 5+3 blitz match at Plaza Stone Tables later?',
    createdAtMs: Date.now() - 1000 * 60 * 22,
  },
];

function sanitizeScanRange(value: unknown): ScanRangeMeters {
  if (value === 500) return 500;
  if (value === 5000) return 5000;
  return 2000;
}

function loadInitialSave(): LocalSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SAVE;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      scanRangeMeters: sanitizeScanRange(parsed.scanRangeMeters),
      favoriteOpenings: Array.isArray(parsed.favoriteOpenings)
        ? parsed.favoriteOpenings
        : DEFAULT_SAVE.favoriteOpenings,
      preferredTimeControls: Array.isArray(parsed.preferredTimeControls)
        ? parsed.preferredTimeControls
        : DEFAULT_SAVE.preferredTimeControls,
      facialSculpt: { ...DEFAULT_SAVE.facialSculpt, ...(parsed.facialSculpt ?? {}) },
      privacyControls: { ...DEFAULT_SAVE.privacyControls, ...(parsed.privacyControls ?? {}) },
      avatarAssets: { ...DEFAULT_SAVE.avatarAssets, ...(parsed.avatarAssets ?? {}) },
      socialGraph: { ...DEFAULT_SAVE.socialGraph, ...(parsed.socialGraph ?? {}) },
    };
  } catch {
    return DEFAULT_SAVE;
  }
}

function loadInitialMessages(): DirectMessageItem[] {
  try {
    const raw = localStorage.getItem(MESSAGES_STORAGE_KEY);
    if (!raw) return SEED_MESSAGES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_MESSAGES;
  } catch {
    return SEED_MESSAGES;
  }
}

function loadInitialPeers(): PeerProfile[] {
  try {
    const raw = localStorage.getItem(PEERS_STORAGE_KEY);
    if (!raw) return createSeedPeers();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : createSeedPeers();
  } catch {
    return createSeedPeers();
  }
}

export default function App() {
  const [entered, setEntered] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('play');
  const [save, setSave] = useState<LocalSave>(loadInitialSave);
  const [zones, setZones] = useState<HexZone[]>(() => createSeedHexZones('Emerald Rooks', 'Plaza Player'));
  const [feedEvents, setFeedEvents] = useState<FeedEvent[]>(() => createSeedFeedEvents('Emerald Rooks'));
  const [savedResearch, setSavedResearch] = useState<SavedResearchItem[]>([]);
  const [messages, setMessages] = useState<DirectMessageItem[]>(loadInitialMessages);
  const [peers, setPeers] = useState<PeerProfile[]>(loadInitialPeers);
  const [otpGateOpen, setOtpGateOpen] = useState(false);
  // Keep HMAC OTP verification token strictly in React memory (never persisted to localStorage)
  const [, setOtpToken] = useState<string | null>(null);
  const [matchConfig, setMatchConfig] = useState<ActiveMatchConfig>({
    mode: 'alpha',
    opponentName: 'Alpha Scout',
    opponentElo: 750,
    botTier: 'Scout',
  });
  const [soundMuted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2800);
  }, []);

  // Resolve Alpha Pawn-to-King Rank strictly via JSON-RPC core engine bridge
  const alphaRank = useMemo<AlphaRankSpec & { progressPct: number }>(() => {
    const resp = executeBridgeCommand({
      jsonrpc: '2.0',
      id: 'alpha-rank-eval',
      version: LCS_BRIDGE_VERSION,
      method: 'alpha.resolveRank',
      params: { elo: save.elo, alphaXp: save.alphaXp },
    });
    return resp.result as AlphaRankSpec & { progressPct: number };
  }, [save.elo, save.alphaXp]);

  // Evaluate Alpha companion state machine & proximity alerts strictly via JSON-RPC bridge
  const alphaAlert = useMemo<AlphaAlertState>(() => {
    const contested = zones.find((z) => z.contested && z.ownership === 'player') ?? zones.find((z) => z.contested);
    const resp = executeBridgeCommand({
      jsonrpc: '2.0',
      id: 'alpha-alert-eval',
      version: LCS_BRIDGE_VERSION,
      method: 'alpha.evaluateAlerts',
      params: {
        playerElo: save.elo,
        lastResult: save.lastResult,
        streak: save.streak,
        radiusMeters: save.scanRangeMeters,
        contestedZoneName: contested?.name ?? null,
        nodes: createSeedRadarNodes(),
      },
    });
    return resp.result as AlphaAlertState;
  }, [save.elo, save.lastResult, save.scanRangeMeters, save.streak, zones]);

  // Sync Tailwind v4 .dark class on documentElement
  useEffect(() => {
    document.documentElement.classList.toggle('dark', save.theme === 'dark');
  }, [save.theme]);

  // Persist locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // Ignore storage quota errors
    }
  }, [save]);

  useEffect(() => {
    try {
      localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(PEERS_STORAGE_KEY, JSON.stringify(peers));
    } catch {
      // Ignore storage quota errors
    }
  }, [peers]);

  // Listen to Google Maps demo quota event (Case A)
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Test Firestore connection & subscribe to Firebase Auth
  useEffect(() => {
    testFirestoreConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const cloud = await loadPlayerProfileFromCloud(nextUser.uid);
          if (cloud) {
            setSave((prev) => ({
              ...prev,
              ...cloud,
              playerName: cloud.displayName || nextUser.displayName || prev.playerName,
              scanRangeMeters: sanitizeScanRange(cloud.scanRangeMeters ?? prev.scanRangeMeters),
              facialSculpt: { ...prev.facialSculpt, ...(cloud.facialSculpt ?? {}) },
              privacyControls: { ...prev.privacyControls, ...(cloud.privacyControls ?? {}) },
              avatarAssets: { ...prev.avatarAssets, ...(cloud.avatarAssets ?? {}) },
              socialGraph: { ...prev.socialGraph, ...(cloud.socialGraph ?? {}) },
            }));
          } else {
            setSave((prev) => ({
              ...prev,
              playerName: nextUser.displayName || prev.playerName,
            }));
          }
          const docs = await loadResearchFromCloud(nextUser.uid);
          setSavedResearch(docs);
          const cloudMsgs = await loadMessagesFromCloud(nextUser.uid);
          if (cloudMsgs.length > 0) setMessages(cloudMsgs);
        } catch (err) {
          console.error('Cloud profile load issue:', err);
        }
      }
    });
    return unsub;
  }, []);

  // Debounced cloud profile sync when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const handle = window.setTimeout(() => {
      const alphaSpec = resolveAlphaTier(save.alphaXp);
      savePlayerProfileToCloud({
        uid: user.uid,
        displayName: save.playerName,
        clubName: save.clubName,
        elo: save.elo,
        wins: save.wins,
        losses: save.losses,
        draws: save.draws,
        dailyXp: save.dailyXp,
        dailyGoal: save.dailyGoal,
        streak: save.streak,
        freezeShields: save.freezeShields,
        amber: save.amber,
        influencePoints: save.influencePoints,
        alphaXp: save.alphaXp,
        alphaTier: alphaSpec.tier,
        equippedGear: save.equippedGear,
        unlockedGear: save.unlockedGear,
        solvedPuzzleIds: save.solvedPuzzleIds,
        theme: save.theme,
        radarOptIn: save.radarOptIn,
        fuzzRadiusMeters: save.fuzzRadiusMeters,
        scanRangeMeters: save.scanRangeMeters,
        bio: save.bio,
        favoriteOpenings: save.favoriteOpenings,
        preferredTimeControls: save.preferredTimeControls,
        otpVerified: save.otpVerified,
        avatarRig: save.avatarRig,
        avatarColorway: save.avatarColorway,
        facialSculpt: save.facialSculpt,
        privacyControls: save.privacyControls,
        avatarAssets: save.avatarAssets,
        socialGraph: save.socialGraph,
      }).catch((err) => console.error('Cloud profile sync failed:', err));
    }, 1200);
    return () => window.clearTimeout(handle);
  }, [authReady, user, save]);

  const handleToggleTheme = () => {
    setSave((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  };

  const handleChallenge = (name: string, elo: number, tier: BotTier['id']) => {
    setMatchConfig({
      mode: 'ranked',
      opponentName: name,
      opponentElo: elo,
      botTier: tier,
    });
    setActiveTab('play');
    showToast(`Match ready vs ${name}`);
  };

  const handleMatchCompleted = useCallback(
    (payload: MatchCompletedPayload) => {
      setSave((prev) => ({
        ...prev,
        elo: Math.max(400, prev.elo + payload.eloDelta),
        wins: prev.wins + (payload.result === 'win' ? 1 : 0),
        losses: prev.losses + (payload.result === 'loss' ? 1 : 0),
        draws: prev.draws + (payload.result === 'draw' ? 1 : 0),
        dailyXp: prev.dailyXp + payload.xpEarned,
        alphaXp: prev.alphaXp + payload.xpEarned,
        amber: prev.amber + payload.amberEarned,
        influencePoints: prev.influencePoints + payload.influenceEarned,
        lastResult: payload.result,
      }));

      setFeedEvents((prev) => [
        {
          id: `evt_match_${Date.now()}`,
          type: 'checkmate',
          title:
            payload.result === 'win'
              ? `Defeated ${payload.opponentName}`
              : payload.result === 'draw'
                ? `Drew with ${payload.opponentName}`
                : `Rematch brewing vs ${payload.opponentName}`,
          subtitle: `Earned +${payload.influenceEarned} Influence Points and +${payload.xpEarned} Alpha XP.`,
          actor: save.playerName,
          actorElo: save.elo + payload.eloDelta,
          club: save.clubName,
          distanceMeters: 120,
          timestampMs: Date.now(),
          engagement: 18,
          challengeable: false,
        },
        ...prev,
      ]);

      if (user) {
        saveMatchToCloud(payload).catch((err) => console.error('Match cloud save failed:', err));
      }
    },
    [save.clubName, save.elo, save.playerName, user],
  );

  // Route hex-zone capture & reinforce through versioned JSON-RPC bridge
  const handleSpendInfluence = (zoneId: string, amount: number) => {
    if (save.influencePoints < amount) {
      showToast('Play a match to earn more Influence Points.');
      return;
    }
    const resp = executeBridgeCommand({
      jsonrpc: '2.0',
      id: `hex-${Date.now()}`,
      version: LCS_BRIDGE_VERSION,
      method: 'territory.applyInfluence',
      params: {
        zones,
        zoneId,
        playerClub: save.clubName,
        playerHandle: save.playerName,
        points: amount,
      },
    });
    const result = resp.result as { zones: HexZone[]; flipped: boolean; message: string; cost: number } | undefined;
    if (!result) return;

    setZones(result.zones);
    setSave((prev) => ({
      ...prev,
      influencePoints: Math.max(0, prev.influencePoints - result.cost),
      alphaXp: prev.alphaXp + (result.flipped ? 25 : 10),
    }));
    if (result.flipped) sfxHexFlip();
    showToast(result.message);

    const updated = result.zones.find((z) => z.id === zoneId);
    if (updated && result.flipped) {
      setFeedEvents((prev) => [
        {
          id: `evt_hex_${Date.now()}`,
          type: 'hex_flip',
          title: `${updated.name} flipped to ${save.clubName}!`,
          subtitle: result.message,
          actor: save.playerName,
          actorElo: save.elo,
          club: save.clubName,
          distanceMeters: 200,
          timestampMs: Date.now(),
          engagement: 26,
          challengeable: false,
        },
        ...prev,
      ]);
    }

    if (user && updated) {
      saveHexClaimToCloud({
        zoneId: updated.id,
        ownerClub: updated.ownerClub,
        influence: updated.influence,
        contested: updated.contested,
      }).catch((err) => console.error('Hex claim sync failed:', err));
    }
  };

  const handleAddMeetup = (title: string, subtitle: string) => {
    setFeedEvents((prev) => [
      {
        id: `evt_meet_${Date.now()}`,
        type: 'meetup',
        title,
        subtitle,
        actor: save.playerName,
        actorElo: save.elo,
        club: save.clubName,
        distanceMeters: 150,
        timestampMs: Date.now(),
        engagement: 15,
        challengeable: false,
      },
      ...prev,
    ]);
    showToast('Local meetup posted to Discovery Feed.');
  };

  const handleSaveResearch = async (topic: string, markdown: string) => {
    let id = `local_${Date.now()}`;
    if (user) {
      try {
        const cloudId = await saveResearchToCloud(topic, markdown);
        if (cloudId) id = cloudId;
      } catch (err) {
        console.error('Research cloud save failed:', err);
      }
    }
    setSavedResearch((prev) => [{ id, topic, reportMarkdown: markdown, createdAtMs: Date.now() }, ...prev]);
    setSave((prev) => ({ ...prev, alphaXp: prev.alphaXp + 15 }));
  };

  const handleDeleteResearch = async (id: string) => {
    setSavedResearch((prev) => prev.filter((item) => item.id !== id));
    if (user && !id.startsWith('local_')) {
      try {
        await deleteResearchFromCloud(id);
      } catch (err) {
        console.error('Research cloud delete failed:', err);
      }
    }
    showToast('Research dossier removed.');
  };

  const handleSendMessage = async (peerName: string, body: string) => {
    const trimmed = body.trim().slice(0, 400);
    if (!trimmed) return;
    let id = `local_msg_${Date.now()}`;
    if (user) {
      try {
        const cloudId = await saveMessageToCloud({ peerName, sender: 'player', body: trimmed });
        if (cloudId) id = cloudId;
      } catch (err) {
        console.error('Message cloud save failed:', err);
      }
    }
    setMessages((prev) => [
      ...prev,
      { id, peerName, sender: 'player', body: trimmed, createdAtMs: Date.now() },
    ]);
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in — cloud sync active.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google sign-in canceled.');
    }
  };

  const handleOpenOtpGate = () => {
    if (save.otpVerified) {
      void handleSignIn();
    } else {
      setOtpGateOpen(true);
    }
  };

  const handleOtpVerifiedAndSync = (_email: string, token: string) => {
    setOtpToken(token);
    setSave((prev) => ({ ...prev, otpVerified: true }));
    setOtpGateOpen(false);
    void handleSignIn();
  };

  const handleSocialAction = (peerId: string, action: SocialAction) => {
    const resp = executeBridgeCommand({
      jsonrpc: '2.0',
      id: `social-${Date.now()}`,
      version: LCS_BRIDGE_VERSION,
      method: 'social.applyAction',
      params: { peers, peerId, action },
    });
    const next = (resp.result as { peers?: PeerProfile[] } | undefined)?.peers;
    if (next) {
      setPeers(next);
      const labelMap: Record<SocialAction, string> = {
        follow: 'Followed player.',
        unfollow: 'Unfollowed player.',
        send_request: 'Connection request sent.',
        cancel_request: 'Connection request canceled.',
        accept_request: 'Connection accepted — now mutual!',
        reject_request: 'Connection request declined.',
        disconnect: 'Disconnected.',
      };
      showToast(labelMap[action]);
    }
  };

  const handleSignOut = async () => {
    await signOutPlayer();
    setUser(null);
    setOtpToken(null);
    showToast('Signed out — local cache remains active.');
  };

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'radar', label: 'Radar', icon: <Compass size={18} /> },
    { id: 'territory', label: 'Territory', icon: <Hexagon size={18} /> },
    { id: 'play', label: 'Play', icon: <Swords size={18} /> },
    { id: 'feed', label: 'Feed', icon: <Newspaper size={18} /> },
    { id: 'profile', label: 'Profile', icon: <UserIcon size={18} /> },
  ];

  if (!entered) {
    return (
      <ErrorBoundary>
        <TitleScreen
          onStart={() => {
            sfxTick();
            setEntered(true);
          }}
          theme={save.theme}
          onToggleTheme={handleToggleTheme}
        />
      </ErrorBoundary>
    );
  }

  const ownedHexCount = zones.filter((z) => z.ownership === 'player').length;

  return (
    <ErrorBoundary>
      {/* Centered Matte Presentation Backdrop */}
      <div className="min-h-[100dvh] w-full flex items-center justify-center bg-slate-200 dark:bg-slate-950 p-0 sm:p-4">
        {/* LOCKED 390px VIEWPORT CONTRACT FRAME */}
        <div
          data-viewport-contract="390px-locked"
          className="w-full max-w-[390px] sm:w-[390px] h-[100dvh] sm:h-[844px] sm:max-h-[calc(100dvh-2rem)] relative overflow-hidden bg-[var(--surface)] text-[var(--ink)] flex flex-col sm:rounded-[32px] sm:border-[3px] sm:border-[var(--border)] sm:shadow-2xl"
        >
          {/* Case A Google Maps Quota Banner */}
          {quotaExceeded && (
            <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-3 py-1.5 text-[11px] text-center shrink-0 z-30">
              <span>
                Maps quota reached.{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950"
                >
                  Details
                </a>
              </span>
            </div>
          )}

          {/* Fixed-bounds Scrollable Main Area inside 390px Frame */}
          <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3.5 pt-3 pb-[92px] space-y-3">
            {/* Compact Alpha Companion State-Machine Alert Strip */}
            {alphaAlert && save.privacyControls.matchAlerts && (
              <div className="tactile-card rounded-2xl px-3 py-2 flex items-center justify-between gap-2 h-[54px] shrink-0 overflow-hidden">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      alphaAlert.priority === 'amber'
                        ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                        : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {alphaAlert.priority === 'amber' ? <AlertTriangle size={14} /> : <Sparkles size={14} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-display font-bold truncate leading-tight">
                      Alpha [{alphaRank.rank} · {alphaAlert.mood}]: {alphaAlert.headline}
                    </p>
                    <p className="text-[10px] text-[var(--ink-muted)] truncate leading-tight">
                      {save.streak}d streak · {save.influencePoints} IP
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (alphaAlert.actionTarget === 'play' && alphaAlert.candidateName) {
                      handleChallenge(
                        alphaAlert.candidateName,
                        alphaAlert.candidateElo ?? 1250,
                        alphaAlert.candidateTier ?? 'Knight',
                      );
                    } else {
                      setActiveTab(alphaAlert.actionTarget);
                    }
                  }}
                  className="text-[11px] font-display font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer shrink-0 inline-flex items-center gap-1"
                >
                  <Flame size={11} className="text-amber-500" />
                  Open
                </button>
              </div>
            )}

            {activeTab === 'radar' && (
              <RadarTab
                radarOptIn={save.radarOptIn}
                onToggleOptIn={() =>
                  setSave((prev) => ({ ...prev, radarOptIn: !prev.radarOptIn }))
                }
                scanRangeMeters={save.scanRangeMeters}
                onChangeScanRange={(range) =>
                  setSave((prev) => ({ ...prev, scanRangeMeters: range }))
                }
                fuzzRadiusMeters={save.fuzzRadiusMeters}
                onChangeFuzzRadius={(r) =>
                  setSave((prev) => ({ ...prev, fuzzRadiusMeters: r }))
                }
                onChallenge={handleChallenge}
                quotaExceeded={quotaExceeded}
              />
            )}

            {activeTab === 'territory' && (
              <TerritoryTab
                zones={zones}
                influencePoints={save.influencePoints}
                playerClub={save.clubName}
                onSpendInfluence={handleSpendInfluence}
              />
            )}

            {activeTab === 'play' && (
              <PlayTab
                playerName={save.playerName}
                playerElo={save.elo}
                scanRangeMeters={save.scanRangeMeters}
                onChangeScanRange={(range) =>
                  setSave((prev) => ({ ...prev, scanRangeMeters: range }))
                }
                alphaRank={alphaRank}
                matchConfig={matchConfig}
                onChangeMatchConfig={setMatchConfig}
                onMatchCompleted={handleMatchCompleted}
                onGoTerritory={() => setActiveTab('territory')}
                soundMuted={soundMuted}
                onToggleMute={handleToggleMute}
                onToast={showToast}
              />
            )}

            {activeTab === 'feed' && (
              <FeedTab
                events={feedEvents}
                userClub={save.clubName}
                onAddMeetup={handleAddMeetup}
                onChallenge={handleChallenge}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileTab
                playerName={save.playerName}
                clubName={save.clubName}
                elo={save.elo}
                wins={save.wins}
                losses={save.losses}
                draws={save.draws}
                dailyXp={save.dailyXp}
                dailyGoal={save.dailyGoal}
                streak={save.streak}
                freezeShields={save.freezeShields}
                amber={save.amber}
                alphaXp={save.alphaXp}
                equippedGear={save.equippedGear}
                unlockedGear={save.unlockedGear}
                solvedPuzzleIds={save.solvedPuzzleIds}
                hexesOwned={ownedHexCount}
                lastResult={save.lastResult}
                theme={save.theme}
                privacyControls={save.privacyControls}
                onTogglePrivacy={(key) =>
                  setSave((prev) => ({
                    ...prev,
                    privacyControls: {
                      ...prev.privacyControls,
                      [key]: !prev.privacyControls[key],
                    },
                  }))
                }
                avatarAssets={save.avatarAssets}
                onToggleAvatarAsset={(assetKey) =>
                  setSave((prev) => ({
                    ...prev,
                    avatarAssets: {
                      ...prev.avatarAssets,
                      [assetKey]: !prev.avatarAssets[assetKey],
                    },
                  }))
                }
                avatarRig={save.avatarRig}
                onChangeAvatarRig={(rig) => setSave((prev) => ({ ...prev, avatarRig: rig }))}
                avatarColorway={save.avatarColorway}
                onChangeAvatarColorway={(cw) =>
                  setSave((prev) => ({ ...prev, avatarColorway: cw }))
                }
                facialSculpt={save.facialSculpt}
                onChangeFacialSculpt={(facialSculpt) =>
                  setSave((prev) => ({ ...prev, facialSculpt }))
                }
                bio={save.bio}
                onChangeBio={(bio) => setSave((prev) => ({ ...prev, bio }))}
                favoriteOpenings={save.favoriteOpenings}
                onToggleOpening={(opening) =>
                  setSave((prev) => ({
                    ...prev,
                    favoriteOpenings: prev.favoriteOpenings.includes(opening)
                      ? prev.favoriteOpenings.filter((o) => o !== opening)
                      : [...prev.favoriteOpenings, opening].slice(0, 10),
                  }))
                }
                preferredTimeControls={save.preferredTimeControls}
                onToggleTimeControl={(tc) =>
                  setSave((prev) => ({
                    ...prev,
                    preferredTimeControls: prev.preferredTimeControls.includes(tc)
                      ? prev.preferredTimeControls.filter((t) => t !== tc)
                      : [...prev.preferredTimeControls, tc].slice(0, 8),
                  }))
                }
                otpVerified={save.otpVerified}
                onOpenOtpGate={handleOpenOtpGate}
                alphaRank={alphaRank}
                peers={peers}
                onSocialAction={handleSocialAction}
                socialGraph={save.socialGraph}
                onToggleFollow={() =>
                  setSave((prev) => {
                    const nextFollow = !prev.socialGraph.following;
                    return {
                      ...prev,
                      socialGraph: {
                        ...prev.socialGraph,
                        following: nextFollow,
                        followerCount: Math.max(0, prev.socialGraph.followerCount + (nextFollow ? 1 : -1)),
                      },
                    };
                  })
                }
                onToggleConnect={() =>
                  setSave((prev) => {
                    const nextConn = !prev.socialGraph.connected;
                    return {
                      ...prev,
                      socialGraph: {
                        ...prev.socialGraph,
                        connected: nextConn,
                        connectionCount: Math.max(0, prev.socialGraph.connectionCount + (nextConn ? 1 : -1)),
                      },
                    };
                  })
                }
                onChallengePeer={(peerName = 'Riya_K', peerElo = 1410) =>
                  handleChallenge(peerName, peerElo, peerElo >= 1500 ? 'Grandmaster' : peerElo >= 1300 ? 'Tactician' : 'Knight')
                }
                messages={messages}
                onSendMessage={handleSendMessage}
                onToggleTheme={handleToggleTheme}
                signedInUser={
                  user
                    ? { uid: user.uid, displayName: user.displayName, email: user.email }
                    : null
                }
                onSignOut={handleSignOut}
                onBuyGear={(gearId, cost) => {
                  setSave((prev) => ({
                    ...prev,
                    amber: Math.max(0, prev.amber - cost),
                    unlockedGear: prev.unlockedGear.includes(gearId)
                      ? prev.unlockedGear
                      : [...prev.unlockedGear, gearId],
                    equippedGear: gearId,
                  }));
                  sfxVictory();
                  showToast('Cosmetic unlocked and equipped!');
                }}
                onEquipGear={(gearId) => {
                  setSave((prev) => ({ ...prev, equippedGear: gearId }));
                  showToast('Gear equipped on Alpha.');
                }}
                onBuyFreezeShield={() => {
                  setSave((prev) => ({
                    ...prev,
                    amber: Math.max(0, prev.amber - 50),
                    freezeShields: prev.freezeShields + 1,
                  }));
                  showToast('Streak Freeze shield added.');
                }}
                onSolvePuzzle={(puzzleId, xp, amberGain) => {
                  sfxVictory();
                  setSave((prev) => {
                    const already = prev.solvedPuzzleIds.includes(puzzleId);
                    return {
                      ...prev,
                      dailyXp: prev.dailyXp + (already ? 5 : xp),
                      alphaXp: prev.alphaXp + (already ? 5 : xp),
                      amber: prev.amber + (already ? 2 : amberGain),
                      solvedPuzzleIds: already
                        ? prev.solvedPuzzleIds
                        : [...prev.solvedPuzzleIds, puzzleId],
                    };
                  });
                  showToast(`Puzzle solved! +${xp} XP · +${amberGain} Amber`);
                }}
                savedResearch={savedResearch}
                onSaveResearch={handleSaveResearch}
                onDeleteResearch={handleDeleteResearch}
                onToast={showToast}
              />
            )}
          </main>

          {/* IMMUTABLE FLOATING 5-TAB BOTTOM NAVIGATION DOCK (Strictly inside 390px frame) */}
          <nav
            aria-label="Primary 5-tab navigation"
            className="absolute bottom-3 left-3 right-3 z-40"
          >
            <div className="tactile-card rounded-2xl p-1.5 grid grid-cols-5 gap-1 bg-[var(--card)]/95 backdrop-blur-md">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      sfxTick();
                      setActiveTab(item.id);
                    }}
                    className={`tactile-btn min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                      active
                        ? 'tactile-btn-emerald'
                        : 'text-[var(--ink-muted)] hover:bg-[var(--card-alt)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {item.icon}
                    <span className="text-[10px] font-display font-bold leading-none whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Tactile Toast Notification (Strictly inside 390px frame) */}
          {toast && (
            <div className="absolute bottom-[82px] left-3 right-3 z-50 pointer-events-none flex justify-center">
              <div className="tactile-card rounded-xl px-3.5 py-2 text-xs font-semibold text-[var(--ink)] max-w-full text-center">
                {toast}
              </div>
            </div>
          )}

          {/* Custom 4-Digit Email OTP Verification Gate (Scoped inside 390px frame) */}
          <OtpAuthGate
            open={otpGateOpen}
            defaultEmail={user?.email ?? ''}
            onClose={() => setOtpGateOpen(false)}
            onVerifiedAndSync={handleOtpVerifiedAndSync}
          />
        </div>
      </div>
    </ErrorBoundary>
  );
}
