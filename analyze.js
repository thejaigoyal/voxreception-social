#!/usr/bin/env node
// Turns raw post metrics (insights/metrics.json, pulled from Windsor.ai by the daily task)
// into a performance report the planner uses to choose and shape the next posts.
//
// Usage: node analyze.js [posts.json] [published.json] [insights/metrics.json] [outDir] [video/videos.json]
// Writes: <outDir>/report.json and <outDir>/report.md
//
// No network calls and no secrets: the daily task fetches the metrics, this script only scores them.

const fs = require('fs');
const path = require('path');

const [postsPath = 'posts.json', publishedPath = 'published.json', metricsPath = 'insights/metrics.json', outDir = 'insights', videosPath = 'video/videos.json'] = process.argv.slice(2);

const MATURE_HOURS = 48;        // posts younger than this are reported but not scored
const MIN_GROUP = 3;            // posts a group needs before its lift counts as a signal
const SIGNAL_LIFT = 1.25;       // group score must beat the overall mean by this factor
const BASELINE_WINDOW = 7;      // most recent mature posts used for the "score to beat"
const SCORE_CAP = 5;            // one viral outlier shouldn't drown out every other comparison

const readJson = (p, fallback) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; } };
const postsDoc = readJson(postsPath, { posts: [] });
const daily = readJson(publishedPath, []);
// Weekly and hand-made videos (video/videos.json) are scored alongside the daily posts, with source "video".
const videos = (readJson(videosPath, { videos: [] }).videos || []).filter((v) => v.publishedAt);
const videoIds = new Set(videos.map((v) => v.id));
const published = [...daily, ...videos];
const metrics = readJson(metricsPath, null);
if (!metrics) { console.error(`No metrics at ${metricsPath}. Fetch them first (see RUNBOOK.md step 2).`); process.exit(1); }

