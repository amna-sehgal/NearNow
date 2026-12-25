'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/ui/Avatar';
import Tag from '@/components/ui/Tag';
import { Radio, Clock, Check, X, MessageCircle } from 'lucide-react';

const INTENTS = [
  { key: 'build',     label: 'Build',     desc: 'Work on a project together' },
  { key: 'learn',     label: 'Learn',     desc: 'Study or learn a skill together' },
  { key: 'debug',     label: 'Debug',     desc: 'Get unstuck on a problem' },
  { key: 'research',  label: 'Research',  desc: 'Explore a question' },
  { key: 'hackathon', label: 'Hackathon', desc: 'Find a hackathon teammate' },
];
const DURATIONS = [
  { m: 30, label: '30 min' },
  { m: 60, label: '1 hour' },
  { m: 120, label: '2 hours' },
];

const ROLE_SKILLS: Record<string, string[]> = {
  'Frontend Developer': ['react', 'next.js', 'typescript', 'tailwindcss', 'tailwind', 'vue', 'html', 'css'],
  'Backend Developer': ['node.js', 'express', 'python', 'fastapi', 'postgresql', 'mongodb', 'redis', 'django'],
  'Full Stack Developer': ['react', 'node.js', 'next.js', 'postgresql', 'mongodb'],
  'UI/UX Designer': ['figma', 'ui/ux', 'design'],
  'ML Engineer': ['tensorflow', 'python', 'pytorch', 'llms', 'scikit-learn'],
  'DevOps Engineer': ['docker', 'aws', 'ci/cd', 'linux', 'kubernetes'],
  'Mobile Developer': ['flutter', 'react native', 'kotlin', 'swift'],
  'Data Scientist': ['python', 'tensorflow', 'pandas', 'sql'],
};

interface LiveProfile {
  id: string;
  name: string;
  handle: string;
  avatar?: string | null;
  college?: string | null;
  skills?: string[] | null;
  looking_for?: string[] | null;
}

interface Availability {
  user_id: string;
  intent: string;
  note?: string | null;
  expires_at: string;
}

interface LiveMatchBase {
  id: string;
  user_a: string;
  user_b: string;
  intent: string;
  status: string;
  goal?: string | null;
  next_step?: string | null;
}

interface LiveMatch extends LiveMatchBase {
  other: LiveProfile;
}

interface AvailabilityCandidate extends Availability {
  profile: LiveProfile;
  reasons: string[];
  score: number;
}

interface BlockRow {
  blocker_id: string;
  blocked_id: string;
}

interface AvailabilityRow extends Availability {
  profiles?: LiveProfile | LiveProfile[] | null;
}

function intentLabel(key: string): string {
  const found = INTENTS.find(i => i.key === key);
  return found ? found.label : key;
}

function canFill(role: string, skills: string[]): boolean {
  const list: string[] = ROLE_SKILLS[role] || [];
  return (skills || []).some((s: string) => list.includes(s.toLowerCase()));
}

// Transparent rule-based matching: returns the reasons, not a mystery percentage
function explain(me: LiveProfile | null, other: LiveProfile | null, myIntent: string, theirIntent: string) {
  const reasons: string[] = [];
  let score = 0;
  const mySkills: string[] = me?.skills || [];
  const theirSkills: string[] = other?.skills || [];
  const myLooking: string[] = me?.looking_for || [];
  const theirLooking: string[] = other?.looking_for || [];

  if (myIntent === theirIntent) {
    reasons.push(`You both want to ${intentLabel(myIntent).toLowerCase()}`);
    score += 40;
  }
  const theyFill = myLooking.filter((r: string) => canFill(r, theirSkills));
  if (theyFill.length > 0) {
    reasons.push(`They have the skills for ${theyFill[0]}, which you're looking for`);
    score += 30;
  }
  const iFill = theirLooking.filter((r: string) => canFill(r, mySkills));
  if (iFill.length > 0) {
    reasons.push(`You have the skills for ${iFill[0]}, which they're looking for`);
    score += 30;
  }
  const shared = mySkills.filter((s: string) => theirSkills.includes(s));
  if (shared.length > 0) {
    reasons.push(`Shared skills: ${shared.slice(0, 3).join(', ')}`);
    score += Math.min(shared.length * 5, 15);
  }
  if (me?.college && other?.college && me.college === other.college) {
    reasons.push('Same college');
    score += 5;
  }
  return { reasons, score };
}

