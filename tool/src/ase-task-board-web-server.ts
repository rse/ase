/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import path                      from "node:path"
import fs                        from "node:fs"
import os                        from "node:os"
import crypto                    from "node:crypto"
import { PassThrough }           from "node:stream"
import { fileURLToPath }         from "node:url"
import { stripVTControlCharacters } from "node:util"
import { spawn }                 from "node:child_process"

import { execa }                 from "execa"
import type Hapi                 from "@hapi/hapi"
import type { Marked }           from "marked"

import type Log                  from "./ase-lib-log.js"
import { Task }                  from "./ase-task.js"
import { TaskStoreConnect }      from "./ase-task-store-connect.js"
import { userId }                from "./ase-service-otel-common.js"
import { Config }                from "./ase-config-core.js"
import { configSchema, webColorDefaults, webColorNames } from "./ase-config-schema.js"
import { paletteColors }         from "./ase-task-board-tui-style.js"
import { buildBoard, boardToWire, watchTasks, toneOf, laneMoves, cardMoves, attachmentTabs, attachmentGroups, sketchTab, filesTab, isDiff, diffTones, dataLang, dataLoad, dataSpans, newTaskText, createTask, saveTask, TaskConflict, watchAgents, watchFleet } from "./ase-task-board-core.js"
import { diffHunks, diffMarkdown, diffMarksToHTML } from "./ase-task-board-diff.js"
import { layoutGraph, drawGraphSVG } from "./ase-task-board-graph.js"
import { flowOf, layoutFlow, drawFlowSVG } from "./ase-task-board-flow.js"
import { filterBoard, dropStandalone } from "./ase-task-board-filter.js"
import { statsOf, statsRanges, effortScale } from "./ase-task-board-stats.js"
import type { StatsRange }       from "./ase-task-board-stats.js"
import type { Board, StoreState, AgentsState } from "./ase-task-board-core.js"
import type { AgentPresence, AgentLine } from "./ase-agent-relay-core.js"
import * as TaskFormat           from "./ase-task-format.js"
import { parseTool }             from "./ase-setup-common.js"
import type { Tool }             from "./ase-setup-common.js"
import { SIZE_MAX }              from "./ase-pty-process.js"
import type { PtySpec }          from "./ase-pty-process.js"
import { PTY_KEY_RE }            from "./ase-pty-server.js"
import type { PtyBinding }       from "./ase-pty-server.js"
import { chatKey, chatVoices, chatVoiceKey, chatTaskStart, chatBoardChatStart, validateSessionName, sessionEnv } from "./ase-chat-core.js"
import { sketchOpen, sketchAttach, sketchCreate, sketchPageOf, sketchEditable } from "./ase-task-sketch.js"
import { sketchFrame, sketchRequest, SKETCH_PREFIX } from "./ase-task-sketch-proxy.js"
import { editProbe, editRefused, requestsOf, RequestError } from "./ase-task-request.js"
import { filesOf, fileNameOf, fileRead, fileWrite, fileDelete, FileError, FILE_MAX, FILE_NAME_RE } from "./ase-task-file.js"
import pkg                       from "../package.json" with { type: "json" }

/*  the build stamp of the loaded code (version and content hash of the board modules
    and page assets), reported by the ping route to let the CLI detect a stale running service
    (content, not mtime, as rebuilds rewrite unchanged modules, e.g. under "build-watch")  */
export const BOARD_BUILD = (() => {
    const dir  = path.dirname(fileURLToPath(import.meta.url))
    const hash = crypto.createHash("sha1")
    for (const f of [ "core.js", "diff.js", "filter.js", "flow.js", "graph.js", "stats.js", "web-server.js", "web-client.html", "web-client.css", "web-client.js", "web-client-restty.js" ])
        hash.update(fs.readFileSync(path.join(dir, `ase-task-board-${f}`)))
    return `${pkg.version}:${hash.digest("hex")}`
})()

/*  the static assets of the browser client of the web board: its HTML page,
    its stylesheet, and its code (all built by Vite out of the Vue client), plus
    the lazily loaded chunk of the terminal emulator of the task chat,
    installed next to this module and loaded once on first use  */
const clientAssets = new Map<string, string>()
const clientAsset = (suffix: ".html" | ".css" | ".js" | "-restty.js"): string => {
    let asset = clientAssets.get(suffix)
    if (asset === undefined) {
        const dir = path.dirname(fileURLToPath(import.meta.url))
        asset = fs.readFileSync(path.join(dir, `ase-task-board-web-client${suffix}`), "utf8")
        clientAssets.set(suffix, asset)
    }
    return asset
}

/*  the authentication of the web board by the service: its bearer token, whether the browser
    may keep it permanently (only for a persisted token on a fixed port, as the storage of the
    browser is bound to the port), and the capability (the token-derived signature) of a path,
    which authenticates the GET requests the browser sends without headers (the event stream
    and the attachments embedded into documents), and whether the service authenticates at all  */
export interface BoardAuth {
    token:         string
    persist:       boolean
    authenticated: boolean
    capability:    (path: string) => string
}

/*  the one-time nonces of the web board logins, with their expiry times: "ase task board
    --web" (resp. a logged-in web board, for another browser) issues login URLs with a fresh
    nonce, which the page exchanges for the token (as a URL of the token itself would expose
    it to all local users through the process list of the browser opener, where its nonce
    lives shortly only)  */
const NONCE_MS = 10 * 60 * 1000
export const NONCE_OPEN_MS = 60 * 1000
const nonces   = new Map<string, number>()

/*  escape a text for embedding into HTML  */
const escapeHTML = (s: string): string =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

/*  the pattern of the image sources: always local ones, and with remote images also HTTPS ones  */
const imageSource = (remote: boolean): RegExp =>
    remote ? /^(https:|data:image\/|\.{1,2}\/|\/(?![/\\]))/ : /^(data:image\/|\.{1,2}\/|\/(?![/\\]))/

/*  escape raw HTML, except (with remote images) its "<img>" tags, which are
    re-assembled out of their harmless attributes only (as e.g. used by GitHub
    for the images of issue comments)  */
const rawHTML = (text: string, remote: boolean): string => {
    if (!remote)
        return escapeHTML(text)
    return text.split(/(<img\b[^>]*>)/i).map((part, i) => {
        if (i % 2 === 0)
            return escapeHTML(part)
        const attrs = new Map<string, string>()
        for (const m of part.matchAll(/([a-z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi))
            attrs.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4])
        const src = attrs.get("src") ?? ""
        if (!imageSource(remote).test(src))
            return escapeHTML(attrs.get("alt") ?? "")
        return `<img src="${escapeHTML(src)}"` + [ "alt", "title", "width", "height" ]
            .filter((key) => attrs.has(key) && (!/^(width|height)$/.test(key) || /^\d+%?$/.test(attrs.get(key)!)))
            .map((key) => ` ${key}="${escapeHTML(attrs.get(key)!)}"`).join("") + ">"
    }).join("")
}

/*  the Markdown renderers for task plans: raw HTML is escaped instead of
    passed through, links are restricted to harmless schemes, images to
    local sources (with remote images also to HTTPS sources, including raw
    "<img>" tags), and Mermaid code blocks are rendered as diagrams
    ("marked" and "beautiful-mermaid" are loaded on first use only)  */
const marked = new Map<boolean, Promise<Marked>>()
const markedLoad = async (remote: boolean): Promise<Marked> => {
    const [ { Marked }, { renderMermaidSVG } ] = await Promise.all([
        import("marked"), import("beautiful-mermaid")
    ])
    return new Marked({
        gfm: true,
        renderer: {
            html ({ text }) {
                return rawHTML(text, remote)
            },
            link ({ href, tokens }) {
                const label = this.parser.parseInline(tokens)
                return /^(https?:|mailto:|#|\.{1,2}\/|\/(?![/\\]))/.test(href) ?
                    `<a href="${escapeHTML(href)}" target="_blank" rel="noopener">${label}</a>` : label
            },
            image ({ href, title, text }) {
                return imageSource(remote).test(href) ?
                    `<img src="${escapeHTML(href)}" alt="${escapeHTML(text)}"` +
                    (title ? ` title="${escapeHTML(title)}"` : "") + ">" : escapeHTML(text)
            },
            code ({ text, lang }) {
                if (lang === "mermaid" && !text.includes("⟦chg:")) {
                    try {
                        return `<div class="diagram">${renderMermaidSVG(text, { bg: "var(--c-paper)", fg: "var(--c-text)" })}</div>`
                    }
                    catch {
                        /*  fall through to the plain rendering of the source  */
                    }
                }
                return `<pre class="textart"><code>${escapeHTML(text)}</code></pre>`
            }
        }
    })
}

/*  render the Markdown body of a task plan (optionally with remote images), including its title,
    and render its checkboxes (all line rewrites skip the content of fenced code blocks), where the
    checkbox placeholders carry the box state name instead of the box character, as Markdown
    rendering would escape e.g. ">"  */
const boxes: Record<string, string> = { "x": "done", "/": "part", "?": "open", "-": "cancel", ">": "defer", " ": "todo" }
const boxChars = Object.fromEntries(Object.entries(boxes).map(([ char, state ]) => [ state, char ]))
const renderPlan = async (body: string, remote = false): Promise<string> => {
    let fence = ""
    const prepared = body.split(/\r?\n/).map((line) => {
        const outside = fence === ""
        fence = TaskFormat.fenceTrack(fence, line)
        return !outside || fence !== "" ? line : line
            .replace(/^(\s*(?:[-*]|\d+[.)])\s+(?:⟦chg:[a-z-]+⟧)?)\[([ x/?\->])\]/, (_m, lead: string, box: string) => `${lead}⟦box:${boxes[box]}⟧`)
    }).join("\n")
    if (!marked.has(remote))
        marked.set(remote, markedLoad(remote))
    const html = (await marked.get(remote)!).parse(prepared, { async: false })
    return diffMarksToHTML(html.replace(/⟦box:([a-z]+)⟧/g, (_m, state: string) =>
        `<span class="box ${state}" title="[${escapeHTML(boxChars[state] ?? " ")}]"></span>`))
}

