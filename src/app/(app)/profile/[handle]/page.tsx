'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/lib/supabase/hooks';
import type { Profile } from '@/lib/supabase/hooks';
import { fetchUserBadges, fetchXpHistory, BadgeItem, XpLogItem } from '@/lib/actions/reputation';
import type { Activity } from '@/lib/data';
import Avatar from '@/components/ui/Avatar';
import Tag from '@/components/ui/Tag';
import ActivityCard from '@/components/ui/ActivityCard';
import { Globe, MapPin, GraduationCap, Edit3, ExternalLink, Award, History, X, Zap, BadgeCheck } from 'lucide-react';

function GithubIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/>
    </svg>
  );
}

function LinkedinIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
    </svg>
  );
}

function StatPill({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center px-4 py-3 rounded-xl border" style={{ background: '#141416', borderColor: '#2A2A30' }}>
      <span className="font-display font-bold text-xl" style={{ color: '#C8F135' }}>{value}</span>
      <span className="font-mono text-[10px] mt-0.5" style={{ color: '#7A7A8C' }}>{label}</span>
    </div>
  );
}

const INTENT_TEXT: Record<string, string> = {
  build: 'wants to build',
  learn: 'wants to learn',
  debug: 'wants to debug',
  research: 'wants to research',
  hackathon: 'needs a hackathon teammate',
};

type ConnStatus = 'none' | 'pending_sent' | 'pending_received' | 'connected';

interface ProfileView extends Profile {
  contribution?: string | null;
  building_goal?: string | null;
  collab_pref?: string | null;
}

interface ProjectSummary {
  id: string;
  name: string;
  stage?: string | null;
  status?: string | null;
  tagline?: string | null;
  stack?: string[] | null;
}

interface ProfileActivity {
  id: string;
  type: Activity['type'];
  content: string;
  meta?: string | null;
  tags?: string[] | null;
  xp?: number | null;
  created_at: string;
  project_id?: string | null;
}

interface ContributionProject {
  name?: string | null;
}

interface Contribution {
  id: string;
  title: string;
  link?: string | null;
  status: string;
  created_at: string;
  project_id: string;
  projects?: ContributionProject | ContributionProject[] | null;
}

interface AvailabilityPreview {
  intent: string;
  expires_at: string;
}

interface ConnectionRow {
  sender_id: string;
  receiver_id: string;
  status: string;
}

