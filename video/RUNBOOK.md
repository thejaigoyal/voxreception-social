# Weekly video runbook (followed by the weekly scheduled task)

Goal: publish ONE short vertical video a week to Instagram (Reel), the Facebook Page (Reel) and the LinkedIn company page (video), made the same way as the hand-made videos v02 and v03: pick an idea from the data, write a short script, generate a 9:16 clip on Higgsfield, add crisp text and the end card, check it, post it.

The posting runbook (`../RUNBOOK.md`) runs twice a week, on Tuesday and Saturday. This weekly video is an extra post, so the run publishes at a different hour from the daily post.

## Tools
- **Higgsfield** connector (`generate_video`, `estimate_video_cost`, `jobs_wait`, `sandbox_exec`, `media_upload`, `media_confirm`, `balance`). The Higgsfield sandbox has ffmpeg, Pillow, Montserrat and internet access; it does all downloading and editing, because this container can't reach Higgsfield's CDN.
- **Windsor.ai for Social Media** connector, same accounts as the daily runbook: Instagram `17841462519805341`, Facebook `1466103719920801`, LinkedIn `107803140`.
- `video/edit.py`: turns the raw clip into the finished reel, cover, LinkedIn poster and check frames.
- `video/videos.json`: budget settings and the log of every video (hand-made v02/v03 and weekly w01, w02, ...).

## Steps

### 1. Sync and guard rails
1. Pull `main`. Read `content-rules.md`, `video/videos.json`, the newest entries of `insights/plan-log.md` and `video/plan-log.md`.
2. If a video already has `publishedAt` within the last 6 days, stop: this week's video is out.
3. `settings.approval` in `videos.json`:
   - `auto`: make the video and post it in this run.
   - Either mode: if an entry has `status: "ready"` and no `publishedAt`, it was made and checked in advance (for example by a person in the project). Skip steps 2 to 6 and post it as-is at step 7, using its own captions. Then log the result at step 8.
   - `preview`: make the video, log it with `status: "awaiting_approval"`, end the run with the reel link in the summary, and don't post. A later run (or a person in the project) posts it once Vikas approves, and sets `status: "approved"` in the meantime. At the start of a run in this mode, if an entry is `approved` and not yet published, skip to step 6 and post it instead of making a new one.
4. Call Higgsfield `balance`. If credits are below `budget.stop_below_balance`, don't generate: write that in `video/plan-log.md`, push, and end with a summary that says credits are low.

### 2. Discover what to make (the content discovery step)
1. Pull fresh insights exactly like daily runbook step 2 (same fields, `last_30dT`) and write `insights/metrics.json`, then run `node analyze.js`. The report now scores videos too (source `video`, listed under "Videos published so far"). If the daily run already refreshed `insights/metrics.json` today, reuse it.
2. Also pull Instagram `comment_text, comment_timestamp` for the same window. Questions people ask are the best topics.
3. Read `insights/report.md` and decide, in plain words:
   - Which past videos scored best and why (topic, pillar, hook, opening line, platform).
   - Which daily-post topics scored best: a winning carousel topic is a good candidate to retell as a video.
   - Whether last week's video hypothesis held (its score vs the target in its `plan`).