/*  the color roles of the web board, with their base colors resolved from the
    "board.web.color.<role>" configuration (on each page load): "default" is the
    default base color of the role, a color name maps onto its base color  */
type ColorRole  = Extract<keyof typeof webColorDefaults, string>
type ColorBases = Record<ColorRole, string>
const colorRoles = Object.keys(webColorDefaults) as ColorRole[]
const colorBases = (log: Log): ColorBases => {
    const cfg = new Config("config", configSchema, log)
    cfg.read()
    const bases = {} as ColorBases
    for (const role of colorRoles) {
        const value = cfg.get(`board.web.color.${role}`)
        const color = typeof value !== "string" || value === "default" ?
            webColorDefaults[role] : (webColorNames[value] ?? value)
        bases[role] = color.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3").toLowerCase()
    }
    return bases
}

/*  expand each base color (via MRCS) into a spread of 64 colors over the entire
    lightness range (1: black, 64: white), rendered into the ":root" CSS variables
    "--color-<role>-{1..64}", onto which the page stylesheet maps its semantic colors  */
const colorSheet = async (bases: ColorBases): Promise<string> => {
    const { parse, generate } = await import("@rse/mrcs")
    return ":root {\n" + colorRoles.map((role) =>
        generate(parse(`${bases[role]}+0-0/64`)).map((color, i) =>
            `    --color-${role}-${i + 1}: ${color};\n`).join("")).join("") + "}\n"
}

/*  the key bindings of the task plan editor of the web resp. terminal board, resolved from the
    "board.{web,tui}.editor.keymap" configuration (on each start of editing)  */
const editorKeymap = (log: Log, board: "web" | "tui" = "web"): "default" | "vim" | "emacs" => {
    const cfg = new Config("config", configSchema, log)
    cfg.read()
    const value = cfg.get(`board.${board}.editor.keymap`)
    return value === "vim" || value === "emacs" ? value : "default"
}

/*  the color theme of the web board, resolved from the
    "board.web.theme" configuration (on each page load)  */
const boardTheme = (log: Log): "auto" | "light" | "dark" => {
    const cfg = new Config("config", configSchema, log)
    cfg.read()
    const value = cfg.get("board.web.theme")
    return value === "light" || value === "dark" ? value : "auto"
}

/*  the background of the chat terminal of the web board, resolved from the
    "board.web.chat.ground" configuration (on each page load)  */
const chatGround = (log: Log): "tinted" | "neutral" => {
    const cfg = new Config("config", configSchema, log)
    cfg.read()
    return cfg.get("board.web.chat.ground") === "neutral" ? "neutral" : "tinted"
}

/*  a part of a document: key/value fields (optionally marked as added or removed) and a content  */
type Part = { fields: [ string, string, string? ][], content: string }
const part = (fields: [ string, string, string? ][], content: string): Part => ({ fields, content })

/*  render a standalone document (styled by the client stylesheet) out of parts, each with its
    fields separated by a line from its content  */
const partsDocument = (parts: Part[]): string =>
    "<!DOCTYPE html><html><head><meta charset=\"utf-8\">" +
    "<link rel=\"stylesheet\" href=\"/task-board/colors.css\">" +
    "<link rel=\"stylesheet\" href=\"/task-board/ase-task-board-web-client.css\"></head><body class=\"plan\"><article>" +
    parts.map(({ fields, content }) => {
        const rows = fields.map(([ k, v, mark ]) =>
            `<tr${mark !== undefined ? ` class="${mark}"` : ""}><td class="k">${escapeHTML(k)}</td><td>${escapeHTML(v)}</td></tr>`).join("")
        return (rows !== "" ? `<table class="fields">${rows}</table><hr class="fields">` : "") + content
    }).join("") +
    "</article></body></html>"
const fieldsDocument = (fields: [ string, string, string? ][], content: string): string =>
    partsDocument([ part(fields, content) ])

/*  render a task plan as a standalone document: frontmatter fields and the numbered plan sections  */
const taskDocument = async (keys: Map<string, string>, body: string): Promise<string> =>
    fieldsDocument([ ...keys ].filter(([ k ]) => k !== "Type"), await renderPlan(body))

/*  the shown content of a task plan, kept by the client for requesting a diff  */
type PlanText = { keys: [ string, string ][], body: string }
const isPlanText = (value: unknown): value is PlanText => {
    const plan = value as Partial<PlanText> | null | undefined
    return typeof plan?.body === "string" && Array.isArray(plan.keys) && plan.keys.every((field) =>
        Array.isArray(field) && field.length === 2 && field.every((text) => typeof text === "string"))
}

/*  render the diff of two task plans as a standalone document, in the look of a task plan  */
const diffDocument = async (before: PlanText, after: PlanText): Promise<string> =>
    fieldsDocument(diffHunks(before.keys, after.keys, (field) => JSON.stringify(field)).flatMap(({ kept, removed, added }) => [
        ...kept,
        ...removed.map(([ k, v ]): [ string, string, string ] => [ k, v, "del" ]),
        ...added.map(([ k, v ]): [ string, string, string ] => [ k, v, "add" ])
    ]), await renderPlan(diffMarkdown(before.body, after.body)))

/*  render the attachments of an attachment tab of a task plan (see "attachmentGroups", e.g. all the
    pages of a sketch) as a standalone document, one after another, where the files are listed
    (with their name, size, MIME type, modification time, and description) instead  */
const attachmentDocument = async (log: Log, auth: BoardAuth, id: string, tab: number): Promise<string | null> => {
    const atts  = await Task.attachments(log, id)
    const group = attachmentGroups(atts)[tab]
    if (group === undefined)
        return null
    if (fileNameOf(atts[group[0]].type) !== null)
        return fieldsDocument(filesOf(group.map((n) => atts[n])).map((f): [ string, string ] =>
            [ f.name, `${f.size} bytes · ${f.type} · ${f.modified}` + (f.desc !== "" ? ` · ${f.desc}` : "") ]), "")
    return partsDocument(await Promise.all(group.map((n) => attachmentPart(log, auth, id, n, atts[n]))))
}

/*  render a task plan attachment as a part of a document: its fields and its content, with
    images embedded, Markdown rendered, YAML or JSON data syntax-highlighted, a diff colored per
    line, binary content as a placeholder, and else verbatim text  */
const attachmentPart = async (log: Log, auth: BoardAuth, id: string, n: number,
    att: { type: string, desc: string, created?: string, modified?: string, data?: string }): Promise<Part> => {
    const fields = ([
        [ "Type", att.type ], [ "Desc", att.desc ], [ "Created", att.created ?? "" ], [ "Modified", att.modified ?? "" ]
    ] as [ string, string ][]).filter(([ , v ]) => v !== "")
    const route = `/task-board/api/task/${encodeURIComponent(id)}/attachment/${n}`
    const url   = `${route}?cap=${auth.capability(route)}`
    const type  = att.type.split(";")[0].trim().toLowerCase()

    /*  embed images (including SVG, as an image context never runs
        its scripts and never loads its external resources, marked
        to fit the tab width, as it may lack an intrinsic size), with
        a digest of their content in the URL, as the browser otherwise
        keeps showing a changed image (like a sketch page) from its cache  */
    if (type.startsWith("image/")) {
        const content = att.data ?? (await Task.attachmentContent(log, id, n))?.content ?? ""
        const version = crypto.createHash("sha256").update(content).digest("hex").slice(0, 16)
        const classes = [ ...(type === "image/svg+xml" ? [ "svg" ] : []), ...(sketchPageOf(att.type) !== null ? [ "sketch" ] : []) ]
        return part(fields, `<div class="embedding"><img${classes.length > 0 ? ` class="${classes.join(" ")}"` : ""} ` +
            `src="${url}&amp;v=${version}" alt="${escapeHTML(att.desc || att.type)}"></div>`)
    }
    let text = att.data
    if (text === undefined) {
        const a = await Task.attachmentContent(log, id, n)
        if (a === null)
            return part(fields, "<p class=\"warn\">no such attachment content</p>")
        try {
            text = new TextDecoder("utf-8", { fatal: true }).decode(a.content)
        }
        catch {
            text = "\0"
        }
        if (text.includes("\0"))
            return part(fields, `<p class="mute">(binary content: ${escapeHTML(att.type)}, ${a.content.length} bytes, ` +
                `<a href="${url}" target="_blank" rel="noopener">download</a>)</p>`)
    }
    if (type === "text/markdown")
        return part(fields, await renderPlan(text, true))
    if (isDiff(att.type)) {
        const lines = text.split(/\r?\n/)
        const tones = diffTones(lines)
        return part(fields, "<pre class=\"textart diff\"><code>" +
            lines.map((line, i) => `<span class="${tones[i]}">${escapeHTML(line)}</span>`).join("\n") + "</code></pre>")
    }
    const lang = dataLang(att.type)
    if (lang !== null) {
        await dataLoad()
        return part(fields, "<pre class=\"textart data\"><code>" +
            dataSpans(text, lang).map((spans) => spans.map((span) =>
                span.tone === "str" || span.tone === "text" ? escapeHTML(span.text) :
                    `<span class="${span.tone}">${escapeHTML(span.text)}</span>`).join("")).join("\n") + "</code></pre>")
    }
    return part(fields, `<pre class="textart"><code>${escapeHTML(text)}</code></pre>`)
}

