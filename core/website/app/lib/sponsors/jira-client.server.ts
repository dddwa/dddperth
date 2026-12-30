import type { SponsorPortalConfig } from '@ddd/conference-config'
import type { SyncSourceSponsor } from './sync-plan'
import { parseContactEmails } from './sync-plan'

/**
 * The slice of Jira the sponsor portal needs. The real implementation talks
 * to Jira Cloud REST v3; a fixture stub (stub-jira-client.server.ts) swaps
 * in behind JIRA_STUB=true for local dev.
 */
export interface JiraClient {
    /** This year's sponsor issues, parsed via the manifest's field mapping. */
    searchSponsorIssues(): Promise<SyncSourceSponsor[]>
    /** Current option id on any single-select field on the issue, if set. */
    getStatusOptionId(issueKey: string, fieldId: string): Promise<string | undefined>
    /** Sets a single-select field to one option. */
    setStatusOptionId(issueKey: string, fieldId: string, optionId: string): Promise<void>
    /** Adds a label without disturbing the issue's existing labels. */
    addLabel(issueKey: string, label: string): Promise<void>
    /**
     * Sponsor-supplied logistics per issue key, keyed by portal field name.
     * Empty when the manifest has no `fields.logistics` mapping.
     */
    getExhibitorLogistics(): Promise<Map<string, ExhibitorLogistics>>
    /**
     * Writes sponsor-supplied logistics back, converting each value to the
     * shape its Jira field expects (select, multi-checkbox, rich text or
     * plain string). Unmapped fields are skipped.
     *
     * `submittedKeys` names the portal fields that were on the submitted
     * form, so a field the sponsor never answered is left alone rather than
     * cleared — see `buildLogisticsPayload`.
     */
    pushLogistics(
        issueKey: string,
        logistics: Record<string, string>,
        submittedKeys: ReadonlySet<string>,
    ): Promise<void>
    /** Posts a plain-text comment (shows in the activity feed, notifies watchers). */
    addComment(issueKey: string, text: string): Promise<void>
    /** Attaches a file to the issue (shows in the Attachments panel). */
    addAttachment(issueKey: string, filename: string, content: ArrayBuffer, contentType: string): Promise<void>
    /** Sets issue fields verbatim (used to push sponsor-owned values). */
    updateIssueFields(issueKey: string, fields: Record<string, unknown>): Promise<void>
    /**
     * The committee-owned deliverables the portal only displays: how many
     * tickets this sponsor gets, where to claim them, which assets they owe
     * and where to upload them. Every field is optional in both the manifest
     * and Jira, so any of these may be undefined.
     */
    getSponsorDeliverables(issueKey: string): Promise<SponsorDeliverables>
    /**
     * Assets owed and the committee's asset status, per issue key, for the
     * admin follow-up list. The portal never sees the upload folder, so the
     * committee's "Asset Creation Status" is the only record of whether
     * videos and artwork have arrived.
     */
    getAssetTracking(): Promise<Map<string, AssetTracking>>
}

export interface AssetTracking {
    /** Same as `SponsorDeliverables.assetsRequired`. */
    assetsRequired?: string
    /** The committee's "Asset Creation Status" option label. */
    assetsStatus?: string
    /** Same as `SponsorDeliverables.assetUploadUrl` — where the files land. */
    uploadUrl?: string
}

/** Read-only, committee-filled values surfaced on the portal dashboard. */
export interface SponsorDeliverables {
    /** Number of complimentary tickets, as text (Jira stores it as a number). */
    freeTicketCount?: string
    /** Tito link the sponsor sends to each person claiming a ticket. */
    ticketClaimUrl?: string
    /** The assets this sponsor owes, e.g. "Logo for screens, Video for Mega Screen". */
    assetsRequired?: string
    /** Per-sponsor upload folder (SharePoint) the committee creates. */
    assetUploadUrl?: string
    /**
     * The room this sponsorship covers, for room sponsors. Undefined until the
     * committee assigns one — including when Jira's own default is still in
     * place (see `unassignedRoomValue`), so this never reports a room nobody
     * chose.
     */
    exhibitorRoom?: string
}

