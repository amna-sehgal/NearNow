'use client';
import { use, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/ui/Avatar';
import { ArrowLeft, Send, ShieldAlert, Loader2 } from 'lucide-react';

const OUTCOMES = [
  { key: 'completed',  label: 'Completed' },
  { key: 'continuing', label: 'Continuing' },
  { key: 'dropped',    label: 'No longer pursuing' },
];

interface ChatMatch {
  id: string;
  user_a: string;
  user_b: string;
  status: string;
  goal?: string | null;
  agreed_role?: string | null;
  next_step?: string | null;
  outcome?: string | null;
}

interface ChatProfile {
  id: string;
  name: string;
  handle: string;
  avatar?: string | null;
  college?: string | null;
}

interface ChatMessage {
  id: string;
  sender_id: string;
  content: string;
  created_at?: string | null;
}

interface RealtimePayload<T> {
  new: T;
}

export default function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const bottomRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [myName, setMyName] = useState('');
  const [match, setMatch] = useState<ChatMatch | null>(null);
  const [other, setOther] = useState<ChatProfile | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [goal, setGoal] = useState('');
  const [role, setRole] = useState('');
  const [nextStep, setNextStep] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [showSafety, setShowSafety] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDone, setReportDone] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/auth'); return; }
      setUserId(user.id);

      const { data: m } = await supabase.from('live_matches').select('*').eq('id', id).maybeSingle();
      if (!m || (m.status !== 'accepted' && m.status !== 'ended')) {
        if (active) { setDenied(true); setLoading(false); }
        return;
      }
      const otherId: string = m.user_a === user.id ? m.user_b : m.user_a;

      const { data: me } = await supabase.from('profiles').select('name').eq('id', user.id).single();
      const { data: o } = await supabase.from('profiles').select('id, name, handle, avatar, college').eq('id', otherId).single();
      const { data: msgs } = await supabase.from('messages').select('*').eq('match_id', id).order('created_at', { ascending: true });

      if (!active) return;
      setMyName(me?.name || '');
      setMatch(m);
      setOther(o);
      setMessages(msgs || []);
      setGoal(m.goal || '');
      setRole(m.agreed_role || '');
      setNextStep(m.next_step || '');
      setLoading(false);
    };
    load();

    const channel = supabase
      .channel(`chat-${id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${id}` },
        (payload: RealtimePayload<ChatMessage>) => {
          setMessages(prev => prev.some(x => x.id === payload.new.id) ? prev : [...prev, payload.new]);
        })
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'live_matches', filter: `id=eq.${id}` },
        (payload: RealtimePayload<ChatMatch>) => {
          setMatch(payload.new);
          setGoal(payload.new.goal || '');
          setRole(payload.new.agreed_role || '');
          setNextStep(payload.new.next_step || '');
        })
      .subscribe();

    return () => { active = false; supabase.removeChannel(channel); };
  }, [id, router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const ended = match?.status === 'ended';

  const send = async () => {
    const text = input.trim();
    if (!text || sending || ended || !userId || !other) return;
    setSending(true);
    const supabase = createClient();
    const { data: row, error } = await supabase
      .from('messages')
      .insert({ match_id: id, sender_id: userId, content: text })
      .select().single();
    if (!error && row) {
      setMessages(prev => prev.some(x => x.id === row.id) ? prev : [...prev, row]);
      setInput('');
      // one unread notification per conversation (avoids spam)
      const { data: existing } = await supabase
        .from('notifications').select('id')
        .eq('user_id', other.id).eq('type', 'message')
        .eq('link', `/chat/${id}`).eq('read', false).limit(1);
      if (!existing || existing.length === 0) {
        await supabase.from('notifications').insert({
          user_id: other.id,
          type: 'message',
          title: 'New message',
          body: `${myName} sent you a message`,
          link: `/chat/${id}`,
          read: false,
        });
      }
    }
    setSending(false);
  };

  const saveContext = async () => {
    setSaving(true);
    const supabase = createClient();
    await supabase.from('live_matches').update({
      goal: goal.trim() || null,
      agreed_role: role.trim() || null,
      next_step: nextStep.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq('id', id);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const setOutcome = async (key: string) => {
    const supabase = createClient();
    const patch: { outcome: string; updated_at: string; status?: string } = { outcome: key, updated_at: new Date().toISOString() };
    if (key === 'dropped') patch.status = 'ended';
    await supabase.from('live_matches').update(patch).eq('id', id);
  };

  const blockUser = async () => {
    if (!userId || !other) return;
    const supabase = createClient();
    await supabase.from('user_blocks').insert({ blocker_id: userId, blocked_id: other.id });
    await supabase.from('live_matches').update({ status: 'ended', updated_at: new Date().toISOString() }).eq('id', id);
    router.push('/live');
  };

  const submitReport = async () => {
    if (!userId || !other || !reportReason.trim()) return;
    const supabase = createClient();
    await supabase.from('reports').insert({
      reporter_id: userId,
      reported_id: other.id,
      match_id: id,
      reason: reportReason.trim(),
    });
    setReportDone(true);
    setReportReason('');
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0D0D0F' }}>
      <Loader2 size={22} className="animate-spin" style={{ color: '#C8F135' }} />
    </div>
  );

  if (denied || !match || !other) return (
    <div className="min-h-screen flex items-center justify-center px-6" style={{ background: '#0D0D0F' }}>
      <div className="text-center">
        <p className="font-display text-lg" style={{ color: '#3A3A46' }}>This conversation isn&apos;t available.</p>
        <Link href="/live" className="font-mono text-xs mt-2 block" style={{ color: '#7A7A8C' }}>← Back to Live</Link>
      </div>
    </div>
  );

  return (
    <div className="h-screen flex flex-col" style={{ background: '#0D0D0F' }}>
      <header className="border-b px-4 md:px-8 h-14 flex items-center gap-3 flex-shrink-0"
        style={{ background: 'rgba(13,13,15,0.92)', borderColor: '#2A2A30' }}>
        <Link href="/live" style={{ color: '#7A7A8C' }}><ArrowLeft size={16} /></Link>
        <Avatar initials={other.avatar || other.name?.slice(0, 2).toUpperCase() || 'NN'} size="sm" />
        <div className="flex-1 min-w-0">
          <Link href={`/profile/${other.handle}`} className="font-display font-semibold text-sm" style={{ color: '#E8E8F0' }}>
            {other.name}
          </Link>
          <p className="font-mono text-[10px]" style={{ color: '#7A7A8C' }}>@{other.handle}{other.college ? ` · ${other.college}` : ''}</p>
        </div>
        <button onClick={() => setShowSafety(!showSafety)} className="p-2 rounded-lg" style={{ color: '#7A7A8C' }} title="Safety">
          <ShieldAlert size={16} />
        </button>
      </header>

      {showSafety && (
        <div className="border-b px-4 md:px-8 py-3 flex flex-col gap-2 flex-shrink-0" style={{ background: '#141416', borderColor: '#2A2A30' }}>
          {reportDone ? (
            <p className="font-body text-xs" style={{ color: '#9BB82A' }}>Report sent. Thank you, we&apos;ll review it.</p>
          ) : (
            <div className="flex gap-2">
              <input type="text" value={reportReason} onChange={e => setReportReason(e.target.value)}
                placeholder="What happened? (report this person)"
                className="flex-1 h-9 px-3 rounded-lg font-body text-xs outline-none"
                style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#E8E8F0' }} />
              <button onClick={submitReport} disabled={!reportReason.trim()}
                className="font-mono text-xs px-3 rounded-lg"
                style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: reportReason.trim() ? '#ff6b6b' : '#3A3A46' }}>
                Report
              </button>
            </div>
          )}
          <button onClick={blockUser} className="self-start font-mono text-xs px-3 py-1.5 rounded-lg"
            style={{ background: 'rgba(255,80,80,0.08)', border: '1px solid rgba(255,80,80,0.2)', color: '#ff6b6b' }}>
            Block {other.name.split(' ')[0]} and end chat
          </button>
        </div>
      )}

      {/* COLLABORATION CONTEXT */}
      <div className="border-b px-4 md:px-8 py-3 flex-shrink-0" style={{ background: '#141416', borderColor: '#2A2A30' }}>
        <p className="font-mono text-[10px] mb-2" style={{ color: '#C8F135' }}>COLLABORATION CONTEXT · shared with {other.name.split(' ')[0]}</p>
        <div className="grid md:grid-cols-3 gap-2 mb-2">
          <input value={goal} onChange={e => setGoal(e.target.value)} disabled={ended} placeholder="Project or goal"
            className="h-8 px-3 rounded-lg font-body text-xs outline-none"
            style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#E8E8F0' }} />
          <input value={role} onChange={e => setRole(e.target.value)} disabled={ended} placeholder="Agreed roles (e.g. you: UI, me: API)"
            className="h-8 px-3 rounded-lg font-body text-xs outline-none"
            style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#E8E8F0' }} />
          <input value={nextStep} onChange={e => setNextStep(e.target.value)} disabled={ended} placeholder="First task / next step"
            className="h-8 px-3 rounded-lg font-body text-xs outline-none"
            style={{ background: '#1C1C20', border: '1px solid #2A2A30', color: '#E8E8F0' }} />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {!ended && (
            <button onClick={saveContext} disabled={saving}
              className="font-display font-medium text-[11px] px-3 py-1 rounded-lg"
              style={{ background: '#C8F135', color: '#0D0D0F' }}>
              {saved ? 'Saved ✓' : saving ? 'Saving...' : 'Save'}
            </button>
          )}
          <span className="font-mono text-[10px] ml-2" style={{ color: '#7A7A8C' }}>Outcome:</span>
          {OUTCOMES.map(o => (
            <button key={o.key} onClick={() => setOutcome(o.key)} disabled={ended && o.key !== match.outcome}
              className="font-mono text-[10px] px-2.5 py-1 rounded-full transition-all"
              style={{
                background: match.outcome === o.key ? 'rgba(200,241,53,0.12)' : '#1C1C20',
                border: `1px solid ${match.outcome === o.key ? 'rgba(200,241,53,0.4)' : '#2A2A30'}`,
                color: match.outcome === o.key ? '#C8F135' : '#7A7A8C',
              }}>{o.label}</button>
          ))}
        </div>
      </div>

      {/* MESSAGES */}
      <div className="flex-1 overflow-y-auto px-4 md:px-8 py-4">
        <div className="max-w-2xl mx-auto flex flex-col gap-2">
          {messages.length === 0 && (
            <p className="font-body text-xs text-center py-10" style={{ color: '#3A3A46' }}>
              Say hi, then agree on a first task above.
            </p>
          )}
          {messages.map(m => {
            const mine = m.sender_id === userId;
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className="max-w-[80%] px-3 py-2 rounded-2xl font-body text-sm"
                  style={{
                    background: mine ? '#C8F135' : '#1C1C20',
                    color: mine ? '#0D0D0F' : '#E8E8F0',
                    border: mine ? 'none' : '1px solid #2A2A30',
                  }}>
                  {m.content}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* INPUT */}
      <div className="border-t px-4 md:px-8 py-3 flex-shrink-0" style={{ background: '#0D0D0F', borderColor: '#2A2A30' }}>
        {ended ? (
          <p className="font-body text-xs text-center" style={{ color: '#7A7A8C' }}>This collaboration has ended.</p>
        ) : (
          <div className="max-w-2xl mx-auto flex items-center gap-2">
            <input value={input} onChange={e => setInput(e.target.value)} maxLength={2000}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Write a message..."
              className="flex-1 h-10 px-4 rounded-xl font-body text-sm outline-none"
              style={{ background: '#141416', border: '1px solid #2A2A30', color: '#E8E8F0' }} />
            <button onClick={send} disabled={!input.trim() || sending}
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: input.trim() ? '#C8F135' : '#1C1C20', color: input.trim() ? '#0D0D0F' : '#3A3A46' }}>
              <Send size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
