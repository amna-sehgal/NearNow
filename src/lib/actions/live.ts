'use server';

import { createAdminClient, createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/supabase/security';

interface LiveMatchRow {
  id: string;
  user_a: string;
  user_b: string;
  status: string;
}

async function getParticipantMatch(matchId: string) {
  if (!isUuid(matchId)) return { client: null, admin: null, user: null, match: null };

  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return { client, admin: null, user: null, match: null };

  const { data: match } = await client
    .from('live_matches')
    .select('id, user_a, user_b, status')
    .eq('id', matchId)
    .maybeSingle<LiveMatchRow>();

  if (!match || (match.user_a !== user.id && match.user_b !== user.id)) {
    return { client, admin: null, user, match: null };
  }

  return { client, admin: await createAdminClient(), user, match };
}

export async function respondToLiveMatch(
  matchId: string,
  accept: boolean,
): Promise<{ success: boolean; chatId?: string; error?: string }> {
  if (!isUuid(matchId)) return { success: false, error: 'Invalid collaboration invite.' };

  const { client, admin, user, match } = await getParticipantMatch(matchId);
  if (!client || !user) return { success: false, error: 'You must be signed in.' };
  if (!admin || !match || match.user_b !== user.id || match.status !== 'pending') {
    return { success: false, error: 'This collaboration invite is no longer available.' };
  }

  const nextStatus = accept ? 'accepted' : 'declined';
  const { data: updatedMatch, error: updateError } = await admin
    .from('live_matches')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', match.id)
    .eq('user_b', user.id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle();

  if (updateError || !updatedMatch) {
    return { success: false, error: 'This collaboration invite is no longer available.' };
  }

  if (accept) {
    const { data: profile } = await client.from('profiles').select('name').eq('id', user.id).maybeSingle();
    await admin.from('notifications').insert({
      user_id: match.user_a,
      type: 'live_accepted',
      title: 'Invite accepted',
      body: `${profile?.name || 'Your teammate'} accepted. Say hi and agree on a first task.`,
      link: `/chat/${match.id}`,
      read: false,
    });
    return { success: true, chatId: match.id };
  }

  return { success: true };
}

export async function updateLiveMatchContext(
  matchId: string,
  context: { goal: string; agreedRole: string; nextStep: string },
): Promise<{ success: boolean; error?: string }> {
  const { admin, match } = await getParticipantMatch(matchId);
  if (!admin || !match || !['accepted', 'ended'].includes(match.status)) {
    return { success: false, error: 'This conversation is not available.' };
  }

  const { error } = await admin.from('live_matches').update({
    goal: context.goal.trim().slice(0, 500) || null,
    agreed_role: context.agreedRole.trim().slice(0, 300) || null,
    next_step: context.nextStep.trim().slice(0, 500) || null,
    updated_at: new Date().toISOString(),
  }).eq('id', match.id);

  return error ? { success: false, error: 'Unable to save the collaboration context.' } : { success: true };
}

export async function setLiveMatchOutcome(
  matchId: string,
  outcome: 'completed' | 'continuing' | 'dropped',
): Promise<{ success: boolean; error?: string }> {
  const { admin, match } = await getParticipantMatch(matchId);
  if (!admin || !match || !['accepted', 'ended'].includes(match.status)) {
    return { success: false, error: 'This conversation is not available.' };
  }

  const { error } = await admin.from('live_matches').update({
    outcome,
    status: outcome === 'dropped' ? 'ended' : match.status,
    updated_at: new Date().toISOString(),
  }).eq('id', match.id);

  return error ? { success: false, error: 'Unable to save the collaboration outcome.' } : { success: true };
}

export async function blockLiveParticipant(matchId: string): Promise<{ success: boolean; error?: string }> {
  const { admin, user, match } = await getParticipantMatch(matchId);
  if (!admin || !user || !match) return { success: false, error: 'This conversation is not available.' };

  const blockedId = match.user_a === user.id ? match.user_b : match.user_a;
  const { error: blockError } = await admin.from('user_blocks').upsert(
    { blocker_id: user.id, blocked_id: blockedId },
    { onConflict: 'blocker_id,blocked_id' },
  );
  if (blockError) return { success: false, error: 'Unable to block this user.' };

  const { error: endError } = await admin.from('live_matches').update({
    status: 'ended',
    updated_at: new Date().toISOString(),
  }).eq('id', match.id);

  return endError ? { success: false, error: 'Unable to end the conversation.' } : { success: true };
}

export async function reportLiveParticipant(
  matchId: string,
  reason: string,
): Promise<{ success: boolean; error?: string }> {
  const { admin, user, match } = await getParticipantMatch(matchId);
  const cleanReason = reason.trim().slice(0, 500);
  if (!admin || !user || !match || !cleanReason) return { success: false, error: 'A report reason is required.' };

  const reportedId = match.user_a === user.id ? match.user_b : match.user_a;
  const { error } = await admin.from('reports').insert({
    reporter_id: user.id,
    reported_id: reportedId,
    match_id: match.id,
    reason: cleanReason,
  });

  return error ? { success: false, error: 'Unable to submit the report.' } : { success: true };
}
