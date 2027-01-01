/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the model of the browser client of the web board: the types of the board,
    the reactive state shared by all components, and the access to the service  */
import { ref, shallowRef, reactive, computed, nextTick, watch } from "vue"

/*  the state of the edit requests of a task (see "ase agent editor"): requested, being processed, or failed  */
export type EditState = "pending" | "active" | "failed"

/*  the board model and task details, as delivered by the service  */
export type Card    = { id: string, title: string, group: string, tone: string, moves?: string[], edit: EditState | "", finished: boolean, assignee: string, effort: string }
export type Lane    = { status: string, active: boolean, weight: number, dashed: boolean, kind: "initial" | "regular" | "terminal", cards: Card[] }
export type Group   = { title: string, lanes: Lane[] }
export type Surface = { view: View, minimized: string[], collapsed: string[], heights: Record<string, number>, titles: boolean, keys: boolean, standalone: boolean, beside: boolean, split: Split }
export type Split   = { below: number, beside: number }
export type Board   = { mode: string, project: string, version: string, warnings: string[], users: string[], self: string, moves: Record<string, string[]>, groups: Group[] }
export type Tone    = "active" | "done" | "idle"
export type Ref     = { id: string, tone: Tone }
export type Task    = { id: string, title: string, tone: Tone, status: string, group: string, epic: string, doc: string, plan: { keys: [ string, string ][], body: string }, tabs: string[], sketchable: boolean, files: FileInfo[], filesTab: number, pred: Ref[], succ: Ref[] }
export type FileInfo = { name: string, type: string, size: number, desc: string, created: string, modified: string }
export type View    = "lanes" | "graph" | "stats" | "agents" | "flow" | "chats"

/*  the displayed names of the views (the persisted view ids being kept short)  */
export const viewLabels: Record<View, string> = {
    lanes:  "task-lanes",
    graph:  "task-graph",
    stats:  "task-stats",
    agents: "agent-logs",
    flow:   "agent-graph",
    chats:  "board-chats"
}

/*  the cycle order of the views (with the agent logs view only with an agent relay or a fleet
    configuration, the agent graph view only with an agent relay, and the chats view only with
    enabled pseudo-terminal sessions), and the action of the key hint cycling them forward ("v")
    and backward ("V")  */
export const viewOrder = (relay: boolean, fleet: boolean, chats: boolean): View[] => [
    "lanes", "graph", "stats", ...(relay ? [ "agents", "flow" ] as const : fleet ? [ "agents" ] as const : []),
    ...(chats ? [ "chats" ] as const : [])
]
export const viewCycleHint = (v: View, relay: boolean, fleet: boolean, chats: boolean): string => {
    const views = viewOrder(relay, fleet, chats)
    const i     = views.indexOf(v)
    return `view ${viewLabels[views[(i + 1) % views.length]]}/${viewLabels[views[(i + views.length - 1) % views.length]]}`
}

/*  the statistics of the dependency graph: its numbers of tasks and dependencies  */
export type GraphStats = { tasks: number, dependencies: number }

/*  the statistics of the agent graph: its numbers of agents and lifecycle states  */
export type FlowStats  = { agents: number, states: number }

/*  the statistics of the tasks (see the statistics view): its time range (all tasks, resp. the
    tasks of the last 30 or 7 days), the tasks per lifecycle state (with its phase, tone, and
    effort, i.e., the human minutes of the estimated tasks, and the numbers of the estimated
    and of all tasks), their progress, the readiness of the open tasks, the distribution of
    their effort sizes (the number of tasks per size), their total AI usage (times in minutes,
    costs in USD), the tasks of the highest usage, the efficiency of the AI usage, the
    finished tasks of the last weeks (oldest first), and the forecast of the backlog, with
    the number of days of the time range "total", and whether any usage data is tracked  */
export type StatsRange  = "total" | "30d" | "7d"
export type StatsUsage  = { timeAI: number, timeHR: number, timeReal: number, cread: number, cwrite: number, input: number, output: number, costAI: number, costHR: number }
export type StatsEffort = { minutes: number, estimated: number, tasks: number }
export type BoardStats  = {
    range:      StatsRange
    days:       number
    tracked:    boolean
    states:     { phase: string, status: string, count: number, tone: Tone, effort: StatsEffort }[]
    progress:   { finished: number, cancelled: number, wip: number, open: number }
    readiness:  { ready: number, blocked: number }
    sizes:      { size: string, count: number }[]
    usage:      StatsUsage
    top:        { id: string, title: string, tone: Tone, cost: number, input: number, output: number, share: number }[]
    efficiency: { timeRatio: number | null, costRatio: number | null, cacheRatio: number | null, costAI: number, costHR: number, input: number, output: number, leadMedian: number | null, leadP85: number | null }
    throughput: { week: number, start: string, count: number }[]
    forecast:   { backlog: number, weeks: number | null }
}

/*  the agents passed by the agent relay: whether the agent relay is connected, and the
    running agents (with their usage of the agent tool, but without their processing log
    lines), and, separately, the processing log lines added per agent (a delta to be
    appended, or a reset with all its lines)  */
export type AgentLine  = { time: number, level: "error" | "warning" | "info", task: string, msg: string }
export type AgentUsage = { walltimeSec: number, costToken: number | null, costUSD: number | null }
export type AgentFlow  = { input: string[], activity?: string, output: string[], gate?: string }
export type Agent      = { id: string, kind: string, name: string, mode?: string, title?: string, description?: string, request?: string, prompt?: "optional" | "ignored", states?: AgentFlow, host: string, pid: number, cwd?: string, user?: string, uid?: number, started?: number, state: "waiting" | "busy", tasks: string[], usage?: { total: AgentUsage, last: AgentUsage } | null, since: number, beat: number }
export type Agents     = { connected: boolean, agents: Agent[] }
export type AgentLogs  = Record<string, { reset: boolean, lines: AgentLine[] }>

/*  the fleet of the project, as pushed by the service: its configuration file (and whether it
    exists, and the error of its validation), whether the fleet runs, whether the configuration
    changed since it started, the host name the agents report and the process id of each agent
    member of the running fleet (null while awaiting its restart), and the agents of the
    configuration, each with its section (active, inactive, or none for an agent kind not configured
    at all), mode, whether its definition is in code, parallelism, model, operation, parameters,
    prompts (each with the argument hint of its skill), and the error of its definition  */
export type FleetParam  = { name: string, value: string, default: string, desc: string, allow: string[] }
export type FleetPrompt = { name: "prompt" | "followup", skill: string, args: string, hint: string | null }
export type FleetAgent  = {
    name: string, kind: string, section: "active" | "inactive" | "none", mode: string, code: boolean,
    parallel: string, model: string, title: string, description: string, params: FleetParam[],
    prompts: FleetPrompt[], error: string | null
}
export type Fleet      = {
    file: string, exists: boolean, error: string | null, running: boolean, changed: boolean,
    host: string, members: Record<string, number | null>, agents: FleetAgent[], restarting: boolean,
    failure: string | null
}

/*  the key bindings of the task plan editor (see "board.web.editor.keymap")  */
export type Keymap  = "default" | "vim" | "emacs"

/*  the notice of the task plan editor: a restorable draft, a confirmation to
    discard the changes (before leaving the editor or also the dialog), a save
    conflict (with the current entity tag, or null if deleted meanwhile), or a save error  */
export type Notice  =
    { kind: "draft", draft: string } |
    { kind: "discard", close: boolean } |
    { kind: "conflict", message: string, base: string | null } |
    { kind: "error", message: string }

