'use server';

import { createClient } from '@/lib/supabase/server';
import { Activity, ACTIVITIES, formatRelativeTime } from '@/lib/data';

const ACTIVITY_SELECT = `
  id,
  type,
  content,
  meta,
  tags,
  xp,
  project_id,
  created_at,
  profiles (
    id,
    name,
    handle,
    avatar,
    college
  )
`;

interface ActivityProfileRow {
  name?: string | null;
  handle?: string | null;
  avatar?: string | null;
  college?: string | null;
}

interface ActivityRow {
  id: string;
  type: Activity['type'];
  content: string;
  meta?: string | null;
  tags?: string[] | null;
  xp?: number | null;
  project_id?: string | null;
  created_at: string;
  profiles?: ActivityProfileRow | ActivityProfileRow[] | null;
}

function mapRow(row: ActivityRow): Activity {
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : (row.profiles || {});
  return {
    id: row.id,
    type: row.type,
    user: {
      name: profile?.name || 'Anonymous Student',
      handle: profile?.handle || 'builder',
      avatar: profile?.avatar || 'SB',
      college: profile?.college || 'College',
    },
    content: row.content,
    meta: row.meta || undefined,
    tags: row.tags || [],
    xp: row.xp || undefined,
    timestamp: formatRelativeTime(row.created_at),
    isFresh: new Date().getTime() - new Date(row.created_at).getTime() < 15 * 60 * 1000,
    projectId: row.project_id || undefined,
  };
}

export async function fetchActivities(options?: {
  filter?: string;
  search?: string;
  userId?: string;
  limit?: number;
}): Promise<Activity[]> {
  try {
    const supabase = await createClient();

    let query = supabase
      .from('activities')
      .select(ACTIVITY_SELECT)
      .order('created_at', { ascending: false });

    if (options?.filter && options.filter !== 'all') {
      query = query.eq('type', options.filter);
    }

    // Keep the feed payload bounded as activity history grows. The UI only
    // renders the latest updates, so fetching an unbounded timeline adds
    // latency without improving the experience.
    query = query.limit(Math.min(Math.max(options?.limit || 50, 1), 100));

    const request = query;
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Activity feed request timed out')), 5000);
    });
    const { data, error } = await Promise.race([request, timeout]);

    if (error || !data || data.length === 0) {
      const search = options?.search?.toLowerCase();
      return ACTIVITIES.filter(a => {
        const matchesFilter = !options?.filter || options.filter === 'all' || a.type === options.filter;
        const matchesSearch = !search ||
          a.user.name.toLowerCase().includes(search) ||
          a.content.toLowerCase().includes(search) ||
          a.tags?.some(t => t.toLowerCase().includes(search));
        return matchesFilter && matchesSearch;
      });
    }

    const mapped: Activity[] = data.map((row: ActivityRow) => mapRow(row));

    if (options?.search) {
      const s = options.search.toLowerCase();
      return mapped.filter(a =>
        a.user.name.toLowerCase().includes(s) ||
        a.content.toLowerCase().includes(s) ||
        a.user.college.toLowerCase().includes(s) ||
        a.tags?.some(t => t.toLowerCase().includes(s))
      );
    }

    return mapped;
  } catch {
    if (options?.userId) {
      return [];
    }
    return ACTIVITIES;
  }
}

export async function fetchActivityById(id: string): Promise<Activity | null> {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from('activities')
      .select(ACTIVITY_SELECT)
      .eq('id', id)
      .single();

    if (error || !data) {
      const staticMatch = ACTIVITIES.find(a => a.id === id);
      return staticMatch || null;
    }

    return mapRow(data);
  } catch {
    return ACTIVITIES.find(a => a.id === id) || null;
  }
}

export async function createActivityAction(payload: {
  type: string;
  content: string;
  meta?: string;
  tags?: string[];
}): Promise<{ success?: boolean; error?: string; activityId?: string }> {
  try {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'You must be signed in to create an activity post.' };
    }

    if (!payload.type || !payload.content.trim()) {
      return { error: 'Activity type and content are required.' };
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .single();

    if (!profile) {
      const emailHandle = user.email?.split('@')[0] || 'builder';
      const name = user.user_metadata?.name || 'Student Builder';
      const college = user.user_metadata?.college || 'Indian College';
      const avatar = name.slice(0, 2).toUpperCase();

      await supabase.from('profiles').insert({
        id: user.id,
        name,
        handle: emailHandle,
        avatar,
        college,
      });
    }

    const { data, error } = await supabase
      .from('activities')
      .insert({
        user_id: user.id,
        type: payload.type,
        content: payload.content.trim(),
        meta: payload.meta?.trim() || null,
        tags: payload.tags || [],
        xp: payload.type === 'earned_xp' || payload.type === 'completed_mission' ? 100 : null,
      })
      .select('id')
      .single();

    if (error) {
      return { error: error.message };
    }

    return { success: true, activityId: data.id };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to create activity post.' };
  }
}
