'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Avatar from './Avatar';
import Tag from './Tag';
import { Activity } from '@/lib/data';
import { Zap, Trophy, Rocket, Code2, Search, GitMerge, Plus, Heart, MessageCircle, Flag } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const typeConfig = {
  earned_xp:         { icon: Zap,      label: 'Skill Mission', color: '#C8F135' },
  joined_project:    { icon: Plus,     label: 'Joined',        color: '#C8F135' },
  won_hackathon:     { icon: Trophy,   label: 'Won',           color: '#C8F135' },
  deployed:          { icon: Rocket,   label: 'Shipped',       color: '#9BB82A' },
  looking_for:       { icon: Search,   label: 'Needs help',    color: '#C8F135' },
  completed_mission: { icon: Code2,    label: 'Mission',       color: '#C8F135' },
  started_project:   { icon: Plus,     label: 'New Project',   color: '#9BB82A' },
  contributed_oss:   { icon: GitMerge, label: 'Open Source',   color: '#9BB82A' },
  milestone:         { icon: Flag,     label: 'Milestone',     color: '#C8F135' },
};

interface ActivityCardProps {
  activity: Activity;
  blurred?: boolean;
  delay?: number;
  showLikes?: boolean;
}

export default function ActivityCard({ activity, blurred, delay = 0, showLikes = true }: ActivityCardProps) {
  const router = useRouter();
  const config = typeConfig[activity.type as keyof typeof typeConfig] || typeConfig.earned_xp;
  const Icon = config.icon;

  const [likedOverride, setLikedOverride] = useState<boolean | null>(null);
  const [likeCountOverride, setLikeCountOverride] = useState<number | null>(null);
  const [commentCountOverride, setCommentCountOverride] = useState<number | null>(null);
  const [liking, setLiking] = useState(false);

  const liked = likedOverride !== null ? likedOverride : (activity.isLiked ?? false);
  const likeCount = likeCountOverride !== null ? likeCountOverride : (activity.likeCount ?? 0);
  const commentCount = commentCountOverride !== null ? commentCountOverride : (activity.commentCount ?? 0);

  useEffect(() => {
    if (blurred || !showLikes) return;
    // Skip per-card queries if batched like and comment counts were provided by parent
    if (activity.likeCount !== undefined && activity.commentCount !== undefined && activity.isLiked !== undefined) {
      return;
    }

    const load = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      const { count: lCount } = await supabase
        .from('activity_likes')
        .select('*', { count: 'exact', head: true })
        .eq('activity_id', activity.id);
      setLikeCountOverride(lCount || 0);

      const { count: cCount } = await supabase
        .from('activity_comments')
        .select('*', { count: 'exact', head: true })
        .eq('activity_id', activity.id);
      setCommentCountOverride(cCount || 0);

      if (user) {
        const { data: myLike } = await supabase
          .from('activity_likes')
          .select('id')
          .eq('activity_id', activity.id)
          .eq('user_id', user.id)
          .maybeSingle();
        setLikedOverride(!!myLike);
      }
    };
    load();
  }, [activity.id, activity.likeCount, activity.commentCount, activity.isLiked, blurred, showLikes]);

  const handleLike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (liking) return;
    setLiking(true);

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLiking(false); return; }

    if (liked) {
      await supabase
        .from('activity_likes')
        .delete()
        .eq('activity_id', activity.id)
        .eq('user_id', user.id);
      setLikedOverride(false);
      setLikeCountOverride(Math.max(0, likeCount - 1));
    } else {
      await supabase.from('activity_likes').insert({
        activity_id: activity.id,
        user_id: user.id,
      });
      setLikedOverride(true);
      setLikeCountOverride(likeCount + 1);

      const { data: activityRow } = await supabase
        .from('activities')
        .select('user_id, content')
        .eq('id', activity.id)
        .single();

      if (activityRow && activityRow.user_id !== user.id) {
        const { data: myProfile } = await supabase
          .from('profiles')
          .select('name, handle')
          .eq('id', user.id)
          .single();

        await supabase.from('notifications').insert({
          user_id: activityRow.user_id,
          type: 'like',
          title: 'Someone liked your post',
          body: `${myProfile?.name} liked: ${activity.content?.slice(0, 60)}${activity.content?.length > 60 ? '...' : ''}`,
          link: `/feed/${activity.id}`,
          read: false,
        });
      }
    }
    setLiking(false);
  };

  const wantsContributors = activity.type === 'started_project' || activity.type === 'looking_for';

  return (
    <div
      className={`volt-left-bar ${activity.isFresh ? 'fresh' : ''} card-hover relative bg-[#141416] border border-[#2A2A30] rounded-xl pl-6 pr-5 py-4 cursor-pointer`}
      style={{
        animationDelay: `${delay}ms`,
        filter: blurred ? 'blur(4px)' : 'none',
        userSelect: blurred ? 'none' : 'auto',
        pointerEvents: blurred ? 'none' : 'auto',
      }}
    >
      <div className="flex items-start gap-3">
        <Avatar initials={activity.user.avatar} size="md" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="font-mono text-xs" style={{ color: config.color }}>
              {activity.user.handle}
            </span>
            <span className="text-[#3A3A46] text-xs">·</span>
            <span className="text-[#7A7A8C] text-xs">{activity.user.college}</span>
            <div className="ml-auto flex items-center gap-1.5">
              <Icon size={11} style={{ color: config.color }} />
              <span className="font-mono text-[10px]" style={{ color: config.color }}>
                {config.label}
              </span>
            </div>
          </div>

          <p className="text-[#E8E8F0] text-sm font-body mb-1 leading-snug">
            <span className="font-display font-medium">{activity.user.name}</span>
            {' '}{activity.content}
            {activity.xp && (
              <span className="font-mono text-xs ml-2" style={{ color: '#C8F135' }}>
                +{activity.xp} XP
              </span>
            )}
          </p>

          {activity.meta && (
            <p className="text-[#7A7A8C] text-xs mb-2 font-body">{activity.meta}</p>
          )}

          <div className="flex items-center gap-1.5 flex-wrap mb-3">
            {activity.tags?.map(tag => <Tag key={tag} label={tag} />)}
            <span className="ml-auto font-mono text-[10px] text-[#3A3A46]">
              {activity.timestamp}
            </span>
          </div>

          {/* Action first: something the reader can do */}
          {activity.projectId && !blurred && (
            <button
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
                router.push(`/projects/${activity.projectId}`);
              }}
              className="mb-3 font-display font-medium text-xs px-3 py-1.5 rounded-lg transition-all"
              style={{ background: 'rgba(200,241,53,0.1)', color: '#C8F135', border: '1px solid rgba(200,241,53,0.25)' }}
            >
              {wantsContributors ? 'See open roles & join →' : 'View project →'}
            </button>
          )}

          {showLikes && !blurred && (
            <div className="flex items-center gap-4 pt-2 border-t" style={{ borderColor: '#1C1C20' }}>
              <button
                onClick={handleLike}
                disabled={liking}
                className="flex items-center gap-1.5 transition-all duration-150"
                style={{ color: liked ? '#C8F135' : '#3A3A46' }}
                onMouseEnter={e => { if (!liked) e.currentTarget.style.color = '#7A7A8C'; }}
                onMouseLeave={e => { if (!liked) e.currentTarget.style.color = '#3A3A46'; }}
              >
                <Heart
                  size={14}
                  fill={liked ? '#C8F135' : 'none'}
                  style={{ color: liked ? '#C8F135' : 'inherit', transition: 'all 0.15s' }}
                />
                <span className="font-mono text-[11px]">{likeCount > 0 ? likeCount : ''}</span>
              </button>

              <div className="flex items-center gap-1.5" style={{ color: '#3A3A46' }}>
                <MessageCircle size={14} />
                <span className="font-mono text-[11px]">{commentCount > 0 ? commentCount : ''}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {activity.isFresh && (
        <div
          className="pulse-dot absolute top-4 right-4 w-1.5 h-1.5 rounded-full"
          style={{ background: '#C8F135' }}
        />
      )}
    </div>
  );
}