/*  the confirmation of an action: its question <ask> (naming a task <id>, and with a <note>), the
    label of its yes button, what to note on cancelling it, and the action <run> on confirming  */
export type Confirm = { ask: string, id?: string, note?: string, yes: string, cancelled: string, run: () => void }

/*  the selection: group, lane, and card id ("" for a lane without card focus)  */
export type Sel     = { g: number, l: number, id: string }

/*  the navigable items of a group: one per card, or one per lane
    which is minimized, empty, or within a collapsed phase  */
export const groupItems = (b: Board, g: number, s: Surface): Sel[] => {
    const out  = [] as Sel[]
    const coll = s.collapsed.includes(b.groups[g].title)
    b.groups[g].lanes.forEach((lane, l) => {
        if (coll || s.minimized.includes(lane.status) || lane.cards.length === 0)
            out.push({ g, l, id: "" })
        else
            lane.cards.forEach((c) => out.push({ g, l, id: c.id }))
    })
    return out
}

/*  the lane states of a lane row: the lanes at the same position in all expanded phases  */
export const rowLanes = (b: Board, s: Surface, l: number): string[] =>
    b.groups.filter((g) => l < g.lanes.length && !s.collapsed.includes(g.title)).map((g) => g.lanes[l].status)

/*  the height weight of a lane: its persisted one (see "+"/"-" and the grip), else the one of its lane layout  */
export const laneWeight = (s: Surface, lane: Lane): number =>
    s.heights[lane.status] ?? lane.weight

/*  move height between a lane of a phase and its nearest maximized lower (resp., for the last
    lane, upper) neighbor lane, by a share of the weights of all maximized lanes of the phase,
    keeping both lanes at least at 10% of them, and answer the new weights of both lanes
    (or null if the lane is minimized or has no maximized neighbor lane)  */
export const resizeLane = (lanes: Lane[], weights: number[], minimized: string[], l: number, share: number): Record<string, number> | null => {
    const open  = lanes.map((lane) => !minimized.includes(lane.status))
    const below = open.findIndex((o, i) => o && i > l)
    const n     = below >= 0 ? below : open.findLastIndex((o, i) => o && i < l)
    if (!open[l] || n < 0)
        return null
    const total = weights.reduce((sum, w, i) => sum + (open[i] ? w : 0), 0)
    const min   = total * 0.1
    const delta = Math.min(weights[n] - min, Math.max(min - weights[l], share * total))
    const round = (w: number) => Math.round(w * 1000) / 1000
    return { [lanes[l].status]: round(weights[l] + delta), [lanes[n].status]: round(weights[n] - delta) }
}

/*  re-locate a selection on a (possibly changed) board: a selected card
    is followed into its current lane, otherwise the lane is kept  */
export const relocate = (b: Board, sel: Sel, s: Surface): Sel => {
    if (sel.id !== "")
        for (let g = 0; g < b.groups.length; g++) {
            const l = b.groups[g].lanes.findIndex((lane) => lane.cards.some((c) => c.id === sel.id))
            if (l >= 0)
                return s.minimized.includes(b.groups[g].lanes[l].status) || s.collapsed.includes(b.groups[g].title) ?
                    { g, l, id: "" } : { g, l, id: sel.id }
        }
    const g     = Math.min(sel.g, b.groups.length - 1)
    const items = groupItems(b, g, s)
    return items.find((it) => it.l === sel.l) ?? items[0]
}

/*  the requests in progress (by sequence number, with their label), and the modal
    busy popup, shown once the oldest of them lasts longer than 800ms  */
type BusyLabel = { text: string, id?: string, suffix?: string }
const pending = new Map<number, BusyLabel>()
let   pendSeq = 0
export const busy = ref<{ label: BusyLabel, since: number } | null>(null)
const busyNow = ref(Date.now())
let   busyTimer = null as ReturnType<typeof setInterval> | null
watch(busy, (b) => {
    if (b !== null && busyTimer === null)
        busyTimer = setInterval(() => { busyNow.value = Date.now() }, 100)
    else if (b === null && busyTimer !== null) {
        clearInterval(busyTimer)
        busyTimer = null
    }
})
export const busyTime = computed(() => busy.value === null ? "" : `${(Math.max(0, busyNow.value - busy.value.since) / 1000).toFixed(1)}s`)

/*  the label of a request to the service, for the busy popup: its text, the
    optional task id (rendered inverse), and an optional suffix  */
const busyLabel = (url: string, opts?: RequestInit): BusyLabel => {
    const name = /\/api\/([a-z]+)/.exec(url)?.[1] ?? ""
    if (name === "move" && typeof opts?.body === "string") {
        const { id, status } = JSON.parse(opts.body) as { id: string, status: string }
        return { text: "moving task", id, suffix: `to ${status}` }
    }
    if (url.endsWith("/api/fleet/start"))
        return { text: `${fleet.value?.running === true ? "restarting" : "starting"} fleet` }
    const agent = /\/api\/fleet\/agent\/([^/?]+)$/.exec(url)?.[1]
    if (agent !== undefined)
        return { text: `saving fleet section of agent "${decodeURIComponent(agent)}"` }
    const fixed: Record<string, string> = {
        board:  "loading tasks",
        graph:  "loading graph",
        flow:   "loading agent graph",
        stats:  "loading statistics",
        new:    "preparing new task",
        toggle: "saving board state",
        height: "saving board state"
    }
    if (Object.hasOwn(fixed, name))
        return { text: fixed[name] }
    const method = opts?.method ?? "GET"
    const edit   = /\/api\/task\/([^/?]+)\/edit$/.exec(url)?.[1]
    const req    = /\/api\/task\/([^/?]+)\/request$/.exec(url)?.[1]
    const sketch = /\/api\/task\/([^/?]+)\/sketch$/.exec(url)?.[1]
    const file   = /\/api\/task\/([^/?]+)\/file\/([^/?]+)/.exec(url)
    if (file !== null) {
        const fileName = decodeURIComponent(file[2])
        const action   = method === "DELETE" ? `deleting file "${fileName}" of` : method !== "GET" ? `uploading file "${fileName}" to` : `downloading file "${fileName}" of`
        return { text: `${action} task`, id: decodeURIComponent(file[1]) }
    }
    if (req !== undefined)
        return { text: "requesting task", id: decodeURIComponent(req) }
    if (edit !== undefined)
        return { text: "loading edit prompt of task", id: decodeURIComponent(edit) }
    if (sketch !== undefined)
        return { text: "opening sketch of task", id: decodeURIComponent(sketch) }
    const text   = method === "DELETE" ? "deleting" : method !== "GET" ? "saving" : "loading"
    const id     = /\/api\/task\/([^/?]+)/.exec(url)?.[1]
    return id !== undefined ? { text: `${text} task`, id: decodeURIComponent(id) } : { text }
}

/*  the credentials of the service: its bearer token and the capability of its event stream,
    obtained by exchanging the one-time login nonce in the URL fragment (as opened by
    "ase task board --web"), and kept per browser tab, so a reload of the page keeps them,
    resp. permanently, if the service allows it (for a persisted token on a fixed port)  */
type Auth = { token: string, events: string }
const authKey = "ase-task-board-auth"
let auth: Auth | null = null

/*  the lowercase hexadecimal rendering of bytes  */
const hex = (bytes: Uint8Array): string =>
    Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")

/*  POST a JSON request to a public login route of the service  */
const post = async <T>(url: string, body: unknown): Promise<T> =>
    await (await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    })).json() as T

