# DDD Perth

The [dddperth.com](https://dddperth.com) website. `core/` is shared with other conferences and embedded from [ddd-core](https://github.com/dddwa/ddd-core) as a git subtree; `conference/` is ours.

Read `core/AGENTS.md` for commands and conventions. Paths in it are relative to `core/`.

@core/AGENTS.md

## Changing core/

Put a change in `conference/` if only DDD Perth would want it, and in `core/` if any conference would. Edit `core/` here freely: this is where features get built and tried on real content. But the change isn't finished when it merges here.

1. Build it here and merge it as usual. Keep names, dates and copy out of `core/`, and give new manifest fields an example in `core/conference-stub/`.
2. Run `/core-push` with the PR number, soon after merging. It opens the matching ddd-core PR.
3. Run `/core-pull` to bring down what others have added.

`pnpm core:status` lists what's waiting in each direction. CI posts the same list for the files a PR touches; it never blocks.

**Never squash-merge or rebase a `/core-pull` PR.** Use "Create a merge commit". A squash destroys the marker the next pull starts from.

## Only in this repo

- `scripts/` — sponsor, Jira and Cloudflare tooling, run as `pnpm sponsor:add`, `sponsor:cli`, `jira:auth` and `provision:cloudflare`. See `scripts/README.md`.
- `ARCHITECTURE.md` — the retired mobile app and our other differences from core.
- The `a11y-e2e` CI job doesn't block merging here, though it does in ddd-core. `core/website/A11Y_BACKLOG.md` lists what's left.
- Changing the conference dates or windows means updating `conference/e2e/settings.ts` too.
- Merging to `main` deploys production. Commenting `/deploy-staging` on a PR deploys staging.
