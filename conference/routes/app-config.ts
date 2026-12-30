// JSON endpoint the DDD Perth mobile app polls on launch. The app is
// retired (no updates for 2026, and the website no longer links to
// the stores), but the copies already installed still call this, so it has to
// keep answering. To tell those users anything, post an App Announcement in
// /admin/settings: the installed builds render those, and they'd ignore a
// new field here.
//
// The URLs returned point at the GitHub repo (for raw MDX content) and the
// deployed domain (for the V2 /app-content endpoints next to this one), both
// derived from manifest.brand.

import { conferenceManifest } from '../manifest'
import type { YearSponsors } from '../../core/website/app/lib/conference-state-client-safe'
import { CACHE_CONTROL } from '../../core/website/app/lib/http.server'
import { getConferenceState, type ContextReader } from '../../core/website/app/remix-app-load-context'

interface AppConfig {
    conferenceDate: string | null
    sponsors: YearSponsors
    support: string
    home: {
        after: string
    }

    v2: {
        support: string
        after: string
    }
}

export function loader({ context }: { context: ContextReader }) {
    const { githubOrg, domain } = conferenceManifest.brand
    // The fork's repo name is conventionally its slug; we approximate with
    // the domain's first label (dddperth.com -> dddperth). A more precise
    // setting would be a manifest.brand.githubRepo field if that ever gets
    // out of sync — none of the existing forks do.
    const repoName = domain.split('.')[0]
    const rawContentBase = `https://raw.githubusercontent.com/${githubOrg}/${repoName}/refs/heads/main/conference/content/pages`
    const appConfig: AppConfig = {
        conferenceDate: getConferenceState(context).conference.date ?? null,
        sponsors: getConferenceState(context).conference.sponsors,
        support: `${rawContentBase}/support.mdx`,
        home: {
            after: `${rawContentBase}/post-conference.mdx`,
        },
        v2: {
            support: `https://${domain}/app-content/conference-day`,
            after: `https://${domain}/app-content/post-conference`,
        },
    }

    return new Response(JSON.stringify(appConfig), {
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': CACHE_CONTROL.doc,
            'Access-Control-Allow-Origin': '*',
        },
    })
}