/*  serialize the board for the browser  */
const boardJSON = (board: Board, lifecycle: TaskFormat.TaskLifecycle, users: string[], project: string) => ({
    mode:     board.mode,
    project,
    version:  pkg.version,
    warnings: board.warnings,
    users,
    self:     userId(),
    moves:    laneMoves(board, lifecycle),
    groups:   board.groups.map((g) => ({
        title: g.title,
        lanes: g.lanes.map((l) => ({
            status: l.status, active: l.active, weight: l.weight, dashed: l.dashed, kind: l.kind,
            cards:  (board.lanes.get(l.status) ?? []).map((c) => ({
                id: c.id, title: c.title, group: c.group, tone: toneOf(board, c), moves: cardMoves(board, lifecycle, c),
                edit: c.edit, finished: editRefused(lifecycle, c.actual), assignee: c.assignee, effort: c.effort
            }))
        }))
    }))
})

/*  the connected event stream clients (with the optional response compressor
    of hapi, which has to be flushed after each event) and the shared change watcher  */
type Client = { stream: PassThrough, compressor: { flush: () => void } | null }
const clients = new Set<Client>()
let stopWatch: (() => Promise<void>) | null = null

/*  the agents passed by the agent relay (null without an agent relay), and its watcher,
    running alongside the change watcher  */
let agentsState: AgentsState | null = null
let stopAgents: (() => void) | null = null

/*  the agents as pushed to the web boards: as every announcement of every agent (incl. its
    heartbeats) changes them, they are pushed coalesced (at most every AGENTS_PUSH_MS), split into
    their presence without the recent processing log lines (pushed only if changed) and the processing
    log lines added per agent since the previous push (a delta, which the web boards append to the
    lines they know, keeping the most recent ones only, or a reset with all lines of an agent),
    where a newly connected web board gets the pushed presence and all pushed lines as a reset  */
type AgentsPresence = { connected: boolean, agents: Omit<AgentPresence, "recent">[] } | null
type AgentsLogs     = Record<string, { reset: boolean, lines: AgentLine[] }>
const AGENTS_PUSH_MS = 300
let agentsTimer: ReturnType<typeof setTimeout> | null = null
let agentsPushed     = 0
let pushedPresence   = ""
let pushedLogs       = new Map<string, AgentLine[]>()

/*  the presence of the agents (without their recent processing log lines)  */
const agentsPresence = (state: AgentsState | null): AgentsPresence =>
    state === null ? null : { connected: state.connected, agents: state.agents.map(({ recent: _recent, ...agent }) => agent) }

/*  whether two processing log lines are the same  */
const sameLine = (a: AgentLine, b: AgentLine): boolean =>
    a.time === b.time && a.level === b.level && a.task === b.task && a.msg === b.msg

/*  push the changes of the agents since the previous push to all event stream clients  */
const pushAgents = (): void => {
    agentsPushed = Date.now()
    const presence = JSON.stringify(agentsPresence(agentsState))
    if (presence !== pushedPresence) {
        pushedPresence = presence
        emitRaw("agents", presence)
    }
    const logs = {} as AgentsLogs
    const next = new Map<string, AgentLine[]>()
    for (const agent of agentsState?.agents ?? []) {
        const sent = pushedLogs.get(agent.id) ?? []
        const last = sent.at(-1)
        const at   = last !== undefined ? agent.recent.findLastIndex((line) => sameLine(line, last)) : -1
        if (at >= 0) {
            if (at < agent.recent.length - 1)
                logs[agent.id] = { reset: false, lines: agent.recent.slice(at + 1) }
        }
        else if (agent.recent.length > 0 || sent.length > 0)
            logs[agent.id] = { reset: true, lines: agent.recent }
        next.set(agent.id, agent.recent)
    }
    pushedLogs = next
    if (Object.keys(logs).length > 0)
        emit("logs", logs)
}

/*  schedule a coalesced push of the changes of the agents  */
const scheduleAgents = (state: AgentsState | null): void => {
    agentsState = state
    if (agentsTimer !== null)
        return
    agentsTimer = setTimeout(() => {
        agentsTimer = null
        pushAgents()
    }, Math.max(0, agentsPushed + AGENTS_PUSH_MS - Date.now()))
}

/*  the pushed agents for a newly connected event stream client  */
const pushedAgents = (): { presence: string, logs: AgentsLogs } => ({
    presence: pushedPresence,
    logs:     Object.fromEntries([ ...pushedLogs ].map(([ id, lines ]) => [ id, { reset: true, lines } ]))
})

/*  the board chats of the web boards (see "chatBoardChatStart"): whether the pseudo-terminal sessions
    of the service are enabled at all, and the names of the running board chats (in the order of their
    start), pushed on each change of the running sessions (also of the ones of other web boards), and
    to each newly connected event stream client  */
let pushedChats = ""
const chatsState = (pty: PtyBinding): string => {
    const prefix = chatKey("claude", "board:")
    return JSON.stringify({
        enabled: pty.enabled,
        names:   pty.keys().filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length))
    })
}
const pushChats = (pty: PtyBinding): void => {
    const state = chatsState(pty)
    if (state !== pushedChats) {
        pushedChats = state
        emitRaw("chats", state)
    }
}

/*  the state of the fleet configuration, as pushed to the web boards (once known), and its
    watcher, running alongside the change watcher  */
let pushedFleet = ""
let stopFleet: (() => void) | null = null

/*  push the state of the fleet configuration to all event stream clients, if it changed  */
const pushFleet = (view: unknown): void => {
    const data = JSON.stringify(view)
    if (data !== pushedFleet) {
        pushedFleet = data
        emitRaw("fleet", data)
    }
}

/*  the kind and connection state of the task store, as reported by the change watcher  */
let storeState: StoreState | null = null

/*  the memoized board, valid only while the change watcher runs  */
let cached: Promise<Board> | null = null

/*  build the board at most once per task store change, sharing
    the build between concurrent requests  */
const currentBoard = (log: Log): Promise<Board> => {
    if (cached === null || stopWatch === null) {
        const build = buildBoard(log)
        build.catch(() => {
            if (cached === build)
                cached = null
        })
        cached = build
    }
    return cached
}

/*  send an event (with its data, resp. its already serialized data) to all event stream clients  */
const emitRaw = (event: string, data: string): void => {
    for (const c of clients) {
        c.stream.write(`event: ${event}\ndata: ${data}\n\n`)
        c.compressor?.flush()
    }
}
const emit = (event: string, data: unknown): void => {
    emitRaw(event, JSON.stringify(data))
}

/*  drop the memoized board and broadcast a change notification to all event stream clients  */
const broadcast = (): void => {
    cached = null
    emit("change", {})
}

/*  wrap a route handler to report its failures as HTTP 500 error responses  */
type Handler = (request: Hapi.Request, h: Hapi.ResponseToolkit) => Hapi.Lifecycle.ReturnValue
const guarded = (handler: Handler): Handler =>
    async (request, h) => {
        try {
            return await handler(request, h)
        }
        catch (err: unknown) {
            return h.response({ error: err instanceof Error ? err.message : String(err) }).code(500)
        }
    }

/*  register the page routes of the web board: its client assets and its colors
    (public, i.e., without authentication, as they carry no task data)  */