const now = new Date(metrics.fetchedAt || Date.now());
const n = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const median = (xs) => { const s = xs.filter((x) => isFinite(x)).sort((a, b) => a - b); if (!s.length) return 0; const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

// ---------- normalise each platform's rows into {platformId, publishedAt, format, reach, engagement, detail} ----------
const platforms = {
  instagram: (metrics.instagram || []).map((r) => ({
    platformId: String(r.media_id),
    publishedAt: r.timestamp,
    format: r.media_type === 'REELS' || r.media_type === 'VIDEO' ? 'reel' : r.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : String(r.media_type || 'unknown').toLowerCase(),
    reach: n(r.media_reach),
    views: n(r.media_views),
    // Saves, shares and follows signal stronger intent than likes, so they weigh more.
    engagement: n(r.media_like_count) + 2 * n(r.media_comments_count) + 3 * n(r.media_saved) + 3 * n(r.media_shares) + 4 * n(r.media_follows) + n(r.media_profile_visits),
    detail: { likes: n(r.media_like_count), comments: n(r.media_comments_count), saves: n(r.media_saved), shares: n(r.media_shares), follows: n(r.media_follows), profileVisits: n(r.media_profile_visits) },
    // Retention (Reels only): share of viewers gone within 3 seconds, and average watch in seconds. null when Instagram doesn't report it.
    skipRate: typeof r.media_reel_skip_rate === 'number' ? r.media_reel_skip_rate : null,
    avgWatchSec: typeof r.media_reel_avg_watch_time === 'number' ? round(r.media_reel_avg_watch_time / 1000, 1) : null,
  })),
  facebook: (metrics.facebook || []).map((r) => ({
    platformId: String(r.post_id),
    publishedAt: r.post_created_time,
    format: r.type === 'video_inline' || r.type === 'added_video' ? 'video' : String(r.type || 'unknown'),
    reach: n(r.post_total_media_view_unique) || n(r.post_impressions),
    views: n(r.post_impressions),
    engagement: n(r.post_reactions_total) + 2 * n(r.post_comments_total) + 3 * n(r.post_activity_by_action_type_share) + n(r.post_clicks),
    detail: { reactions: n(r.post_reactions_total), comments: n(r.post_comments_total), shares: n(r.post_activity_by_action_type_share), clicks: n(r.post_clicks), videoViews: n(r.post_video_views) },
  })),
  linkedin: (metrics.linkedin || []).map((r) => ({
    platformId: String(r.share_id),
    publishedAt: r.share_created_time,
    format: String(r.share_post_type || 'unknown'),
    reach: n(r.share_unique_impressions_count) || n(r.share_impression_count),
    views: n(r.share_impression_count),
    engagement: n(r.share_like_count) + 2 * n(r.share_comment_count) + 3 * n(r.share_count) + n(r.share_clicks_count),
    detail: { likes: n(r.share_like_count), comments: n(r.share_comment_count), reposts: n(r.share_count), clicks: n(r.share_clicks_count), engagementRate: n(r.share_engagement_rate) },
  })),
};

// ---------- link platform rows to our posts via published.json ids ----------
const idKey = { instagram: 'instagramMediaId', facebook: 'facebookPostId', linkedin: 'linkedinPostId' };
const normId = (platform, id) => (platform === 'linkedin' ? String(id || '').replace(/^urn:li:(share|ugcPost):/, '') : String(id || ''));
const postById = Object.fromEntries((postsDoc.posts || []).map((p) => [p.id, p]));
for (const v of videos) postById[v.id] = { id: v.id, topic: v.topic, pillar: v.pillar, plan: { hook_type: v.hook_type }, caption: v.caption, hashtags: v.hashtags, video: true };
const owner = {}; // platform -> platformId -> post id
const publishedAtById = Object.fromEntries(published.map((e) => [e.id, e.publishedAt]));
for (const pl of Object.keys(idKey)) owner[pl] = {};
for (const entry of published) {
  for (const [pl, key] of Object.entries(idKey)) if (entry[key]) owner[pl][normId(pl, entry[key])] = entry.id;
}

const hookType = (post) => {
  if (post?.plan?.hook_type) return post.plan.hook_type;
  const h = post?.slides?.[0]?.headline || '';
  if (/\?\s*$/.test(h)) return 'question';
  if (/^["“]/.test(h)) return 'caller_quote';
  if (/^pov\b/i.test(h)) return 'pov';
  if (/\b(try to|bet you|can you|stump|confuse)\b/i.test(h)) return 'challenge';
  if (/\b(myth|mistake|wrong|stop|never)\b/i.test(h)) return 'contrarian';
  if (/^(it'?s \d|you'?re |\d{1,2}(:\d\d)?\s?(am|pm)\b)/i.test(h) || /,.*,/.test(h)) return 'scene';
  if (/\d/.test(h)) return 'number';
  return 'statement';
};
const ctaType = (post) => {
  if (post?.plan?.cta_type) return post.plan.cta_type;
  const c = post?.caption || '';
  if (/\bcomment\b/i.test(c)) return 'comment_word';
  if (/\btag\b/i.test(c)) return 'tag_owner';
  if (/voxreception\.com/i.test(c) && !/724-5646/.test(c)) return 'visit_site';
  return 'call_demo';
};
const captionBucket = (c = '') => { const w = c.split(/\s+/).filter(Boolean).length; return w < 50 ? 'short (<50 words)' : w <= 80 ? 'medium (50-80 words)' : 'long (>80 words)'; };
const hasTime = (iso) => /T\d{2}:/.test(String(iso || ''));
const daypart = (iso) => { if (!hasTime(iso)) return null; const h = new Date(iso).getUTCHours(); return h < 6 ? '00-06 UTC' : h < 12 ? '06-12 UTC' : h < 18 ? '12-18 UTC' : '18-24 UTC'; };
const weekday = (iso) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(iso).getUTCDay()];
const ageHours = (iso) => (now - new Date(iso)) / 36e5;

// ---------- score each row relative to its platform's typical post ----------
const rows = [];
const baselines = {};
for (const [pl, list] of Object.entries(platforms)) {
  const mature = list.filter((r) => ageHours(r.publishedAt) >= MATURE_HOURS);
  const medReach = Math.max(1, median(mature.map((r) => r.reach)));
  const medEng = Math.max(1, median(mature.map((r) => r.engagement)));
  const recent = [...mature].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)).slice(0, BASELINE_WINDOW);
  baselines[pl] = {
    maturePosts: mature.length,
    medianReach: round(median(mature.map((r) => r.reach))),
    medianEngagement: round(median(mature.map((r) => r.engagement))),
    toBeat: { reach: round(median(recent.map((r) => r.reach))), engagement: round(median(recent.map((r) => r.engagement))), basedOnLast: recent.length },
  };
  for (const r of list) {
    const postId = owner[pl][r.platformId] || null;
    const post = postId ? postById[postId] : null;
    const when = (postId && publishedAtById[postId]) || r.publishedAt;
    const isMature = ageHours(when) >= MATURE_HOURS;
    rows.push({
      platform: pl,
      ...r,
      postId,
      source: !postId ? 'other (posted outside the queue)' : videoIds.has(postId) ? 'video' : 'autopilot',
      mature: isMature,
      // 1.0 = a typical post on this platform. Reach and engagement count equally.
      score: isMature ? round(0.5 * (r.reach / medReach) + 0.5 * (r.engagement / medEng)) : null,
      features: {
        format: `${pl}:${r.format}`,
        source: !postId ? 'other' : videoIds.has(postId) ? 'video' : 'autopilot',
        pillar: post?.pillar || null,
        hook: post ? hookType(post) : null,
        slides: post?.slides ? `${post.slides.length} slides` : null,
        hashtags: post?.hashtags ? `${post.hashtags.length} hashtags` : null,
        caption: post?.caption ? captionBucket(post.caption) : null,
        daypart: daypart(when),
        weekday: weekday(when),
      },
    });
  }
}

