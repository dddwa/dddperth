---
name: core-push
description: Upstream changes made in a conference fork's core/ into ddd-core, as a PR. Use when the user wants to push fork work upstream, upstream a merged PR, clear the backlog that `pnpm core:status` reports, sync fork changes into core, or run "core-push". Run from inside a fork; it writes to a worktree of ddd-core, never to the fork.
---

# core-push

Takes work built in a fork's `core/` up to `ddd-core`, so every other fork gets it on its next `/core-pull`. Do it soon after the change merges in the fork: once both sides have changed a file, someone has to merge it by hand.

## 1. See what's waiting

```bash
pnpm core:status
```

- **Changed here, not upstream yet**: core hasn't touched these since the last pull, so the fork's version can be copied over.
- **Changed on both sides**: these need a three-way merge.
- **Commits here that touched the files**: tells you which PRs the work came from.

Upstream one feature per PR. If the user named a PR, take only that. If they want the whole backlog, group it by feature and confirm the grouping with them first.

For a merged PR, `gh pr view <N> --json title,mergeCommit,author` gives the merge commit. Call it `AFTER`, and `<AFTER>^1` `BEFORE`.

## 2. Check it belongs in core

Read the diff as someone running a different conference. Move anything specific to this one (names, places, dates, copy, a hardcoded year) into the manifest, MDX or theme. A feature only this conference will ever have belongs in `conference/routes/`, not core.

Then look at what the change did *outside* `core/`:

| In the fork | Upstream |
|---|---|
| New manifest field in `conference/manifest.ts` or `config/` | Optional in the type, plus a working example in `conference-stub/` |
| Page or fixture content the feature needs | The same in `conference-stub/content/` |
| `conference/e2e/__screenshots__/` | Never copied. Regenerate upstream (step 5) |
| Fork's `AGENTS.md` | If the rule is about shared code, it goes in core's `AGENTS.md` or `docs/`, and comes out of the fork's |

## 3. Make a ddd-core worktree

```bash
grove new core --title "<feature>" --json
```

Without grove, use `git worktree add` on a new branch from `origin/main`. Never work in ddd-core's main checkout.

## 4. Apply the change

From the worktree, with `FORK` as the fork's path:

```bash
git -C "$FORK" diff --binary --relative=core "$BEFORE" "$AFTER" | git apply --3way --index
```

`--relative=core` strips the prefix. `--3way` needs the fork's objects, so run `git fetch "$FORK" HEAD` first. For several PRs, apply them in merge order with one commit each, and pass `--author` for whoever wrote it.

- **Conflicts:** core changed too. Work out what each side meant. Don't just take the fork's version.
- **`pnpm-lock.yaml`:** don't merge it. Restore core's, then `pnpm i`.
- **Migrations:** keep the filename. D1 records what it has applied by name, so renaming one that's deployed makes it run again. If core or another fork already has that number, stop and ask.

## 5. Verify

```bash
pnpm i
pnpm lint && pnpm typecheck && pnpm test
pnpm d1-migrate-local && pnpm e2e
pnpm vr
```

Tests that assume this conference (its timezone, its sponsor portal) fail here against the stub. That's the point: make the test read from config, or skip it when the feature isn't configured.

If the change is meant to alter rendering, run `pnpm vr --update-snapshots` and review the images. If it isn't, any diff is a bug.

Then, from the fork, confirm that what remains is what you meant to leave:

```bash
pnpm core:status --upstream <path to the worktree> --ref <branch>
```

## 6. Hand over

Commit, naming the fork PRs it came from. **Push and open the PR only when the user says so**, and never merge it. Report what went up, what you left and why, the test results, and which forks need `/core-pull` once it merges.

Merge ddd-core PRs with a merge commit where possible, so history shows which fork PR each change came from.

## Never

- **`git subtree push`, or publish a `git subtree split`.** It works, which is the trap: it sends every unreviewed difference in the fork's `core/` straight to upstream.
- **Rewrite ddd-core's `main`.** Every fork records a commit from it as its sync point.
- **Fix something only upstream while resolving a conflict.** The fork keeps its bug, fixes it differently later, and the next pull conflicts. Make the fix in both, or in the fork first.