const registerPageRoutes = (server: Hapi.Server, log: Log): void => {
    /*  the single page of the web board, with its stylesheet and browser-side code,
        and with its color theme and chat background (resolved on each page load) on its root element  */
    server.route({
        method:  "GET",
        path:    "/task-board",
        options: { app: { public: true } },
        handler: (_request, h) => h.response(clientAsset(".html")
            .replace(/<html\b/, `<html data-theme="${boardTheme(log)}" data-chat-ground="${chatGround(log)}"`))
            .type("text/html; charset=utf-8")
    })
    server.route({
        method:  "GET",
        path:    "/task-board/ase-task-board-web-client.css",
        options: { app: { public: true } },
        handler: (_request, h) => h.response(clientAsset(".css")).type("text/css; charset=utf-8")
            .etag(BOARD_BUILD).header("Cache-Control", "no-cache")
    })
    server.route({
        method:  "GET",
        path:    "/task-board/ase-task-board-web-client.js",
        options: { app: { public: true } },
        handler: (_request, h) => h.response(clientAsset(".js")).type("text/javascript; charset=utf-8")
            .etag(BOARD_BUILD).header("Cache-Control", "no-cache")
    })

    /*  the lazily loaded chunk of the terminal emulator of the task chat  */
    server.route({
        method:  "GET",
        path:    "/task-board/ase-task-board-web-client-restty.js",
        options: { app: { public: true } },
        handler: (_request, h) => h.response(clientAsset("-restty.js")).type("text/javascript; charset=utf-8")
            .etag(BOARD_BUILD).header("Cache-Control", "no-cache")
    })

    /*  the color spreads of the page (layer 1), onto which its stylesheet
        maps its semantic colors (layer 2), resolved on each page load  */
    server.route({
        method:  "GET",
        path:    "/task-board/colors.css",
        options: { app: { public: true } },
        handler: async (_request, h) => h.response(await colorSheet(colorBases(log)))
            .type("text/css; charset=utf-8").header("Cache-Control", "no-cache")
    })
}

/*  register the login routes of the web board: the issuing of a one-time nonce (to the token
    holding CLI resp. web board, with its lifetime), its exchange for the token and the event
    stream capability (public, i.e., by the page of the web board, authenticated by the nonce
    itself), and the proof of the token for verifying a token kept by the page  */
const registerLoginRoutes = (server: Hapi.Server, auth: BoardAuth): void => {
    /*  drop the expired login nonces  */
    const purge = () => {
        const now = Date.now()
        for (const [ nonce, expires ] of nonces)
            if (expires <= now)
                nonces.delete(nonce)
    }
    server.route({
        method:  "POST",
        path:    "/task-board/api/nonce",
        options: { payload: { parse: true, allow: "application/json", failAction: "ignore" } },
        handler: (request, h) => {
            purge()

            /*  an optionally shorter lifetime, e.g. for an URL passed to the browser opener  */
            const want  = (request.payload as { ttl?: unknown } | null)?.ttl
            const ttl   = typeof want === "number" && want > 0 ? Math.min(want, NONCE_MS) : NONCE_MS
            const nonce = crypto.randomBytes(24).toString("hex")
            nonces.set(nonce, Date.now() + ttl)
            return h.response({ nonce, ttl })
        }
    })
    server.route({
        method:  "POST",
        path:    "/task-board/api/login",
        options: { app: { public: true }, payload: { parse: true, allow: "application/json" } },
        handler: (request, h) => {
            purge()
            const nonce = (request.payload as { nonce?: unknown } | null)?.nonce
            if (typeof nonce !== "string" || !nonces.delete(nonce))
                return h.response({
                    error: "invalid or expired login of the web board (open it again with \"ase task board --web\")"
                }).code(401)
            return h.response({ token: auth.token, events: auth.capability("/task-board/events"), persist: auth.persist })
        }
    })

    /*  the proof of the token for a random challenge of the page (public), which lets the page
        verify a kept token before sending it, as another service (e.g. of another user) may
        have taken over the port meanwhile (the "prove:" prefix keeps it apart from all
        capabilities, which sign paths only, and the signed own port lets the page refute a
        squatter relaying the challenge to the real service on another port)  */
    server.route({
        method:  "POST",
        path:    "/task-board/api/prove",
        options: { app: { public: true }, payload: { parse: true, allow: "application/json" } },
        handler: (request, h) => {
            const challenge = (request.payload as { challenge?: unknown } | null)?.challenge
            if (typeof challenge !== "string" || !/^[0-9a-f]{32,128}$/.test(challenge))
                return h.response({ error: "missing or invalid challenge" }).code(400)
            return h.response({ proof: auth.capability(`prove:${server.info.port}:${challenge}`) })
        }
    })
}

/*  the filter query of a request (its optional "filter" query parameter)  */
const filterQuery = (request: Hapi.Request): string =>
    typeof request.query.filter === "string" ? request.query.filter : ""

/*  register the view routes of the web board (and the terminal boards): the board, the board
    model, the users, the terminal colors, the task and agent graphs, the statistics, the plan
    diffs, the new task text, and the tasks with their parts, sources, and attachments  */
const registerViewRoutes = (server: Hapi.Server, log: Log, auth: BoardAuth): void => {
    /*  the board model, reduced onto the tasks matching the filter query  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/board",
        handler: guarded(async (request, h) =>
            h.response(boardJSON(filterBoard(await currentBoard(log), filterQuery(request)), await Task.lifecycle(log), Task.users(log), Task.projectId(log))))
    })

    /*  the entire board model with the lifecycle model and the project id, for the
        terminal boards (which filter, lay out, and render the board themselves)  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/model",
        handler: guarded(async (_request, h) =>
            h.response({ board: boardToWire(await currentBoard(log)), lifecycle: await Task.lifecycle(log), project: Task.projectId(log) }))
    })

    /*  the users of "project.users" and the current user, for the assigning of tasks  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/users",
        handler: guarded((_request, h) =>
            h.response({ users: Task.users(log), self: userId() }))
    })

    /*  the colors of the terminal boards ("board.tui.color.*", null for the default color
        of the terminal), like the colors of the web boards (see "/task-board/colors.css")  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/tui-colors",
        handler: guarded((_request, h) =>
            h.response(paletteColors(log)))
    })

    /*  the dependency graph as SVG, reduced onto the tasks matching the
        filter query plus their direct predecessors and successors
        (and without the standalone tasks for "standalone=false", and
        with the task titles for "titles=true"), plus its statistics  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/graph",
        handler: guarded(async (request, h) => {
            const found  = filterBoard(await currentBoard(log), filterQuery(request), true)
            const board  = request.query.standalone !== "false" ? found : dropStandalone(found)
            const svg    = board.cards.size === 0 ? "" : drawGraphSVG(board, await layoutGraph(board, "px", request.query.titles === "true"))
            const stats  = {
                tasks:        board.cards.size,
                dependencies: [ ...board.pred.values() ].reduce((n, ps) => n + ps.length, 0)
            }
            return h.response({ svg, stats })
        })
    })

    /*  the agent graph of the running agents as SVG (empty without any agents), with the
        lifecycle states placed as in the lanes, plus its statistics  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/flow",
        handler: guarded(async (_request, h) => {
            const flow  = flowOf(agentsState?.agents ?? [], (await currentBoard(log)).groups)
            const svg   = flow.cards.size === 0 ? "" : drawFlowSVG(flow, await layoutFlow(flow, "px"))
            return h.response({ svg, stats: { agents: agentsState?.agents.length ?? 0, states: flow.states.length } })
        })
    })

    /*  the statistics of the tasks matching the filter query within the time range: the tasks
        per lifecycle state, their progress, their effort (on the configured scale, on each
        request), and their total AI usage (loading all plans)  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/stats",
        handler: guarded(async (request, h) => {
            const range = typeof request.query.range === "string" ? request.query.range : "total"
            if (!statsRanges.includes(range as StatsRange))
                return h.response({ error: "invalid statistics range" }).code(400)
            const all   = await currentBoard(log)
            return h.response(statsOf(filterBoard(all, filterQuery(request)), all,
                await Task.listUsage(log), range as StatsRange, effortScale(log)))
        })
    })

    /*  one task plan, rendered in the appearance of SpecBook  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/task/{id}",
        handler: guarded(async (request, h) => {
            const id    = String(request.params.id)
            const board = await currentBoard(log)
            const card  = board.cards.get(id)
            const parts = card !== undefined ? await Task.parts(log, id) : null
            if (card === undefined || parts === null)
                return h.response({ error: `no task "${id}"` }).code(404)
            const tone = (x: string) => {
                const c = board.cards.get(x)
                return c !== undefined ? toneOf(board, c) : "idle"
            }
            const ref = (ids: string[]) => ids.map((x) => ({ id: x, tone: tone(x) }))
            const atts       = await Task.attachments(log, id)
            const sketchable = await sketchEditableOf(id, atts)
            return h.response({
                id,
                title:  card.title,
                tone:   toneOf(board, card),
                status: card.status,
                group:  board.groups.find((g) => g.lanes.some((l) => l.status === card.status))?.title ?? "",
                epic:   card.group,
                doc:    await taskDocument(parts.keys, parts.body),
                plan:   { keys: [ ...parts.keys ].filter(([ k ]) => k !== "Type"), body: parts.body },
                tabs:   attachmentTabs(atts, parts.keys.get("Modified") ?? "", sketchable),
                sketchable,
                files:  filesOf(atts),
                filesTab: filesTab(atts),
                pred:   ref(board.pred.get(id) ?? []),
                succ:   ref(board.succ.get(id) ?? [])
            })
        })
    })

    /*  one task plan as its parts (frontmatter keys, body, and attachments), for the
        read dialog of the terminal boards (which render the plan themselves)  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/task/{id}/parts",
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            if (!TaskFormat.TASK_ID_RE.test(id))
                return h.response({ error: `invalid task id "${id}"` }).code(400)
            const [ parts, atts ] = await Promise.all([ Task.parts(log, id), Task.attachments(log, id) ])
            if (parts === null)
                return h.response({ error: `no task "${id}"` }).code(404)
            return h.response({ keys: [ ...parts.keys ], body: parts.body, atts, sketchable: await sketchEditableOf(id, atts) })
        })
    })

    /*  the diff of two states of a task plan, rendered statelessly out of the states
        kept by the client, as the changes are followed per task dialog  */
    server.route({
        method:  "POST",
        path:    "/task-board/api/diff",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: guarded(async (request, h) => {
            const p = request.payload as { before?: unknown, after?: unknown } | null
            if (!isPlanText(p?.before) || !isPlanText(p.after))
                return h.response({ error: "invalid diff request" }).code(400)
            return h.response({ doc: await diffDocument(p.before, p.after) })
        })
    })

    /*  one task plan as text for editing, with the entity tag it is based on and the editor
        key bindings (of the web board resp. of the terminal board)  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/task/{id}/source",
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            if (!TaskFormat.TASK_ID_RE.test(id))
                return h.response({ error: `invalid task id "${id}"` }).code(400)
            const src = await Task.source(log, id)
            if (src === null)
                return h.response({ error: `no task "${id}"` }).code(404)
            return h.response({ text: src.text, base: src.tag, keymap: editorKeymap(log), keymapTUI: editorKeymap(log, "tui") })
        })
    })

    /*  the pre-filled text of a new task, with the editor key bindings
        (of the web board resp. of the terminal board)  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/new",
        handler: guarded(async (_request, h) =>
            h.response({
                text:      await newTaskText(log, await currentBoard(log), await Task.lifecycle(log)),
                keymap:    editorKeymap(log),
                keymapTUI: editorKeymap(log, "tui")
            }))
    })

    /*  the attachments of an attachment tab of a task plan (with "n" counted from 0, see
        "attachmentGroups"), rendered as a document for this tab of the task dialog  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/task/{id}/attachment/{n}/doc",
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            const n  = String(request.params.n)
            if (!TaskFormat.TASK_ID_RE.test(id))
                return h.response({ error: `invalid task id "${id}"` }).code(400)
            const doc = /^\d+$/.test(n) ? await attachmentDocument(log, auth, id, Number(n)) : null
            if (doc === null)
                return h.response({ error: "no such attachment" }).code(404)
            return h.response({ doc })
        })
    })

    /*  one attachment of a task plan, fetched through the task interface  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/task/{id}/attachment/{n}",
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            const n  = String(request.params.n)
            if (!TaskFormat.TASK_ID_RE.test(id))
                return h.response({ error: `invalid task id "${id}"` }).code(400)
            const a = /^\d+$/.test(n) ? await Task.attachmentContent(log, id, Number(n)) : null
            if (a === null)
                return h.response({ error: "no such attachment" }).code(404)
            const type = a.type.split(";")[0].trim().toLowerCase()

            /*  confine the content: no scripts, forms, or origin access (sandbox)
                and no external resources, except for inline styles and data URLs,
                so even a directly displayed SVG can neither act nor track  */
            const res  = h.response(a.content).type(type)
                .header("Content-Security-Policy",
                    "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:")
                .header("X-Content-Type-Options", "nosniff")

            /*  never render non-image attachments on the service address  */
            if (!type.startsWith("image/"))
                res.header("Content-Disposition", `attachment; filename="attachment-${n}"`)
            return res
        })
    })
}