// ---------- feature lift: which attributes go with above-typical scores ----------
const scored = rows.filter((r) => r.score !== null);
const capped = (r) => Math.min(r.score, SCORE_CAP);
const featureNames = ['format', 'source', 'pillar', 'hook', 'slides', 'hashtags', 'caption', 'daypart', 'weekday'];
const features = {};
for (const f of featureNames) {
  // Compare each group with posts that have this attribute at all (content attributes only exist for queue posts).
  const groups = {};
  const withFeature = scored.filter((r) => r.features[f] != null);
  const base = mean(withFeature.map(capped)) || 1;
  for (const r of withFeature) (groups[r.features[f]] ||= []).push(capped(r));
  features[f] = Object.entries(groups).map(([value, s]) => {
    const lift = round(mean(s) / base);
    const strength = s.length < MIN_GROUP ? 'too few posts' : lift >= SIGNAL_LIFT ? 'positive signal' : lift <= 1 / SIGNAL_LIFT ? 'negative signal' : 'no clear effect';
    return { value, posts: s.length, avgScore: round(mean(s)), lift, strength };
  }).sort((a, b) => b.avgScore - a.avgScore);
}

// ---------- per-post leaderboard (all platforms combined) ----------
const byPost = {};
for (const r of scored) {
  const key = r.postId || `${r.platform}:${r.platformId}`;
  (byPost[key] ||= { key, postId: r.postId, topic: r.postId ? postById[r.postId]?.topic : `(${r.format} posted outside the queue)`, pillar: r.postId ? postById[r.postId]?.pillar : null, platforms: {} });
  byPost[key].platforms[r.platform] = { score: r.score, reach: r.reach, engagement: r.engagement, format: r.format };
}
const leaderboard = Object.values(byPost).map((p) => ({ ...p, score: round(mean(Object.values(p.platforms).map((x) => x.score))) })).sort((a, b) => b.score - a.score);

// ---------- what's been covered, so the planner doesn't repeat itself ----------
const publishedIds = new Set(published.map((p) => p.id));
const coverage = {};
for (const p of postsDoc.posts || []) if (publishedIds.has(p.id)) coverage[p.pillar] = (coverage[p.pillar] || 0) + 1;
const videoCoverage = videos.map((v) => ({ id: v.id, topic: v.topic, pillar: v.pillar, hook: v.hook_type, publishedAt: v.publishedAt }));

const totalMature = scored.length;
const typicalReach = median(Object.values(baselines).filter((b) => b.maturePosts).map((b) => b.medianReach));
const dataQuality = totalMature < 15 || typicalReach < 20 ? 'early: few posts and tiny audiences, so treat every signal as a hypothesis to test, not a rule' : totalMature < 45 ? 'moderate: signals with 3+ posts are worth acting on' : 'good';

// ---------- audience, retention and the recent-pattern check ----------
const followersNow = metrics.followers || null;
const followerHistory = readJson(path.join(outDir, 'followers.json'), []);
const firstFollowers = followerHistory[0] || null;
const igById = Object.fromEntries(platforms.instagram.map((r) => [r.platformId, r]));
const retention = published
  .filter((e) => e.instagramMediaId && igById[String(e.instagramMediaId)])
  .map((e) => { const r = igById[String(e.instagramMediaId)]; return { postId: e.id, publishedAt: e.publishedAt, source: videoIds.has(e.id) ? 'video' : 'autopilot', reach: r.reach, skipRate: r.skipRate, avgWatchSec: r.avgWatchSec }; })
  .filter((x) => x.skipRate !== null || x.avgWatchSec !== null)
  .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
const recentDaily = daily.filter((e) => postById[e.id]).sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)).slice(0, 5)
  .map((e) => { const p = postById[e.id]; return { postId: e.id, hook: hookType(p), opening: (p.slides?.[0]?.headline || '').replace(/\n/g, ' '), pillar: p.pillar, cta: ctaType(p) }; });
const productInLast5 = recentDaily.filter((p) => p.pillar === 'product').length;

