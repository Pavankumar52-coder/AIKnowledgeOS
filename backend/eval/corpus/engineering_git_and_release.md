# Engineering Git Workflow & Release Process (ENG-REL-301)

## Branching & Pull Request Standards
All feature work must branch off `main` using the naming convention `feat/<ticket-id>-<short-desc>`. Every pull request requires at least 2 approving reviews from code owners, passing unit tests, and zero critical linter errors before squash-merging.

## Production Release & Hotfix Procedure
Production deployments occur every Tuesday and Thursday at 14:00 UTC via automated GitHub Actions pipelines. If error code ERR_DEPLOY_504 (gateway timeout during canary rollout) occurs, engineers must immediately trigger `scripts/rollback.sh` and page the Release Commander.

## Feature Flags & Rollbacks
New user-facing features must be wrapped behind a feature flag defaulting to `false` in production until canary metrics (p95 latency < 250ms, error rate < 0.1%) hold steady for 30 minutes.
