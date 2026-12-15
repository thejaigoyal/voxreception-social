# Twice-weekly posting runbook (followed by the scheduled task)

Goal: publish exactly ONE post per run to Instagram (Reel), the Facebook Page (Reel) and the LinkedIn company page (image by default), fully automatically. No human approval.

Cadence: twice a week, Tuesday and Saturday at about 18:17 IST (Vikas, 2026-12-14; was daily). The weekly video (`video/RUNBOOK.md`) goes out separately on Thursday.

Reach and variety rules (Vikas, 2026-12-15): follow the "Reach and variety rules" section of `content-rules.md`. In short: real footage on Tuesday when a recording is available, 7 to 15 second Reels that move from the first frame and carry the music bed, hook rotation, product pillar at most 2 of 5, call-to-action rotation, and a run summary that hands Vikas the LinkedIn caption and new comments. Never boost or spend money.

Before writing or picking anything, the run looks at how past posts performed and plans the next post to beat them. Nothing can guarantee engagement, so treat this as data-driven optimisation: keep doing what works, keep testing one new idea at a time, and write down why.

## Accounts (Windsor.ai for Social Media connector)
- Instagram: connector `instagram`, account `17841462519805341` (@voxrecep)
- Facebook: connector `facebook_organic`, account `1466103719920801` (VoxReception Page)
- LinkedIn: connector `linkedin_organic`, account `107803140` (VoxReception company page)

## Steps

### 1. Sync
Clone/pull this repo. Read `content-rules.md` (allowed facts, banned claims, voice), `posts.json`, `published.json`, the latest entries of `insights/plan-log.md`.

If today's UTC date already appears in `published.json`, stop: today's post is out. If the scheduled task fires on a day other than Tuesday or Saturday (for example a manual run), still publish only one post.

### 2. Pull insights (Windsor `get_data`)
Pull the last 30 days (`date_preset: "last_30dT"`) for each account, with exactly these fields:
- `instagram`: `media_id, timestamp, media_type, media_reach, media_views, media_engagement, media_like_count, media_comments_count, media_saved, media_shares, media_follows, media_profile_visits, media_reel_skip_rate, media_reel_avg_watch_time`
- `facebook_organic`: `post_id, post_created_time, type, post_impressions, post_total_media_view_unique, post_engagements, post_reactions_total, post_comments_total, post_activity_by_action_type_share, post_clicks, post_video_views`
- `linkedin_organic`: `share_id, share_created_time, share_post_type, share_impression_count, share_unique_impressions_count, share_total_engagements, share_like_count, share_comment_count, share_count, share_clicks_count, share_engagement_rate`

Also pull follower counts (no date range needed): `instagram` `followers_count`; `facebook_organic` `page_follows`; `linkedin_organic` `organization_follower_count`. And pull Instagram comments for the last 7 days: `comment_id, comment_text, comment_timestamp, comment_username, media_id`.

Write the raw rows to `insights/metrics.json` as `{"fetchedAt": "<UTC now>", "range": {...}, "instagram": [...], "facebook": [...], "linkedin": [...], "followers": {"instagram": <n>, "facebook": <n>, "linkedin": <n>}, "comments": [...]}`. Keep the earlier `followers` values: append today's counts to `insights/followers.json` (`[{"date": "<UTC date>", "instagram": n, "facebook": n, "linkedin": n}]`, one entry per date) so growth can be tracked (replace the file; the 30-day window covers everything still worth learning from). If one platform's pull fails, write an empty list for it and note it in the plan log. If every pull fails, skip steps 3 and 4, plan as before, and say so in the plan log.

### 3. Analyse
Run `node analyze.js`. It writes `insights/report.md` and `insights/report.json`:
- **Score**: 1.0 = a typical post on that platform (half reach, half weighted engagement; saves, shares, comments and follows count more than likes). Posts under 48h old are not scored.
- **Score to beat**: median reach and engagement of the last 7 mature posts per platform.
- **Leaderboard**: every post ranked, including posts made by hand outside the queue (shown as "posted outside the queue").
- **Audience and retention**: follower counts and their change since the first entry in `insights/followers.json`, and each recent Reel's skip rate and average watch time. Retention is the main thing to improve: a lower skip rate is what gets a Reel shown to non-followers.
- **Recent pattern check**: the hook type, opening line, pillar and call to action of the last 3 posts, which the next post must not repeat.
- **What goes with higher scores**: format, source, pillar, hook type, slide count, hashtag count, caption length, time of day, weekday. Each group says `positive signal`, `negative signal`, `no clear effect` or `too few posts`.