/*  verify a kept token before sending it, by letting the service prove its knowledge of the
    token for a random challenge and the port of the page, as another service (e.g. of another
    user) may have taken over the port meanwhile, possibly relaying the challenge to the real
    service on another port (unknown if the service cannot be asked at all)  */
const verified = async (kept: Auth): Promise<boolean | null> => {
    const challenge = hex(crypto.getRandomValues(new Uint8Array(16)))
    const res = await post<{ proof?: unknown }>("/task-board/api/prove", { challenge }).catch(() => null)
    if (res === null)
        return null
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(kept.token),
        { name: "HMAC", hash: "SHA-256" }, false, [ "sign" ])
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`prove:${window.location.port}:${challenge}`))
    return res.proof === hex(new Uint8Array(sig))
}

/*  log in to the service, with the nonce of the URL fragment (if any), else with the kept credentials
    (of the tab first, then the permanent ones), where kept credentials refuted by the service are dropped  */
export const login = async () => {
    const nonce = new URLSearchParams(window.location.hash.slice(1)).get("nonce")
    if (nonce !== null) {
        history.replaceState(null, "", window.location.pathname + window.location.search)
        try {
            const res = await post<{ token?: unknown, events?: unknown, persist?: unknown }>("/task-board/api/login", { nonce })
            if (typeof res.token === "string" && typeof res.events === "string") {
                auth = { token: res.token, events: res.events }
                const [ keep, drop ] = res.persist === true ? [ localStorage, sessionStorage ] : [ sessionStorage, localStorage ]
                keep.setItem(authKey, JSON.stringify(auth))
                drop.removeItem(authKey)
                return
            }
        }
        catch {
            /*  a failed login falls back to the kept credentials (if any)  */
        }
    }
    for (const storage of [ sessionStorage, localStorage ]) {
        try {
            const kept = JSON.parse(storage.getItem(authKey) ?? "null") as { token?: unknown, events?: unknown } | null
            if (typeof kept?.token !== "string" || typeof kept.events !== "string")
                continue
            const candidate = { token: kept.token, events: kept.events }
            const valid     = await verified(candidate)
            if (valid === true) {
                auth = candidate
                return
            }
            if (valid === false)
                storage.removeItem(authKey)
        }
        catch {
            /*  unparsable kept credentials (or an inaccessible storage) are just ignored  */
        }
    }
}

/*  fetch a JSON response of the service (tracked for the busy popup, unless in the background)  */
type Result<T> = (T & { error?: undefined }) | { error: string }
export const api = async <T>(url: string, opts?: RequestInit, background = false): Promise<Result<T>> => {
    const n = background ? 0 : ++pendSeq
    let timer = null as ReturnType<typeof setTimeout> | null
    if (n > 0) {
        pending.set(n, busyLabel(url, opts))
        timer = setTimeout(() => {
            busy.value ??= { label: pending.values().next().value ?? { text: "" }, since: Date.now() - 800 }
        }, 800)
    }
    try {
        const headers = new Headers(opts?.headers)
        if (auth !== null)
            headers.set("Authorization", `Bearer ${auth.token}`)
        const res = await fetch(url, { ...opts, headers })
        if (res.status === 401)
            return { error: "ERROR:\nnot authenticated to the ASE service\n(open with \"ase task board --web\" again)" }
        return await res.json() as Result<T>
    }
    catch (err: unknown) {
        return { error: err instanceof Error ? err.message : String(err) }
    }
    finally {
        if (n > 0) {
            clearTimeout(timer!)
            pending.delete(n)
            const next = pending.values().next()
            if (busy.value !== null)
                busy.value = next.done === true ? null : { ...busy.value, label: next.value }
        }
    }
}

