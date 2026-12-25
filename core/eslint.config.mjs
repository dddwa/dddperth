import dateRules from './eslint-rules/date-time.mjs'
import ts from 'typescript-eslint'

// A fork re-exports this file from its own root, so the globs below resolve
// against whichever root ESLint runs from. Keep them valid for both layouts.
export default [
    {
        // Conference configuration uses the same Temporal contract as the application.
        files: ['conference/config/**/*.ts', 'conference-stub/config/**/*.ts'],
        plugins: { dates: dateRules },
        languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
        rules: {
            'dates/use-conference-date-time': ['error', { deferConstruction: true }],
            'dates/use-date-time-provider': 'error',
            'dates/no-native-date-calendar': 'error',
            'dates/no-temporal-coercion': 'error',
        },
    },
    {
        ignores: [
            '**/build',
            '**/.react-router',
            '**/node_modules',
            '**/eslint.config.mjs',
            '**/vite.config.*.timestamp*',
            '**/vitest.config.*.timestamp*',
        ],
    },
    // Register @typescript-eslint/parser for .ts/.tsx files. Without this,
    // packages with no local eslint config (e.g. @ddd/conference-config) fall
    // back to espree and fail to parse type-only syntax. Website's config layers
    // its own typed-rule setup on top of this.
    {
        files: ['**/*.ts', '**/*.tsx'],
        languageOptions: {
            parser: ts.parser,
        },
    },
    {
        files: ['**/*.js', '**/*.jsx'],
        ...ts.configs.disableTypeChecked,
    },
]