Read `report.md` and decide, in plain words:
1. What is working (positive signals, top posts) and what is not (negative signals, bottom posts).
2. Whether the last hypothesis in `plan-log.md` held: compare that post's score with the target it set.
3. The playbook for the next posts.

Rules for using the data:
- Act only on `positive signal` / `negative signal`. `too few posts` and `no clear effect` are ideas to test, not facts.
- **80/20**: roughly 4 of every 5 posts use the best-known pattern; 1 in 5 deliberately tests one new thing (a new hook type, pillar, format or caption style). Change only one variable per test so the result means something.
- Never repeat a topic already used. Rotate pillars, but give winning pillars more slots and losing ones fewer, within the hard limits below.
- **Hard variety limits (override the 80/20 rule):** the next post must not use the same `hook_type` as the last post, must not reuse an opening pattern from the last 3 posts (see "Recent pattern check" in the report), must not use the same `cta_type` as the last post, and the `product` pillar may fill at most 2 of any 5 consecutive posts. If the front of the queue breaks a limit, reorder or rewrite it.
- Optionally also pull Instagram `comment_text, comment_timestamp` for the same window: comments show what people ask about, and their questions make good topics.
- Data quality is in the report. While it says `early`, keep conclusions light.

### 4. Plan and re-plan the queue
The next post is the first post in `posts.json` whose `id` is not in `published.json`. Before publishing it, and for the rest of the unpublished queue:
- **Re-plan when the data says so.** You may reorder unpublished posts (move the one that best fits the playbook to the front; keep `date` values in sequence on the Tuesday/Saturday cadence after reordering), rewrite hooks, captions, slide text and hashtags, and change their planned format. If the slides change, re-render them. Never touch posts that are already in `published.json`.
- **Keep a 4-post buffer** (two weeks at two posts a week). If fewer than 4 unpublished posts exist, write new ones shaped by the playbook:
  - Invent topics that don't repeat any used before. Pillars: demo, pain_point, education, use_case, product.
  - Each post follows the "Engagement pattern" and "Reach and variety rules" in `content-rules.md`: 3 or 4 slides `{kicker, headline, body}` (headline under 60 characters, body under 110; slide 1 is the hook and is on screen from the first frame, so make it a scene or a question), a caption under 150 words with the demo-line call to action and then ONE simple question as the last line, 3 hashtags, and a `linkedin_caption` in the founder's first-person voice (no emojis, up to 2 hashtags, closing question, demo line, last line `voxreception.com`). Last slide is always the call to action. Use the next free id (`d28`, `d29`, ...) and dates on the next free Tuesday or Saturday after the last one.
  - **Quality check every new or rewritten post against `content-rules.md` before saving it.** Reject and rewrite anything with a banned claim, any statistic or percentage, testimonials, customer names, compliance claims, competitor names, or implying a human answers. If a rewrite still fails, skip that topic.
- **Every unpublished post you create or change gets a `plan` object:**
  ```json
  "plan": {
    "hook_type": "question | caller_quote | pov | contrarian | challenge | scene | number | statement",
    "cta_type": "call_demo | comment_word | tag_owner | visit_site",
    "formats": { "instagram": "reel", "facebook": "reel", "linkedin": "image | multi_image | video" },
    "role": "exploit | test",
    "hypothesis": "One sentence: what we expect and why, citing the report (e.g. 'Reels reached 5x carousels on Instagram (n=2), so test this post as a Reel').",
    "target": { "instagram_score": 1.2, "facebook_score": 1.2, "linkedin_score": 1.2 },
    "planned_at": "<UTC date>"
  }
  ```
  Posts without `plan` use the default formats: Instagram reel, Facebook reel, LinkedIn image. Carousels and photo albums are no longer used on Instagram or Facebook (Vikas, 2026-12-09). Tests now vary the hook, the closing question, the topic or LinkedIn format, not the Instagram/Facebook format.
- Render with `node render.js posts.json posts <id>` for every new or changed post (makes slide-N.jpg, summary.jpg, slideshow.mp4 (4:5) and reel.mp4 (9:16 for Reels); needs ffmpeg and Playwright, both available). Check the slide images look right (no overflowing text).

### 5. Record the reasoning
Append an entry to the top of `insights/plan-log.md` (newest first):
```
## <UTC date>: <post id> "<topic>"
- Data: <quality line from the report>, <n> scored posts. Score to beat: IG <reach/eng>, FB <...>, LI <...>.
- Last hypothesis (<id>): <held / didn't hold / too early>, scored <x> vs target <y>.
- What's working: <1-3 bullets with numbers and n>.
- What's not: <1-3 bullets>.
- Today's choice: <post, role exploit/test, formats, hook> because <reason>.
- Queue changes: <reordered/rewrote/added what, and why> (or "none").
```