const report = {
  generatedAt: new Date().toISOString(),
  metricsFetchedAt: metrics.fetchedAt,
  dataQuality,
  method: {
    score: `1.0 = typical post on that platform. 0.5 x (reach / platform median reach) + 0.5 x (weighted engagement / platform median engagement). Posts under ${MATURE_HOURS}h old are not scored. Scores are capped at ${SCORE_CAP} when comparing groups.`,
    weightedEngagement: { instagram: 'likes + 2 comments + 3 saves + 3 shares + 4 follows + profile visits', facebook: 'reactions + 2 comments + 3 shares + clicks', linkedin: 'likes + 2 comments + 3 reposts + clicks' },
    signal: `a group needs ${MIN_GROUP}+ scored posts and a lift of ${SIGNAL_LIFT}x (or below 1/${SIGNAL_LIFT}x) to count`,
  },
  baselines,
  leaderboard,
  features,
  coverage,
  videoCoverage,
  followers: { now: followersNow, first: firstFollowers },
  retention,
  recentPattern: { last5: recentDaily, productInLast5 },
  immature: rows.filter((r) => !r.mature).map((r) => ({ platform: r.platform, postId: r.postId, platformId: r.platformId, ageHours: round(ageHours(r.publishedAt), 1) })),
};

// ---------- markdown summary for the planner and for humans ----------
const md = [];
md.push(`# Performance report`, '', `Metrics fetched ${metrics.fetchedAt}. Data quality: **${dataQuality}**.`, '');
md.push('## Audience', '');
if (followersNow) {
  const d = (k) => (firstFollowers && typeof firstFollowers[k] === 'number' ? ` (${followersNow[k] - firstFollowers[k] >= 0 ? '+' : ''}${followersNow[k] - firstFollowers[k]} since ${firstFollowers.date})` : '');
  md.push(`Followers: Instagram ${followersNow.instagram}${d('instagram')} · Facebook ${followersNow.facebook}${d('facebook')} · LinkedIn ${followersNow.linkedin}${d('linkedin')}`, '');
} else md.push('No follower counts in this metrics pull.', '');
md.push('## Instagram retention (newest first)', '', 'Skip rate = share of viewers gone within 3 seconds. Lower is better; the goal is under 60%.', '', '| Post | Source | Reach | Skip rate | Avg watch (s) |', '|---|---|---|---|---|');
for (const r of retention.slice(0, 10)) md.push(`| ${r.postId} | ${r.source} | ${r.reach} | ${r.skipRate === null ? '-' : Math.round(r.skipRate * 100) + '%'} | ${r.avgWatchSec ?? '-'} |`);
md.push('', '## Recent pattern check (the next post must not repeat these)', '', '| Post | Hook | Opening line | Pillar | Call to action |', '|---|---|---|---|---|');
for (const p of recentDaily) md.push(`| ${p.postId} | ${p.hook} | ${p.opening} | ${p.pillar} | ${p.cta} |`);
md.push('', `Product pillar in the last 5 posts: ${productInLast5} (limit 2).`, '');
md.push(`## Score to beat (median of the last ${BASELINE_WINDOW} mature posts)`, '', '| Platform | Mature posts | Reach to beat | Weighted engagement to beat |', '|---|---|---|---|');
for (const [pl, b] of Object.entries(baselines)) md.push(`| ${pl} | ${b.maturePosts} | ${b.toBeat.reach} | ${b.toBeat.engagement} |`);
md.push('', '## Best and worst posts (score 1.0 = typical)', '', '| Post | Topic | Score | Per platform |', '|---|---|---|---|');
const fmtPl = (p) => Object.entries(p.platforms).map(([k, v]) => `${k} ${v.score} (${v.format}, reach ${v.reach}, eng ${v.engagement})`).join('; ');
for (const p of leaderboard) md.push(`| ${p.postId || p.key} | ${p.topic || ''} | ${p.score} | ${fmtPl(p)} |`);
md.push('', '## What goes with higher scores', '');
for (const f of featureNames) {
  if (!features[f].length) continue;
  md.push(`**${f}**: ` + features[f].map((g) => `${g.value} ${g.avgScore} (n=${g.posts}, ${g.strength})`).join(' · '), '');
}
md.push('## Pillars published so far', '', Object.entries(coverage).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'none', '');
md.push('## Videos published so far', '', videoCoverage.map((v) => `${v.id} "${v.topic}" (${v.pillar}, ${v.hook} hook, ${String(v.publishedAt).slice(0, 10)})`).join(' · ') || 'none', '');
if (report.immature.length) md.push(`_Not scored yet (under ${MATURE_HOURS}h old): ${report.immature.map((r) => `${r.postId || r.platformId} on ${r.platform}`).join(', ')}._`, '');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
fs.writeFileSync(path.join(outDir, 'report.md'), md.join('\n') + '\n');
console.log(md.join('\n'));
