---
name: core-pull
description: Pull latest changes from ddd-core into a conference fork via git subtree, resolve conflicts, and verify the fork still builds. Use when the user wants to update their fork with upstream core changes, sync with ddd-core, or run "core-pull" / "pull-upstream". Only works inside a fork (a repo with a core/ git subtree).
---

# core-pull

Brings `ddd-core`'s `main` into a fork's `core/`. The other half of `/core-push`.

## 1. See what's coming

Start from a clean tree on a new branch.

```bash
pnpm core:status
```

If it lists files **changed on both sides**, those will conflict. Pushing the fork's changes up first (`/core-push`) makes most of them disappear, so recommend that before going on.

If there's no `ddd-core` remote, add it: `git remote add ddd-core https://github.com/dddwa/ddd-core.git`.

## 2. Pull

```bash
git subtree pull --prefix=core ddd-core main --squash -m "Merge ddd-core main into core/"
```

## 3. Resolve conflicts

A conflict means the fork changed that file and hasn't upstreamed it. For each one, `git log -- <file>` on the fork's side shows what the change was for.

- **The fork's change is already upstream in another form:** take upstream's.
- **It isn't upstream:** keep both intentions, and tell the user it still needs `/core-push`.
- **`core/pnpm-lock.yaml`:** take upstream's. The fork's root lockfile is the one that counts.
- **Unclear:** show the user both sides.

If a conflict falls outside `core/`, something is wrong. Run `git merge --abort` and report it.

If upstream changed the skills or `UPGRADING.md`, **re-read `core/.claude/skills/core-pull/SKILL.md` and `core/UPGRADING.md` now**. You're still following the version from before the pull. Do any upgrade steps the fork hasn't had.

## 4. Verify

```bash
pnpm i
pnpm lint && pnpm typecheck && pnpm test
pnpm d1-migrate-local && pnpm e2e
pnpm vr
```

- **Type errors about `ConferenceManifest`, `ConferenceBuildManifest` or the theme** mean core changed a contract. The new shape is in `core/libs/conference-config/src/manifest.ts` or `core/website/themes/base.theme.ts`, and `core/conference-stub/` has a working example. Update `conference/` in a separate commit.
- **Visual diffs** need reading. If upstream meant them, run `pnpm vr --update-snapshots` and commit the images.
- **Workflows and root scripts** aren't in the subtree. Compare `.github/workflows/pr.yml` and `package.json` with core's, and port anything new.

## 5. Check the sync point survived

```bash
git log --format=%B origin/main..HEAD | grep git-subtree-split
```

This must print the ddd-core commit you pulled. It's the only record of where the next pull starts, and what `pnpm core:status` compares against.

## 6. Hand over

Push and open the PR only when the user says so. Report the upstream changes pulled, conflicts and how each was settled, test results, and what still needs `/core-push`.

**Say in the PR description that it must not be squash-merged or rebased.** Use "Create a merge commit". A squash destroys the `git-subtree-split` trailer, and every later pull then replays old changes and conflicts with them. If it has already happened, redo the pull on a new branch and merge that properly.
