#!/usr/bin/env node
/**
 * Shows how a fork's core/ differs from ddd-core, file by file. Read-only.
 * Run it from a fork: `pnpm core:status`.
 *
 * Compares three trees: core/ as last pulled (from the `git-subtree-split`
 * trailer), core/ now, and upstream's main. A plain two-way diff can't tell
 * "we haven't pushed this" from "we haven't pulled that".
 *
 *   --since <ref>   only files changed under core/ since <ref> (used on PRs)
 *   --upstream <x>  a remote, URL or path to use as ddd-core
 *   --ref <branch>  the upstream branch to compare with (default: main)
 *
 * Always exits 0 when it can answer. Drift is normal between a change landing
 * in a fork and `/core-push` taking it upstream; it's only a problem unseen.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

const { values: options } = parseArgs({
    options: {
        since: { type: 'string' },
        upstream: { type: 'string' },
        ref: { type: 'string', default: 'main' },
    },
})

const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const tryGit = (...args) => {
    try {
        return git(...args)
    } catch {
        return undefined
    }
}
const fail = (message) => {
    console.error(message)
    process.exit(1)
}

process.chdir(git('rev-parse', '--show-toplevel'))
if (!tryGit('rev-parse', '--verify', 'HEAD:core')) fail('No core/ here. Run this from a fork, not from ddd-core.')

const squash = git('log', '-1', '--grep=^git-subtree-split:', '--format=%H')
const base = /^git-subtree-split: (\w+)/m.exec(squash && git('log', '-1', '--format=%B', squash))?.[1]
if (!base) fail('No git-subtree-split trailer in history. Is this a shallow clone, or was a /core-pull PR squash-merged?')

const source = options.upstream ?? (tryGit('remote', 'get-url', 'ddd-core') ? 'ddd-core' : 'https://github.com/dddwa/ddd-core.git')
git('fetch', '--quiet', '--no-tags', source, options.ref)
const upstream = git('rev-parse', 'FETCH_HEAD')

const tree = (ref) =>
    new Map(
        git('ls-tree', '-r', '-z', ref)
            .split('\0')
            .filter(Boolean)
            .map((line) => {
                const [meta, file] = line.split('\t')
                return [file, meta]
            }),
    )
const [pulled, ours, theirs] = [base, 'HEAD:core', upstream].map(tree)

const inScope = options.since
    ? new Set(git('diff', '--name-only', '--no-renames', '--relative=core', `${options.since}...HEAD`).split('\n'))
    : undefined

const push = []
const pull = []
const both = []
for (const file of [...new Set([...pulled.keys(), ...ours.keys(), ...theirs.keys()])].sort()) {
    const [was, fork, core] = [pulled.get(file), ours.get(file), theirs.get(file)]
    if (fork === core || (inScope && !inScope.has(file))) continue
    if (core === was) push.push(file)
    else if (fork === was) pull.push(file)
    else both.push(file)
}

const lines = []
const section = (title, files) => {
    if (files.length) lines.push('', `${title} (${files.length})`, ...files.map((file) => `  ${file}`))
}
const count = Number(git('rev-list', '--count', '--first-parent', `${base}..${upstream}`))
lines.push(`core/ was last pulled at ${base.slice(0, 7)}; ddd-core ${options.ref} is ${count} merge(s) ahead of that.`)
section('Changed here, not upstream yet: run /core-push', push)
section('Changed on both sides: push yours up first, then expect to resolve these in /core-pull', both)
if (options.since) {
    if (!push.length && !both.length) lines.push('', 'Nothing in this change needs to go upstream.')
} else {
    section('Changed upstream, not here yet: run /core-pull', pull)
    if (!push.length && !both.length && !pull.length) lines.push('', 'In sync.')

    const ownFiles = [...push, ...both].map((file) => `core/${file}`)
    const pullMerge = tryGit('rev-list', '--merges', '--ancestry-path', '--reverse', `${squash}..HEAD`)?.split('\n')[0]
    if (ownFiles.length && pullMerge) {
        const commits = git('log', '--no-merges', '--format=%h %an: %s', `${pullMerge}..HEAD`, '--', ...ownFiles)
        if (commits) lines.push('', 'Commits here that touched the files to push:', commits.replace(/^/gm, '  '))
    }
}
console.log(lines.join('\n'))

if (options.since && process.env.GITHUB_ACTIONS && push.length + both.length > 0) {
    console.log(
        `::notice title=Changes core/::${push.length + both.length} file(s) under core/ need /core-push once this merges.`,
    )
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### core/ changes to upstream\n\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n`)
}