export default function LivePage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [myProfile, setMyProfile] = useState<LiveProfile | null>(null);
  const [myAvail, setMyAvail] = useState<Availability | null>(null);
  const [pool, setPool] = useState<AvailabilityCandidate[]>([]);
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  const [intent, setIntent] = useState('build');
  const [duration, setDuration] = useState(60);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const nowIso = new Date().toISOString();

    const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    setMyProfile(prof);

    const { data: mine } = await supabase
      .from('availability').select('*')
      .eq('user_id', user.id).gt('expires_at', nowIso).maybeSingle();
    setMyAvail(mine);

    const { data: blocks } = await supabase
      .from('user_blocks').select('blocker_id, blocked_id')
      .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`);
    const hidden = new Set<string>(
      (blocks || []).map((b: BlockRow) => (b.blocker_id === user.id ? b.blocked_id : b.blocker_id))
    );

    const { data: ms } = await supabase
      .from('live_matches').select('*')
      .or(`user_a.eq.${user.id},user_b.eq.${user.id}`)
      .in('status', ['pending', 'accepted'])
      .order('updated_at', { ascending: false });
    const matchList: LiveMatchBase[] = ms || [];
    const otherIds: string[] = Array.from(
      new Set(matchList.map(m => (m.user_a === user.id ? m.user_b : m.user_a)))
    );
    const profMap: Record<string, LiveProfile> = {};
    if (otherIds.length > 0) {
      const { data: others } = await supabase
        .from('profiles').select('id, name, handle, avatar, college').in('id', otherIds);
      (others || []).forEach((p: LiveProfile) => { profMap[p.id] = p; });
    }
    const combinedMatches = matchList
      .map(m => ({ ...m, other: profMap[m.user_a === user.id ? m.user_b : m.user_a] }))
      .filter((m): m is LiveMatch => Boolean(m.other && !hidden.has(m.other.id)));
    setMatches(combinedMatches);

    if (mine) {
      const { data: rows } = await supabase
        .from('availability')
        .select('*, profiles:user_id(id, name, handle, avatar, college, skills, looking_for)')
        .gt('expires_at', nowIso)
        .neq('user_id', user.id);
      const list = ((rows || []) as AvailabilityRow[])
        .map((row: AvailabilityRow) => {
          const p = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
          const { reasons, score } = explain(prof, p ?? null, mine.intent, row.intent);
          return { ...row, profile: p, reasons, score };
        })
        .filter((r): r is AvailabilityCandidate => Boolean(r.profile && !hidden.has(r.user_id)))
        .sort((a, b) => b.score - a.score);
      setPool(list);
    } else {
      setPool([]);
    }
    setNow(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    // The initial load synchronizes component state with the remote session.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const supabase = createClient();
    const channel = supabase
      .channel('live-page')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'availability' }, () => { load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_matches' }, () => { load(); })
      .subscribe();
    const timer = setInterval(() => { load(); }, 60000);
    return () => { supabase.removeChannel(channel); clearInterval(timer); };
  }, [load]);

  const goLive = async () => {
    if (!userId) return;
    setBusy('golive');
    const supabase = createClient();
    await supabase.from('availability').upsert({
      user_id: userId,
      intent,
      note: note.trim() || null,
      expires_at: new Date(Date.now() + duration * 60000).toISOString(),
    });
    await load();
    setBusy(null);
  };

  const stopLive = async () => {
    if (!userId) return;
    setBusy('stop');
    const supabase = createClient();
    await supabase.from('availability').delete().eq('user_id', userId);
    await load();
    setBusy(null);
  };

  const invite = async (target: AvailabilityCandidate) => {
    if (!userId || !myProfile || !myAvail) return;
    setBusy(target.user_id);
    const supabase = createClient();
    const { error } = await supabase.from('live_matches').insert({
      user_a: userId,
      user_b: target.user_id,
      intent: myAvail.intent,
      status: 'pending',
    });
    if (!error) {
      await supabase.from('notifications').insert({
        user_id: target.user_id,
        type: 'live_invite',
        title: 'Collaboration invite',
        body: `${myProfile.name} wants to ${intentLabel(myAvail.intent).toLowerCase()} with you`,
        link: '/live',
        read: false,
      });
    }
    await load();
    setBusy(null);
  };

  const respond = async (m: LiveMatch, accept: boolean) => {
    if (!userId || !myProfile) return;
    setBusy(m.id);
    const supabase = createClient();
    await supabase.from('live_matches')
      .update({ status: accept ? 'accepted' : 'declined', updated_at: new Date().toISOString() })
      .eq('id', m.id);
    if (accept) {
      await supabase.from('notifications').insert({
        user_id: m.user_a,
        type: 'live_accepted',
        title: 'Invite accepted',
        body: `${myProfile.name} accepted. Say hi and agree on a first task.`,
        link: `/chat/${m.id}`,
        read: false,
      });
      router.push(`/chat/${m.id}`);
      return;
    }
    await load();
    setBusy(null);
  };

  const invites = matches.filter(m => m.status === 'pending' && m.user_b === userId);
  const convos = matches.filter(m => m.status === 'accepted');
  const engaged: Record<string, LiveMatch> = {};
  matches.forEach(m => { engaged[m.other.id] = m; });

  const minsLeft = myAvail
    ? Math.max(0, Math.round((new Date(myAvail.expires_at).getTime() - now) / 60000))
    : 0;

  return (
    <div className="min-h-screen" style={{ background: '#0D0D0F' }}>
      <header className="sticky top-0 z-20 border-b px-4 md:px-8 h-14 flex items-center gap-2"
        style={{ background: 'rgba(13,13,15,0.92)', backdropFilter: 'blur(12px)', borderColor: '#2A2A30' }}>
        <Radio size={16} style={{ color: '#C8F135' }} />
        <h1 className="font-display font-bold text-base" style={{ color: '#E8E8F0' }}>Live Collaboration</h1>
      </header>

      <main className="max-w-3xl mx-auto px-4 md:px-8 py-6 flex flex-col gap-6">
        {loading ? (
          <div className="h-40 rounded-2xl border animate-pulse" style={{ background: '#141416', borderColor: '#2A2A30' }} />
        ) : (
          <>
            {/* GO LIVE / STATUS */}
            {!myAvail ? (
              <div className="rounded-2xl border p-5" style={{ background: '#141416', borderColor: 'rgba(200,241,53,0.15)' }}>
                <h2 className="font-display font-bold text-lg mb-1" style={{ color: '#E8E8F0' }}>Available to collaborate?</h2>
                <p className="font-body text-xs mb-4" style={{ color: '#7A7A8C' }}>
                  Pick what you want to do and for how long. You&apos;ll see other students who are live right now. Both of you must accept before chatting.
                </p>

                <p className="font-mono text-[11px] mb-2" style={{ color: '#7A7A8C' }}>I WANT TO</p>
                <div className="flex flex-wrap gap-2 mb-4">
                  {INTENTS.map(i => (
                    <button key={i.key} onClick={() => setIntent(i.key)}
                      className="px-3 py-2 rounded-xl border text-left transition-all"
                      style={{
                        background: intent === i.key ? 'rgba(200,241,53,0.1)' : '#1C1C20',
                        borderColor: intent === i.key ? 'rgba(200,241,53,0.4)' : '#2A2A30',
                      }}>
                      <div className="font-display font-medium text-xs" style={{ color: intent === i.key ? '#C8F135' : '#E8E8F0' }}>{i.label}</div>
                      <div className="font-body text-[10px]" style={{ color: '#7A7A8C' }}>{i.desc}</div>
                    </button>
                  ))}
                </div>

                <p className="font-mono text-[11px] mb-2" style={{ color: '#7A7A8C' }}>AVAILABLE FOR</p>
                <div className="flex gap-2 mb-4">
                  {DURATIONS.map(d => (
                    <button key={d.m} onClick={() => setDuration(d.m)}
                      className="h-8 px-3 rounded-full font-mono text-xs transition-all"
                      style={{
                        background: duration === d.m ? 'rgba(200,241,53,0.12)' : '#1C1C20',
                        border: `1px solid ${duration === d.m ? 'rgba(200,241,53,0.4)' : '#2A2A30'}`,
                        color: duration === d.m ? '#C8F135' : '#7A7A8C',
                      }}>{d.label}</button>
                  ))}
                </div>

                <input type="text" value={note} onChange={e => setNote(e.target.value)} maxLength={120}
                  placeholder="Optional: what exactly? e.g. stuck on a Supabase RLS bug"
                  className="w-full h-10 px-3 rounded-xl font-body text-sm outline-none mb-4"
                  style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#E8E8F0' }} />

                <button onClick={goLive} disabled={busy === 'golive'}
                  className="w-full h-11 rounded-xl font-display font-semibold text-sm"
                  style={{ background: '#C8F135', color: '#0D0D0F' }}>
                  {busy === 'golive' ? 'Going live...' : 'Go live'}
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border p-4 flex items-center gap-3 flex-wrap"
                style={{ background: '#141416', borderColor: 'rgba(200,241,53,0.25)' }}>
                <span className="pulse-dot w-2 h-2 rounded-full" style={{ background: '#C8F135', display: 'inline-block' }} />
                <div className="flex-1 min-w-0">
                  <p className="font-display font-semibold text-sm" style={{ color: '#E8E8F0' }}>
                    You&apos;re live to {intentLabel(myAvail.intent).toLowerCase()}
                  </p>
                  <p className="font-mono text-[10px] flex items-center gap-1" style={{ color: '#7A7A8C' }}>
                    <Clock size={10} /> {minsLeft} min left{myAvail.note ? ` · ${myAvail.note}` : ''}
                  </p>
                </div>
                <button onClick={stopLive} disabled={busy === 'stop'}
                  className="font-mono text-xs px-3 py-1.5 rounded-lg"
                  style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#7A7A8C' }}>
                  Stop
                </button>
              </div>
            )}

            {/* INCOMING INVITES */}
            {invites.length > 0 && (
              <div>
                <h2 className="font-mono text-xs mb-3" style={{ color: '#C8F135' }}>INVITES FOR YOU · {invites.length}</h2>
                <div className="flex flex-col gap-2">
                  {invites.map(m => (
                    <div key={m.id} className="rounded-xl border p-4 flex items-center gap-3 flex-wrap"
                      style={{ background: '#141416', borderColor: 'rgba(200,241,53,0.2)' }}>
                      <Avatar initials={m.other.avatar || m.other.name?.slice(0, 2).toUpperCase() || 'NN'} size="sm" />
                      <div className="flex-1 min-w-0">
                        <Link href={`/profile/${m.other.handle}`} className="font-display font-semibold text-sm" style={{ color: '#E8E8F0' }}>
                          {m.other.name}
                        </Link>
                        <p className="font-body text-xs" style={{ color: '#7A7A8C' }}>
                          wants to {intentLabel(m.intent).toLowerCase()} with you{m.other.college ? ` · ${m.other.college}` : ''}
                        </p>
                      </div>
                      <button onClick={() => respond(m, false)} disabled={busy === m.id}
                        className="flex items-center gap-1 font-body text-xs px-3 py-1.5 rounded-lg"
                        style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#7A7A8C' }}>
                        <X size={11} /> Decline
                      </button>
                      <button onClick={() => respond(m, true)} disabled={busy === m.id}
                        className="flex items-center gap-1 font-display font-medium text-xs px-3 py-1.5 rounded-lg"
                        style={{ background: '#C8F135', color: '#0D0D0F' }}>
                        <Check size={11} /> Accept
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CONVERSATIONS */}
            {convos.length > 0 && (
              <div>
                <h2 className="font-mono text-xs mb-3" style={{ color: '#7A7A8C' }}>YOUR COLLABORATIONS</h2>
                <div className="flex flex-col gap-2">
                  {convos.map(m => (
                    <Link key={m.id} href={`/chat/${m.id}`}
                      className="card-hover rounded-xl border p-4 flex items-center gap-3"
                      style={{ background: '#141416', borderColor: '#2A2A30' }}>
                      <Avatar initials={m.other.avatar || m.other.name?.slice(0, 2).toUpperCase() || 'NN'} size="sm" />
                      <div className="flex-1 min-w-0">
                        <p className="font-display font-semibold text-sm" style={{ color: '#E8E8F0' }}>{m.other.name}</p>
                        <p className="font-body text-xs truncate" style={{ color: '#7A7A8C' }}>
                          {m.next_step ? `Next: ${m.next_step}` : m.goal ? m.goal : `${intentLabel(m.intent)} · no task agreed yet`}
                        </p>
                      </div>
                      <MessageCircle size={15} style={{ color: '#C8F135' }} />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* LIVE POOL */}
            {myAvail && (
              <div>
                <h2 className="font-mono text-xs mb-3" style={{ color: '#7A7A8C' }}>LIVE NOW · {pool.length}</h2>
                {pool.length === 0 ? (
                  <div className="rounded-xl border p-6 text-center" style={{ background: '#141416', borderColor: '#2A2A30' }}>
                    <p className="font-display text-sm" style={{ color: '#3A3A46' }}>Nobody else is live right now.</p>
                    <p className="font-body text-xs mt-1" style={{ color: '#3A3A46' }}>
                      Stay live and you&apos;ll show up for anyone who joins. You can also browse Projects to join a team.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {pool.map(p => {
                      const state = engaged[p.user_id];
                      const profileSkills = p.profile.skills ?? [];
                      return (
                        <div key={p.user_id} className="rounded-2xl border p-4"
                          style={{ background: '#141416', borderColor: p.score >= 60 ? 'rgba(200,241,53,0.2)' : '#2A2A30' }}>
                          <div className="flex items-start gap-3">
                            <Avatar initials={p.profile.avatar || p.profile.name?.slice(0, 2).toUpperCase() || 'NN'} size="md" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Link href={`/profile/${p.profile.handle}`} className="font-display font-semibold text-sm" style={{ color: '#E8E8F0' }}>
                                  {p.profile.name}
                                </Link>
                                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                                  style={{ background: 'rgba(200,241,53,0.08)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.15)' }}>
                                  wants to {intentLabel(p.intent).toLowerCase()}
                                </span>
                              </div>
                              <p className="font-mono text-[10px]" style={{ color: '#7A7A8C' }}>
                                @{p.profile.handle}{p.profile.college ? ` · ${p.profile.college}` : ''}
                              </p>
                              {p.note && <p className="font-body text-xs mt-1" style={{ color: '#E8E8F0' }}>&ldquo;{p.note}&rdquo;</p>}
                              {p.reasons.length > 0 && (
                                <div className="mt-2 flex flex-col gap-1">
                                  {p.reasons.map((r: string) => (
                                    <p key={r} className="font-body text-[11px]" style={{ color: '#9BB82A' }}>✓ {r}</p>
                                  ))}
                                </div>
                              )}
                              {profileSkills.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  {profileSkills.slice(0, 4).map((s: string) => <Tag key={s} label={s} />)}
                                </div>
                              )}
                            </div>
                            <div className="flex-shrink-0">
                              {state && state.status === 'accepted' ? (
                                <Link href={`/chat/${state.id}`} className="font-display font-medium text-xs px-3 py-1.5 rounded-lg"
                                  style={{ background: 'rgba(200,241,53,0.1)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.2)' }}>
                                  Open chat
                                </Link>
                              ) : state && state.user_a === userId ? (
                                <span className="font-mono text-xs px-3 py-1.5 rounded-lg"
                                  style={{ background: '#1C1C20', color: '#7A7A8C', border: '1px solid #2A2A30' }}>Invited</span>
                              ) : state ? (
                                <span className="font-mono text-xs" style={{ color: '#9BB82A' }}>Respond above</span>
                              ) : (
                                <button onClick={() => invite(p)} disabled={busy === p.user_id}
                                  className="font-display font-medium text-xs px-3 py-1.5 rounded-lg"
                                  style={{ background: '#C8F135', color: '#0D0D0F' }}>
                                  {busy === p.user_id ? '...' : 'Invite'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