function safeUrl(u: string) {
  const t = u.trim();
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export default function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = use(params);
  const { profile: myProfile, user } = useProfile();
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activities, setActivities] = useState<ProfileActivity[]>([]);
  const [contribs, setContribs] = useState<Contribution[]>([]);
  const [collabCount, setCollabCount] = useState(0);
  const [liveNow, setLiveNow] = useState<AvailabilityPreview | null>(null);
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [xpLogs, setXpLogs] = useState<XpLogItem[]>([]);
  const [showXpModal, setShowXpModal] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [connStatus, setConnStatus] = useState<ConnStatus>('none');
  const [connecting, setConnecting] = useState(false);

  const isMe = myProfile?.handle === handle;

  useEffect(() => {
    const load = async () => {
      const supabase = createClient();

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('handle', handle)
        .single();

      if (!profileData) { setLoading(false); return; }
      setProfile(profileData);

      const { data: av } = await supabase
        .from('availability')
        .select('intent, expires_at')
        .eq('user_id', profileData.id)
        .gt('expires_at', new Date().toISOString())
        .maybeSingle();
      setLiveNow(av);

      const [bData, xData] = await Promise.all([
        fetchUserBadges(handle),
        fetchXpHistory(profileData.id),
      ]);
      setBadges(bData);
      setXpLogs(xData);

      const { data: projectData } = await supabase
        .from('projects')
        .select('*')
        .contains('members', JSON.stringify([{ handle }]))
        .order('created_at', { ascending: false })
        .limit(50);

      const { data: ownedProjects } = await supabase
        .from('projects')
        .select('*')
        .eq('owner_id', profileData.id)
        .order('created_at', { ascending: false })
        .limit(50);

      const allProjects = [...(ownedProjects || []), ...(projectData || [])];
      const unique = allProjects.filter((p: ProjectSummary, i: number, a: ProjectSummary[]) => a.findIndex(x => x.id === p.id) === i);
      setProjects(unique);

      const { data: activityData } = await supabase
        .from('activities')
        .select('*')
        .eq('user_id', profileData.id)
        .order('created_at', { ascending: false })
        .limit(10);
      setActivities(activityData || []);

      const { data: cs } = await supabase
        .from('project_contributions')
        .select('id, title, link, status, created_at, project_id, projects:project_id(name)')
        .eq('user_id', profileData.id)
        .order('created_at', { ascending: false })
        .limit(20);
      setContribs(cs || []);

      const { data: collabs } = await supabase.rpc('completed_collab_count', { profile_id_input: profileData.id });
      setCollabCount(typeof collabs === 'number' ? collabs : 0);

      setLoading(false);
    };
    load();
  }, [handle]);

  useEffect(() => {
    const checkConn = async () => {
      if (!user || isMe || !profile) return;
      const supabase = createClient();
      const { data } = await supabase
        .from('connections')
        .select('sender_id, receiver_id, status')
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`);

      const conn = (data || []).find((c: ConnectionRow) =>
        (c.sender_id === user.id && c.receiver_id === profile.id) ||
        (c.sender_id === profile.id && c.receiver_id === user.id)
      );

      if (!conn) { setConnStatus('none'); return; }
      if (conn.status === 'connected') { setConnStatus('connected'); return; }
      if (conn.status === 'pending') {
        setConnStatus(conn.sender_id === user.id ? 'pending_sent' : 'pending_received');
      }
    };
    checkConn();
  }, [user, profile, isMe]);

  const handleConnect = async () => {
    if (!user || !myProfile || !profile) return;
    setConnecting(true);
    const supabase = createClient();

    await supabase.from('connections').insert({
      sender_id: user.id,
      receiver_id: profile.id,
      status: 'pending',
    });

    await supabase.from('notifications').insert({
      user_id: profile.id,
      type: 'connection_request',
      title: 'New connection request',
      body: `${myProfile.name} wants to connect with you`,
      link: `/profile/${myProfile.handle}`,
      read: false,
    });

    setConnStatus('pending_sent');
    setConnecting(false);
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0D0D0F' }}>
      <div className="font-mono text-sm" style={{ color: '#7A7A8C' }}>Loading profile...</div>
    </div>
  );

  if (!profile) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0D0D0F' }}>
      <div className="text-center">
        <p className="font-display text-lg" style={{ color: '#3A3A46' }}>Profile not found.</p>
        <Link href="/feed" className="font-mono text-xs mt-2 block" style={{ color: '#7A7A8C' }}>← Back to feed</Link>
      </div>
    </div>
  );

  const xpPercent = Math.min(((profile?.xp || 0) / (profile?.xp_to_next || 100)) * 100, 100);
  const confirmedContribs = contribs.filter(c => c.status === 'confirmed').length;

  const toCard = (a: ProfileActivity): Activity => ({
    id: a.id, type: a.type,
    user: { name: profile.name, handle: profile.handle, avatar: profile.avatar || 'NN', college: profile.college || '' },
    content: a.content, meta: a.meta || undefined, tags: a.tags || [], xp: a.xp ?? undefined,
    timestamp: new Date(a.created_at).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }),
    isFresh: false,
    projectId: a.project_id || undefined,
  });

  const linkBtn = {
    borderColor: '#2A2A30', color: '#7A7A8C', background: '#1C1C20',
  };

  return (
    <div className="min-h-screen" style={{ background: '#0D0D0F' }}>
      <header className="sticky top-0 z-20 border-b px-4 md:px-8 h-14 flex items-center justify-between"
        style={{ background: 'rgba(13,13,15,0.92)', backdropFilter: 'blur(12px)', borderColor: '#2A2A30' }}>
        <span className="font-mono text-xs" style={{ color: '#7A7A8C' }}>@{profile.handle}</span>
        {isMe && (
          <Link href="/profile/edit"
            className="flex items-center gap-2 h-8 px-3 rounded-lg font-body text-xs transition-all"
            style={{ background: '#141416', border: '1px solid #2A2A30', color: '#7A7A8C' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#C8F135'; e.currentTarget.style.color = '#C8F135'; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#2A2A30'; e.currentTarget.style.color = '#7A7A8C'; }}
          >
            <Edit3 size={12} /> Edit profile
          </Link>
        )}
      </header>

      <main className="max-w-3xl mx-auto px-4 md:px-8 py-8 flex flex-col gap-6">

        {/* Identity */}
        <div className="rounded-2xl border p-6" style={{ background: '#141416', borderColor: '#2A2A30' }}>
          <div className="flex items-start gap-4 mb-5">
            <Avatar initials={profile.avatar || profile.name?.slice(0, 2).toUpperCase() || 'NN'} size="lg" glow />
            <div className="flex-1">
              <h1 className="font-display font-bold text-xl" style={{ color: '#E8E8F0' }}>{profile.name}</h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                <span className="font-mono text-xs" style={{ color: '#C8F135' }}>@{profile.handle}</span>
                {profile.college && <><span style={{ color: '#2A2A30' }}>·</span><span className="flex items-center gap-1 font-body text-xs" style={{ color: '#7A7A8C' }}><GraduationCap size={11} />{profile.college}</span></>}
                {profile.location && <><span style={{ color: '#2A2A30' }}>·</span><span className="flex items-center gap-1 font-body text-xs" style={{ color: '#7A7A8C' }}><MapPin size={11} />{profile.location}</span></>}
              </div>
              {profile.year && <p className="font-body text-xs mt-1" style={{ color: '#7A7A8C' }}>{profile.year}</p>}
              {liveNow && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] px-2 py-0.5 rounded-full mt-2"
                  style={{ background: 'rgba(200,241,53,0.1)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.25)' }}>
                  <span className="pulse-dot w-1.5 h-1.5 rounded-full" style={{ background: '#C8F135', display: 'inline-block' }} />
                  Live now · {INTENT_TEXT[liveNow.intent] || liveNow.intent}
                </span>
              )}
            </div>
          </div>

          {profile.bio && <p className="font-body text-sm leading-relaxed mb-5" style={{ color: '#E8E8F0' }}>{profile.bio}</p>}

          <div className="mb-5">
            <div className="flex justify-between items-center mb-1.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs" style={{ color: '#7A7A8C' }}>XP Progress</span>
                <button onClick={() => setShowXpModal(true)}
                  className="flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-full border transition-all"
                  style={{ background: '#1C1C20', borderColor: '#2A2A30', color: '#C8F135' }}>
                  <History size={10} /> XP History
                </button>
              </div>
              <span className="font-mono text-xs" style={{ color: '#C8F135' }}>{profile.xp} / {profile.xp_to_next}</span>
            </div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#1C1C20' }}>
              <div className="h-full rounded-full" style={{ width: `${xpPercent}%`, background: 'linear-gradient(to right, #9BB82A, #C8F135)' }} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-5">
            <StatPill value={projects.length} label="Projects" />
            <StatPill value={collabCount} label="Collabs" />
            <StatPill value={confirmedContribs} label="Confirmed work" />
          </div>

          <div className="flex gap-3 flex-wrap items-center">
            {profile.github && (
              <a href={safeUrl(profile.github)} target="_blank" rel="noreferrer"
                className="flex items-center gap-1.5 font-mono text-xs px-3 py-1.5 rounded-lg border transition-all" style={linkBtn}>
                <GithubIcon /> GitHub</a>
            )}
            {profile.linkedin && (
              <a href={safeUrl(profile.linkedin)} target="_blank" rel="noreferrer"
                className="flex items-center gap-1.5 font-mono text-xs px-3 py-1.5 rounded-lg border transition-all" style={linkBtn}>
                <LinkedinIcon /> LinkedIn</a>
            )}
            {profile.portfolio && (
              <a href={safeUrl(profile.portfolio)} target="_blank" rel="noreferrer"
                className="flex items-center gap-1.5 font-mono text-xs px-3 py-1.5 rounded-lg border transition-all" style={linkBtn}>
                <Globe size={12} /> Portfolio</a>
            )}

            {!isMe && (
              <span className="ml-auto flex items-center gap-2">
                {liveNow && (
                  <Link href="/live" className="font-display font-medium text-xs px-4 py-1.5 rounded-lg"
                    style={{ background: '#C8F135', color: '#0D0D0F' }}>Invite on Live</Link>
                )}
                {connStatus === 'connected' && (
                  <span className="font-mono text-xs px-4 py-1.5 rounded-lg"
                    style={{ background: 'rgba(200,241,53,0.08)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.2)' }}>
                    ✓ Connected
                  </span>
                )}
                {connStatus === 'pending_sent' && (
                  <span className="font-mono text-xs px-4 py-1.5 rounded-lg"
                    style={{ background: '#1C1C20', color: '#7A7A8C', border: '1px solid #2A2A30' }}>
                    Requested
                  </span>
                )}
                {connStatus === 'pending_received' && (
                  <span className="font-mono text-xs px-4 py-1.5 rounded-lg"
                    style={{ background: 'rgba(200,241,53,0.06)', color: '#9BB82A', border: '1px solid rgba(200,241,53,0.15)' }}>
                    Wants to connect
                  </span>
                )}
                {connStatus === 'none' && (
                  <button onClick={handleConnect} disabled={connecting}
                    className="font-display font-medium text-xs px-4 py-1.5 rounded-lg transition-all"
                    style={{ background: liveNow ? '#1C1C20' : (connecting ? '#9BB82A' : '#C8F135'), color: liveNow ? '#7A7A8C' : '#0D0D0F', border: liveNow ? '1px solid #2A2A30' : 'none' }}>
                    {connecting ? 'Sending...' : 'Follow up later'}
                  </button>
                )}
              </span>
            )}
          </div>
        </div>

        {/* What I bring */}
        {(profile.contribution || profile.building_goal || profile.collab_pref) && (
          <div className="rounded-2xl border p-5 flex flex-col gap-4" style={{ background: '#141416', borderColor: 'rgba(200,241,53,0.15)' }}>
            {profile.contribution && (
              <div>
                <h2 className="font-mono text-[10px] mb-1" style={{ color: '#C8F135' }}>WHAT I CAN CONTRIBUTE</h2>
                <p className="font-body text-sm" style={{ color: '#E8E8F0' }}>{profile.contribution}</p>
              </div>
            )}
            {profile.building_goal && (
              <div>
                <h2 className="font-mono text-[10px] mb-1" style={{ color: '#7A7A8C' }}>WANTS TO BUILD</h2>
                <p className="font-body text-sm" style={{ color: '#E8E8F0' }}>{profile.building_goal}</p>
              </div>
            )}
            {profile.collab_pref && (
              <div>
                <h2 className="font-mono text-[10px] mb-1" style={{ color: '#7A7A8C' }}>COLLABORATES BEST</h2>
                <Tag label={profile.collab_pref} variant="volt" />
              </div>
            )}
          </div>
        )}

        {/* Badges */}
        <div className="rounded-2xl border p-5" style={{ background: '#141416', borderColor: '#2A2A30' }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-mono text-xs flex items-center gap-1.5" style={{ color: '#7A7A8C' }}>
              <Award size={14} style={{ color: '#C8F135' }} /> REPUTATION BADGES
            </h2>
            <span className="font-mono text-[10px]" style={{ color: '#C8F135' }}>{badges.length} Unlocked</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {badges.map(b => (
              <div key={b.label} className="flex items-center gap-3 p-3 rounded-xl border" style={{ background: '#1C1C20', borderColor: '#2A2A30' }}>
                <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg border flex-shrink-0"
                  style={{ background: 'rgba(200,241,53,0.08)', borderColor: 'rgba(200,241,53,0.2)' }}>
                  {b.icon}
                </div>
                <div className="min-w-0">
                  <div className="font-display font-medium text-xs truncate" style={{ color: '#E8E8F0' }}>{b.label}</div>
                  <div className="font-body text-[10px] truncate" style={{ color: '#7A7A8C' }}>{b.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Skills + looking for */}
        {(profile.skills?.length > 0 || profile.looking_for?.length > 0) && (
          <div className="grid md:grid-cols-2 gap-4">
            {profile.skills?.length > 0 && (
              <div className="rounded-2xl border p-5" style={{ background: '#141416', borderColor: '#2A2A30' }}>
                <h2 className="font-mono text-xs mb-4" style={{ color: '#7A7A8C' }}>SKILLS</h2>
                <div className="flex flex-wrap gap-2">
                  {profile.skills.map((s: string) => <Tag key={s} label={s} variant="dim" />)}
                </div>
              </div>
            )}
            {profile.looking_for?.length > 0 && (
              <div className="rounded-2xl border p-5" style={{ background: '#141416', borderColor: '#2A2A30' }}>
                <h2 className="font-mono text-xs mb-4" style={{ color: '#7A7A8C' }}>LOOKING TO COLLABORATE WITH</h2>
                <div className="flex flex-wrap gap-2">
                  {profile.looking_for.map((r: string) => <Tag key={r} label={r} variant="volt" />)}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Proof of contribution */}
        {contribs.length > 0 && (
          <div>
            <h2 className="font-mono text-xs mb-4" style={{ color: '#7A7A8C' }}>PROOF OF CONTRIBUTION</h2>
            <div className="flex flex-col gap-2">
              {contribs.map(c => {
                const proj = Array.isArray(c.projects) ? c.projects[0] : c.projects;
                const confirmed = c.status === 'confirmed';
                return (
                  <div key={c.id} className="rounded-xl border p-3 flex items-start gap-3"
                    style={{ background: '#141416', borderColor: confirmed ? 'rgba(200,241,53,0.2)' : '#2A2A30' }}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-display font-medium text-sm" style={{ color: '#E8E8F0' }}>{c.title}</p>
                        {confirmed ? (
                          <span className="flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-full"
                            style={{ background: 'rgba(200,241,53,0.1)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.2)' }}>
                            <BadgeCheck size={10} /> Confirmed by team
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                            style={{ background: '#1C1C20', color: '#7A7A8C', border: '1px solid #2A2A30' }}>
                            Self-reported
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[10px] mt-0.5" style={{ color: '#7A7A8C' }}>
                        on <Link href={`/projects/${c.project_id}`} style={{ color: '#C8F135' }}>{proj?.name || 'a project'}</Link>
                      </p>
                      {c.link && (
                        <a href={c.link} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] mt-1" style={{ color: '#9BB82A' }}>
                          <ExternalLink size={10} /> View proof
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Projects */}
        {projects.length > 0 && (
          <div>
            <h2 className="font-mono text-xs mb-4" style={{ color: '#7A7A8C' }}>PROJECTS</h2>
            <div className="flex flex-col gap-3">
              {projects.map(p => (
                <Link key={p.id} href={`/projects/${p.id}`}
                  className="card-hover flex items-start gap-4 p-4 rounded-xl border"
                  style={{ background: '#141416', borderColor: '#2A2A30' }}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-display font-semibold text-sm" style={{ color: '#E8E8F0' }}>{p.name}</span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                        style={{ background: 'rgba(200,241,53,0.1)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.15)' }}>
                        {p.stage || p.status}
                      </span>
                    </div>
                    <p className="font-body text-xs mb-2" style={{ color: '#7A7A8C' }}>{p.tagline}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {p.stack?.slice(0, 4).map((s: string) => <Tag key={s} label={s} />)}
                    </div>
                  </div>
                  <ExternalLink size={14} style={{ color: '#3A3A46', flexShrink: 0 }} />
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Activity */}
        {activities.length > 0 && (
          <div>
            <h2 className="font-mono text-xs mb-4" style={{ color: '#7A7A8C' }}>RECENT ACTIVITY</h2>
            <div className="flex flex-col gap-3">
              {activities.map(a => <ActivityCard key={a.id} activity={toCard(a)} />)}
            </div>
          </div>
        )}

        {activities.length === 0 && projects.length === 0 && (
          <div className="text-center py-12 rounded-2xl border" style={{ borderColor: '#2A2A30', background: '#141416' }}>
            <p className="font-display text-base" style={{ color: '#3A3A46' }}>No activity yet.</p>
            <p className="font-body text-xs mt-1" style={{ color: '#3A3A46' }}>Join a project or go live to start collaborating.</p>
          </div>
        )}
      </main>

      {showXpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }}>
          <div className="w-full max-w-md rounded-2xl border p-6 flex flex-col gap-4 relative" style={{ background: '#141416', borderColor: '#2A2A30' }}>
            <button onClick={() => setShowXpModal(false)} className="absolute right-4 top-4" style={{ color: '#7A7A8C' }}>
              <X size={18} />
            </button>
            <div className="flex items-center gap-2">
              <Zap size={18} style={{ color: '#C8F135' }} />
              <h3 className="font-display font-bold text-lg" style={{ color: '#E8E8F0' }}>XP History Log</h3>
            </div>
            <div className="flex flex-col gap-3 max-h-80 overflow-y-auto pr-1">
              {xpLogs.length === 0 ? (
                <p className="font-body text-xs text-center py-6" style={{ color: '#7A7A8C' }}>No XP history recorded yet.</p>
              ) : (
                xpLogs.map(log => (
                  <div key={log.id} className="p-3 rounded-xl border flex items-center justify-between gap-3"
                    style={{ background: '#1C1C20', borderColor: '#2A2A30' }}>
                    <div>
                      <div className="font-body text-xs" style={{ color: '#E8E8F0' }}>{log.reason}</div>
                      <div className="font-mono text-[10px] mt-0.5" style={{ color: '#7A7A8C' }}>{log.createdAt}</div>
                    </div>
                    <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-full"
                      style={{ background: 'rgba(200,241,53,0.12)', color: '#C8F135' }}>
                      +{log.amount} XP
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