4. Check the calendar for a timely angle in the next 7 days (holidays, seasonal rushes, end of month/quarter for small businesses). Use it only if it fits a product capability.
5. Pick ONE idea. Rules:
   - Never repeat a video topic or scene in `videos.json`. Retelling a daily-post topic as a video is fine.
   - 80/20: about 4 in 5 videos use the best-known pattern (right now: product pillar, a cinematic "scene" story where VoxReception handles something while the owner can't); 1 in 5 tests one new thing (a new hook such as a question or caller quote, a new industry, a new capability). Change one thing at a time.
   - Only claim what `content-rules.md` allows. Inventory, carts, orders and payment links are Vikas's claim from 2026-11-27 (see the v03 script) and may be reused.
   - Rotate industries: clinics, salons, home services, law offices, restaurants, shops.

### 3. Script
Follow the "Engagement pattern" section of `content-rules.md` (Vikas, 2026-12-09): hook in the first second, music bed, caption ending in a simple question, 3 hashtags, founder-voice LinkedIn.

Write `video/scripts/<id>-<slug>.md` (ids `w01`, `w02`, ...), in the v03 format:
- Format line, pillar, idea, and the `plan` (hypothesis, target scores per platform, role exploit/test).
- **Beats**: 3 or 4 shots with timings over 12 seconds.
- **Generation prompt**: "Vertical 9:16 cinematic film, 12 seconds, photorealistic", then the shots (shot 1 must open mid-action: something already moving or making a sound on the very first frame, e.g. a phone already ringing; no slow establishing shot), camera, light, palette (keep a lime-green accent glow for the brand), sound, and always: "No readable text, no captions, no logos, no watermarks. Natural hands, no extra fingers, no garbled screens." Never show a person answering on the business side: the phone answers or calls by itself, so nothing implies a human picks up.
- **Overlays** (added in editing): an opening hook overlay with `start: 0`, so it is on screen from the first frame (title under ~18 characters, subtitle under ~32), optionally a checklist of 3 or 4 short steps, and a closing line. An end card tagline under ~30 characters.
- **Music**: an upbeat instrumental bed. Generate it with Higgsfield `generate_audio`, model `elevenlabs_music_v2_5`, `duration: 15`, `force_instrumental: true` (about 2 credits; quote it with `estimate_audio_cost` first and count it in the video's budget), prompt like "Upbeat, modern instrumental pop with a punchy kick from the first beat, bright plucked synths, handclaps, warm bass, 118 BPM, no vocals". Put its result URL in the edit spec as `music: {"url": ..., "volume": 0.5, "clip_volume": 0.75}`. In-app trending sounds can't be attached through the API.
- **Captions**: `caption` (IG) under 150 words: hook line, what Vox does, the demo line, then ONE simple question as the last line (e.g. "How many calls did you miss last week?"); 3 hashtags. `facebookCaption`: the same text with "or voxreception.com" added to the demo line, so the question stays last. `linkedinCaption`: the founder's first-person voice ("I"), as described in `content-rules.md`, no emojis, closing question, demo line, `voxreception.com`, up to 2 hashtags. Outbound-call videos must mention consent and opt-outs in the caption.
Quality-check the script against `content-rules.md` before generating (no stats or percentages, no testimonials or customer names, no compliance claims, no competitor names, nothing implying a human answers). Fix and re-check once; if it still fails, pick another idea.

### 4. Generate (Higgsfield)
1. `estimate_video_cost` with `model = budget.model`, `duration = budget.clip_seconds`, `resolution = budget.resolution`, `aspect_ratio: "9:16"`, `generate_audio: true`. If the quote is above `budget.max_credits_per_video`, shorten the clip to 10 s; if it is still above, stop and say so. Never switch to a pricier model on your own.
2. `generate_video` with the quote's `quote_ref` and the prompt (omit `folder_id`). Wait with `jobs_wait` until it finishes.
3. Look at it: in `sandbox_exec`, download the result URL, then grab frames at 1, 4, 7 and 10 s (scaled to 360 px wide) and view them with `image_paths`. Reject the clip if it shows readable or garbled text that matters, distorted faces or hands, a person answering the business phone, or it ignores the story. At most `budget.max_renders_per_week` renders a week: if the second one also fails, keep the better of the two only if it passes; otherwise log the failure and end the run without posting.

### 5. Edit and check (Higgsfield sandbox)
1. In `sandbox_exec`: `git clone --depth 1 https://github.com/thejaigoyal/voxreception-social repo` (or `git -C repo pull`), write the video's `edit` spec (see `video/edit.py` docstring) to `spec.json`, and run `python3 repo/video/edit.py spec.json raw.mp4 out`. It takes about 40 s; use `background: true` if needed.
2. View `out/frames/overlay-*.jpg`, `out/frames/end-card.jpg` and `out/poster.jpg` (resize to 360 px wide first). Text must sit inside the frame and be readable. Fix the spec and re-run if not (editing is free).
3. Upload the outputs: call `media_upload` with files `reel.mp4`, `cover.jpg`, `poster.jpg`, then in ONE `sandbox_exec` PUT each file to its `upload_url` with curl (`-f -X PUT -H 'Content-Type: …' --upload-file …`), and call `media_confirm`. Note each file's public URL (the `d2ol7oe51mr4n9.cloudfront.net/...` URL that `media_confirm` or `show_medias` returns). Check each URL returns 200 from the sandbox with `curl -sI`.

### 6. Log before posting
Add the entry to `video/videos.json` (fields as in v03, plus `plan`, `edit`, `higgsfieldJobId`, `credits`, `reelUrl`, `coverUrl`, `posterUrl`, `caption`, `hashtags`, `status`), append the reasoning to the top of `video/plan-log.md`:
```
## <UTC date>: <id> "<topic>"
- Data: <quality line>, best videos so far: <id score, ...>; best daily topics: <...>.
- Last video hypothesis (<id>): <held / didn't hold / too early>, scored <x> vs target <y>.
- Today's idea: <topic>, role <exploit/test>, hook <type>, because <reason with numbers and n>.
- Cost: <credits>, balance left <n>.
```
Commit and push to `main`.

### 7. Publish (Windsor `execute_action`), only in `auto` mode or for an `approved` entry
- **Instagram**: `create_video_post` with `video_url` = reelUrl, `cover_url` = coverUrl, `share_to_feed: true`, caption + blank line + hashtags.
- **Facebook**: `create_reel` with `video_url` = reelUrl and `description` = `facebookCaption` (older entries without it: caption + blank line + `voxreception.com`) (the reel is 9:16, 24 fps, so it meets the Reel rules). If it fails, fall back to `create_video_post` with `title` = topic.
- **LinkedIn**: `create_video_post` with `video_url` = reelUrl, `title` = topic, `commentary` = `linkedinCaption`. If LinkedIn is still processing, call again once with the returned `video_urn`; if that also fails, fall back to `create_image_post` with `image_url` = posterUrl.
If a platform fails, still post to the others, log the error, and don't retry more than once.

### 8. Log the result
Set `publishedAt` (UTC), `instagramMediaId`, `facebookPostId`, `linkedinPostId`, `formats` (what was actually used), `status: "published"` (or `error`). Push. Also copy the script to `/mnt/project-files/marketing/social/video/` if that folder is reachable.

End with a 3-line summary: the topic and why it was chosen, the post ids or links (or the reel link and "awaiting approval" in preview mode), and credits spent and left.

## Never
- Never post more than one weekly video per week, or more than one per platform per run.
- Never spend more than `budget.max_credits_per_video` on one render, never more than `budget.max_renders_per_week` renders a week, and never use a pricier model than `budget.model` without Vikas's OK.
- Never delete or edit posts already published, and never edit entries already marked `published`.
- Never put secrets in this repo (it is public).
- Never claim a video "will" get more engagement. Plans state a hypothesis and a target, and the next run checks them.
