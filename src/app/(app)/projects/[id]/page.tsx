'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useProfile } from '@/lib/supabase/hooks';
import { safeExternalUrl } from '@/lib/supabase/security';
import Avatar from '@/components/ui/Avatar';
import Tag from '@/components/ui/Tag';
import { STAGES, STAGE_LABEL, COMMIT_LABEL } from '@/lib/project-meta';
import {
  ArrowLeft, Globe, Users, CheckSquare, Square, Send, ChevronRight,
  UserCheck, UserX, Clock, ExternalLink, BadgeCheck, Trash2, Plus,
} from 'lucide-react';

function GithubIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/>
    </svg>
  );
}

interface Application {
  id: string;
  role: string;
  message: string;
  status: string;
  created_at: string;
  applicant_id: string;
  profiles: ProjectProfile | ProjectProfile[] | null;
}

interface ProjectProfile {
  id?: string;
  name?: string | null;
  handle?: string | null;
  avatar?: string | null;
  college?: string | null;
  skills?: string[] | null;
}

interface ProjectMember {
  handle: string;
  name?: string | null;
  avatar?: string | null;
  role?: string | null;
}

interface ProjectTask {
  label: string;
  done?: boolean;
  owner?: string | null;
}

interface ProjectRole {
  role: string;
  skills?: string[] | null;
  filled?: boolean;
}

interface ProjectDetail {
  id: string;
  owner_id: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  category?: string | null;
  college?: string | null;
  stage?: string | null;
  commitment?: string | null;
  stack?: string[] | null;
  tasks?: ProjectTask[] | null;
  open_roles?: ProjectRole[] | null;
  members?: ProjectMember[] | null;
  applicants?: number | null;
  xp_reward?: number | null;
  github_url?: string | null;
  live_url?: string | null;
}

interface ProjectContribution {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  link?: string | null;
  status: string;
  created_at: string;
  confirmed_by?: string | null;
  profiles?: ProjectProfile | ProjectProfile[] | null;
}

