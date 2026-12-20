# Repository Guidelines

## Pull Request & Merge Policy
- **Wait for CI checks before merging:** Never run `gh pr merge` while GitHub Actions checks (`gh pr checks`) are `pending`, `in_progress`, or failing.
- Wait for all checks on the PR (e.g., `Desktop app` builds for Linux, Windows, and macOS) to complete with `success`, or enable GitHub auto-merge (`gh pr merge --auto`) if supported by the repository.
- If any check fails, inspect the failure logs (`gh run view <run-id> --log-failed`), fix the issue, push, and re-verify green checks before merging.
