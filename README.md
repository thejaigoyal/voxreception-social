# VoxReception social

Images and content for VoxReception's Instagram, Facebook and LinkedIn posts, published automatically via Windsor.ai by a twice-weekly scheduled task (Tuesday and Saturday) that follows [RUNBOOK.md](RUNBOOK.md).

- `posts.json`: the queue (published and upcoming posts, each with an optional `plan`).
- `published.json`: what went out, with platform post ids.
- `render.js`: renders slides, the summary card and the slideshow video for a post.
- `analyze.js`: scores past posts from `insights/metrics.json` and writes `insights/report.md`.
- `insights/plan-log.md`: each run's reasoning: what the data showed and why it planned the post it did.
