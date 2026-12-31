import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, type User } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  deleteDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutPlayer(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged, type User };

export interface PrivacyControls {
  discoverable: boolean;
  exactClub: boolean;
  autoAcceptFriends: boolean;
  matchAlerts: boolean;
}

export interface AvatarAssets {
  t2Fox: boolean;
  varsityJacket: boolean;
  cyberVisor: boolean;
}

export interface SocialGraphState {
  following: boolean;
  connected: boolean;
  followerCount: number;
  connectionCount: number;
}

export interface DirectMessageItem {
  id: string;
  peerName: string;
  sender: 'player' | 'peer';
  body: string;
  createdAtMs: number;
}

export type ScanRangeMeters = 500 | 2000 | 5000;
export type AvatarRig = 'male' | 'female' | 'unisex';
export type AvatarColorway = 'emerald' | 'amber' | 'obsidian' | 'crimson' | 'ivory';

export interface FacialSculptState {
  brows: number;
  lips: number;
  nose: number;
  jawline: number;
}

export interface SyncedPlayerPayload {
  uid: string;
  displayName: string;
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
  alphaTier: 'Spark' | 'Scout' | 'Knight' | 'Tactician' | 'Grandmaster' | 'Star Sovereign';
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
}

export async function loadPlayerProfileFromCloud(uid: string): Promise<Partial<SyncedPlayerPayload> | null> {
  const path = `players/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'players', uid));
    if (!snap.exists()) return null;
    return snap.data() as Partial<SyncedPlayerPayload>;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePlayerProfileToCloud(payload: SyncedPlayerPayload): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== payload.uid) return;
  const path = `players/${uid}`;
  try {
    await setDoc(doc(db, 'players', uid), {
      uid: payload.uid,
      displayName: payload.displayName.slice(0, 64),
      clubName: payload.clubName.slice(0, 64),
      elo: Math.max(100, Math.min(3500, Math.round(payload.elo))),
      wins: Math.max(0, Math.round(payload.wins)),
      losses: Math.max(0, Math.round(payload.losses)),
      draws: Math.max(0, Math.round(payload.draws)),
      dailyXp: Math.max(0, Math.round(payload.dailyXp)),
      dailyGoal: Math.max(10, Math.min(500, Math.round(payload.dailyGoal))),
      streak: Math.max(0, Math.round(payload.streak)),
      freezeShields: Math.max(0, Math.min(20, Math.round(payload.freezeShields))),
      amber: Math.max(0, Math.min(1000000, Math.round(payload.amber))),
      influencePoints: Math.max(0, Math.min(1000000, Math.round(payload.influencePoints))),
      alphaXp: Math.max(0, Math.min(1000000, Math.round(payload.alphaXp))),
      alphaTier: payload.alphaTier,
      equippedGear: payload.equippedGear.slice(0, 48),
      unlockedGear: payload.unlockedGear.slice(0, 30),
      solvedPuzzleIds: payload.solvedPuzzleIds.slice(0, 200),
      theme: payload.theme,
      radarOptIn: Boolean(payload.radarOptIn),
      fuzzRadiusMeters: Math.max(150, Math.min(5000, Math.round(payload.fuzzRadiusMeters))),
      scanRangeMeters:
        payload.scanRangeMeters === 5000 ? 5000 : payload.scanRangeMeters === 500 ? 500 : 2000,
      bio: payload.bio.slice(0, 200),
      favoriteOpenings: payload.favoriteOpenings.slice(0, 10),
      preferredTimeControls: payload.preferredTimeControls.slice(0, 8),
      otpVerified: Boolean(payload.otpVerified),
      avatarRig: payload.avatarRig,
      avatarColorway: payload.avatarColorway,
      facialSculpt: {
        brows: Math.max(-10, Math.min(10, Math.round(payload.facialSculpt.brows))),
        lips: Math.max(-10, Math.min(10, Math.round(payload.facialSculpt.lips))),
        nose: Math.max(-10, Math.min(10, Math.round(payload.facialSculpt.nose))),
        jawline: Math.max(-10, Math.min(10, Math.round(payload.facialSculpt.jawline))),
      },
      privacyControls: {
        discoverable: Boolean(payload.privacyControls.discoverable),
        exactClub: Boolean(payload.privacyControls.exactClub),
        autoAcceptFriends: Boolean(payload.privacyControls.autoAcceptFriends),
        matchAlerts: Boolean(payload.privacyControls.matchAlerts),
      },
      avatarAssets: {
        t2Fox: Boolean(payload.avatarAssets.t2Fox),
        varsityJacket: Boolean(payload.avatarAssets.varsityJacket),
        cyberVisor: Boolean(payload.avatarAssets.cyberVisor),
      },
      socialGraph: {
        following: Boolean(payload.socialGraph.following),
        connected: Boolean(payload.socialGraph.connected),
        followerCount: Math.max(0, Math.round(payload.socialGraph.followerCount)),
        connectionCount: Math.max(0, Math.round(payload.socialGraph.connectionCount)),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMatchToCloud(match: {
  opponentName: string;
  mode: 'quick' | 'ranked' | 'alpha';
  result: 'win' | 'loss' | 'draw';
  eloDelta: number;
  influenceEarned: number;
  pgn: string;
  fen: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `players/${uid}/matches`;
  try {
    await addDoc(collection(db, 'players', uid, 'matches'), {
      ownerId: uid,
      opponentName: match.opponentName.slice(0, 64),
      mode: match.mode,
      result: match.result,
      eloDelta: Math.max(-200, Math.min(200, Math.round(match.eloDelta))),
      influenceEarned: Math.max(0, Math.min(1000, Math.round(match.influenceEarned))),
      pgn: match.pgn.slice(0, 8000),
      fen: match.fen.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface SavedResearchItem {
  id: string;
  topic: string;
  reportMarkdown: string;
  createdAtMs: number;
}

export async function loadResearchFromCloud(uid: string): Promise<SavedResearchItem[]> {
  const path = `players/${uid}/research`;
  try {
    const q = query(
      collection(db, 'players', uid, 'research'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
      return {
        id: d.id,
        topic: String(data.topic ?? ''),
        reportMarkdown: String(data.reportMarkdown ?? ''),
        createdAtMs: ts,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveResearchToCloud(topic: string, reportMarkdown: string): Promise<string | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const path = `players/${uid}/research`;
  try {
    const ref = await addDoc(collection(db, 'players', uid, 'research'), {
      ownerId: uid,
      topic: topic.slice(0, 240),
      reportMarkdown: reportMarkdown.slice(0, 24000),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteResearchFromCloud(dossierId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `players/${uid}/research/${dossierId}`;
  try {
    await deleteDoc(doc(db, 'players', uid, 'research', dossierId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveHexClaimToCloud(claim: {
  zoneId: string;
  ownerClub: string;
  influence: number;
  contested: boolean;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `hexClaims/${claim.zoneId}`;
  try {
    await setDoc(doc(db, 'hexClaims', claim.zoneId), {
      zoneId: claim.zoneId,
      ownerUid: uid,
      ownerClub: claim.ownerClub.slice(0, 64),
      influence: Math.max(0, Math.min(100000, Math.round(claim.influence))),
      contested: Boolean(claim.contested),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadMessagesFromCloud(uid: string): Promise<DirectMessageItem[]> {
  const path = `players/${uid}/messages`;
  try {
    const q = query(
      collection(db, 'players', uid, 'messages'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
      return {
        id: d.id,
        peerName: String(data.peerName ?? 'Riya_K'),
        sender: data.sender === 'peer' ? 'peer' : 'player',
        body: String(data.body ?? ''),
        createdAtMs: ts,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMessageToCloud(msg: {
  peerName: string;
  sender: 'player' | 'peer';
  body: string;
}): Promise<string | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const path = `players/${uid}/messages`;
  try {
    const ref = await addDoc(collection(db, 'players', uid, 'messages'), {
      ownerId: uid,
      peerName: msg.peerName.slice(0, 64),
      sender: msg.sender,
      body: msg.body.slice(0, 400),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