/**
 * A room value, or undefined when nobody has actually chosen one.
 *
 * Jira single-selects can carry a default, so a freshly created sponsor can
 * read back as the first room in the list even though the committee hasn't
 * decided. Showing that would be worse than showing nothing: the sponsor would
 * turn up at the wrong room. Anything equal to `unassignedValue` is therefore
 * treated as unset.
 */
export function assignedRoom(value: string | undefined, unassignedValue?: string): string | undefined {
    if (!value) return undefined
    if (unassignedValue && value === unassignedValue) return undefined
    return value
}

/**
 * Sponsor-supplied logistics read back from Jira, keyed by the portal's own
 * field names (see LOGISTICS_KEYS) so callers never deal in customfield ids.
 * `getExhibitorLogistics` also adds the committee-assigned `exhibitorRoom` and
 * `exhibitorSpaceNumber`, which are read here but never pushed.
 */
export type ExhibitorLogistics = Record<string, string>

/** Wraps plain text (possibly multi-line) into the ADF document that REST v3
 * requires for paragraph/rich-text fields. */
export function textToAdf(text: string): object {
    return {
        type: 'doc',
        version: 1,
        content: text
            .split('\n')
            .filter((line) => line.trim() !== '')
            .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] })),
    }
}

interface JiraSearchResponse {
    issues?: Array<{
        key: string
        fields?: Record<string, unknown>
    }>
    nextPageToken?: string
    isLast?: boolean
}

async function parseJson<T>(response: Response): Promise<T> {
    const body: unknown = await response.json()
    return body as T
}