/*  register the update routes of the web board: task moves, assignments, saves, creations,
    deletions, edit probes, and requests  */
const registerUpdateRoutes = (server: Hapi.Server, log: Log): void => {
    /*  move a task to another lane by changing its status (the change
        watcher then pushes the changed board to all open web boards)  */
    server.route({
        method:  "POST",
        path:    "/task-board/api/move",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: guarded(async (request, h) => {
            const p = request.payload as { id?: unknown, status?: unknown } | null
            if (p === null || typeof p.id !== "string" || typeof p.status !== "string")
                return h.response({ error: "invalid move request" }).code(400)
            const board = await currentBoard(log)
            const card  = board.cards.get(p.id)
            if (card === undefined)
                return h.response({ error: `no task "${p.id}"` }).code(404)

            /*  accept only moves to states reachable in the lifecycle model  */
            const lifecycle = await Task.lifecycle(log)
            const reason    = TaskFormat.checkStatus(lifecycle, card.actual, p.status)
            if (reason !== "")
                return h.response({ error: `task "${p.id}": ${reason}` }).code(400)
            return h.response(await Task.setStatus(log, p.id, p.status))
        })
    })

    /*  assign a task to an assignee ("me" for the current user, and empty or "none"
        to unassign it), where an unknown assignee is assigned with a warning  */
    server.route({
        method:  "POST",
        path:    "/task-board/api/assign",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: guarded(async (request, h) => {
            const p = request.payload as { id?: unknown, assignee?: unknown } | null
            if (p === null || typeof p.id !== "string" || typeof p.assignee !== "string")
                return h.response({ error: "invalid assign request" }).code(400)
            const to = p.assignee.trim() === "me" ? userId() : p.assignee.trim()
            if (/[\r\n,]/.test(to))
                return h.response({ error: "assignee must be a single-line name without commas" }).code(400)
            const warning = await Task.checkAssignee(log, to)
            const from    = await Task.assign(log, p.id, to === "" || to === "none" ? null : to)
            return h.response({ from, to: to === "none" ? "" : to, warning })
        })
    })

    /*  save an edited task plan, but only if it was not changed in the meantime
        (answering 409 with the current entity tag, or null if deleted meanwhile),
        and answering 400 if the text is invalid or its status is not reachable;
        a changed "Id:" key renames the task, answered with the resulting id  */
    server.route({
        method:  "POST",
        path:    "/task-board/api/task/{id}/source",
        options: { payload: { parse: true, allow: "application/json", maxBytes: 2 * TaskFormat.PLAN_MAX } },
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            const p  = request.payload as { text?: unknown, base?: unknown } | null
            if (p === null || typeof p.text !== "string" || typeof p.base !== "string")
                return h.response({ error: "invalid save request" }).code(400)
            let next: { id: string, warning: string }
            try {
                next = await saveTask(log, id, p.text, p.base)
            }
            catch (err: unknown) {
                if (err instanceof TaskConflict)
                    return h.response({ error: err.message, base: err.tag }).code(409)
                return h.response({ error: err instanceof Error ? err.message : String(err) }).code(400)
            }
            if (next.warning !== "")
                log.write("warning", `board: ${next.warning}`)
            return h.response({ ok: true, id: next.id, warning: next.warning })
        })
    })

    /*  create a new task plan, but only if no task of its id exists yet
        (answering 409), and answering 400 if the text or id is invalid  */
    server.route({
        method:  "PUT",
        path:    "/task-board/api/task/{id}/source",
        options: { payload: { parse: true, allow: "application/json", maxBytes: 2 * TaskFormat.PLAN_MAX } },
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            const p  = request.payload as { text?: unknown } | null
            if (p === null || typeof p.text !== "string")
                return h.response({ error: "invalid create request" }).code(400)
            if (TaskFormat.TASK_ID_RE.test(id) && await Task.source(log, id) !== null)
                return h.response({ error: `task "${id}" already exists` }).code(409)
            let warning: string
            try {
                warning = await createTask(log, id, p.text)
            }
            catch (err: unknown) {
                return h.response({ error: err instanceof Error ? err.message : String(err) }).code(400)
            }
            if (warning !== "")
                log.write("warning", `board: ${warning}`)
            return h.response({ ok: true, warning })
        })
    })

    /*  delete a task plan (answering 404 if it does not exist)  */
    server.route({
        method:  "DELETE",
        path:    "/task-board/api/task/{id}",
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            if (!TaskFormat.TASK_ID_RE.test(id))
                return h.response({ error: `invalid task id "${id}"` }).code(400)
            if (!await Task.delete(log, id))
                return h.response({ error: `no task "${id}"` }).code(404)
            return h.response({ ok: true })
        })
    })

    /*  get the prompt of the most recent failed edit request of a task
        (for its re-request), else an empty one, answering 404 if the task is missing
        and 409 if it is finished or an edit of it is in progress (for a web board which
        cannot check the task itself, as it is not on its possibly filtered board)  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/task/{id}/edit",
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            if (!TaskFormat.TASK_ID_RE.test(id))
                return h.response({ error: `invalid task id "${id}"` }).code(400)
            const probe = await editProbe(log, id)
            if ("refused" in probe) {
                if (probe.refused === "missing")
                    return h.response({ error: `no task "${id}"` }).code(404)
                const reason = probe.refused === "finished" ? "task is finished" : "edit in progress"
                return h.response({ error: `editing task "${id}" by prompt refused: ${reason}` }).code(409)
            }
            return h.response({ prompt: probe.prompt })
        })
    })

    /*  request a task by a prompt under a request name (processed by a request agent of
        a definition, resp. by "ase agent editor" for "edit"), answering 400 if the
        request name is invalid or the prompt of an "edit" request is empty (as the prompts
        of all other requests may be empty), 404 if the task is missing, and 409
        if it is finished or a request of the name is in progress (as checked atomically
        with the request)  */
    server.route({
        method:  "POST",
        path:    "/task-board/api/task/{id}/request",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            const p  = request.payload as { name?: unknown, prompt?: unknown } | null
            if (!TaskFormat.TASK_ID_RE.test(id) || p === null || typeof p.name !== "string" || typeof p.prompt !== "string")
                return h.response({ error: "invalid request" }).code(400)
            try {
                await requestsOf(p.name).request(log, id, p.prompt)
            }
            catch (err: unknown) {
                const code = !(err instanceof RequestError) || err.reason === "empty" ? 400 :
                    err.reason === "missing" ? 404 : 409
                return h.response({ error: err instanceof Error ? err.message : String(err) }).code(code)
            }
            return h.response({ ok: true })
        })
    })
}