/*  fetch a binary response of the service (like the content of a file), else its error  */
export const apiBlob = async (url: string): Promise<{ blob: Blob, error?: undefined } | { error: string }> => {
    try {
        const headers = new Headers()
        if (auth !== null)
            headers.set("Authorization", `Bearer ${auth.token}`)
        const res = await fetch(url, { headers })
        if (res.status === 401)
            return { error: "not authenticated to the ASE service (open with \"ase task board --web\" again)" }
        if (!res.ok)
            return { error: ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP status ${res.status}` }
        return { blob: await res.blob() }
    }
    catch (err: unknown) {
        return { error: err instanceof Error ? err.message : String(err) }
    }
}

/*  stamp the color theme of the page (see "board.web.theme") onto a
    standalone document, so that it renders in the theme right away  */
export const themed = (doc: string): string =>
    doc.replace(/<html\b/, `<html data-theme="${document.documentElement.dataset.theme ?? "auto"}"`)

/*  the state of the page  */
export const board       = ref<Board | null>(null)
export const boardError  = ref<string | null>(null)
export const actionError = ref<string | null>(null)
export const actionNote  = ref<string | null>(null)
export const actionFoot  = ref(false)
export const view        = ref<View>("lanes")
export const graph       = ref("")
export const graphStats  = ref<GraphStats | null>(null)
export const flow        = ref("")
export const flowStats   = ref<FlowStats | null>(null)
export const flowSel     = ref("")
export const stats       = ref<BoardStats | null>(null)
export const statsError  = ref<string | null>(null)
export const statsRange  = ref<StatsRange>("total")
export const task        = ref<Task | null>(null)
export const sel         = ref<Sel>({ g: 0, l: 0, id: "" })
export const grow        = ref(false)
export const editing     = ref<{ id: string, orig: string, base: string, keymap: Keymap, dirty: boolean, direct: boolean } | null>(null)
export const notice      = ref<Notice | null>(null)
export const confirm     = ref<Confirm | null>(null)
export const confirmFile = ref<{ id: string, name: string, file: File | null } | null>(null)
export const transfer    = ref<{ id: string, at: string } | null>(null)
export const assign      = ref<{ id: string, name: string, typed: string } | null>(null)
export const prompt      = ref<{ id: string, text: string, name: string | null } | null>(null)
export const newChat     = ref<{ name: string } | null>(null)
export const scroll      = reactive({ all: true, info: "" })
export const tab         = ref(0)
export const tabDocs     = ref<Record<number, string>>({})
export const taskDiff    = ref<string | null>(null)
export const tabScroll   = reactive({ less: false, more: false })
export const tabScrolls  = new Map<number, number>()
export const filter      = ref("")

/*  whether a popup (resp. the busy popup) is open, which takes all keys  */
export const popupOpen = computed(() => confirm.value !== null || confirmFile.value !== null || transfer.value !== null
    || assign.value !== null || prompt.value !== null || newChat.value !== null || busy.value !== null)

/*  show a transient (resp. with <keep>, a lasting) non-warning notice of a performed (resp.
    cancelled) action in the status line (replacing an error notice, as it is newer), resp. in the
    task dialog above its content, or with <foot>, in place of its key hints, stop the clearing
    of a transient one, and clear all notices (like any key does in the terminal board)  */
let noteTimer: ReturnType<typeof setTimeout> | null = null
export const notifyStop = () => {
    if (noteTimer !== null)
        clearTimeout(noteTimer)
    noteTimer = null
}
export const notify = (text: string, keep = false, foot = false) => {
    notifyStop()
    actionError.value = null
    actionNote.value  = text
    actionFoot.value  = foot
    if (!keep)
        noteTimer = setTimeout(() => {
            actionNote.value = null
            noteTimer = null
        }, 5000)
}
export const notifyClear = () => {
    notifyStop()
    actionError.value = null
    actionNote.value  = null
}

/*  clear an error notice after 5 seconds, like a notice (and like in the terminal board), watched
    synchronously, so an error set again right after its clearing restarts its timer  */
let errorTimer: ReturnType<typeof setTimeout> | null = null
watch(actionError, (error) => {
    if (errorTimer !== null)
        clearTimeout(errorTimer)
    errorTimer = error === null ? null : setTimeout(() => {
        actionError.value = null
        errorTimer        = null
    }, 5000)
}, { flush: "sync" })

/*  the task of the task viewer (if any), and why it is currently not shown  */
export const watched     = new URLSearchParams(window.location.search).get("task")
export const watchError  = ref<string | null>(null)
let   query       = ""
let   openId      = watched
let   openSeq     = 0
let   reloadSeq   = 0
let   reloadFails = 0
let   reloadTimer = null as ReturnType<typeof setTimeout> | null
let   graphSeq    = 0
let   flowSeq     = 0
let   statsSeq    = 0

/*  the elements of the page used by more than the component rendering them  */
export const boardEl     = ref<HTMLElement | null>(null)
export const graphEl     = ref<HTMLElement | null>(null)
export const flowEl      = ref<HTMLElement | null>(null)
export const planEl      = ref<HTMLIFrameElement | null>(null)
export const tabsEl      = ref<HTMLElement | null>(null)
export const filterEl    = ref<HTMLInputElement | null>(null)

/*  drag & drop a task box onto another lane, changing the task status: only
    lanes whose state is reachable in the lifecycle model accept the drop
    (from the actual status of the task, if it is foreign to the model),
    where a task carried by the keyboard (SPACE) is marked as "key"  */
export const drag = ref<{ id: string, from: string, moves?: string[], over: string | null, key?: boolean } | null>(null)

/*  the agents passed by the agent relay, as reported by the service (null without an agent relay)  */
export const agents      = shallowRef<Agents | null>(null)
export const agentsKnown = ref(false)

/*  the board chats, as reported by the service: whether its pseudo-terminal sessions are enabled
    (once known), and the names of the running chats, in the order of their start  */
export const chatsEnabled = ref(false)
export const chatsKnown   = ref(false)
export const chatNames    = ref<string[]>([])

/*  the recent processing log lines per agent (keeping the most recent ones only), held apart
    from the agents and replaced as a whole on each change, so that their frequent changes
    re-render only the agent log (see AgentLog), and neither the lanes nor the agents  */
const AGENT_LOG_MAX = 100
export const agentLogs = shallowRef(new Map<string, AgentLine[]>())
const applyAgents = (next: Agents | null) => {
    agents.value = next
    const present = new Set(next?.agents.map((a) => a.id) ?? [])
    if ([ ...agentLogs.value.keys() ].some((id) => !present.has(id)))
        agentLogs.value = new Map([ ...agentLogs.value ].filter(([ id ]) => present.has(id)))
}
const applyAgentLogs = (delta: AgentLogs) => {
    const logs = new Map(agentLogs.value)
    for (const [ id, { reset, lines } ] of Object.entries(delta))
        logs.set(id, reset ? lines : [ ...(logs.get(id) ?? []), ...lines ].slice(-AGENT_LOG_MAX))
    agentLogs.value = logs
}

/*  the fleet of the project (null until pushed), whether its configuration exists, and whether
    it is valid (as the agents can be activated resp. deactivated only then)  */
export const fleet       = shallowRef<Fleet | null>(null)
export const fleetExists = computed(() => fleet.value?.exists === true)
export const fleetValid  = computed(() => fleet.value?.exists === true && fleet.value.error === null)

/*  the agents view: the running agents, the cards of the master list, one per agent of the fleet
    configuration (with its running agent, if any) and one per running agent not of the fleet (so
    agents of the same name on other hosts or run standalone keep their cards), with the state of
    the card: running, restarting (a member of the running fleet awaiting its restart), configured
    (to start at the next fleet start), stopping (a member of the running fleet to stop at its next
    restart), or inactive, the running and the configured ones first, then the stopping ones, and
    the inactive ones last (each in the order of the configuration), the selected card (followed by
    its id, else the first one) with its running agent (if any) and its operation (as announced by
    the running agent, else as resolved from the configuration), the detail view element, and
    whether it follows the bottom of the agent log  */
export type AgentState = "running" | "restarting" | "configured" | "stopping" | "inactive"
export type AgentCard  = {
    id: string, name: string, kind: string, state: AgentState, agent: Agent | null, entry: FleetAgent | null
}
export const agentStates: Record<AgentState, string> = {
    running:    "",
    restarting: "restarts after its exit",
    configured: "starts at the next fleet start",
    stopping:   "stops at the next fleet restart",
    inactive:   "not started by the fleet"
}
export const agentList  = computed(() => agents.value?.agents ?? [])
export const agentCards = computed<AgentCard[]>(() => {
    const entries = fleet.value?.agents ?? []
    const members = fleet.value?.members ?? {}
    const names   = new Set(entries.map((e) => e.name))

    /*  whether a running agent is a member of the running fleet of this host (by its pid)  */
    const local   = (a: Agent) => a.host === fleet.value?.host && members[a.name] === a.pid
    const cards   = [
        ...entries.map((entry): AgentCard => {
            const pid   = members[entry.name]
            const agent = agentList.value.find((a) => local(a) && a.name === entry.name) ?? null
            const state = entry.section === "active" ?
                (pid === undefined ? "configured" : pid === null ? "restarting" : "running") :
                (pid === undefined ? "inactive" : "stopping")
            return { id: agent?.id ?? `fleet:${entry.name}`, name: entry.name, kind: entry.kind, state, agent, entry }
        }),
        ...agentList.value.filter((a) => !names.has(a.name) || !local(a)).map((agent): AgentCard => {
            const state = local(agent) ? "stopping" : "running"
            return { id: agent.id, name: agent.name, kind: agent.kind, state, agent, entry: null }
        })
    ]
    const rank = (card: AgentCard) => card.state === "inactive" ? 2 : card.state === "stopping" ? 1 : 0
    return cards.sort((a, b) => rank(a) - rank(b))
})
export const agentSelId = ref("")
export const agentCard  = computed(() =>
    agentCards.value.find((c) => c.id === agentSelId.value) ?? agentCards.value[0] ?? null)
export const agentSel   = computed(() => agentCard.value?.agent ?? null)
export const agentOp    = computed(() => agentSel.value ?? agentCard.value?.entry ?? null)
export const logEl      = ref<HTMLElement | null>(null)
export const logStick   = ref(true)

/*  the detail view of the agents view: whether it shows the definition of the selected agent
    instead of its log, the sources of the definition (as fetched for an agent, or the error of
    fetching them) with the index of the selected one, and the element of the scrolled definition
    text, where the sources are fetched while the definition is shown, and again whenever the
    fleet changes (as its files may have changed)  */
export type FleetSource = { label: string, text: string }
export const agentDef     = ref(false)
export const agentSources = shallowRef<{ name: string, sources: FleetSource[], error: string | null } | null>(null)
export const agentSource  = ref(0)
export const defEl        = ref<HTMLElement | null>(null)
let defSeq = 0
watch([ agentDef, () => agentCard.value?.name, fleet, view ], async () => {
    const name = agentCard.value?.name
    if (!agentDef.value || view.value !== "agents" || name === undefined)
        return
    const n   = ++defSeq
    const res = await api<{ sources: FleetSource[] }>(
        `/task-board/api/fleet/agent/${encodeURIComponent(name)}/definition`, undefined, true)
    if (n === defSeq)
        agentSources.value = res.error !== undefined ?
            { name, sources: [], error: res.error } : { name, sources: res.sources, error: null }
})

/*  select an agent, following the bottom of its log and showing the first source of its definition  */
export const selectAgent = (id: string) => {
    agentSelId.value  = id
    logStick.value    = true
    agentSource.value = 0
}

/*  step to the next source of the definition, around  */
export const stepSource = () => {
    const count = agentSources.value?.sources.length ?? 0
    if (count > 0 && agentSources.value?.name === agentCard.value?.name)
        agentSource.value = (Math.min(agentSource.value, count - 1) + 1) % count
}

/*  the bounds and the defaults of the share of the task plan against the chat (the same as
    "CHAT_SHARE_MIN", "CHAT_SHARE_MAX", and "CHAT_LAYOUT" of the terminal board)  */
export const SHARE_MIN = 0.1
export const SHARE_MAX = 0.9
export const SPLIT_DEFAULT: Split = { below: 0.55, beside: 0.5 }

/*  the surface state of the page, remembered per project in the browser storage, and hence
    shared by all boards of the project in this browser only (see the "storage" event), except
    the view, which each tab keeps on its own (in the session storage, initially the last view
    of any tab), where an invalid or unavailable stored state falls back to the default state  */
export const surface   = ref<Surface>({ view: "lanes", minimized: [], collapsed: [], heights: {}, titles: false, keys: true, standalone: true, beside: false, split: { ...SPLIT_DEFAULT } })
const surfaceKey   = (project: string) => `ase-task-board:surface:${project}`
const surfaceParse = (text: string | null): Surface => {
    const strings = (x: unknown) => Array.isArray(x) && x.every((e) => typeof e === "string") ? x : []
    const flag    = (x: unknown, fallback: boolean) => typeof x === "boolean" ? x : fallback
    const share   = (x: unknown, fallback: number) => typeof x === "number" && x >= SHARE_MIN && x <= SHARE_MAX ? x : fallback
    let s = {} as Partial<Record<keyof Surface, unknown>>
    try {
        const parsed: unknown = JSON.parse(text ?? "{}")
        if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed))
            s = parsed
    }
    catch {
        /*  invalid stored state  */
    }
    const heights = typeof s.heights === "object" && s.heights !== null && !Array.isArray(s.heights) ? s.heights : {}
    const split   = (typeof s.split === "object" && s.split !== null ? s.split : {}) as Partial<Record<keyof Split, unknown>>
    return {
        view:       viewOrder(true, true, true).find((v) => v === s.view) ?? "lanes",
        minimized:  strings(s.minimized),
        collapsed:  strings(s.collapsed),
        heights:    Object.fromEntries(Object.entries(heights)
            .filter((entry): entry is [ string, number ] => typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] > 0)),
        titles:     flag(s.titles, false),
        keys:       flag(s.keys, true),
        standalone: flag(s.standalone, true),
        beside:     flag(s.beside, false),
        split:      { below: share(split.below, SPLIT_DEFAULT.below), beside: share(split.beside, SPLIT_DEFAULT.beside) }
    }
}
const surfaceLoad  = (project: string): Surface => {
    try {
        const s    = surfaceParse(localStorage.getItem(surfaceKey(project)))
        const view = sessionStorage.getItem(surfaceKey(project))
        return { ...s, view: viewOrder(true, true, true).find((v) => v === view) ?? s.view }
    }
    catch {
        return surfaceParse(null)
    }
}
const surfaceSave  = (s: Surface) => {
    try {
        localStorage.setItem(surfaceKey(board.value?.project ?? ""), JSON.stringify(s))
        sessionStorage.setItem(surfaceKey(board.value?.project ?? ""), s.view)
    }
    catch {
        /*  not remembered  */
    }
}

/*  the derived values of the page  */
export const titles    = computed(() => surface.value.titles)

/*  the names of the agents busy with each task (kept as the previous value while unchanged,
    as the agents change on every heartbeat, which must not trigger the lanes)  */
export const working   = computed<Map<string, string[]>>((previous) => {
    const map = new Map<string, string[]>()
    for (const agent of agents.value?.agents ?? [])
        for (const id of agent.tasks)
            map.set(id, [ ...(map.get(id) ?? []), agent.name ])
    return previous !== undefined && JSON.stringify([ ...previous ]) === JSON.stringify([ ...map ]) ? previous : map
})

/*  the names of the known agents (kept as the previous value while unchanged, like above)  */
export const agentNames = computed<Set<string>>((previous) => {
    const set = new Set((agents.value?.agents ?? []).map((agent) => agent.name))
    return previous !== undefined && JSON.stringify([ ...previous ]) === JSON.stringify([ ...set ]) ? previous : set
})

/*  the badges of a task, shown on the left part of its top border (like in the TUI): the agents
    busy with it (marked "⚉"), else its assignee (if any), marked "⚉" if it is the name of a known
    agent and else "☺" (as a person), and the badges of all tasks of the lanes  */
type Badge = { icon: string, name: string }
export const badgesOf = (id: string, assignee: string): Badge[] => {
    const busy = working.value.get(id)
    if (busy !== undefined)
        return busy.map((name) => ({ icon: "⚉", name }))
    if (assignee === "")
        return []
    return [ { icon: agentNames.value.has(assignee) ? "⚉" : "☺", name: assignee } ]
}
export const badges = computed(() => {
    const map = new Map<string, Badge[]>()
    for (const g of board.value?.groups ?? [])
        for (const l of g.lanes)
            for (const c of l.cards) {
                const list = badgesOf(c.id, c.assignee)
                if (list.length > 0)
                    map.set(c.id, list)
            }
    return map
})

/*  a duration (in ms) in its coarsest unit, and the label of an agent (its name, with its differing kind)  */
export const agentDuration = (ms: number) => {
    const s = Math.max(0, Math.floor(ms / 1000))
    return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`
}
export const agentLabel = (agent: { name: string, kind: string }) =>
    agent.name !== agent.kind ? `${agent.name} (${agent.kind})` : agent.name

/*  tick the wall-clock every second while the agents view is shown, for the live
    age of the heartbeat of the selected agent (in its accounting pane)  */
export const agentNow = ref(Date.now())
let   agentTimer = null as ReturnType<typeof setInterval> | null
watch(view, (v) => {
    if (v === "agents" && agentTimer === null) {
        agentNow.value = Date.now()
        agentTimer = setInterval(() => { agentNow.value = Date.now() }, 1000)
    }
    else if (v !== "agents" && agentTimer !== null) {
        clearInterval(agentTimer)
        agentTimer = null
    }
}, { immediate: true })

/*  the local time at which the latest heartbeat of each agent was received (measured locally,
    as the clock of the agent relay may be skewed), for the heart of its card (filled for
    BEAT_SHOWN_MS after a heartbeat, else empty), where the heartbeats are recognized by their
    changed time stamps and a filled heart is re-rendered once it is due to be emptied (as the
    wall-clock tick alone would empty it too early or too late)  */
const BEAT_SHOWN_MS = 1000
const agentBeats = shallowRef(new Map<string, { beat: number, seen: number }>())
let   beatTimer  = null as ReturnType<typeof setTimeout> | null
watch(agents, (next) => {
    const at    = Date.now()
    const beats = new Map<string, { beat: number, seen: number }>()
    let   fresh = false
    for (const a of next?.agents ?? []) {
        const prev = agentBeats.value.get(a.id)
        if (prev !== undefined && prev.beat === a.beat)
            beats.set(a.id, prev)
        else {
            beats.set(a.id, { beat: a.beat, seen: at })
            fresh = true
        }
    }
    agentBeats.value = beats
    if (fresh) {
        agentNow.value = at
        if (beatTimer !== null)
            clearTimeout(beatTimer)
        beatTimer = setTimeout(() => { beatTimer = null; agentNow.value = Date.now() }, BEAT_SHOWN_MS)
    }
})
export const beatOf = (id: string) =>
    agentNow.value - (agentBeats.value.get(id)?.seen ?? 0) < BEAT_SHOWN_MS

/*  fall back to the lanes view once it is known that no agent relay is configured (for the agent
    graph view), resp. neither an agent relay nor a fleet configuration (for the agent logs
    view)  */
watch(() => [ agentsKnown.value, agents.value, fleet.value, view.value ], () => {
    const none = agentsKnown.value && agents.value === null
    if (none && (view.value === "flow" || (view.value === "agents" && fleet.value !== null && !fleet.value.exists)))
        setView("lanes")
})

/*  fall back to the lanes view once it is known that no pseudo-terminal sessions are enabled  */
watch(() => [ chatsKnown.value, chatsEnabled.value, view.value ], () => {
    if (chatsKnown.value && !chatsEnabled.value && view.value === "chats")
        setView("lanes")
})

/*  the agents merged into an agent card of the agent graph (the ones of its kind and mode),
    ordered by their start time, and showing the agents view with the first of them selected  */
export const flowAgents = (id: string): Agent[] =>
    (agents.value?.agents ?? []).filter((a) => `agent:${a.kind}:${a.mode ?? ""}` === id)
        .sort((a, b) => (a.started ?? a.since) - (b.started ?? b.since))
export const showFlowAgent = (id: string) => {
    const agent = flowAgents(id)[0]
    if (agent === undefined)
        return
    selectAgent(agent.id)
    setView("agents")
}

/*  the selected lane is grown to the full board only while it is neither
    minimized nor within a collapsed phase (else it shrinks back for good)  */
export const growable  = computed(() => {
    const group = board.value?.groups[sel.value.g]
    return group !== undefined && !surface.value.collapsed.includes(group.title)
        && !surface.value.minimized.includes(group.lanes[sel.value.l]?.status ?? "")
})
export const grown     = computed(() => grow.value && growable.value && view.value === "lanes")
watch(growable, (ok) => {
    if (!ok)
        grow.value = false
})

/*  determine the visible groups of the horizontally scrollable lanes view  */
export const updateScroll = () => {
    const el = boardEl.value
    if (el === null)
        return
    const groups  = [ ...el.querySelectorAll<HTMLElement>(".group") ]
    const visible = groups.map((g, i) => ({ g, i })).filter(({ g }) =>
        g.offsetLeft + g.offsetWidth > el.scrollLeft + 1 && g.offsetLeft < el.scrollLeft + el.clientWidth - 1)
    scroll.all  = visible.length === groups.length
    scroll.info = visible.length === 0 ? "" : `groups ${visible[0].i + 1}–${visible[visible.length - 1].i + 1} ` +
        `of ${groups.length}`
}
export const scrollBy = (left: number) =>
    boardEl.value?.scrollBy({ left, behavior: "smooth" })
watch([ board, view ], () => nextTick(updateScroll))

/*  load the dependency graph (laid out by the service)  */
export const renderGraph = async (background = false) => {
    const seq = ++graphSeq
    const res = await api<{ svg: string, stats: GraphStats }>(`/task-board/api/graph?filter=${encodeURIComponent(query)}` +
        `&titles=${surface.value.titles}&standalone=${surface.value.standalone}`, undefined, background)
    if (seq !== graphSeq)
        return
    graph.value = res.error !== undefined ? `<p class="warn">${res.error.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</p>` :
        res.svg !== "" ? res.svg : "<p class=\"mute\">(no tasks)</p>"
    graphStats.value = res.error !== undefined ? null : res.stats
}

/*  mark the edges of the selected node of a rendered graph (resp. agent graph), and draw them
    above all other edges (but still below the nodes), as the edges entering the same
    target share their last part, which would else be covered by a later unmarked edge  */
export const raiseEdges = (el: HTMLElement | null, id: string) => {
    const edges = [ ...(el?.querySelectorAll<SVGPathElement>("path.edge") ?? []) ]
    for (const e of edges)
        e.classList.toggle("sel", id !== "" && (e.dataset.from === id || e.dataset.to === id))
    const marked = edges.filter((e) => e.classList.contains("sel"))
    const anchor = edges.findLast((e) => !e.classList.contains("sel"))
    if (anchor !== undefined && marked.length > 0)
        anchor.after(...marked)
}

/*  load the agent graph (laid out by the service)  */
export const renderFlow = async (background = false) => {
    const seq = ++flowSeq
    const res = await api<{ svg: string, stats: FlowStats }>("/task-board/api/flow", undefined, background)
    if (seq !== flowSeq)
        return
    flow.value = res.error !== undefined ? `<p class="warn">${res.error.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</p>` :
        res.svg !== "" ? res.svg : "<p class=\"mute\">(no agents running)</p>"
    flowStats.value = res.error !== undefined ? null : res.stats
}

/*  load the statistics of the tasks (computed by the service)  */
export const loadStats = async (background = false) => {
    const seq = ++statsSeq
    const res = await api<BoardStats>(`/task-board/api/stats?filter=${encodeURIComponent(query)}&range=${statsRange.value}`, undefined, background)
    if (seq !== statsSeq)
        return
    statsError.value = res.error !== undefined ? res.error : null
    if (res.error === undefined)
        stats.value = res
}

/*  the time ranges of the statistics with their labels (for their buttons)  */
export const statsRanges: { range: StatsRange, label: string }[] = [
    { range: "total", label: "total" },
    { range: "30d",   label: "within last 30 days" },
    { range: "7d",    label: "within last 7 days" }
]

/*  select a time range of the statistics, resp. step to the previous or next one (without wrapping around)  */
export const selectStatsRange = (range: StatsRange) => {
    if (range === statsRange.value)
        return
    statsRange.value = range
    loadStats(true)
}
export const stepStatsRange = (delta: number) => {
    const k = statsRanges.findIndex((r) => r.range === statsRange.value) + delta
    if (k >= 0 && k < statsRanges.length)
        selectStatsRange(statsRanges[k].range)
}

/*  remember the scroll position of the document of the selected tab  */
const keepTabScroll = () => {
    const win = planEl.value?.contentWindow ?? null
    if (task.value !== null && win !== null)
        tabScrolls.set(tab.value, win.scrollY)
}

/*  open the dialog of a task, keeping the selected tab and the scroll
    positions of the tab documents when re-opening the same task (on changes),
    but never switching away from a task whose plan is being edited  */
export const openTask = async (id: string, background = false) => {
    if (editing.value !== null && editing.value.id !== id)
        return
    const seq = ++openSeq
    if (openId === id)
        keepTabScroll()
    else {
        tab.value = 0
        tabScrolls.clear()
    }
    openId = id
    const t = await api<Task>(`/task-board/api/task/${encodeURIComponent(id)}`, undefined, background)
    if (seq !== openSeq)
        return
    if (t.error !== undefined) {
        if (editing.value !== null)
            notice.value = { kind: "error", message: t.error }
        else if (watched !== null) {
            /*  the task viewer stays open, and shows the task again once it re-appears  */
            task.value       = null
            watchError.value = t.error
        }
        else
            closeTask()
        return
    }
    watchError.value = null

    /*  a change of the shown plan of the still open task replaces its diff (always
        in the background), any other task starts without a diff  */
    const prev = task.value?.id === id ? task.value : null
    let   diff = prev !== null ? taskDiff.value : null
    if (prev !== null && JSON.stringify(prev.plan) !== JSON.stringify(t.plan)) {
        const d = await api<{ doc: string }>("/task-board/api/diff", {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ before: prev.plan, after: t.plan })
        }, true)
        if (seq !== openSeq)
            return
        diff = d.error !== undefined ? null : d.doc
    }

    /*  replace the cached attachment documents only once the selected one is re-fetched  */
    const n   = Math.min(tab.value, t.tabs.length - 1)
    const doc = n > 0 ? await fetchTabDoc(id, n, background) : ""
    if (seq !== openSeq)
        return
    tabDocs.value  = n > 0 ? { [n]: doc } : {}
    taskDiff.value = diff
    task.value     = t
    tab.value      = n
    nextTick(updateTabScroll)
}

