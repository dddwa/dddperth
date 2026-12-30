// Oxlint gives plugins no type information, so ask TypeScript 7's own API for it.
import { createFileSystemLayer } from 'typescript/fs'
import { API, isUnionType } from 'typescript/sync'

let api
let snapshot
let open

/** The TypeScript program for the file being linted, using its text as linted rather than as saved. */
function project(filename, text) {
    if (open?.filename === filename && open.text === text) return open.project
    api ??= new API()
    const params = { openFiles: [filename], fileSystem: createFileSystemLayer([[filename, text]]) }
    const previous = snapshot
    snapshot = previous ? previous.update(params) : api.createSnapshot(params)
    previous?.dispose()
    open = { filename, text, project: snapshot.getDefaultProjectForFile(filename) }
    return open.project
}

function nodeAt(sourceFile, start, end) {
    const visit = (node) => {
        if (node.pos > start || node.end < end) return undefined
        return node.forEachChild(visit) ?? (node.getStart(sourceFile) === start && node.end === end ? node : undefined)
    }
    return visit(sourceFile)
}

/**
 * Every type an expression could be: one entry, or a union's members.
 * Each has its symbol's name and the files that declare it.
 */
export function typesOf(context, node) {
    const { program, checker } = project(context.filename, context.sourceCode.text)
    const sourceFile = program.getSourceFile(context.filename)
    const [start, end] = node.range
    const found = nodeAt(sourceFile, start, end)
    if (!found) return []
    const type = checker.getTypeAtLocation(found)
    return (isUnionType(type) ? type.getTypes() : [type]).flatMap((part) => {
        const symbol = part.getSymbol()
        return symbol ? [{ name: symbol.name, files: symbol.declarations.map((declaration) => declaration.path) }] : []
    })
}