/*  whether the sketch of a task with its attachments is editable (see "sketchEditable", where a
    failing check counts as not editable)  */
const sketchEditableOf = (id: string, atts: { type: string }[]): Promise<boolean> =>
    sketchEditable(id, atts.some((att) => sketchPageOf(att.type) !== null)).catch(() => false)

/*  register the sketch routes of the web board: open the sketch of a task with "sketchbook" on its
    last attached page, else a new empty page, answering the editor URL, its "frame" path through
    the sketch proxy, its page, and the tab of all sketch pages (0 if none, see "sketchTab"),
    after attaching the sketch pages first (a failure only warns), and attach these pages (as the
    web board does on closing the sketch), each with 404 for a missing task, 409 for a sketch which
    is not editable, and 500 on failures  */
const registerSketchRoutes = (server: Hapi.Server, log: Log): void => {
    server.route({
        method:  "POST",
        path:    "/task-board/api/task/{id}/sketch",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            if (!TaskFormat.TASK_ID_RE.test(id))
                return h.response({ error: `invalid task id "${id}"` }).code(400)
            if (await Task.parts(log, id) === null)
                return h.response({ error: `no task "${id}"` }).code(404)
            if (!await sketchEditableOf(id, await Task.attachments(log, id)))
                return h.response({ error: `sketch of task "${id}" not editable (requires "sketchbook" and its book)` }).code(409)
            await sketchAttach(log, id).catch((err: unknown) => {
                log.write("warning", err instanceof Error ? err.message : String(err))
            })
            const last = Math.max(0, ...(await Task.attachments(log, id)).map((att) => sketchPageOf(att.type) ?? 0))
            const page = last > 0 ? last : await sketchCreate(log, id)
            const url  = await sketchOpen(log, id, page)
            const tab  = sketchTab(await Task.attachments(log, id))
            return h.response({ url, frame: sketchFrame(url), page, tab })
        })
    })

    /*  pass the requests below the path prefix of the sketch proxy on to the SketchBook service,
        bypassing the routing and the authentication (as the requests of the frame cannot carry the
        token), where the sketch proxy checks its own capability (see "ase-task-sketch-proxy")  */
    server.ext("onRequest", (request, h) => {
        if (!request.path.startsWith(SKETCH_PREFIX))
            return h.continue
        sketchRequest(log, request.raw.req, request.raw.res)
        return h.abandon
    })
    server.route({
        method:  "POST",
        path:    "/task-board/api/task/{id}/sketch/attach",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: guarded(async (request, h) => {
            const id = String(request.params.id)
            if (!TaskFormat.TASK_ID_RE.test(id))
                return h.response({ error: `invalid task id "${id}"` }).code(400)
            if (await Task.parts(log, id) === null)
                return h.response({ error: `no task "${id}"` }).code(404)
            await sketchAttach(log, id)
            return h.response({ ok: true })
        })
    })
}

/*  register the file routes of the web board (and of the terminal board): get (download), add,
    replace, and delete a file of a task (see "ase-task-file"), the content of add and replace as
    the raw request body (of at most the maximum file size, else answered with 413 by the
    server) with the MIME type and the description as query parameters, answering 400 for an
    invalid task id or file name, and the status of a refused file operation (see "FileError")  */
const registerFileRoutes = (server: Hapi.Server, log: Log): void => {
    const route = "/task-board/api/task/{id}/file/{name}"
    const params = (request: Hapi.Request) => {
        const id   = String(request.params.id)
        const name = String(request.params.name)
        return TaskFormat.TASK_ID_RE.test(id) && FILE_NAME_RE.test(name) ? { id, name } : null
    }
    const refused = (h: Hapi.ResponseToolkit, err: unknown) => {
        if (!(err instanceof FileError))
            throw err
        return h.response({ error: err.message }).code(err.status)
    }

    /*  get a file as an attachment to save (confined like an attachment, see above)  */
    server.route({
        method:  "GET",
        path:    route,
        handler: guarded(async (request, h) => {
            const p = params(request)
            if (p === null)
                return h.response({ error: "invalid task id or file name" }).code(400)
            let found: Awaited<ReturnType<typeof fileRead>>
            try {
                found = await fileRead(log, p.id, p.name)
            }
            catch (err: unknown) {
                return refused(h, err)
            }
            if (found === null)
                return h.response({ error: `no file "${p.name}" in task "${p.id}"` }).code(404)
            return h.response(found.content).type(found.type.split(";")[0].trim().toLowerCase())
                .header("Content-Security-Policy", "sandbox; default-src 'none'")
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Disposition", `attachment; filename="${p.name}"`)
        })
    })

    /*  add (POST) resp. replace (PUT) a file  */
    for (const [ method, mode ] of [ [ "POST", "create" ], [ "PUT", "replace" ] ] as const) {
        server.route({
            method,
            path:    route,
            options: { payload: { parse: false, output: "data", allow: "application/octet-stream", maxBytes: FILE_MAX } },
            handler: guarded(async (request, h) => {
                const p = params(request)
                if (p === null)
                    return h.response({ error: "invalid task id or file name" }).code(400)
                const query   = request.query as Record<string, string | string[] | undefined>
                const type    = typeof query.type === "string" && query.type !== "" ? query.type : undefined
                const desc    = typeof query.desc === "string" ? query.desc : undefined
                const content = Buffer.isBuffer(request.payload) ? request.payload : Buffer.alloc(0)
                try {
                    await fileWrite(log, p.id, p.name, content, { type, desc, mode })
                }
                catch (err: unknown) {
                    return refused(h, err)
                }
                return h.response({ ok: true, size: content.length })
            })
        })
    }

    /*  delete a file  */
    server.route({
        method:  "DELETE",
        path:    route,
        handler: guarded(async (request, h) => {
            const p = params(request)
            if (p === null)
                return h.response({ error: "invalid task id or file name" }).code(400)
            let found: boolean
            try {
                found = await fileDelete(log, p.id, p.name)
            }
            catch (err: unknown) {
                return refused(h, err)
            }
            if (!found)
                return h.response({ error: `no file "${p.name}" in task "${p.id}"` }).code(404)
            return h.response({ ok: true })
        })
    })
}

/*  register the stream routes of the web board: keep-alive and change events (the surface
    state of the web board is kept per browser by the client, and hence not by the service), where
    the stream also passes the running board chats  */