function timeAgo(ts: string) {
  const diff = Date.now() - new Date(ts).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function safeUrl(u: string) {
  return safeExternalUrl(u) || '#';
}

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { profile, user } = useProfile();

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [contribs, setContribs] = useState<ProjectContribution[]>([]);
  const [loading, setLoading] = useState(true);

  const [applied, setApplied] = useState<string | null>(null);
  const [applicationStatus, setApplicationStatus] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [showApplyFor, setShowApplyFor] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState('');

  const [newTask, setNewTask] = useState('');

  const [showLog, setShowLog] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cLink, setCLink] = useState('');
  const [logging, setLogging] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase.from('projects').select('*').eq('id', id).single();
      setProject(data);

      const { data: cs } = await supabase
        .from('project_contributions')
        .select('*, profiles:user_id(name, handle, avatar)')
        .eq('project_id', id)
        .order('created_at', { ascending: false });
      setContribs(cs || []);

      if (user) {
        const { data: appData } = await supabase
          .from('project_applications')
          .select('role, status')
          .eq('project_id', id)
          .eq('applicant_id', user.id)
          .maybeSingle();
        if (appData) {
          setApplied(appData.role);
          setApplicationStatus(appData.status);
        }

        if (data && data.owner_id === user.id) {
          const { data: apps } = await supabase
            .from('project_applications')
            .select('*, profiles:applicant_id(name, handle, avatar, skills, college)')
            .eq('project_id', id)
            .order('created_at', { ascending: false });
          setApplications(apps || []);
        }
      }
      setLoading(false);
    };
    load();
  }, [id, user]);

  const handleApply = async (role: string) => {
    if (!user || !profile || !project) return;
    setSubmitting(true);
    setError('');
    const supabase = createClient();

    const { error: appError } = await supabase
      .from('project_applications')
      .insert({
        project_id: id,
        applicant_id: user.id,
        role,
        message: message.trim(),
        status: 'pending',
      });

    if (appError) { setError(appError.message); setSubmitting(false); return; }

    await supabase
      .from('projects')
      .update({ applicants: (project.applicants || 0) + 1 })
      .eq('id', id);

    await supabase.from('notifications').insert({
      user_id: project.owner_id,
      type: 'project_apply',
      title: `New join request for ${role}`,
      body: `${profile.name} wants to join ${project.name} as ${role}`,
      link: `/projects/${id}`,
      read: false,
    });

    await supabase.from('activities').insert({
      user_id: user.id,
      type: 'joined_project',
      content: `asked to join ${project.name} as ${role}`,
      meta: project.tagline,
      tags: project.stack?.slice(0, 3) || [],
      project_id: id,
    });

    setApplied(role);
    setApplicationStatus('pending');
    setShowApplyFor(null);
    setMessage('');
    setSubmitting(false);
  };

  const handleAccept = async (app: Application) => {
    if (!user || !project) return;
    setActing(app.id);
    const supabase = createClient();
    const prof = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles;

    await supabase.from('project_applications').update({ status: 'accepted' }).eq('id', app.id);

    const currentMembers = project.members || [];
    const alreadyMember = currentMembers.some(m => m.handle === prof?.handle);
    if (!alreadyMember) {
      const memberHandle = prof?.handle || 'builder';
      const newMember = {
        handle: memberHandle,
        name: prof?.name,
        avatar: prof?.avatar || prof?.name?.slice(0, 2).toUpperCase() || 'NN',
        role: app.role,
      };
      const updated = [...currentMembers, newMember];
      await supabase.from('projects').update({ members: updated }).eq('id', id);
      setProject(p => p ? { ...p, members: updated } : p);
    }

    await supabase.from('notifications').insert({
      user_id: app.applicant_id,
      type: 'application_accepted',
      title: 'You are in!',
      body: `${profile?.name} accepted you into ${project.name} as ${app.role}`,
      link: `/projects/${id}`,
      read: false,
    });

    setApplications(prev => prev.map(a => a.id === app.id ? { ...a, status: 'accepted' } : a));
    setActing(null);
  };

  const handleDecline = async (app: Application) => {
    if (!user || !project) return;
    setActing(app.id);
    const supabase = createClient();

    await supabase.from('project_applications').update({ status: 'declined' }).eq('id', app.id);

    await supabase.from('notifications').insert({
      user_id: app.applicant_id,
      type: 'application_declined',
      title: 'Join request update',
      body: `Your request to join ${project.name} as ${app.role} was not accepted this time`,
      link: `/projects/${id}`,
      read: false,
    });

    setApplications(prev => prev.map(a => a.id === app.id ? { ...a, status: 'declined' } : a));
    setActing(null);
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0D0D0F' }}>
      <div className="font-mono text-sm" style={{ color: '#7A7A8C' }}>Loading project...</div>
    </div>
  );

  if (!project) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0D0D0F' }}>
      <div className="text-center">
        <p className="font-display text-lg" style={{ color: '#3A3A46' }}>Project not found.</p>
        <Link href="/projects" className="font-mono text-xs mt-2 block" style={{ color: '#7A7A8C' }}>← Back to projects</Link>
      </div>
    </div>
  );

  const isOwner = project.owner_id === user?.id;
  const tasks: ProjectTask[] = project.tasks || [];
  const openRoles: ProjectRole[] = (project.open_roles || []).filter(r => !r.filled);
  const members: ProjectMember[] = project.members || [];
  const isMember = !!profile && members.some(m => m.handle === profile.handle);
  const canContribute = isOwner || isMember;
  const doneCount = tasks.filter(t => t.done).length;
  const progress = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;
  const pendingApps = applications.filter(a => a.status === 'pending');
  const reviewedApps = applications.filter(a => a.status !== 'pending');
  const stage = project.stage || 'building';

  const updateStage = async (next: string) => {
    const supabase = createClient();
    const { error: err } = await supabase.from('projects').update({ stage: next }).eq('id', id);
    if (!err) setProject(p => p ? { ...p, stage: next } : p);
  };

  const saveTasks = async (newTasks: ProjectTask[]) => {
    const supabase = createClient();
    const { error: err } = await supabase.from('projects').update({ tasks: newTasks }).eq('id', id);
    if (!err) setProject(p => p ? { ...p, tasks: newTasks } : p);
    return !err;
  };

  const toggleTask = async (i: number) => {
    if (!isOwner || !user) return;
    const becoming = !tasks[i].done;
    const ok = await saveTasks(tasks.map((t, ti) => ti === i ? { ...t, done: becoming } : t));
    if (ok && becoming) {
      const supabase = createClient();
      await supabase.from('activities').insert({
        user_id: user.id,
        type: 'milestone',
        content: `reached a milestone on ${project.name}: ${tasks[i].label}`,
        meta: project.tagline,
        tags: project.stack?.slice(0, 3) || [],
        project_id: id,
      });
    }
  };

  const assignTask = async (i: number, handle: string) => {
    await saveTasks(tasks.map((t, ti) => ti === i ? { ...t, owner: handle || null } : t));
  };

  const addTask = async () => {
    const label = newTask.trim();
    if (!label) return;
    if (await saveTasks([...tasks, { label, done: false, owner: null }])) setNewTask('');
  };

  const logContribution = async () => {
    if (!user || !profile || cTitle.trim().length < 3) return;
    setLogging(true);
    setError('');
    const supabase = createClient();

    const { data: row, error: err } = await supabase
      .from('project_contributions')
      .insert({
        project_id: id,
        user_id: user.id,
        title: cTitle.trim(),
        description: cDesc.trim() || null,
        link: cLink.trim() ? safeUrl(cLink) : null,
      })
      .select('*, profiles:user_id(name, handle, avatar)')
      .single();

    if (err) { setError(err.message); setLogging(false); return; }
    setContribs(prev => [row, ...prev]);

    // ask teammates to confirm
    const handles: string[] = members
      .map(m => m.handle)
      .filter((h: string) => h && h !== profile.handle);
    const recipientIds = new Set<string>();
    if (project.owner_id !== user.id) recipientIds.add(project.owner_id);
    if (handles.length > 0) {
      const { data: mates } = await supabase.from('profiles').select('id').in('handle', handles);
      (mates || []).forEach((m: { id: string }) => { if (m.id !== user.id) recipientIds.add(m.id); });
    }
    const rows = Array.from(recipientIds).map((uid: string) => ({
      user_id: uid,
      type: 'contribution_logged',
      title: 'Contribution to confirm',
      body: `${profile.name} logged "${cTitle.trim()}" on ${project.name}`,
      link: `/projects/${id}`,
      read: false,
    }));
    if (rows.length > 0) await supabase.from('notifications').insert(rows);

    setCTitle(''); setCDesc(''); setCLink('');
    setShowLog(false);
    setLogging(false);
  };

  const confirmContribution = async (c: ProjectContribution) => {
    if (!user || !profile) return;
    setConfirming(c.id);
    setError('');
    const supabase = createClient();
    const { error: err } = await supabase.rpc('confirm_contribution', { contribution_id_input: c.id });
    if (err) { setError(err.message); setConfirming(null); return; }

    setContribs(prev => prev.map(x =>
      x.id === c.id ? { ...x, status: 'confirmed', confirmed_by: user.id } : x));

    await supabase.from('notifications').insert({
      user_id: c.user_id,
      type: 'contribution_confirmed',
      title: 'Contribution confirmed',
      body: `${profile.name} confirmed "${c.title}" on ${project.name}`,
      link: `/projects/${id}`,
      read: false,
    });
    setConfirming(null);
  };

  const deleteContribution = async (cid: string) => {
    const supabase = createClient();
    const { error: err } = await supabase.from('project_contributions').delete().eq('id', cid);
    if (!err) setContribs(prev => prev.filter(x => x.id !== cid));
  };

  return (
    <div className="min-h-screen" style={{ background: '#0D0D0F' }}>
      <header className="sticky top-0 z-20 border-b px-4 md:px-8 h-14 flex items-center gap-4"
        style={{ background: 'rgba(13,13,15,0.92)', backdropFilter: 'blur(12px)', borderColor: '#2A2A30' }}>
        <Link href="/projects" className="flex items-center gap-2 font-body text-sm transition-colors" style={{ color: '#7A7A8C' }}>
          <ArrowLeft size={14} /> Projects
        </Link>
        <span style={{ color: '#2A2A30' }}>·</span>
        <span className="font-mono text-xs truncate" style={{ color: '#7A7A8C' }}>{project.name}</span>
        {isOwner && (
          <span className="ml-auto font-mono text-xs px-2 py-1 rounded-full"
            style={{ background: 'rgba(200,241,53,0.08)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.15)' }}>
            your project
          </span>
        )}
      </header>

      <main className="max-w-3xl mx-auto px-4 md:px-8 py-8 flex flex-col gap-6">
        {error && (
          <div className="px-4 py-3 rounded-xl font-body text-sm"
            style={{ background: 'rgba(255,80,80,0.08)', border: '1px solid rgba(255,80,80,0.2)', color: '#ff6b6b' }}>
            {error}
          </div>
        )}

        {/* HERO */}
        <div className="rounded-2xl border p-6" style={{ background: '#141416', borderColor: '#2A2A30' }}>
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h1 className="font-display font-bold text-2xl" style={{ color: '#E8E8F0' }}>{project.name}</h1>
              <p className="font-body text-sm mt-1" style={{ color: '#7A7A8C' }}>{project.tagline}</p>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                {isOwner ? (
                  <select value={stage} onChange={e => updateStage(e.target.value)}
                    className="h-7 px-2 rounded-lg font-mono text-[11px] outline-none"
                    style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#C8F135' }}>
                    {STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                ) : (
                  <span className="font-mono text-[11px] px-2.5 py-1 rounded-full"
                    style={{ background: 'rgba(200,241,53,0.1)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.2)' }}>
                    {STAGE_LABEL[stage]}
                  </span>
                )}
                <span className="font-mono text-[11px] px-2.5 py-1 rounded-full"
                  style={{ background: '#1C1C20', color: '#7A7A8C', border: '1px solid #2A2A30' }}>
                  {COMMIT_LABEL[project.commitment || 'ongoing']}
                </span>
                <span className="font-mono text-[11px]" style={{ color: '#3A3A46' }}>
                  {project.category}{project.college && ` · ${project.college}`}
                </span>
              </div>
            </div>
            <div className="flex-shrink-0 text-center">
              <div className="font-display font-bold text-xl" style={{ color: '#C8F135' }}>{project.xp_reward}</div>
              <div className="font-mono text-[9px]" style={{ color: '#7A7A8C' }}>XP to earn</div>
            </div>
          </div>

          <p className="font-body text-sm leading-relaxed mb-5" style={{ color: '#E8E8F0' }}>{project.description}</p>

          <div className="flex flex-wrap gap-2 mb-5">
            {project.stack?.map((s: string) => <Tag key={s} label={s} variant="dim" />)}
          </div>

          <div className="flex gap-3 flex-wrap items-center">
            {project.github_url && (
              <a href={safeUrl(project.github_url)} target="_blank" rel="noreferrer"
                className="flex items-center gap-1.5 font-mono text-xs px-3 py-1.5 rounded-lg border transition-all"
                style={{ borderColor: '#2A2A30', color: '#7A7A8C', background: '#1C1C20' }}
              ><GithubIcon /> GitHub</a>
            )}
            {project.live_url && (
              <a href={safeUrl(project.live_url)} target="_blank" rel="noreferrer"
                className="flex items-center gap-1.5 font-mono text-xs px-3 py-1.5 rounded-lg border transition-all"
                style={{ borderColor: '#2A2A30', color: '#7A7A8C', background: '#1C1C20' }}
              ><Globe size={12} /> Live</a>
            )}
            <span className="ml-auto flex items-center gap-3">
              <span className="flex items-center gap-1 font-mono text-xs" style={{ color: '#7A7A8C' }}>
                <Users size={11} /> {project.applicants || 0} interested
              </span>
              {!isOwner && !isMember && openRoles.length > 0 && (
                <a href="#roles" className="font-display font-semibold text-xs px-4 py-1.5 rounded-lg"
                  style={{ background: '#C8F135', color: '#0D0D0F' }}>Join this project</a>
              )}
            </span>
          </div>
        </div>

        {/* ROLES: visitors */}
        {!isOwner && !isMember && openRoles.length > 0 && (
          <div id="roles">
            <h2 className="font-mono text-xs mb-4" style={{ color: '#7A7A8C' }}>WHAT THIS TEAM NEEDS</h2>
            <div className="flex flex-col gap-3">
              {openRoles.map(role => (
                <div key={role.role} className="rounded-xl border p-4" style={{ background: '#141416', borderColor: '#2A2A30' }}>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <h3 className="font-display font-semibold text-sm mb-1" style={{ color: '#E8E8F0' }}>{role.role}</h3>
                      <div className="flex flex-wrap gap-1.5">
                        {role.skills?.map((s: string) => <Tag key={s} label={s} />)}
                      </div>
                    </div>

                    {applied === role.role ? (
                      <span className="font-mono text-xs px-3 py-1.5 rounded-lg flex-shrink-0 flex items-center gap-1.5"
                        style={{
                          background: applicationStatus === 'accepted' ? 'rgba(200,241,53,0.12)' : applicationStatus === 'declined' ? 'rgba(255,80,80,0.08)' : 'rgba(200,241,53,0.08)',
                          color: applicationStatus === 'accepted' ? '#C8F135' : applicationStatus === 'declined' ? '#ff6b6b' : '#9BB82A',
                          border: `1px solid ${applicationStatus === 'declined' ? 'rgba(255,80,80,0.2)' : 'rgba(200,241,53,0.2)'}`,
                        }}>
                        {applicationStatus === 'accepted' ? '✓ Accepted' :
                         applicationStatus === 'declined' ? '✕ Not accepted' :
                         <><Clock size={11} /> Pending review</>}
                      </span>
                    ) : (
                      <button onClick={() => setShowApplyFor(role.role)}
                        className="font-display font-medium text-xs px-3 py-1.5 rounded-lg flex-shrink-0 transition-all"
                        style={{ background: '#C8F135', color: '#0D0D0F' }}
                      >Join as this role</button>
                    )}
                  </div>

                  {showApplyFor === role.role && applied !== role.role && (
                    <div className="border-t pt-3 mt-1" style={{ borderColor: '#2A2A30' }}>
                      <textarea
                        placeholder={`Why would you be great as ${role.role}? Share your relevant experience.`}
                        value={message} onChange={e => setMessage(e.target.value)} rows={3}
                        className="w-full px-3 py-2.5 rounded-xl font-body text-sm outline-none resize-none transition-all mb-2"
                        style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#E8E8F0' }}
                      />
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => setShowApplyFor(null)} className="font-body text-xs px-3 py-1.5 rounded-lg" style={{ color: '#7A7A8C' }}>Cancel</button>
                        <button onClick={() => handleApply(role.role)} disabled={!message.trim() || submitting}
                          className="flex items-center gap-1.5 font-display font-medium text-xs px-3 py-1.5 rounded-lg transition-all"
                          style={{ background: message.trim() && !submitting ? '#C8F135' : '#1C1C20', color: message.trim() && !submitting ? '#0D0D0F' : '#3A3A46' }}
                        ><Send size={11} />{submitting ? 'Sending...' : 'Send join request'}</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* APPLICATIONS: owner */}
        {isOwner && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-mono text-xs" style={{ color: '#7A7A8C' }}>JOIN REQUESTS</h2>
              {pendingApps.length > 0 && (
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(200,241,53,0.1)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.2)' }}>
                  {pendingApps.length} pending
                </span>
              )}
            </div>

            {applications.length === 0 ? (
              <div className="rounded-xl border p-5 text-center" style={{ background: '#141416', borderColor: '#2A2A30' }}>
                <p className="font-body text-sm" style={{ color: '#3A3A46' }}>No join requests yet.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {pendingApps.map(app => {
                  const prof = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles;
                  const profileSkills = prof?.skills ?? [];
                  const isActing = acting === app.id;
                  return (
                    <div key={app.id} className="rounded-xl border p-4"
                      style={{ background: '#141416', borderColor: 'rgba(200,241,53,0.15)' }}>
                      <div className="flex items-start gap-3 mb-3">
                        <Avatar initials={prof?.avatar || prof?.name?.slice(0, 2).toUpperCase() || 'NN'} size="sm" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-0.5">
                            <Link href={`/profile/${prof?.handle}`} className="font-display font-semibold text-sm" style={{ color: '#E8E8F0' }}>
                              {prof?.name}
                            </Link>
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                              style={{ background: 'rgba(200,241,53,0.08)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.15)' }}>
                              {app.role}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mb-2">
                            <span className="font-mono text-[10px]" style={{ color: '#7A7A8C' }}>@{prof?.handle}</span>
                            {prof?.college && <span className="font-mono text-[10px]" style={{ color: '#7A7A8C' }}>· {prof.college}</span>}
                            <span className="ml-auto font-mono text-[10px]" style={{ color: '#3A3A46' }}>{timeAgo(app.created_at)}</span>
                          </div>
                          {profileSkills.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mb-2">
                              {profileSkills.slice(0, 4).map(s => <Tag key={s} label={s} />)}
                            </div>
                          )}
                          <p className="font-body text-xs p-2.5 rounded-lg" style={{ background: '#1C1C20', color: '#E8E8F0' }}>
                            &ldquo;{app.message}&rdquo;
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2 justify-end pt-2 border-t" style={{ borderColor: '#2A2A30' }}>
                        <Link href={`/profile/${prof?.handle}`}
                          className="font-mono text-xs px-3 py-1.5 rounded-lg flex items-center gap-1" style={{ color: '#7A7A8C' }}>
                          <ChevronRight size={11} /> View profile
                        </Link>
                        <button onClick={() => handleDecline(app)} disabled={isActing}
                          className="flex items-center gap-1.5 font-body text-xs px-3 py-1.5 rounded-lg transition-all"
                          style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#7A7A8C' }}>
                          <UserX size={12} />{isActing ? '...' : 'Decline'}
                        </button>
                        <button onClick={() => handleAccept(app)} disabled={isActing}
                          className="flex items-center gap-1.5 font-display font-medium text-xs px-3 py-1.5 rounded-lg transition-all"
                          style={{ background: isActing ? '#9BB82A' : '#C8F135', color: '#0D0D0F' }}>
                          <UserCheck size={12} />{isActing ? 'Accepting...' : 'Accept'}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {reviewedApps.length > 0 && (
                  <div>
                    <p className="font-mono text-[10px] mb-2 mt-2" style={{ color: '#3A3A46' }}>REVIEWED</p>
                    {reviewedApps.map(app => {
                      const prof = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles;
                      return (
                        <div key={app.id} className="flex items-center gap-3 p-3 rounded-xl border mb-2"
                          style={{ background: '#141416', borderColor: '#2A2A30' }}>
                          <Avatar initials={prof?.avatar || prof?.name?.slice(0, 2).toUpperCase() || 'NN'} size="sm" />
                          <div className="flex-1 min-w-0">
                            <span className="font-display font-medium text-xs" style={{ color: '#7A7A8C' }}>{prof?.name}</span>
                            <span className="ml-2 font-mono text-[10px]" style={{ color: '#3A3A46' }}>{app.role}</span>
                          </div>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                            style={{
                              background: app.status === 'accepted' ? 'rgba(200,241,53,0.08)' : 'rgba(255,80,80,0.08)',
                              color: app.status === 'accepted' ? '#C8F135' : '#ff6b6b',
                            }}>
                            {app.status === 'accepted' ? '✓ Accepted' : '✕ Declined'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TEAM */}
        {members.length > 0 && (
          <div>
            <h2 className="font-mono text-xs mb-4" style={{ color: '#7A7A8C' }}>TEAM</h2>
            <div className="flex flex-col gap-2">
              {members.map(m => (
                <Link key={m.handle} href={`/profile/${m.handle}`}
                  className="card-hover flex items-center gap-3 p-3 rounded-xl border"
                  style={{ background: '#141416', borderColor: '#2A2A30' }}>
                  <Avatar initials={m.avatar || m.name?.slice(0, 2) || 'NN'} size="sm" />
                  <div className="flex-1">
                    <span className="font-display font-medium text-sm" style={{ color: '#E8E8F0' }}>{m.name}</span>
                    <span className="ml-2 font-body text-xs" style={{ color: '#7A7A8C' }}>{m.role}</span>
                  </div>
                  <span className="font-mono text-xs" style={{ color: '#3A3A46' }}>@{m.handle}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* MILESTONES & TASKS */}
        {(tasks.length > 0 || isOwner) && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-mono text-xs" style={{ color: '#7A7A8C' }}>MILESTONES &amp; TASKS</h2>
              {tasks.length > 0 && (
                <span className="font-mono text-xs" style={{ color: '#C8F135' }}>{doneCount}/{tasks.length} done · {progress}%</span>
              )}
            </div>
            {tasks.length > 0 && (
              <div className="h-1.5 rounded-full overflow-hidden mb-4" style={{ background: '#1C1C20' }}>
                <div className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${progress}%`, background: 'linear-gradient(to right, #9BB82A, #C8F135)' }} />
              </div>
            )}
            <div className="flex flex-col gap-2">
              {tasks.map((task, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl border" style={{ background: '#141416', borderColor: '#2A2A30' }}>
                  <button onClick={() => toggleTask(i)} disabled={!isOwner} className="flex-shrink-0"
                    style={{ cursor: isOwner ? 'pointer' : 'default' }}>
                    {task.done
                      ? <CheckSquare size={15} style={{ color: '#C8F135' }} />
                      : <Square size={15} style={{ color: isOwner ? '#7A7A8C' : '#3A3A46' }} />}
                  </button>
                  <span className="font-body text-sm flex-1"
                    style={{ color: task.done ? '#7A7A8C' : '#E8E8F0', textDecoration: task.done ? 'line-through' : 'none' }}>
                    {task.label}
                  </span>
                  {isOwner ? (
                    <select value={task.owner || ''} onChange={e => assignTask(i, e.target.value)}
                      className="h-7 px-2 rounded-lg font-mono text-[10px] outline-none"
                      style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: task.owner ? '#C8F135' : '#7A7A8C' }}>
                      <option value="">Unassigned</option>
                      {members.map(m => <option key={m.handle} value={m.handle}>@{m.handle}</option>)}
                    </select>
                  ) : (
                    <span className="font-mono text-[10px]" style={{ color: task.owner ? '#9BB82A' : '#3A3A46' }}>
                      {task.owner ? `@${task.owner}` : 'Unassigned'}
                    </span>
                  )}
                </div>
              ))}
            </div>
            {isOwner && (
              <div className="flex gap-2 mt-3">
                <input value={newTask} onChange={e => setNewTask(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTask(); } }}
                  placeholder="Add a milestone or task..."
                  className="flex-1 h-9 px-3 rounded-xl font-body text-sm outline-none"
                  style={{ background: '#141416', border: '1px solid #2A2A30', color: '#E8E8F0' }} />
                <button onClick={addTask} disabled={!newTask.trim()}
                  className="px-4 rounded-xl font-display font-medium text-xs"
                  style={{ background: newTask.trim() ? '#C8F135' : '#1C1C20', color: newTask.trim() ? '#0D0D0F' : '#3A3A46' }}>Add</button>
              </div>
            )}
          </div>
        )}

        {/* PROOF OF CONTRIBUTION */}
        {(contribs.length > 0 || canContribute) && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-mono text-xs" style={{ color: '#7A7A8C' }}>PROOF OF CONTRIBUTION</h2>
              {canContribute && (
                <button onClick={() => setShowLog(!showLog)}
                  className="flex items-center gap-1.5 font-display font-medium text-xs px-3 py-1.5 rounded-lg"
                  style={{ background: 'rgba(200,241,53,0.1)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.25)' }}>
                  <Plus size={12} /> Log what you built
                </button>
              )}
            </div>

            {showLog && canContribute && (
              <div className="rounded-xl border p-4 mb-3 flex flex-col gap-2" style={{ background: '#141416', borderColor: 'rgba(200,241,53,0.2)' }}>
                <input value={cTitle} onChange={e => setCTitle(e.target.value)} maxLength={160}
                  placeholder="What did you build? e.g. Built the login API"
                  className="h-9 px-3 rounded-lg font-body text-sm outline-none"
                  style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#E8E8F0' }} />
                <textarea value={cDesc} onChange={e => setCDesc(e.target.value)} rows={2}
                  placeholder="Optional details"
                  className="px-3 py-2 rounded-lg font-body text-sm outline-none resize-none"
                  style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#E8E8F0' }} />
                <input value={cLink} onChange={e => setCLink(e.target.value)}
                  placeholder="Link to proof (GitHub PR, Figma, demo) optional"
                  className="h-9 px-3 rounded-lg font-mono text-xs outline-none"
                  style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#E8E8F0' }} />
                <p className="font-body text-[11px]" style={{ color: '#7A7A8C' }}>
                  This starts as self-reported. A teammate confirms it to mark it verified by the team.
                </p>
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setShowLog(false)} className="font-body text-xs px-3 py-1.5" style={{ color: '#7A7A8C' }}>Cancel</button>
                  <button onClick={logContribution} disabled={cTitle.trim().length < 3 || logging}
                    className="font-display font-medium text-xs px-4 py-1.5 rounded-lg"
                    style={{ background: cTitle.trim().length >= 3 && !logging ? '#C8F135' : '#1C1C20', color: cTitle.trim().length >= 3 && !logging ? '#0D0D0F' : '#3A3A46' }}>
                    {logging ? 'Saving...' : 'Log contribution'}
                  </button>
                </div>
              </div>
            )}

            {contribs.length === 0 ? (
              <div className="rounded-xl border p-5 text-center" style={{ background: '#141416', borderColor: '#2A2A30' }}>
                <p className="font-body text-sm" style={{ color: '#3A3A46' }}>No contributions logged yet.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {contribs.map(c => {
                  const p = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles;
                  const mine = c.user_id === user?.id;
                  const confirmed = c.status === 'confirmed';
                  const canConfirm = canContribute && !mine && !confirmed;
                  return (
                    <div key={c.id} className="rounded-xl border p-3 flex items-start gap-3"
                      style={{ background: '#141416', borderColor: confirmed ? 'rgba(200,241,53,0.2)' : '#2A2A30' }}>
                      <Avatar initials={p?.avatar || p?.name?.slice(0, 2).toUpperCase() || 'NN'} size="sm" />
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
                          <Link href={`/profile/${p?.handle}`} style={{ color: '#C8F135' }}>@{p?.handle}</Link> · {timeAgo(c.created_at)}
                        </p>
                        {c.description && <p className="font-body text-xs mt-1" style={{ color: '#E8E8F0' }}>{c.description}</p>}
                        {c.link && (
                          <a href={c.link} target="_blank" rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] mt-1" style={{ color: '#9BB82A' }}>
                            <ExternalLink size={10} /> View proof
                          </a>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        {canConfirm && (
                          <button onClick={() => confirmContribution(c)} disabled={confirming === c.id}
                            className="font-display font-medium text-[11px] px-3 py-1 rounded-lg"
                            style={{ background: '#C8F135', color: '#0D0D0F' }}>
                            {confirming === c.id ? '...' : 'Confirm'}
                          </button>
                        )}
                        {mine && (
                          <button onClick={() => deleteContribution(c.id)} title="Delete"
                            className="p-1" style={{ color: '#3A3A46' }}>
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
