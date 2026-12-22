/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import path                   from "node:path"
import os                     from "node:os"
import fs                     from "node:fs"
import { AsyncLocalStorage }  from "node:async_hooks"

import { execaSync }          from "execa"
import { LRUCache }           from "lru-cache"

/*  single scope term  */
export type ScopeTerm =
    | { kind: "default"             }
    | { kind: "user"                }
    | { kind: "project"             }
    | { kind: "task",    id: string }
    | { kind: "override"            }
    | { kind: "session", id: string }

/*  a scope chain (one or more terms, canonical order default<user<project<task<override<session)  */
export type Scope = ScopeTerm[]

/*  canonical ordering rank of a scope kind  */
const scopeRank = (kind: ScopeTerm["kind"]): number =>
    ({ default: -1, user: 0, project: 1, task: 2, override: 2.5, session: 3 })[kind]

/*  parse a single scope term  */
const parseScopeTerm = (value: string): ScopeTerm => {
    if (value === "user")
        return { kind: "user" }
    else if (value === "project")
        return { kind: "project" }
    const m = /^(session|task):([A-Za-z0-9._-]+)$/.exec(value)
    if (m !== null) {
        if (m[2] === "." || m[2] === "..")
            throw new Error(`invalid --scope term "${value}": id must not be "." or ".."`)
        return { kind: m[1] as "session" | "task", id: m[2] }
    }
    throw new Error(`invalid --scope term "${value}" ` +
        "(expected: \"user\", \"project\", \"task:<id>\", or \"session:<id>\")")
}

/*  if <top> is a temporary ASE worktree "<host>/.ase/worktree/.temp/<id>"
    belonging to the same Git repository as <host>, return <host> (resolved
    again, as it can be a temporary worktree itself), so neither configuration
    nor the task store ever targets a throw-away directory  */
const tempWorktreeHost = (top: string, common: string, cwd: string): string | null => {
    const p1 = path.dirname(top)
    const p2 = path.dirname(p1)
    const p3 = path.dirname(p2)
    const p4 = path.dirname(p3)
    if (path.basename(p1) !== ".temp"
        || path.basename(p2) !== "worktree"
        || path.basename(p3) !== ".ase"
        || p4 === p3)
        return null
    const commonDir = path.resolve(cwd, common)
    if (path.basename(commonDir) === ".git" && path.dirname(commonDir) === path.resolve(p4))
        return p4
    try {
        const out = execaSync("git", [ "rev-parse", "--git-common-dir" ],
            { cwd: p4, stderr: "ignore" }).stdout.trim()
        if (out !== "") {
            const hostCommon = path.resolve(p4, out)
            if (hostCommon === commonDir
                || fs.realpathSync(hostCommon) === fs.realpathSync(commonDir))
                return tempWorktreeHost(p4, commonDir, cwd) ?? p4
        }
    }
    catch {
        /*  host directory is not a Git working tree (or realpath failed)  */
    }
    return null
}

/*  determine both the actual Git top-level directory and the owning project
    root (resolving a temporary ASE worktree "<host>/.ase/worktree/.temp/<id>"
    to "<host>"), cached per working directory (false ≡ not inside a Git working
    tree), as each determination spawns a Git subprocess and the Git context
    can change over the lifetime of the long-running ASE service  */
type GitDirs = { top: string, root: string }
const gitDirsCache = new LRUCache<string, GitDirs | false>({ max: 4, ttl: 2 * 1000 })
const gitDirs = (cwd = process.cwd()): GitDirs | null => {
    const cached = gitDirsCache.get(cwd)
    if (cached !== undefined)
        return cached === false ? null : cached
    let entry: GitDirs | false = false
    try {
        const [ top = "", common = "" ] = execaSync("git",
            [ "rev-parse", "--show-toplevel", "--git-common-dir" ],
            { cwd, stderr: "ignore" }).stdout.trim().split(/\r?\n/)
        if (top !== "")
            entry = {
                top,
                root: (common !== "" ? tempWorktreeHost(top, common, cwd) : null) ?? top
            }
    }
    catch {
        /*  not inside a Git working tree  */
    }
    gitDirsCache.set(cwd, entry)
    return entry === false ? null : entry
}