const registerStreamRoutes = (server: Hapi.Server, log: Log, pty: PtyBinding): void => {
    /*  keep-alive of the service while a board page is open  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/ping",
        handler: (_request, h) => h.response({ ok: true, build: BOARD_BUILD })
    })

    /*  the change event stream: the watcher (which also notices changes of the lifecycle mode),
        the agents watcher, and the fleet watcher run only while at least one client is connected,
        and every client gets the task store state, the agents, the board chats, and the fleet
        state on connect and on each change  */
    server.route({
        method:  "GET",
        path:    "/task-board/events",
        handler: (request, h) => {
            const stream = new PassThrough()
            const client: Client = { stream, compressor: null }

            /*  hapi hands a (gzip/deflate) compressor to streams providing this hook, which
                has to be flushed once attached, as it would else hold back the initial
                writes (and hence the opening of the stream) until the first change event  */
            Object.assign(stream, {
                setCompressor: (c: { flush: () => void }) => {
                    client.compressor = c
                    setImmediate(() => { c.flush() })
                }
            })

            /*  release the client, and stop the watchers once no client is connected anymore  */
            const release = () => {
                clients.delete(client)
                stream.end()
                if (clients.size === 0 && stopWatch !== null) {
                    stopWatch().catch((err: unknown) => {
                        log.write("warning", `board: stopping watcher failed: ${err instanceof Error ? err.message : String(err)}`)
                    })
                    stopAgents?.()
                    pty.watch(null)
                    stopFleet?.()
                    if (agentsTimer !== null)
                        clearTimeout(agentsTimer)
                    stopWatch   = null
                    stopAgents  = null
                    stopFleet   = null
                    agentsTimer = null
                    storeState  = null
                    agentsState = null
                    pushedFleet = ""
                }
            }

            clients.add(client)
            if (stopWatch === null) {
                /*  a watcher failing to start (e.g. on a misconfigured task store)
                    must not leave the client registered (and the watchers running)  */
                try {
                    cached     = null
                    stopWatch  = watchTasks(log, broadcast, (state) => {
                        storeState = state
                        emit("store", state)
                    })
                    agentsPushed   = 0
                    pushedPresence = ""
                    pushedLogs     = new Map()
                    stopAgents     = watchAgents(log, scheduleAgents)
                    pushedChats    = chatsState(pty)
                    pty.watch(() => { pushChats(pty) })
                    stopFleet      = watchFleet(log, pushFleet)
                }
                catch (err: unknown) {
                    release()
                    throw err
                }
            }
            else {
                if (storeState !== null)
                    stream.write(`event: store\ndata: ${JSON.stringify(storeState)}\n\n`)

                /*  the agents once pushed (else the pending first push reaches this client, too)  */
                if (agentsPushed > 0) {
                    const { presence, logs } = pushedAgents()
                    stream.write(`event: agents\ndata: ${presence}\n\n`)
                    stream.write(`event: logs\ndata: ${JSON.stringify(logs)}\n\n`)
                }

                /*  the fleet state once pushed (else the pending first push reaches this client, too)  */
                if (pushedFleet !== "")
                    stream.write(`event: fleet\ndata: ${pushedFleet}\n\n`)
            }
            stream.write(`event: chats\ndata: ${chatsState(pty)}\n\n`)
            request.raw.res.on("close", release)
            stream.write(": connected\n\n")
            return h.response(stream)
                .type("text/event-stream")
                .header("Cache-Control", "no-cache")
                .header("X-Accel-Buffering", "no")
        }
    })
}

/*  the fonts of the task chat of the web board, as its terminal emulator takes TrueType fonts
    only: the code font of the board (as TrueType, in its four faces), with the fallbacks for the
    punctuation, technical symbols, symbols, mathematical symbols, arrows, and emojis the agent
    tool draws (shipped by "build-font"), each loaded once on first use with its hash  */
const chatFonts = new Map<string, { data: Buffer, hash: string } | null>([
    [ "DejaVuSansMono.ttf",             null ],
    [ "DejaVuSansMono-Bold.ttf",        null ],
    [ "DejaVuSansMono-Oblique.ttf",     null ],
    [ "DejaVuSansMono-BoldOblique.ttf", null ],
    [ "NotoSansMono.ttf",               null ],
    [ "DejaVuSans.ttf",                 null ],
    [ "NotoSansSymbols.ttf",            null ],
    [ "NotoSansSymbols2.ttf",           null ],
    [ "NotoSansMath.ttf",               null ],
    [ "NotoEmoji.ttf",                  null ]
])

/*  the images pasted into the chats of the web board, by their media type with the filename extension
    the agent tools recognize an image file by, and the directory (of the own user only) they are
    kept in until the end of the service, created on first use, and the maximum size of an image  */
const CHAT_IMAGE_MAX = 16 * 1024 * 1024
const chatImages = new Map([ [ "image/png", "png" ], [ "image/jpeg", "jpg" ], [ "image/gif", "gif" ], [ "image/webp", "webp" ] ])
let chatImageDir: string | null = null
let chatImageSeq = 0
const chatImageStore = async (data: Buffer, ext: string): Promise<string> => {
    if (chatImageDir === null) {
        const dir = chatImageDir = fs.mkdtempSync(path.join(os.tmpdir(), "ase-chat-image-"))
        process.once("exit", () => { fs.rmSync(dir, { recursive: true, force: true }) })
    }
    const file = path.join(chatImageDir, `image-${++chatImageSeq}.${ext}`)
    await fs.promises.writeFile(file, data, { mode: 0o600 })
    return file
}

/*  register the routes of the task chat of the web board: its fonts, the storing of an image pasted
    into a chat (answering its path, which the browser pastes instead), and the start of the
    detachable chat about a task in the pseudo-terminal sessions of the service (the same one as
    of "ase task chat --detachable", see "chatTaskStart"), unless it runs already, with the requested
    agent tool (else the one of "$ASE_TOOL" of the service, else "claude"), at the terminal size of
    the requesting client, answering the WebSocket path of attaching to it with its capability (as
    the browser sends no headers on the handshake), the base colors of the dim and accent roles
    (for the palette of its colors, see "ase-chat-colors"), and the language, mode, and key of
    its voice dictation (if any), and the start of a board chat (see "chatBoardChatStart"), not bound to a task, in the same
    way, but always with Claude  */
const registerChatRoutes = (server: Hapi.Server, log: Log, auth: BoardAuth, pty: PtyBinding): void => {
    /*  the fonts (public like all page assets, as they carry no task data)  */
    server.route({
        method:  "GET",
        path:    "/task-chat/font/{file}",
        options: { app: { public: true } },
        handler: (request, h) => {
            const name = String(request.params.file)
            if (!chatFonts.has(name))
                return h.response({ error: `chat: no font "${name}"` }).code(404)
            let font = chatFonts.get(name) ?? null
            if (font === null) {
                const data = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "font-chat", name))
                font = { data, hash: crypto.createHash("sha1").update(data).digest("hex") }
                chatFonts.set(name, font)
            }
            return h.response(font.data).type("font/ttf").etag(font.hash).header("Cache-Control", "no-cache")
        }
    })

    /*  the storing of an image pasted into a chat  */
    server.route({
        method:  "POST",
        path:    "/task-chat/image/new",
        options: { payload: { parse: false, output: "data", maxBytes: CHAT_IMAGE_MAX } },
        handler: async (request, h) => {
            const ext = chatImages.get(String(request.headers["content-type"]))
            if (ext === undefined)
                return h.response({ error: "chat: unsupported image format (expected PNG, JPEG, GIF, or WebP)" }).code(415)
            if (!pty.enabled)
                return h.response({ error: pty.disabled }).code(403)
            try {
                return h.response({ path: await chatImageStore(request.payload as Buffer, ext) })
            }
            catch (err: unknown) {
                const message = `chat: storing the image failed: ${err instanceof Error ? err.message : String(err)}`
                log.write("warning", message)
                return h.response({ error: message }).code(500)
            }
        }
    })

    /*  the start of the chat in the session <session> by <spec> (with the requested agent tool,
        resp. the <fixed> one, at the requested terminal size), unless it runs already, answering
        the WebSocket path of attaching to it  */
    const envTool  = process.env.ASE_TOOL ?? ""
    const toolDflt = envTool !== "" ? envTool : "claude"
    const size     = (value: unknown): number | null =>
        typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= SIZE_MAX ? value : null
    const start    = async (request: Hapi.Request, h: Hapi.ResponseToolkit, session: string,
        spec: (tool: Tool, cols: number, rows: number) => Promise<PtySpec>, fixed?: Tool) => {
        const p    = request.payload as { tool?: unknown, cols?: unknown, rows?: unknown } | null
        const cols = size(p?.cols)
        const rows = size(p?.rows)
        if (cols === null || rows === null)
            return h.response({ error: `chat: invalid terminal size (expected 1 to ${SIZE_MAX})` }).code(400)
        if (!pty.enabled)
            return h.response({ error: pty.disabled }).code(403)
        let tool: Tool
        try {
            tool = fixed ?? parseTool(typeof p?.tool === "string" ? p.tool : toolDflt)
        }
        catch (err: unknown) {
            return h.response({ error: `chat: ${err instanceof Error ? err.message : String(err)}` }).code(400)
        }
        const key   = chatKey(tool, session)
        const route = pty.path(key)
        const bases = colorBases(log)
        const state = () => ({
            url: `${route}?cap=${auth.capability(route)}`, neutral: bases.dim, accent: bases.accent,
            voice: chatVoices.get(key)?.language ?? "", voiceMode: chatVoices.get(key)?.mode ?? "tap",
            voiceKey: chatVoiceKey()
        })
        if (pty.running(key))
            return h.response(state())
        if (pty.full())
            return h.response({ error: "chat: too many running chats" }).code(429)
        try {
            await pty.start(key, await spec(tool, cols, rows))
        }
        catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err)
            log.write("warning", message)
            return h.response({ error: message }).code(500)
        }
        return h.response(state())
    }

    /*  the start of the chat about a task  */
    server.route({
        method:  "POST",
        path:    "/task-chat/{id}",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: async (request, h) => {
            const id = String(request.params.id)
            if (!TaskFormat.TASK_ID_RE.test(id))
                return h.response({ error: `chat: invalid task id "${id}"` }).code(400)
            return start(request, h, `task:${id}`, (tool, cols, rows) => chatTaskStart(log, id, tool, cols, rows))
        }
    })

    /*  the start of the board chat <name>, always with Claude (ignoring a requested agent tool)  */
    server.route({
        method:  "POST",
        path:    "/board-chat/{name}",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: async (request, h) => {
            const name = String(request.params.name)
            try {
                validateSessionName(name)
            }
            catch (err: unknown) {
                return h.response({ error: err instanceof Error ? err.message : String(err) }).code(400)
            }
            if (!PTY_KEY_RE.test(chatKey("claude", `board:${name}`)))
                return h.response({ error: `chat: session name "${name}" too long` }).code(400)
            return start(request, h, `board:${name}`, (_tool, cols, rows) => chatBoardChatStart(log, name, cols, rows), "claude")
        }
    })
}

