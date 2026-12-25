import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
  createAdminClient: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

import { createClient, createAdminClient } from '@/lib/supabase/server';
import { createActivityAction } from '@/lib/actions/activities';
import { joinCommunityAction, createCommunityPostAction } from '@/lib/actions/communities';
import { createProjectAction } from '@/lib/actions/projects';
import { completeMissionAction } from '@/lib/actions/missions';
import { updateProfile } from '@/lib/actions/profile';

const user = {
  id: 'test-user',
  email: 'test@example.com',
  user_metadata: { name: 'Test Builder', college: 'Test College' },
};

function unauthenticatedClient() {
  return {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null } }) },
    from: vi.fn(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('mutation guards', () => {
  it('rejects activity creation without a session and performs no write', async () => {
    const client = unauthenticatedClient();
    vi.mocked(createClient).mockResolvedValue(client as never);

    const result = await createActivityAction({ type: 'milestone', content: 'Test post' });

    expect(result.error).toMatch(/signed in/i);
    expect(client.from).not.toHaveBeenCalled();
  });

  it('rejects a project launch with invalid input before any write', async () => {
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
      from: vi.fn(),
    };
    vi.mocked(createClient).mockResolvedValue(client as never);

    const result = await createProjectAction({
      name: 'x',
      tagline: 'short',
      category: 'EdTech',
      stack: [],
      roles: [],
      description: 'too short',
    });

    expect(result.error).toMatch(/at least 3 characters/i);
    expect(client.from).not.toHaveBeenCalled();
  });

  it('rejects mission completion with an invalid submission URL', async () => {
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
      from: vi.fn(),
    };
    vi.mocked(createClient).mockResolvedValue(client as never);

    const result = await completeMissionAction({ missionId: 'mission-test', submissionUrl: 'not a url' });

    expect(result.error).toMatch(/valid submission URL/i);
    expect(client.from).not.toHaveBeenCalled();
    expect(createAdminClient).not.toHaveBeenCalled();
  });
});

describe('mocked successful mutation contracts', () => {
  it('creates an activity with the authenticated user and normalized content', async () => {
    const profileQuery = {
      select: vi.fn(() => profileQuery),
      eq: vi.fn(() => profileQuery),
      single: vi.fn().mockResolvedValue({ data: { id: user.id } }),
    };
    const activitySingle = vi.fn().mockResolvedValue({ data: { id: 'activity-test' }, error: null });
    const activityQuery = {
      insert: vi.fn(() => activityQuery),
      select: vi.fn(() => activityQuery),
      single: activitySingle,
    };
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
      from: vi.fn((table: string) => table === 'profiles' ? profileQuery : activityQuery),
    };
    vi.mocked(createClient).mockResolvedValue(client as never);

    const result = await createActivityAction({ type: 'milestone', content: '  shipped it  ', tags: ['React'] });

    expect(result).toEqual({ success: true, activityId: 'activity-test' });
    expect(activityQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      user_id: user.id,
      content: 'shipped it',
      tags: ['React'],
    }));
  });

  it('joins a community through the atomic RPC and logs the activity', async () => {
    const communityQuery = {
      select: vi.fn(() => communityQuery),
      eq: vi.fn(() => communityQuery),
      single: vi.fn().mockResolvedValue({ data: { name: 'Test Community' } }),
    };
    const activityInsert = vi.fn().mockResolvedValue({ error: null });
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
      from: vi.fn((table: string) => table === 'communities' ? communityQuery : { insert: activityInsert }),
    };
    const admin = { rpc: vi.fn().mockResolvedValue({ data: { success: true }, error: null }) };
    vi.mocked(createClient).mockResolvedValue(client as never);
    vi.mocked(createAdminClient).mockResolvedValue(admin as never);

    const result = await joinCommunityAction('community-test');

    expect(result).toEqual({ success: true });
    expect(admin.rpc).toHaveBeenCalledWith('join_community_with_xp', expect.objectContaining({
      user_id_input: user.id,
      comm_id_input: 'community-test',
    }));
    expect(activityInsert).toHaveBeenCalledWith(expect.objectContaining({
      user_id: user.id,
      content: 'joined community: Test Community',
      xp: 20,
    }));
  });

  it('creates a community post with trimmed content', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
      from: vi.fn(() => ({ insert })),
    };
    vi.mocked(createClient).mockResolvedValue(client as never);

    const result = await createCommunityPostAction({ communityId: 'community-test', title: '  Hello  ', content: '  A useful update  ' });

    expect(result).toEqual({ success: true });
    expect(insert).toHaveBeenCalledWith({
      community_id: 'community-test',
      author_id: user.id,
      title: 'Hello',
      content: 'A useful update',
    });
  });

  it('updates a profile using the authenticated id', async () => {
    const profileQuery = {
      select: vi.fn(() => profileQuery),
      eq: vi.fn(() => profileQuery),
      single: vi.fn().mockResolvedValue({ data: { handle: 'test-builder', avatar: 'TB' } }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
    };
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
      from: vi.fn(() => profileQuery),
    };
    vi.mocked(createClient).mockResolvedValue(client as never);

    const result = await updateProfile({
      name: ' Test Builder ', bio: 'Builder', college: 'Test College', year: '3rd', location: 'Remote',
      skills: ['React'], lookingFor: ['Frontend Developer'],
    });

    expect(result).toEqual({ success: true });
    expect(profileQuery.upsert).toHaveBeenCalledWith(expect.objectContaining({
      id: user.id,
      handle: 'test-builder',
      name: 'Test Builder',
    }));
  });
});
