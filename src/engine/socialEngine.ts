/**
 * Local Chess Star — Pure TypeScript Bidirectional Social Graph Engine
 * Zero UI/DOM/OS imports. Manages Followers, Following, Mutuals,
 * and Connection Request Accept/Reject state transitions deterministically.
 */

export type ConnectionStatus =
  | 'none'
  | 'outgoing_pending'
  | 'incoming_pending'
  | 'connected';

export type SocialAction =
  | 'follow'
  | 'unfollow'
  | 'send_request'
  | 'cancel_request'
  | 'accept_request'
  | 'reject_request'
  | 'disconnect';

export type RelationshipLabel = 'Mutual' | 'Following' | 'Follower' | 'None';

export interface PeerProfile {
  id: string;
  name: string;
  club: string;
  elo: number;
  bio: string;
  openings: string[];
  timeControls: string[];
  isFollowing: boolean;
  followsYou: boolean;
  connectionStatus: ConnectionStatus;
  suggestedBotTier: 'Spark' | 'Scout' | 'Knight' | 'Tactician' | 'Grandmaster' | 'Star Sovereign';
}

export interface SocialCounts {
  followers: number;
  following: number;
  mutuals: number;
  connected: number;
  pendingRequests: number;
}

export function createSeedPeers(): PeerProfile[] {
  return [
    {
      id: 'peer_riya',
      name: 'Riya_K',
      club: 'Amber Knights',
      elo: 1410,
      bio: 'Aggressive Sicilian player chasing Clocktower Row.',
      openings: ['Sicilian Defense', 'King’s Indian'],
      timeControls: ['3+2', '5+3'],
      isFollowing: true,
      followsYou: true,
      connectionStatus: 'incoming_pending',
      suggestedBotTier: 'Tactician',
    },
    {
      id: 'peer_marcus',
      name: 'MarcusV',
      club: 'Slate Gambit',
      elo: 1280,
      bio: 'Stone-table blitz regular and endgame grinder.',
      openings: ['London System', 'Caro-Kann'],
      timeControls: ['5+3', '10+0'],
      isFollowing: true,
      followsYou: false,
      connectionStatus: 'outgoing_pending',
      suggestedBotTier: 'Knight',
    },
    {
      id: 'peer_nadia',
      name: 'NadiaP',
      club: 'Emerald Rooks',
      elo: 1560,
      bio: 'Club captain defending Plaza Central every evening.',
      openings: ['Queen’s Gambit', 'French Defense'],
      timeControls: ['10+0', '15+10'],
      isFollowing: true,
      followsYou: true,
      connectionStatus: 'connected',
      suggestedBotTier: 'Grandmaster',
    },
    {
      id: 'peer_devon',
      name: 'DevonR',
      club: 'Amber Knights',
      elo: 1340,
      bio: 'Tactical bullet specialist exploring harbor boards.',
      openings: ['Italian Game', 'Scandinavian'],
      timeControls: ['1+0', '3+2'],
      isFollowing: false,
      followsYou: true,
      connectionStatus: 'incoming_pending',
      suggestedBotTier: 'Tactician',
    },
    {
      id: 'peer_kai',
      name: 'Kai_T',
      club: 'Emerald Rooks',
      elo: 1120,
      bio: 'Learning knight forks and daily mate-in-1 drills.',
      openings: ['Ruy Lopez', 'Vienna Game'],
      timeControls: ['5+3', '10+0'],
      isFollowing: false,
      followsYou: false,
      connectionStatus: 'none',
      suggestedBotTier: 'Scout',
    },
  ];
}

export function getRelationshipLabel(peer: PeerProfile): RelationshipLabel {
  if (peer.isFollowing && peer.followsYou) return 'Mutual';
  if (peer.isFollowing) return 'Following';
  if (peer.followsYou) return 'Follower';
  return 'None';
}

export function applySocialAction(
  peers: PeerProfile[],
  peerId: string,
  action: SocialAction,
): PeerProfile[] {
  return peers.map((peer) => {
    if (peer.id !== peerId) return peer;
    switch (action) {
      case 'follow':
        return { ...peer, isFollowing: true };
      case 'unfollow':
        return { ...peer, isFollowing: false };
      case 'send_request':
        if (peer.connectionStatus === 'connected') return peer;
        return { ...peer, connectionStatus: 'outgoing_pending' };
      case 'cancel_request':
        if (peer.connectionStatus !== 'outgoing_pending') return peer;
        return { ...peer, connectionStatus: 'none' };
      case 'accept_request':
        if (peer.connectionStatus !== 'incoming_pending') return peer;
        return { ...peer, connectionStatus: 'connected', followsYou: true, isFollowing: true };
      case 'reject_request':
        if (peer.connectionStatus !== 'incoming_pending') return peer;
        return { ...peer, connectionStatus: 'none' };
      case 'disconnect':
        return { ...peer, connectionStatus: 'none' };
      default:
        return peer;
    }
  });
}

export function computeSocialCounts(peers: PeerProfile[]): SocialCounts {
  return {
    followers: peers.filter((p) => p.followsYou).length,
    following: peers.filter((p) => p.isFollowing).length,
    mutuals: peers.filter((p) => p.isFollowing && p.followsYou).length,
    connected: peers.filter((p) => p.connectionStatus === 'connected').length,
    pendingRequests: peers.filter((p) => p.connectionStatus === 'incoming_pending').length,
  };
}