/*  drop the diff of the last change, so just the latest state of the task remains  */
export const clearDiff = () => {
    keepTabScroll()
    taskDiff.value = null
}

/*  re-open the dialog under another task id (or none) with the next board reload  */
export const reopenTask = (id: string | null) => {
    openId = id
}

/*  close the dialog of a task, after running the hooks registered
    for this (by the task plan editor, which stops editing)  */
const closeHooks = [] as (() => void)[]
export const onCloseTask = (hook: () => void) => {
    closeHooks.push(hook)
}
export const closeTask = () => {
    for (const hook of closeHooks)
        hook()
    openSeq++
    openId         = null
    task.value     = null
    taskDiff.value = null
}

/*  fetch the document of an attachment tab, or load it into the cache
    (the task plan tab has its document already)  */
const fetchTabDoc = async (id: string, n: number, background = false): Promise<string> => {
    const d = await api<{ doc: string }>(`/task-board/api/task/${encodeURIComponent(id)}/attachment/${n - 1}/doc`, undefined, background)
    return d.error !== undefined ? `<p class="warn">${d.error.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</p>` : d.doc
}
const loadTab = async (n: number) => {
    if (n === 0 || task.value === null || tabDocs.value[n] !== undefined)
        return
    const id  = task.value.id
    const doc = await fetchTabDoc(id, n)
    if (task.value?.id === id)
        tabDocs.value[n] = doc
}