/*  the directory of the caller on whose behalf the ASE service currently processes an
    MCP request, if it differs from the one of the service (see "ase mcp")  */
export const callerDir = new AsyncLocalStorage<string | undefined>()

/*  determine the actual Git top-level directory of "cwd" (unredirected, for file
    operations inside a temporary worktree)  */
export const gitToplevel = (cwd = process.cwd()): string | null =>
    gitDirs(cwd)?.top ?? null

/*  determine the working-tree root of the caller (unlike "projectRoot" unredirected,
    so file operations such as "ase artifact" and "ase spec" inside a temporary worktree
    inspect that worktree's files, where the ASE service honors the directory of the
    caller of the current MCP request)  */
export const worktreeRoot = (): string => {
    const cwd = callerDir.getStore() ?? process.cwd()
    return gitToplevel(cwd) ?? cwd
}

/*  determine the Git project root directory of "cwd" (resolving temporary ASE
    worktrees to their owning working copy, for configuration and task store)  */
export const gitProjectRoot = (cwd = process.cwd()): string | null =>
    gitDirs(cwd)?.root ?? null

/*  resolve a directory override of an environment variable (or null if unset or empty)  */
const envDir = (name: string): string | null => {
    const value = process.env[name]
    return value !== undefined && value !== "" ? path.resolve(value) : null
}

/*  resolve the per-OS user-scope configuration directory
    (overridable via $ASE_CONFIG_DIR)  */
export const userConfigDir = (): string => {
    const dir = envDir("ASE_CONFIG_DIR")
    if (dir !== null)
        return dir
    else if (process.platform === "darwin")
        /*  macOS  */
        return path.join(os.homedir(), "Library", "Application Support", "ase")
    else if (process.platform === "win32")
        /*  Windows (roaming)  */
        return path.join(process.env.APPDATA ?? os.homedir(), "ase")
    else {
        /*  Linux  */
        const xdg  = process.env.XDG_CONFIG_HOME
        const base = xdg !== undefined && xdg !== "" ? xdg : path.join(os.homedir(), ".config")
        return path.join(base, "ase")
    }
}

/*  resolve the file of the read-only "override" scope, which exists only
    for an explicitly set $ASE_CONFIG_DIR (or null otherwise)  */
export const userOverrideFile = (): string | null => {
    const dir = envDir("ASE_CONFIG_DIR")
    return dir !== null ? path.join(dir, "override.yaml") : null
}

/*  insert the implicit "override" term into a scope chain, directly below a
    "session" term (else at its top), if its file exists (or regardless of
    this if requested) and it is not yet part of the chain; the terms of the
    chain keep their identity  */
export const withOverride = (scope: Scope, always = false): Scope => {
    const file = userOverrideFile()
    if (file === null || (!always && !fs.existsSync(file)) || scope.some((t) => t.kind === "override"))
        return scope
    const i = scope.findIndex((t) => t.kind === "session")
    return i < 0 ? [ ...scope, { kind: "override" } ] :
        [ ...scope.slice(0, i), { kind: "override" }, ...scope.slice(i) ]
}

/*  resolve the per-OS user-scope state directory (per-session state and
    other machine-local runtime information, never roamed or versioned;
    overridable via $ASE_STATE_DIR, falling back to $ASE_CONFIG_DIR)  */
export const userStateDir = (): string => {
    const dir = envDir("ASE_STATE_DIR") ?? envDir("ASE_CONFIG_DIR")
    if (dir !== null)
        return dir
    else if (process.platform === "darwin")
        /*  macOS  */
        return path.join(os.homedir(), "Library", "Application Support", "ase")
    else if (process.platform === "win32")
        /*  Windows (local)  */
        return path.join(process.env.LOCALAPPDATA ?? process.env.APPDATA ?? os.homedir(), "ase")
    else {
        /*  Linux  */
        const xdg  = process.env.XDG_STATE_HOME
        const base = xdg !== undefined && xdg !== "" ? xdg : path.join(os.homedir(), ".local", "state")
        return path.join(base, "ase")
    }
}

/*  ensure a self-ignoring ".ase/.gitignore" covering the machine-local runtime
    files, so they never show up as untracked files in any project; an existing
    file is left untouched, as the project may maintain its own rules  */