### 6. Commit and push
Commit and push `posts.json`, new/changed images, `insights/` to `main` BEFORE publishing. Then confirm each URL you will publish returns 200: `https://raw.githubusercontent.com/thejaigoyal/voxreception-social/main/posts/<id>/slide-N.jpg` (and `summary.jpg`, `slideshow.mp4`, `reel.mp4`). If a queued post has no `reel.mp4` yet, re-render it first.

### 6b. Demo-call clips and the music bed
- **Tuesday demo-call clip.** If `video/demo-calls/` holds a recording not yet listed in `video/demo-calls/used.json`, make the Tuesday post a clip from it instead of a slideshow, following `video/demo-calls/README.md`: in the Higgsfield sandbox (same tools as `video/RUNBOOK.md`), cut the best 8 to 15 seconds, burn in large captions of what is said, put the hook text on screen from the first frame and the demo-line end card last, upload with `media_upload`, and use that URL as the Reel `video_url`. Write the post's caption as usual, set `plan.formats.instagram/facebook` to `clip`, and add the file name to `used.json`. If there is no unused recording, post the next slideshow as normal.
- **Music bed on every Reel.** `render.js` mixes `assets/music/bed.mp3` (or `.m4a`) into `reel.mp4` when that file exists. If it doesn't, the rendered Reel is silent, so before publishing: in the Higgsfield sandbox download `reel.mp4` from the raw URL and the bed from `video/videos.json` `settings.music_bed_url`, mix the bed at about 0.5 volume with a 1-second fade-out (`ffmpeg -i reel.mp4 -stream_loop -1 -i bed.mp3 -map 0:v -map 1:a -af afade=t=out:st=<len-1>:d=1 -shortest -c:v copy -c:a aac out.mp4`), upload it with `media_upload`/`media_confirm`, and publish that URL as the Instagram and Facebook Reel. If the sandbox step fails, publish the silent `reel.mp4` and note it in the log.

### 7. Publish with Windsor (`execute_action`), using the post's planned formats
Raw base URL: `https://raw.githubusercontent.com/thejaigoyal/voxreception-social/main/posts/<id>/`
- **Instagram**
  - `reel` (default): `create_video_post` with `video_url` = `reel.mp4`, `cover_url` = `slide-1.jpg`, `share_to_feed: true`, `caption` + a blank line + hashtags. If it fails, retry once with `slideshow.mp4`. Don't fall back to a carousel.
- **Facebook** (caption as `description`, no hashtags; add "or voxreception.com" to the demo line so the closing question stays the last line)
  - `reel` (default): `create_reel` with `video_url` = `reel.mp4` (9:16). If it fails, fall back to `create_video_post` with `video_url` = `slideshow.mp4`, `title` = the topic.
  - Older plans that say `video` or `multi_photo`: treat them as `reel`.
- **LinkedIn** (`commentary`: the post's `linkedin_caption`; if it has none, write one in the founder's first-person voice per `content-rules.md`, no emojis, up to 2 hashtags, final line `voxreception.com`)
  - `image` (default): `create_image_post` with `image_url` = `summary.jpg`.
  - `multi_image`: `create_multi_image_post` with every slide as `images[].image_url`.
  - `video`: `create_video_post` with `video_url` = `slideshow.mp4`, `title` = the topic. If LinkedIn is still processing, call again once with the returned `video_urn`; if that also fails, fall back to the image.

### 8. Log
Add to `published.json`: `id`, `publishedAt` (UTC), `instagramMediaId`, `facebookPostId`, `linkedinPostId`, `formats` (what was actually used per platform, after any fallback), or `error` text. Push.

If a platform fails, still publish to the others, log the error, and do not retry more than once.

### 9. Run summary for Vikas
End every run with a short summary that includes:
- What was published, with links.
- Follower counts today and the change since last run.
- The LinkedIn caption, ready for Vikas to paste on his personal profile.
- New Instagram comments from the last few days (who, what, on which post) that need a reply. The autopilot never replies to comments or DMs itself.

## Never
- Never post more than one post per platform per run.
- Never delete or edit posts that are already published on a platform, and never edit entries already in `published.json`.
- Never put secrets in this repo (it is public).
- Never claim a post "will" get more engagement. Plans state a hypothesis and a target, and the next runs check them.
