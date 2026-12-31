import { useMemo, useState } from 'react';
import { Calendar, Flame, Plus, ShieldAlert, Sparkles, Swords } from 'lucide-react';
import {
  rankDiscoveryFeed,
  type FeedEvent,
  type FeedEventType,
} from '../engine/discoveryEngine';
import type { BotTier } from '../engine/chessEngine';
import { TactileButton } from './TactilePrimitives';

function timeAgoLabel(tsMs: number): string {
  const mins = Math.max(1, Math.floor((Date.now() - tsMs) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function FeedTab({
  events,
  userClub,
  onAddMeetup,
  onChallenge,
}: {
  events: FeedEvent[];
  userClub: string;
  onAddMeetup: (title: string, subtitle: string) => void;
  onChallenge: (name: string, elo: number, tier: BotTier['id']) => void;
}) {
  const [filter, setFilter] = useState<'all' | FeedEventType>('all');
  const [showComposer, setShowComposer] = useState(false);
  const [meetupTitle, setMeetupTitle] = useState('');
  const [meetupDetail, setMeetupDetail] = useState('');

  const ranked = useMemo(() => {
    const ordered = rankDiscoveryFeed(events, userClub);
    return filter === 'all' ? ordered : ordered.filter((e) => e.type === filter);
  }, [events, userClub, filter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetupTitle.trim()) return;
    onAddMeetup(
      meetupTitle.trim(),
      meetupDetail.trim() || 'Open boards ready for casual blitz or rated matches.',
    );
    setMeetupTitle('');
    setMeetupDetail('');
    setShowComposer(false);
  };

  const renderIcon = (type: FeedEventType) => {
    if (type === 'hex_flip') return <ShieldAlert size={16} className="text-amber-500" />;
    if (type === 'checkmate') return <Flame size={16} className="text-emerald-500" />;
    if (type === 'meetup') return <Calendar size={16} className="text-emerald-600 dark:text-emerald-400" />;
    return <Sparkles size={16} className="text-amber-500" />;
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-extrabold tracking-tight leading-tight">
            Discovery Feed
          </h2>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 truncate">
            Local mates, hex flips & meetups
          </p>
        </div>
        <TactileButton variant="emerald" size="sm" onClick={() => setShowComposer((s) => !s)}>
          <Plus size={14} />
          <span>{showComposer ? 'Close' : 'Meetup'}</span>
        </TactileButton>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--card-alt)] border border-[var(--border)] overflow-x-auto">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'checkmate', label: 'Mates' },
            { id: 'hex_flip', label: 'Turf' },
            { id: 'meetup', label: 'Meetups' },
            { id: 'evolution', label: 'Alpha' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[34px] flex-1 px-2 py-1 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              filter === tab.id
                ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Meetup Composer */}
      {showComposer && (
        <form onSubmit={handleSubmit} className="tactile-card rounded-2xl p-3.5 space-y-2.5">
          <h3 className="font-display font-bold text-sm">Host a Local Meetup</h3>
          <input
            type="text"
            required
            maxLength={80}
            value={meetupTitle}
            onChange={(e) => setMeetupTitle(e.target.value)}
            placeholder="e.g. Evening Blitz at Botanic Gate"
            className="w-full min-h-[40px] rounded-xl px-3 bg-[var(--card-alt)] border border-[var(--border)] text-xs text-[var(--ink)] focus:outline-2 focus:outline-emerald-500"
          />
          <input
            type="text"
            maxLength={160}
            value={meetupDetail}
            onChange={(e) => setMeetupDetail(e.target.value)}
            placeholder="Boards, time control, seating info"
            className="w-full min-h-[40px] rounded-xl px-3 bg-[var(--card-alt)] border border-[var(--border)] text-xs text-[var(--ink)] focus:outline-2 focus:outline-emerald-500"
          />
          <TactileButton type="submit" variant="amber" size="sm" className="w-full">
            Publish Meetup Card
          </TactileButton>
        </form>
      )}

      {/* Single-Column Feed Stream */}
      <div className="space-y-3">
        {ranked.map((item) => (
          <article key={item.id} className="tactile-card rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[var(--card-alt)] flex items-center justify-center shrink-0">
                  {renderIcon(item.type)}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--ink-muted)] truncate">
                    {item.actor} · {timeAgoLabel(item.timestampMs)}
                  </p>
                  <h3 className="font-display font-bold text-sm leading-snug">{item.title}</h3>
                </div>
              </div>
              <span className="text-[10px] font-mono-num font-semibold text-[var(--ink-muted)] shrink-0">
                {item.distanceMeters}m
              </span>
            </div>

            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{item.subtitle}</p>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
              <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                Score {item.score?.toFixed(1) ?? '—'} · Elo {item.actorElo}
              </span>
              {item.challengeable ? (
                <TactileButton
                  size="sm"
                  variant={item.type === 'hex_flip' ? 'amber' : 'emerald'}
                  onClick={() =>
                    onChallenge(item.actor, item.actorElo, item.suggestedBotTier ?? 'Knight')
                  }
                >
                  <Swords size={13} />
                  <span>Challenge</span>
                </TactileButton>
              ) : (
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Open Meetup
                </span>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
