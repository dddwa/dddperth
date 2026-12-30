// Page content for the installed mobile app, which calls
// `new Function('React', 'ReactDOM', '_jsx_runtime', post)` and renders the
// `default` it returns. Those copies can't be updated, so that contract is
// fixed.
//
// The app is retired and reads two short pages, so this doesn't compile MDX.
// It reads the page source and turns each line into a block: `#` lines into
// headings, everything else into a paragraph, with links and bold kept. Lines
// of JSX or MDX expressions are dropped, since the app couldn't run them. The
// blocks go out as JSON with a small fixed function that rebuilds them, and
// that looks each tag up in the app's `components`, as MDX's output did.
import { CACHE_CONTROL } from '../../core/website/app/lib/http.server'
import { getConferenceState, getServices, type ContextReader } from '../../core/website/app/remix-app-load-context'

export type AppNode = string | { t: string; p: Record<string, unknown>; c: AppNode[] }

const sources = import.meta.glob<string>('../content/pages/*.mdx', { query: '?raw', import: 'default' })

const inline = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*/g

function toInline(text: string): AppNode[] {
    const nodes: AppNode[] = []
    let last = 0
    for (const match of text.matchAll(inline)) {
        if (match.index > last) nodes.push(text.slice(last, match.index))
        const [, label, href, bold] = match
        nodes.push(bold !== undefined ? { t: 'strong', p: {}, c: [bold] } : { t: 'a', p: { href }, c: [label] })
        last = match.index + match[0].length
    }
    if (last < text.length) nodes.push(text.slice(last))
    return nodes
}

/** One block per line of the page body; the frontmatter is sent separately. */
export function toAppNodes(source: string): AppNode[] {
    const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
    return body.split(/\r?\n/).flatMap((raw): AppNode[] => {
        const line = raw.trim()
        if (!line || /^(<|\{|import |export )/.test(line)) return []
        const heading = /^(#{1,6})\s+(.*)$/.exec(line)
        if (heading) return [{ t: `h${heading[1].length}`, p: {}, c: toInline(heading[2]) }]
        const item = /^[-*]\s+(.*)$/.exec(line)
        return [{ t: 'p', p: {}, c: item ? ['• ', ...toInline(item[1])] : toInline(line) }]
    })
}

export function toAppCode(nodes: AppNode[], frontmatter: object): string {
    return `var nodes = ${JSON.stringify(nodes)};
function MDXContent(props) {
    var components = (props && props.components) || {};
    function build(node, key) {
        if (typeof node === 'string') return node;
        var children = node.c.map(build);
        var p = Object.assign({}, node.p);
        if (children.length === 1) p.children = children[0];
        if (children.length > 1) p.children = children;
        return (children.length > 1 ? _jsx_runtime.jsxs : _jsx_runtime.jsx)(components[node.t] || node.t, p, key);
    }
    var content = nodes.map(build);
    return components.wrapper
        ? _jsx_runtime.jsx(components.wrapper, Object.assign({}, props, { children: content }))
        : _jsx_runtime.jsxs(_jsx_runtime.Fragment, { children: content });
}
return { default: MDXContent, frontmatter: ${JSON.stringify(frontmatter)} };`
}

export async function loader({ params, request, context }: { params: { '*'?: string }; request: Request; context: ContextReader }) {
    const contentSlug = params['*']
    if (!contentSlug) {
        throw new Error('Expected contentSlug param')
    }

    const requestUrl = new URL(request.url)
    if (requestUrl.pathname.startsWith('/static')) {
        throw new Response('Not Found', { status: 404, statusText: 'Not Found' })
    }

    const post = await getServices(context).content.getPage(contentSlug, 'page')
    const loadSource = sources[`../content/pages/${contentSlug}.mdx`]
    if (!post || !loadSource) {
        throw new Response('Not Found', { status: 404, statusText: 'Not Found' })
    }
    if (post.frontmatter.draft) {
        throw new Response('Not Found', { status: 404, statusText: 'Not Found' })
    }
    if (!post.frontmatter.title) {
        console.error(`Missing title in frontmatter for ${contentSlug}`)
        throw new Response('Not Found', { status: 404, statusText: 'Not Found' })
    }

    return new Response(
        JSON.stringify({
            frontmatter: post.frontmatter,
            post: toAppCode(toAppNodes(await loadSource()), post.frontmatter),
            conferenceState: getConferenceState(context),
        }),
        {
            headers: {
                'Cache-Control': CACHE_CONTROL.doc,
                'Access-Control-Allow-Origin': '*',
            },
        },
    )
}

export function headers({ loaderHeaders }: { loaderHeaders: Headers }) {
    // Inherit the caching headers from the loader so we don't cache 404s
    return loaderHeaders
}
