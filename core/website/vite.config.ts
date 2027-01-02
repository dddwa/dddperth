import type { ConferenceBuildManifest } from '@ddd/conference-config'
import { cloudflare } from '@cloudflare/vite-plugin'
import { reactRouter } from '@react-router/dev/vite'
import path from 'node:path'
import svgr from 'vite-plugin-svgr'
import { defineConfig } from 'vite'
import { optimize } from 'svgo'
import { conferenceBrandPlugin } from './vite-plugins/conference-brand.ts'
import { conferencePublicPlugin } from './vite-plugins/conference-public.ts'
import { mdxBundlesPlugin } from './vite-plugins/mdx-bundles.ts'
import { conferenceDir, workspaceRoot } from './scripts/conference-dir.ts'

// Imported at runtime rather than statically because its location depends on
// the layout, and Vite's config loader doesn't honour the @conference/* alias.
// Vite therefore doesn't watch it: restart the dev server after editing it.
const { conferenceBuildManifest } = (await import(path.join(conferenceDir, 'build-manifest.ts'))) as {
    conferenceBuildManifest: ConferenceBuildManifest
}

/**
 * Blog content for the e2e and visual suites. `e2e/start-dev-server.mjs` sets
 * `E2E_BLOG_FIXTURES` so the suites render a small, frozen set of synthetic
 * posts and authors instead of the conference's real blog. Without it, every
 * new post moved the `blog index` baselines, and the `blog post` baseline was
 * pinned to a real post that an editorial fix would break.
 *
 * Read here in Node rather than as a Worker var because the content is
 * compiled by a Vite plugin, before the Worker exists.
 */
const e2eBlogFixtures = process.env.E2E_BLOG_FIXTURES === 'true'
const e2eBlogFixturesDir = path.resolve(import.meta.dirname, 'e2e', 'fixtures', 'blog')
const blogContent = e2eBlogFixtures
    ? {
          blogDir: path.join(e2eBlogFixturesDir, 'posts'),
          blogAuthorsFile: path.join(e2eBlogFixturesDir, 'authors.yml'),
      }
    : {
          blogDir: conferenceBuildManifest.content.blogDir,
          blogAuthorsFile: conferenceBuildManifest.content.blogAuthorsFile,
      }

export default defineConfig({
    root: import.meta.dirname,

    resolve: {
        tsconfigPaths: true,
        dedupe: ['react', 'react-dom', 'react-router', 'react-router/dom'],
        // remix-auth-github pulls in `debug`, whose entry picks the Node
        // variant in the Workers runtime. The Node variant calls
        // tty.isatty(process.stdout.fd) at log-init time, which throws
        // because `process.stdout` is missing under nodejs_compat.
        // Force the browser variant — it's noop logging either way.
        alias: {
            debug: 'debug/src/browser.js',
        },
    },
    environments: {
        ssr: {
            resolve: {
                dedupe: ['react', 'react-dom', 'react-router', 'react-router/dom'],
            },
            optimizeDeps: {
                // Seed every server-side dep up front so Vite's optimizer runs a
                // single pass. A second optimization pass triggered by on-demand
                // discovery produces a new pre-bundle hash for React; requests
                // already in flight keep the old hash, creating two React copies
                // that don't share ReactSharedInternals and break hooks.
                include: [
                    'react',
                    'react-dom',
                    'react-dom/server',
                    'react/jsx-runtime',
                    'react/jsx-dev-runtime',
                    'react-router',
                    'isbot',
                    'feed',
                ],
            },
            build: {
                rolldownOptions: {
                    // @cloudflare/vite-plugin's output-config asserts an entry
                    // chunk named "index" exists in the SSR bundle. RR7's default
                    // input is a string (`virtual:react-router/server-build`),
                    // which makes rollup name the chunk "server-build". Name it
                    // explicitly here so both plugins agree.
                    input: { index: 'virtual:react-router/server-build' },
                },
            },
        },
    },
    // Same reason as the ssr list above: Vite only finds these once a page asks
    // for them, then reloads whatever is open. In the e2e suites that's mid-test.
    optimizeDeps: {
        include: ['@ark-ui/react/dialog', '@ark-ui/react/factory', '@ark-ui/react/portal', '@ddd/conference-config > temporal-polyfill', 'zod'],
    },
    server: {
        port: 3800,
        hmr: {
            port: 3805,
        },
        // Opt-in extra Host header allow-list, used by the containerised
        // visual regression run (`pnpm vr`), where Playwright runs inside
        // Docker and reaches this server as `host.docker.internal`. Vite
        // answers unknown Host headers with a 403 "Blocked request" page —
        // which a screenshot test will happily capture as if it were the
        // site. Unset in normal dev, so behaviour there is unchanged.
        ...(process.env.VITE_EXTRA_ALLOWED_HOSTS
            ? { allowedHosts: process.env.VITE_EXTRA_ALLOWED_HOSTS.split(',').map((h) => h.trim()) }
            : {}),
        fs: {
            // The conference layer sits outside Vite's root, so without this the
            // dev server refuses to read its content.
            allow: [workspaceRoot],
        },
    },
    plugins: [
        // `WRANGLER_CONFIG` overrides which config in that directory is used.
        // The e2e and visual suites set it to `e2e.jsonc`, which has its own
        // `.dev.vars.e2e` pointing Sessionize at the committed fixtures. That
        // keeps test runs completely off the developer's `local.jsonc` /
        // `.dev.vars` — those files are never read or written by a test run,
        // so an interrupted suite can't leave them broken, and a dev server
        // and a test server can run side by side.
        cloudflare({
            viteEnvironment: { name: 'ssr' },
            configPath: path.join(conferenceDir, 'wrangler', process.env.WRANGLER_CONFIG ?? 'local.jsonc'),
        }),
        reactRouter(),
        mdxBundlesPlugin({
            pagesDir: conferenceBuildManifest.content.pagesDir,
            ...blogContent,
        }),
        ...(e2eBlogFixtures
            ? [
                  {
                      name: 'e2e-blog-fixtures-guard',
                      config(_config: unknown, { command }: { command: string }) {
                          if (command === 'build') {
                              throw new Error('E2E_BLOG_FIXTURES is set: refusing to build the site with fixture blog posts.')
                          }
                      },
                  },
              ]
            : []),
        ...(conferenceBuildManifest.content.publicDir
            ? [conferencePublicPlugin({ publicDir: conferenceBuildManifest.content.publicDir })]
            : []),
        conferenceBrandPlugin(conferenceBuildManifest.brandAssets),
        svgr({
            svgrOptions: {
                // Only prefixIds is wanted (so two inlined copies of a mark don't share
                // gradient ids), so svgo is called directly rather than through
                // @svgr/plugin-svgo, which pins svgo 3 and drags in cosmiconfig.
                plugins: [
                    (code: string, _config: unknown, state: { filePath?: string }) =>
                        optimize(code, {
                            path: state.filePath,
                            plugins: [{ name: 'prefixIds', params: { prefixIds: true } }],
                        }).data,
                    '@svgr/plugin-jsx',
                ],
            },
        }),
    ],
})