export const ensureAseGitignore = (aseDir: string): void => {
    const file = path.join(aseDir, ".gitignore")
    if (fs.existsSync(file))
        return
    const rules = [ ".gitignore", "*.lock", "agent/", "service.log", "service.yaml", "otel-capture/", "worktree/" ]
    try {
        fs.mkdirSync(aseDir, { recursive: true })
        fs.writeFileSync(file, `#   ASE machine-local runtime files (generated)\n${rules.join("\n")}\n`,
            { encoding: "utf8", flag: "wx" })
    }
    catch {
        /*  intentionally ignore errors (e.g. concurrent creation or read-only
            project), as a missing ignore file must never block the operation  */
    }
}

/*  determine the project root directory, i.e. either the top-level
    directory of the Git working tree or the nearest directory at or
    above cwd which carries a ".ase" directory (excluding the home
    directory, where a stale "~/.ase" of older ASE versions may exist)  */
export const projectRoot = (): string | null => {
    const top = gitProjectRoot()
    if (top !== null)
        return top
    let dir = fs.realpathSync(process.cwd())
    const home = fs.realpathSync(os.homedir())
    for (;;) {
        if (dir !== home && fs.existsSync(path.join(dir, ".ase")))
            return dir
        const parent = path.dirname(dir)
        if (parent === dir)
            return null
        dir = parent
    }
}

/*  derive the fallback project id from the sanitized basename of a
    project root (shared by task store, hook, service, and statusline);
    for a multi-worktree setup "<basedir>/<branch>/" with an "active" symlink
    in "<basedir>/" (pointing to one of the worktrees) the id is
    "<basedir>-<branch>", as the bare branch name (e.g. "master") is not unique  */
export const projectIdOf = (root: string): string => {
    let name = path.basename(root)
    const parent = path.dirname(root)
    if (name !== "" && parent !== root) {
        try {
            if (fs.lstatSync(path.join(parent, "active")).isSymbolicLink())
                name = `${path.basename(parent)}-${name}`
        }
        catch {
            /*  no "active" symlink, so no multi-worktree setup  */
        }
    }
    return name.replace(/[^A-Za-z0-9_-]/g, "_") || "project"
}

/*  detect whether a project context exists, i.e. either we are inside
    a Git working tree or a ".ase" directory is present at or above cwd  */
const hasProjectContext = (): boolean =>
    projectRoot() !== null

/*  parse a raw "--scope" option value into a canonical Scope chain;
    accepts a comma-separated list of terms in any order. The "user"
    term is always implicitly added at the bottom of the chain; the
    "project" term is implicitly added only when a project context
    exists (Git repository or ".ase" directory at or above cwd) and it
    stays weaker than the strongest explicitly requested term, and an
    explicit "project" term requires that same context  */
export const parseScope = (value: string | undefined): Scope => {
    const projectActive = hasProjectContext()
    const input         = (value === undefined || value === "") ?
        (projectActive ? "project" : "user") :
        value.trim()
    if (input === "")
        throw new Error("invalid --scope: value must not be empty")
    const terms: ScopeTerm[] = input.split(",").map((s) => parseScopeTerm(s.trim()))
    const seen = new Set<string>()
    for (const t of terms) {
        if (seen.has(t.kind))
            throw new Error(`invalid --scope: duplicate term of kind "${t.kind}"`)
        seen.add(t.kind)
    }
    if (seen.has("project") && !projectActive)
        throw new Error("invalid --scope: \"project\" requires a project context " +
            "(a Git repository or a \".ase\" directory at or above the current directory)")

    /*  the strongest term of the chain is the write target, so an implicitly
        added "project" term must never outrank the strongest explicitly
        requested term, as this would silently retarget the caller's request  */
    const rankMax = Math.max(...terms.map((t) => scopeRank(t.kind)))
    if (!seen.has("project") && projectActive && rankMax > scopeRank("project"))
        terms.unshift({ kind: "project" })
    if (!seen.has("user"))
        terms.unshift({ kind: "user" })
    terms.sort((a, b) => scopeRank(a.kind) - scopeRank(b.kind))
    terms.unshift({ kind: "default" })
    return terms
}