/*  the refusal of the fleet routes without authentication of the service, the HTTP status of the
    reasons of the refusal of a change resp. start of the fleet, the upper bound of the fleet CLI
    of a start resp. restart, above its own budgets (stopping the running fleet for 5 minutes at
    most, and starting the new one), and the one of its check  */
const FLEET_DENIED = "fleet: changing the fleet requires the authentication of the ASE service " +
    "(\"project.service.auth\" other than \"none\")"
const FLEET_STATUS = { unknown: 404, conflict: 409, invalid: 422 } as const
const FLEET_CLI_MS = 6 * 60 * 1000
const FLEET_CHECK_MS = 60 * 1000

/*  run the CLI with the arguments <args> in the project directory, in the environment of an agent
    tool session, for at most <timeout> milliseconds, with its output piped back, and the error of
    its failure: the last "[ERROR]" line of its own output (before the tail of a log file it
    appends), without its log prefix  */
const cliEntry = () => fileURLToPath(new URL("./ase.js", import.meta.url))
const cliRun = (args: string[], timeout: number) =>
    execa(process.execPath, [ cliEntry(), ...args ], {
        cwd: TaskStoreConnect.projectRoot(), env: sessionEnv(), extendEnv: false, stdin: "ignore", reject: false, timeout
    })
const cliError = (result: { stderr: string, shortMessage?: string }): string => {
    const own    = stripVTControlCharacters(result.stderr).split(/^---- .+ \(tail\) ----$/m)[0]
    const errors = own.split("\n").filter((line) => line.includes("[ERROR]"))
    return errors.at(-1)?.replace(/^.*?\[ERROR\]:\s*/, "") ?? result.shortMessage ?? "failed"
}

/*  register the fleet routes of the web board: the activation of an agent, by (un)commenting its
    section of the fleet configuration (see "setAgentActive"), and the start resp. restart of the
    fleet (see "fleetStart"), both refused (like the pseudo-terminal sessions, see
    "registerPtyRoutes") unless the service authenticates, as every local user could else choose
    the programs the fleet runs, answering 404 for an unknown agent, 409 for a conflicting change
    resp. start, and 422 for an invalid configuration (with its error), and the reading of the
    definition of an agent, which changes nothing and hence needs no such authentication (but
    redacts the tokens of agent relay URLs)  */
const registerFleetRoutes = (server: Hapi.Server, log: Log, auth: BoardAuth): void => {
    server.route({
        method:  "POST",
        path:    "/task-board/api/fleet/agent/{name}",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: guarded(async (request, h) => {
            const name    = String(request.params.name)
            const payload: unknown = request.payload
            const active  = typeof payload === "object" && payload !== null && "active" in payload ?
                payload.active : undefined
            if (!auth.authenticated)
                return h.response({ error: FLEET_DENIED }).code(403)
            if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name) || typeof active !== "boolean")
                return h.response({ error: "invalid fleet agent request" }).code(400)

            /*  imported dynamically, as the fleet core pulls in the agent runtime (see
                "watchFleet")  */
            const { setAgentActive, FleetRefusal } = await import("./ase-agent-fleet-core.js")
            try {
                await setAgentActive(log, name, active)
            }
            catch (err: unknown) {
                if (err instanceof FleetRefusal)
                    return h.response({ error: err.message }).code(FLEET_STATUS[err.reason])
                throw err
            }
            return h.response({ ok: true })
        })
    })

    /*  the sources of the definition of an agent (see "fleetDefinition"), a read-only request like
        the other GET routes of the board API, answering 404 for an unknown agent  */
    server.route({
        method:  "GET",
        path:    "/task-board/api/fleet/agent/{name}/definition",
        handler: guarded(async (request, h) => {
            const name = String(request.params.name)
            if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name))
                return h.response({ error: "invalid fleet agent request" }).code(400)

            /*  imported dynamically, as the fleet core pulls in the agent runtime (see
                "watchFleet")  */
            const { fleetDefinition, FleetRefusal } = await import("./ase-agent-fleet-core.js")
            try {
                return h.response({ sources: await fleetDefinition(log, name) })
            }
            catch (err: unknown) {
                if (err instanceof FleetRefusal)
                    return h.response({ error: err.message }).code(FLEET_STATUS[err.reason])
                throw err
            }
        })
    })

    /*  the start resp. restart of the fleet by its CLI (as in a terminal), one at a time, where a
        start is awaited until the fleet is ready (answering the error of its failure), while a
        restart (which can take long, as busy agents finish) is run detached and answered at once,
        after checking the definitions in code (which only the CLI loads) before it stops the
        fleet, and with the board following the state of the fleet  */
    server.route({
        method:  "POST",
        path:    "/task-board/api/fleet/start",
        options: {
            payload: { parse: true, allow: "application/json" },
            timeout: { socket: FLEET_CLI_MS + 30 * 1000 }
        },
        handler: guarded(async (request, h) => {
            const payload: unknown = request.payload
            const action = typeof payload === "object" && payload !== null && "action" in payload ?
                payload.action : undefined
            if (!auth.authenticated)
                return h.response({ error: FLEET_DENIED }).code(403)
            if (action !== "start" && action !== "restart")
                return h.response({ error: "invalid fleet start request" }).code(400)

            /*  imported dynamically, as the fleet core pulls in the agent runtime (see
                "watchFleet")  */
            const { fleetStart, exclusively, setLaunch, fleetRestartLog, FleetRefusal } =
                await import("./ase-agent-fleet-core.js")
            try {
                return await exclusively(async () => {
                    const { file, inCode } = await fleetStart(log, action)
                    const args = [ "agent", "fleet", action, "-c", file ]
                    if (action === "restart") {
                        if (inCode) {
                            const check = await cliRun([ "agent", "fleet", "check", "-c", file ], FLEET_CHECK_MS)
                            if (check.failed)
                                throw new FleetRefusal("invalid", cliError(check))
                        }

                        /*  the restart runs detached, with its output going into a file (and not
                            into pipes of the service, which can stop meanwhile, and would kill
                            it)  */
                        const outFile = fleetRestartLog()
                        const cwd     = TaskStoreConnect.projectRoot()
                        const output  = fs.openSync(outFile, "w")
                        let child: ReturnType<typeof spawn>
                        try {
                            child = spawn(process.execPath, [ cliEntry(), ...args ], {
                                cwd, env: sessionEnv(), detached: true, stdio: [ "ignore", output, output ]
                            })
                        }
                        finally {
                            fs.closeSync(output)
                        }
                        setLaunch({ restarting: true })
                        const limit = setTimeout(() => child.kill("SIGTERM"), FLEET_CLI_MS)
                        let ended   = false
                        const done  = (message: string | null) => {
                            if (ended)
                                return
                            ended = true
                            clearTimeout(limit)
                            if (message !== null)
                                log.write("warning", `board: restart of the fleet failed: ${message}`)
                            setLaunch({
                                restarting: false,
                                failure:    message !== null ? `restarting the fleet failed: ${message}` : null
                            })
                        }
                        child.on("error", (err) => done(err.message))
                        child.on("exit", (code, signal) => {
                            const stderr = fs.existsSync(outFile) ? fs.readFileSync(outFile, "utf8") : ""
                            done(code === 0 ? null : cliError({ stderr, shortMessage: signal ?? `exit code ${code}` }))
                        })
                        child.unref()
                        return h.response({ ok: true })
                    }
                    const result = await cliRun(args, FLEET_CLI_MS)
                    if (!result.failed) {
                        setLaunch({ failure: null })
                        return h.response({ ok: true })
                    }
                    const message = cliError(result)
                    log.write("warning", `board: start of the fleet failed: ${message}`)
                    setLaunch({ failure: `starting the fleet failed: ${message}` })
                    return h.response({ error: message }).code(500)
                })
            }
            catch (err: unknown) {
                if (err instanceof FleetRefusal)
                    return h.response({ error: err.message }).code(FLEET_STATUS[err.reason])
                throw err
            }
        })
    })
}

/*  register the board routes on the ASE service of the project  */
export const registerBoardRoutes = (server: Hapi.Server, log: Log, auth: BoardAuth, pty: PtyBinding): void => {
    registerPageRoutes(server, log)
    registerLoginRoutes(server, auth)
    registerViewRoutes(server, log, auth)
    registerFleetRoutes(server, log, auth)
    registerUpdateRoutes(server, log)
    registerSketchRoutes(server, log)
    registerFileRoutes(server, log)
    registerStreamRoutes(server, log, pty)
    registerChatRoutes(server, log, auth, pty)
}