/*  select a tab of the task dialog, scrolled into the visible part of the tab bar  */
export const selectTab = async (n: number) => {
    if (task.value === null || editing.value !== null || n < 0 || n >= task.value.tabs.length || n === tab.value)
        return
    keepTabScroll()
    tab.value = n
    nextTick(() => tabsEl.value?.children[n]?.scrollIntoView({ block: "nearest", inline: "nearest" }))
    await loadTab(n)
}

/*  determine whether further tabs are hidden on the left or right side of the tab bar  */
export const updateTabScroll = () => {
    const el = tabsEl.value
    if (el === null)
        return
    tabScroll.less = el.scrollLeft > 1
    tabScroll.more = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

/*  (re)load the board model, in the background on a change of the task store (without busy popup)  */
export const reload = async (background = false) => {
    const seq  = ++reloadSeq
    if (reloadTimer !== null) {
        clearTimeout(reloadTimer)
        reloadTimer = null
    }
    const data = await api<Board>(`/task-board/api/board?filter=${encodeURIComponent(query)}`, undefined, background)
    if (seq !== reloadSeq)
        return
    if (data.error !== undefined) {
        /*  a failed background reload (like on a transient lock contention of the
            task store) keeps the last board and is retried with a backoff first  */
        if (background && board.value !== null && reloadFails < 4) {
            reloadTimer = setTimeout(() => { reload(true) }, 500 * 2 ** reloadFails++)
            return
        }
        boardError.value = data.error
        return
    }
    reloadFails = 0
    boardError.value = null

    /*  start in the remembered surface state on the first load (the task viewer shows no view at all)  */
    if (board.value === null) {
        surface.value = surfaceLoad(data.project)
        if (watched === null)
            view.value = surface.value.view
    }
    board.value = data
    if (view.value === "graph")
        await renderGraph(background)
    else if (view.value === "flow")
        await renderFlow(background)
    else if (view.value === "stats")
        await loadStats(background || stats.value !== null)
    if (openId !== null)
        await openTask(openId, background)
}

/*  apply the filter query debounced while typing (as each change
    re-fetches the board), or immediately when it is cleared  */
let filterTimer: ReturnType<typeof setTimeout> | null = null
watch(filter, (value) => {
    if (filterTimer !== null)
        clearTimeout(filterTimer)
    filterTimer = setTimeout(() => {
        filterTimer = null
        query = value
        reload()
    }, value === "" ? 0 : 250)
})
export const clearFilter = () => {
    filter.value = ""
    filterEl.value?.blur()
}

/*  apply a changed surface state: remember an own one, resp. take over one changed by another
    board of this browser except its view (as each tab keeps its own view), and re-lay out
    the graph if the showing of titles or standalone tasks changed  */
const applySurface = (s: Surface, own: boolean) => {
    const relayout = surface.value.titles !== s.titles || surface.value.standalone !== s.standalone
    surface.value = own ? s : { ...s, view: surface.value.view }
    if (own)
        surfaceSave(s)
    if (relayout && view.value === "graph")
        renderGraph()
}

/*  apply the surface state changed by another board of the project in this browser  */
const onStorage = (ev: StorageEvent) => {
    if (board.value !== null && ev.key === surfaceKey(board.value.project))
        applySurface(surfaceParse(ev.newValue), false)
}

/*  toggle a minimized lane, a collapsed phase (resp. multiple at once, all removed if all are
    listed already, else all missing ones added), or the showing of task titles, key hints, or standalone tasks,
    or the place of the chat in the task dialog (beside instead of below the task plan)  */
export const toggle = (list: "minimized" | "collapsed" | "titles" | "keys" | "standalone" | "beside", entry: string | string[]) => {
    const s = { ...surface.value }
    if (list === "titles" || list === "keys" || list === "standalone" || list === "beside")
        s[list] = !s[list]
    else {
        const entries = Array.isArray(entry) ? entry : [ entry ]
        const items   = s[list]
        s[list] = entries.every((e) => items.includes(e)) ?
            items.filter((e) => !entries.includes(e)) :
            [ ...items, ...entries.filter((e) => !items.includes(e)) ]
    }
    applySurface(s, true)
}

/*  set the share of the task plan in the task dialog with the chat below resp. beside it (within
    the bounds of a share), applied right away and remembered like the height weights of lanes  */
export const setSplit = (place: keyof Split, share: number) => {
    applySurface({ ...surface.value, split: { ...surface.value.split, [place]: share } }, true)
}

/*  set (resp. with null reset) the height weights of lanes, applied right away
    and remembered for all open and newly opened web boards of this browser  */
export const setHeights = (entries: Record<string, number | null>) => {
    const heights = Object.fromEntries(Object.entries({ ...surface.value.heights, ...entries })
        .filter((entry): entry is [ string, number ] => entry[1] !== null))
    applySurface({ ...surface.value, heights }, true)
}

/*  the lane weights shown instead of the persisted ones (while dragging a grip, resp. snapping a
    lane), the shown weight of a lane, and the stop of a running snapping (keeping the shown weights)  */
export const lanePreview = ref<Record<string, number> | null>(null)
export const shownWeight = (lane: Lane): number => lanePreview.value?.[lane.status] ?? laneWeight(surface.value, lane)
let snapFrame = 0
export const stopSnap = () => {
    cancelAnimationFrame(snapFrame)
}

/*  the pixel geometry of a lane for resizing it against its neighbor lane (see "resizeLane"): the
    shown weights of its phase, the offset of its border to the neighbor lane from the phase top, the
    direction of this border (1 for its bottom, -1 for its top), and the heights of all maximized lanes  */
export type LaneGeometry = { weights: number[], edge: number, sign: number, px: number }
export const laneGeometry = (g: number, l: number): LaneGeometry | null => {
    const group = board.value?.groups[g]
    const phase = boardEl.value?.querySelectorAll<HTMLElement>(":scope > .group")[g]
    const lane  = phase?.querySelectorAll<HTMLElement>(":scope > .lane")[l]
    if (group === undefined || phase === undefined || lane === undefined)
        return null
    const lower = group.lanes.some((it, i) => i > l && !surface.value.minimized.includes(it.status))
    const box   = lane.getBoundingClientRect()
    const px    = [ ...phase.querySelectorAll<HTMLElement>(":scope > .lane:not(.min)") ].reduce((n, el) => n + el.clientHeight, 0)
    if (px <= 0)
        return null
    return {
        weights: group.lanes.map(shownWeight),
        edge:    (lower ? box.bottom : box.top) - phase.getBoundingClientRect().top,
        sign:    lower ? 1 : -1,
        px
    }
}

/*  resize a lane against its neighbor lane by moving the border of its geometry by pixels (positive
    grows it), snapped onto a grid of 30px from the phase top (rounding halves into the direction of
    the move, to align lanes across phases), persisted right away, and shown in a smooth transition of
    250ms with a sine easing from the shown weights (answering whether the lane could be resized)  */
export const snapLane = (g: number, l: number, geom: LaneGeometry, dy: number): boolean => {
    const group = board.value?.groups[g]
    if (group === undefined)
        return false
    const move    = geom.sign * dy
    const target  = (geom.edge + move) / 30
    const snapped = (move >= 0 ? Math.round(target) : -Math.round(-target)) * 30
    const entries = resizeLane(group.lanes, geom.weights, surface.value.minimized, l, geom.sign * (snapped - geom.edge) / geom.px)
    if (entries === null)
        return false
    const from = group.lanes.map(shownWeight)
    stopSnap()
    setHeights(entries)
    const to    = group.lanes.map((lane) => laneWeight(surface.value, lane))
    const start = performance.now()
    const step  = (now: number) => {
        const t = Math.min(1, (now - start) / 250)
        const e = (1 - Math.cos(Math.PI * t)) / 2
        lanePreview.value = t >= 1 ? null :
            Object.fromEntries(group.lanes.map((lane, i) => [ lane.status, from[i] + (to[i] - from[i]) * e ]))
        snapFrame = t >= 1 ? 0 : requestAnimationFrame(step)
    }
    snapFrame = requestAnimationFrame(step)
    return true
}

/*  cycle (forward or backward) through the views: lanes, graph, stats, and (with an agent relay or
    a fleet configuration) agents, and (with an agent relay) flow, and (with enabled
    pseudo-terminal sessions) chats  */
export const cycleView = (back = false) => {
    const views = viewOrder(agents.value !== null, fleetExists.value, chatsEnabled.value)
    setView(views[(views.indexOf(view.value) + (back ? views.length - 1 : 1)) % views.length])
}

/*  show one of the lanes, the graph, the stats, the agents, the flow, and the chats view  */
const showView = (v: View) => {
    view.value = v
    if (v !== "lanes" && drag.value !== null) {
        if (drag.value.key === true)
            notify(`moving task "${drag.value.id}" cancelled`)
        drag.value = null
    }
    if (v === "graph")
        renderGraph()
    else if (v === "flow")
        renderFlow()
    else if (v === "stats")
        loadStats(stats.value !== null)
}

/*  switch between the views, remembered for all open and newly opened web boards of this browser  */
export const setView = (v: View) => {
    showView(v)
    applySurface({ ...surface.value, view: v }, true)
}

/*  the connection to the service: change event stream, keep-alive timer, and reconnect timer  */
let events: EventSource | null = null
let ping: ReturnType<typeof setInterval> | null = null
let retry: ReturnType<typeof setTimeout> | null = null

/*  the connection state to the service (the web server), and the kind
    and connection state of the task store, as reported by the service  */
export const online = ref(false)
export const store  = ref<{ kind: "local" | "remote", connected: boolean } | null>(null)

/*  open the change event stream, which the browser re-opens itself after a
    connection loss, except after a failed (re-)connect, where it is re-created
    here; a re-opened stream reloads the board, as changes may have been missed, and
    drops the known agent log lines, as the service passes all of them again  */
const connect = () => {
    events = new EventSource(`/task-board/events${auth !== null ? `?cap=${auth.events}` : ""}`)
    events.addEventListener("open", () => {
        online.value    = true
        agentLogs.value = new Map()
        if (board.value !== null)
            reload(true)
    })
    events.addEventListener("error", () => {
        online.value = false
        if (events?.readyState === EventSource.CLOSED) {
            events.close()
            retry = setTimeout(connect, 5 * 1000)
        }
    })
    events.addEventListener("change", () => reload(true))
    events.addEventListener("store", (ev) => { store.value = JSON.parse((ev as MessageEvent<string>).data) as typeof store.value })
    events.addEventListener("agents", (ev) => {
        applyAgents(JSON.parse((ev as MessageEvent<string>).data) as Agents | null)
        agentsKnown.value = true
        if (view.value === "flow")
            renderFlow(true)
    })
    events.addEventListener("fleet", (ev) => { fleet.value = JSON.parse((ev as MessageEvent<string>).data) as Fleet })
    events.addEventListener("logs", (ev) => applyAgentLogs(JSON.parse((ev as MessageEvent<string>).data) as AgentLogs))
    events.addEventListener("chats", (ev) => {
        const chats = JSON.parse((ev as MessageEvent<string>).data) as { enabled: boolean, names: string[] }
        chatsEnabled.value = chats.enabled
        chatNames.value    = chats.names
        chatsKnown.value   = true
    })
}

/*  start the connection to the service: the change event stream, and the
    keep-alive, which also notices a lost service while no events arrive
    (plus the surface state changes of the other boards of this browser)  */
export const startService = () => {
    connect()
    window.addEventListener("storage", onStorage)
    ping = setInterval(async () => {
        const result = await api("/task-board/api/ping", undefined, true)
        online.value = result.error === undefined && events?.readyState === EventSource.OPEN
    }, 15 * 1000)
}

/*  stop the connection to the service and all timers of the model  */
export const stopService = () => {
    events?.close()
    window.removeEventListener("storage", onStorage)
    if (retry !== null)
        clearTimeout(retry)
    if (ping !== null)
        clearInterval(ping)
    if (filterTimer !== null)
        clearTimeout(filterTimer)
    if (busyTimer !== null)
        clearInterval(busyTimer)
    if (agentTimer !== null)
        clearInterval(agentTimer)
    if (beatTimer !== null)
        clearTimeout(beatTimer)
    if (reloadTimer !== null)
        clearTimeout(reloadTimer)
    if (errorTimer !== null)
        clearTimeout(errorTimer)
    notifyStop()
    stopSnap()
}