function fieldString(fields: Record<string, unknown>, fieldId: string): string | undefined {
    const value = fields[fieldId]
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

/** Single-selects come back as `{ value: "Gold" }`. */
function fieldOptionValue(fields: Record<string, unknown>, fieldId: string): string | undefined {
    const value = fields[fieldId]
    if (value && typeof value === 'object' && 'value' in value && typeof value.value === 'string') {
        return value.value
    }
    return undefined
}

/** Single-selects come back as `{ id: "10202", value: … }`. */
function fieldOptionId(fields: Record<string, unknown>, fieldId: string): string | undefined {
    const value = fields[fieldId]
    if (value && typeof value === 'object' && 'id' in value) {
        return String(value.id)
    }
    return undefined
}

/** Reads a field as text regardless of its Jira type (string, select,
 * checkbox, ADF) — the committee changes field types. */
function fieldAsText(fields: Record<string, unknown>, fieldId: string | undefined): string | undefined {
    if (!fieldId) return undefined
    const value = fields[fieldId]
    if (value === null || value === undefined) return undefined

    if (typeof value === 'string') return value.trim() || undefined
    if (typeof value === 'number' || typeof value === 'boolean') return String(value)

    // Multi-checkbox / multi-select: join the ticked options.
    if (Array.isArray(value)) {
        const parts = value
            .map((item) =>
                item && typeof item === 'object' && 'value' in item ? String((item as { value: unknown }).value) : null,
            )
            .filter((part): part is string => part !== null && part.trim() !== '')
        return parts.length > 0 ? parts.join(', ') : undefined
    }

    if (typeof value === 'object') {
        // Single-select.
        if ('value' in value && typeof value.value === 'string') {
            return value.value.trim() || undefined
        }
        // ADF inline nodes concatenate directly; blocks and explicit breaks
        // separate lines. Flattening with spaces merges attendee names and lists.
        if ('type' in value && value.type === 'doc') {
            const blocks = new Set(['paragraph', 'heading', 'listItem', 'blockquote', 'tableRow'])
            const text = (node: unknown): string => {
                if (!node || typeof node !== 'object') return ''
                const n = node as { type?: string; text?: unknown; content?: unknown }
                if (n.type === 'hardBreak') return '\n'
                if (typeof n.text === 'string') return n.text
                const content = Array.isArray(n.content) ? n.content.map(text).join('') : ''
                return blocks.has(n.type ?? '') && !content.endsWith('\n') ? content + '\n' : content
            }
            return text(value).trim() || undefined
        }
    }

    return undefined
}

/** Resolves an answer to an allowed option, by id or case-insensitive value.
 * Returns null if nothing matches — Jira rejects unknown options and would
 * fail the whole save, so we drop the one answer instead. */
function matchOption(allowedValues: unknown[] | undefined, answer: string): { id: string } | null {
    if (!answer || !Array.isArray(allowedValues)) return null

    for (const option of allowedValues) {
        if (!option || typeof option !== 'object') continue
        const { id, value } = option as { id?: unknown; value?: unknown }
        if (typeof id !== 'string' && typeof id !== 'number') continue
        const optionId = String(id)

        if (optionId === answer) return { id: optionId }
        if (typeof value === 'string' && value.trim().toLowerCase() === answer.toLowerCase()) {
            return { id: optionId }
        }
    }
    return null
}

/** Jira's rich-text fields need ADF; plain text fields reject it. */
function isRichText(fieldMeta: { schema?: { type?: string; custom?: string } }): boolean {
    return typeof fieldMeta.schema?.custom === 'string' && fieldMeta.schema.custom.includes('textarea')
}

interface JiraEditFieldMeta {
    schema?: { type?: string; items?: string; custom?: string }
    allowedValues?: unknown[]
}

/**
 * A field the sponsor submitted that Jira won't accept — an answer matching no
 * allowed option, or a field that isn't on the issue's edit screen.
 *
 * A type rather than a message prefix so the route can tell "your answer needs
 * correcting" from "Jira is down" without matching on prose: reworded copy
 * would otherwise silently downgrade this to the generic failure.
 */
export class JiraFieldRejectedError extends Error {
    constructor(
        /** Portal field name, e.g. `bumpInSlot`. */
        readonly portalKey: string,
        message: string,
    ) {
        super(message)
        this.name = 'JiraFieldRejectedError'
    }
}

/**
 * Builds the Jira payload for one logistics save.
 *
 * `submittedKeys` is the load-bearing argument. The portal must distinguish
 * three states that all used to arrive as "no value":
 *
 *   - **never answered** — the key was not on the form the sponsor submitted.
 *     Jira is left alone. The committee collects most of this by email, so
 *     writing a null here destroys their work.
 *   - **explicitly cleared** — the field was on the form and submitted empty.
 *     Jira is cleared, because the sponsor removed an answer on purpose.
 *   - **answered** — set as given.
 *
 * Before this existed the push looped over *every* mapped field and planned
 * `undefined` as a clear, so one sponsor save wiped every Jira value the
 * committee had gathered but the sponsor hadn't retyped.
 *
 * A submitted field missing from `editmeta` fails the save: it isn't on the
 * issue's screen (or we lack permission), so telling the sponsor it saved
 * would be false. Unsubmitted stored fields are still left alone.
 */
export function buildLogisticsPayload(args: {
    /** Portal field name → Jira custom field id, from the manifest. */
    mapping: Record<string, string | undefined>
    /** `editmeta.fields`, so each value is converted to the shape its field wants. */
    editMetaFields: Record<string, JiraEditFieldMeta> | undefined
    /** The sponsor's stored answers. Absent key = never answered. */
    logistics: Record<string, string>
    /** Portal field names present on the submitted form. */
    submittedKeys: ReadonlySet<string>
}): Record<string, unknown> {
    const { mapping, editMetaFields, logistics, submittedKeys } = args
    const payload: Record<string, unknown> = {}

    for (const [portalKey, fieldId] of Object.entries(mapping)) {
        if (typeof fieldId !== 'string' || fieldId === '') continue

        const stored = logistics[portalKey]
        const wasSubmitted = submittedKeys.has(portalKey)
        // Neither stored nor submitted — the committee may own this value.
        if (stored === undefined && !wasSubmitted) continue

        const fieldMeta = editMetaFields?.[fieldId]
        if (!fieldMeta) {
            if (wasSubmitted) {
                throw new JiraFieldRejectedError(portalKey, `Jira field for "${portalKey}" is not editable`)
            }
            continue
        }

        // A submitted-but-absent value is an explicit clear; `planJiraFieldValue`
        // already treats '' as one.
        const planned = planJiraFieldValue(fieldMeta, stored ?? '')
        if (planned.action === 'set') {
            payload[fieldId] = planned.value
        } else if (wasSubmitted) {
            throw new JiraFieldRejectedError(portalKey, `Jira cannot accept "${stored ?? ''}" for "${portalKey}"`)
        }
    }

    return payload
}

/** Converts one portal answer to Jira's edit shape. Unknown option values are
 * skipped rather than cleared: they may be a legacy option no longer present
 * in editmeta, and an unrelated portal save must preserve Jira's current
 * value. Explicit blanks still clear the field. */
export function planJiraFieldValue(
    fieldMeta: JiraEditFieldMeta,
    raw: string | undefined,
): { action: 'set'; value: unknown } | { action: 'skip' } {
    const type = fieldMeta.schema?.type
    const value = raw?.trim() ?? ''

    if (type === 'option') {
        if (!value) return { action: 'set', value: null }
        const option = matchOption(fieldMeta.allowedValues, value)
        return option ? { action: 'set', value: option } : { action: 'skip' }
    }
    if (type === 'array') {
        if (!value) return { action: 'set', value: [] }
        const answers = value.split(',').map((part) => part.trim())
        const options = answers.map((answer) => matchOption(fieldMeta.allowedValues, answer))
        if (options.some((option) => option === null)) return { action: 'skip' }
        return { action: 'set', value: options }
    }
    if (type === 'string' && isRichText(fieldMeta)) {
        return { action: 'set', value: value ? textToAdf(value) : null }
    }
    return { action: 'set', value: value || null }
}

const YEAR_LABEL = /^\d{4}$/

/** The ten years before `year` as a quoted JQL list, for `{pastYears}`. */
export function pastYearsList(year: string): string {
    const current = Number(year)
    if (!Number.isFinite(current)) return '"0000"'
    const years: string[] = []
    for (let y = current - 10; y < current; y++) years.push(`"${y}"`)
    return years.join(', ')
}

export function createJiraClient(args: {
    portalConfig: SponsorPortalConfig
    apiEmail: string
    apiToken: string
    /** Replaces the manifest JQL (test envs scope to "portal-test" issues). */
    jqlOverride?: string
    /** REST base override — scoped API tokens must use the api.atlassian.com
     * gateway rather than the site URL. Defaults to the site baseUrl. */
    apiBaseUrl?: string
}): JiraClient {
    const { portalConfig, apiEmail, apiToken, jqlOverride } = args
    const { fields } = portalConfig.jira
    const baseUrl = args.apiBaseUrl ?? portalConfig.jira.baseUrl

    const authHeader = `Basic ${btoa(`${apiEmail}:${apiToken}`)}`

    // NOT `new URL(path, baseUrl)` — that drops the base's own path, which
    // is fatal for the scoped-token gateway base
    // (https://api.atlassian.com/ex/jira/<cloudId>): the cloudId prefix
    // would be stripped and every call would 404.
    const joinUrl = (path: string) => `${baseUrl.replace(/\/$/, '')}${path}`

    async function jiraFetch(path: string, init?: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> }): Promise<Response> {
        const response = await fetch(joinUrl(path), {
            ...init,
            headers: {
                Authorization: authHeader,
                Accept: 'application/json',
                'Content-Type': 'application/json',
                ...init?.headers,
            },
        })
        if (!response.ok) {
            const body = await response.text().catch(() => '')
            throw new Error(`Jira ${init?.method ?? 'GET'} ${path} failed: ${response.status} ${body.slice(0, 300)}`)
        }
        return response
    }

    return {
        async searchSponsorIssues() {
            const jql = (jqlOverride ?? portalConfig.jira.jql)
                .replaceAll('{year}', portalConfig.year)
                .replaceAll('{pastYears}', pastYearsList(portalConfig.year))
            const socialFieldIds = Object.values(fields.socials ?? {}).filter(
                (id): id is string => typeof id === 'string' && id !== '',
            )
            const logisticsMapping = fields.logistics ?? {}
            const logisticsFieldIds = Object.values(logisticsMapping).filter(
                (id): id is string => typeof id === 'string' && id !== '',
            )
            const requestFields = [
                'summary',
                'status',
                'labels',
                fields.companyName,
                fields.website,
                fields.contactEmail,
                fields.tier,
                ...(fields.additionalContactEmails ? [fields.additionalContactEmails] : []),
                ...(fields.exhibitorRoom ? [fields.exhibitorRoom] : []),
                // Prefill sources: what the committee already captured by
                // email before the sponsor ever opened the portal.
                ...(fields.quote ? [fields.quote] : []),
                ...socialFieldIds,
                ...logisticsFieldIds,
            ]

            const issues: SyncSourceSponsor[] = []
            let nextPageToken: string | undefined

            do {
                const response = await jiraFetch('/rest/api/3/search/jql', {
                    method: 'POST',
                    body: JSON.stringify({ jql, fields: requestFields, maxResults: 100, nextPageToken }),
                })
                const page = await parseJson<JiraSearchResponse>(response)

                for (const issue of page.issues ?? []) {
                    const issueFields = issue.fields ?? {}
                    const summary = fieldString(issueFields, 'summary')
                    const status = issueFields.status as { name?: string } | undefined

                    const labels = Array.isArray(issueFields.labels)
                        ? issueFields.labels.filter((l): l is string => typeof l === 'string')
                        : []

                    // `fieldAsText` rather than `fieldString`: the quote is a
                    // rich-text field, so it arrives as an ADF document that
                    // needs flattening. It also reports an empty field as
                    // undefined, which is what lets a sponsor's own blank
                    // answer win over a stale Jira value.
                    const socials: Record<string, string> = {}
                    for (const [platform, fieldId] of Object.entries(fields.socials ?? {})) {
                        const url = fieldAsText(issueFields, fieldId)
                        if (url) socials[platform] = url
                    }

                    // Same prefill rule for the logistics the committee
                    // collects by email — bump-in times, screen orders, the
                    // social quote. Keyed by portal field name, so callers
                    // never deal in customfield ids.
                    const logistics: Record<string, string> = {}
                    for (const [portalKey, fieldId] of Object.entries(logisticsMapping)) {
                        if (typeof fieldId !== 'string' || fieldId === '') continue
                        const text = fieldAsText(issueFields, fieldId)
                        if (text) logistics[portalKey] = text
                    }

                    issues.push({
                        issueKey: issue.key,
                        companyName: fieldString(issueFields, fields.companyName) ?? summary ?? issue.key,
                        tier: fieldOptionValue(issueFields, fields.tier) ?? 'Unknown',
                        website: fieldString(issueFields, fields.website),
                        jiraStatus: typeof status?.name === 'string' ? status.name : undefined,
                        exhibitorRoom: assignedRoom(
                            fieldAsText(issueFields, fields.exhibitorRoom),
                            portalConfig.jira.unassignedRoomValue,
                        ),
                        hasYearLabel: labels.some((l) => YEAR_LABEL.test(l)),
                        quote: fieldAsText(issueFields, fields.quote),
                        socials: Object.keys(socials).length > 0 ? socials : undefined,
                        logistics: Object.keys(logistics).length > 0 ? logistics : undefined,
                        logisticsKeys: Object.entries(logisticsMapping)
                            .filter(([, fieldId]) => typeof fieldId === 'string' && fieldId !== '')
                            .map(([portalKey]) => portalKey),
                        detailsKeys: [
                            'websiteUrl',
                            ...(fields.quote ? ['blurb'] : []),
                            ...Object.entries(fields.socials ?? {})
                                .filter(([, fieldId]) => typeof fieldId === 'string' && fieldId !== '')
                                .map(([platform]) => `social_${platform}`),
                        ],
                        contactEmails: parseContactEmails(
                            fieldString(issueFields, fields.contactEmail),
                            fields.additionalContactEmails
                                ? fieldString(issueFields, fields.additionalContactEmails)
                                : undefined,
                        ),
                    })
                }

                nextPageToken = page.isLast ? undefined : page.nextPageToken
            } while (nextPageToken)

            return issues
        },

        async getStatusOptionId(issueKey, fieldId) {
            const response = await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=${fieldId}`)
            const body = await parseJson<{ fields?: Record<string, unknown> }>(response)
            return fieldOptionId(body.fields ?? {}, fieldId)
        },

        async getSponsorDeliverables(issueKey) {
            const wanted = [
                fields.freeTicketCount,
                fields.ticketClaimUrl,
                fields.assetsRequired,
                fields.assetUploadUrl,
                fields.exhibitorRoom,
            ].filter((id): id is string => Boolean(id))
            if (wanted.length === 0) return {}

            const response = await jiraFetch(
                `/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=${wanted.join(',')}`,
            )
            const body = await parseJson<{ fields?: Record<string, unknown> }>(response)
            const issueFields = body.fields ?? {}

            return {
                freeTicketCount: fieldAsText(issueFields, fields.freeTicketCount),
                ticketClaimUrl: fieldAsText(issueFields, fields.ticketClaimUrl),
                assetsRequired: fieldAsText(issueFields, fields.assetsRequired),
                assetUploadUrl: fieldAsText(issueFields, fields.assetUploadUrl),
                exhibitorRoom: assignedRoom(
                    fieldAsText(issueFields, fields.exhibitorRoom),
                    portalConfig.jira.unassignedRoomValue,
                ),
            }
        },

        async getAssetTracking() {
            const map = new Map<string, AssetTracking>()
            const requestFields = [fields.assetsRequired, fields.assetsStatus, fields.assetUploadUrl].filter(
                (id): id is string => Boolean(id),
            )
            if (requestFields.length === 0) return map

            const jql = (jqlOverride ?? portalConfig.jira.jql)
                .replaceAll('{year}', portalConfig.year)
                .replaceAll('{pastYears}', pastYearsList(portalConfig.year))

            let nextPageToken: string | undefined
            do {
                const response = await jiraFetch('/rest/api/3/search/jql', {
                    method: 'POST',
                    body: JSON.stringify({ jql, fields: requestFields, maxResults: 100, nextPageToken }),
                })
                const page = await parseJson<JiraSearchResponse>(response)

                for (const issue of page.issues ?? []) {
                    const issueFields = issue.fields ?? {}
                    map.set(issue.key, {
                        assetsRequired: fieldAsText(issueFields, fields.assetsRequired),
                        assetsStatus: fieldAsText(issueFields, fields.assetsStatus),
                        uploadUrl: fieldAsText(issueFields, fields.assetUploadUrl),
                    })
                }

                nextPageToken = page.isLast ? undefined : page.nextPageToken
            } while (nextPageToken)

            return map
        },

        async setStatusOptionId(issueKey, fieldId, optionId) {
            await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
                method: 'PUT',
                body: JSON.stringify({
                    fields: { [fieldId]: { id: optionId } },
                }),
            })
        },

        async getExhibitorLogistics() {
            const map = new Map<string, ExhibitorLogistics>()
            const exhibitor = fields.logistics
            if (!exhibitor) return map

            const requestFields = [
                ...Object.values(exhibitor),
                fields.exhibitorRoom,
                fields.exhibitorSpaceNumber,
            ].filter((id): id is string => typeof id === 'string' && id !== '')
            if (requestFields.length === 0) return map

            // Same result set as the sync, so the spreadsheet covers exactly
            // the sponsors the portal knows about — no more, no less.
            const jql = (jqlOverride ?? portalConfig.jira.jql)
                .replaceAll('{year}', portalConfig.year)
                .replaceAll('{pastYears}', pastYearsList(portalConfig.year))

            let nextPageToken: string | undefined
            do {
                const response = await jiraFetch('/rest/api/3/search/jql', {
                    method: 'POST',
                    body: JSON.stringify({ jql, fields: requestFields, maxResults: 100, nextPageToken }),
                })
                const page = await parseJson<JiraSearchResponse>(response)

                for (const issue of page.issues ?? []) {
                    const issueFields = issue.fields ?? {}
                    const entry: ExhibitorLogistics = {}
                    for (const [portalKey, fieldId] of Object.entries(exhibitor)) {
                        const text = fieldAsText(issueFields, fieldId)
                        if (text !== undefined) entry[portalKey] = text
                    }
                    // Read live rather than from the D1 sync, so a room the
                    // committee assigns shows up in the next export.
                    const room = assignedRoom(
                        fieldAsText(issueFields, fields.exhibitorRoom),
                        portalConfig.jira.unassignedRoomValue,
                    )
                    if (room) entry.exhibitorRoom = room
                    const spaceNumber = fieldAsText(issueFields, fields.exhibitorSpaceNumber)
                    if (spaceNumber) entry.exhibitorSpaceNumber = spaceNumber
                    map.set(issue.key, entry)
                }

                nextPageToken = page.isLast ? undefined : page.nextPageToken
            } while (nextPageToken)

            return map
        },

        async pushLogistics(issueKey, logistics, submittedKeys) {
            const mapping = fields.logistics
            if (!mapping) return

            const entries = Object.entries(mapping).filter(
                (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '',
            )
            if (entries.length === 0) return

            // Nothing stored and nothing submitted — every field would be
            // "never answered", so there is no write to make. Skipping here
            // also avoids an editmeta fetch per no-op retry.
            const hasWork = entries.some(
                ([portalKey]) => logistics[portalKey] !== undefined || submittedKeys.has(portalKey),
            )
            if (!hasWork) return

            // Ask what type each field is rather than assuming: Jira rejects
            // a plain string for a select, and field types do change.
            const metaResponse = await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/editmeta`)
            const meta = await parseJson<{
                fields?: Record<
                    string,
                    { schema?: { type?: string; items?: string; custom?: string }; allowedValues?: unknown[] }
                >
            }>(metaResponse)

            const payload = buildLogisticsPayload({
                mapping,
                editMetaFields: meta.fields,
                logistics,
                submittedKeys,
            })

            if (Object.keys(payload).length > 0) {
                await this.updateIssueFields(issueKey, payload)
            }
        },

        async addLabel(issueKey, label) {
            // `update` rather than `fields` — an additive op, so a label
            // added in Jira between our read and this write isn't clobbered.
            await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
                method: 'PUT',
                body: JSON.stringify({ update: { labels: [{ add: label }] } }),
            })
        },

        async updateIssueFields(issueKey, fieldValues) {
            await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
                method: 'PUT',
                body: JSON.stringify({ fields: fieldValues }),
            })
        },

        async addComment(issueKey, text) {
            // Each input line becomes an ADF paragraph — \n inside a text
            // node doesn't render as a line break in Jira.
            const paragraphs = text
                .split('\n')
                .filter((line) => line.trim() !== '')
                .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] }))

            await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment`, {
                method: 'POST',
                body: JSON.stringify({
                    body: { type: 'doc', version: 1, content: paragraphs },
                }),
            })
        },

        async addAttachment(issueKey, filename, content, contentType) {
            // Raw fetch, not jiraFetch: multipart needs fetch to set the
            // boundary Content-Type itself, and Jira requires the
            // XSRF-bypass header on attachment uploads.
            const form = new FormData()
            form.append('file', new Blob([content], { type: contentType }), filename)

            const response = await fetch(joinUrl(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/attachments`), {
                method: 'POST',
                headers: {
                    Authorization: authHeader,
                    Accept: 'application/json',
                    'X-Atlassian-Token': 'no-check',
                },
                body: form,
            })
            if (!response.ok) {
                const body = await response.text().catch(() => '')
                throw new Error(
                    `Jira attachment upload to ${issueKey} failed: ${response.status} ${body.slice(0, 300)}`,
                )
            }
        },
    }
}
