/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { ofetch }                           from "ofetch"
import { Agent, fetch as undiciFetch }      from "undici"

import type Log                             from "./ase-lib-log.js"
import { serviceEnsure, SERVICE_HOST, serviceAuth } from "./ase-service.js"
import { boardFromWire, TaskConflict }      from "./ase-task-board-core.js"
import type { Board, BoardWire, StoreState, AgentsState } from "./ase-task-board-core.js"
import type { Stats, StatsRange }           from "./ase-task-board-stats.js"
import type { TaskLifecycle }               from "./ase-task-format.js"
import type { PaletteColors }               from "./ase-task-board-tui-style.js"
import { appendLines }                      from "./ase-agent-relay-core.js"
import type { AgentPresence, AgentLine }    from "./ase-agent-relay-core.js"
import type { ChatVoiceKey }                from "./ase-chat-buttons.js"
import type { ChatVoiceMode }               from "./ase-chat-dictation.js"

/*  the timeout of a request (generous, as e.g. the statistics load all plans of a remote
    task store), and the minimum and maximum delay of the reconnection of the event stream
    (doubled on each failed connection attempt in a row)  */
const REQUEST_MS       = 2 * 60 * 1000
const RECONNECT_MIN_MS = 2 * 1000
const RECONNECT_MAX_MS = 30 * 1000

/*  the board model as served: the board, the lifecycle model, and the project id  */
export type BoardModel = { board: Board, lifecycle: TaskLifecycle, project: string }

/*  the key bindings of the task plan editor of the terminal board ("board.tui.editor.keymap")  */
export type EditorKeymap = "default" | "vim" | "emacs"

/*  an attachment of a task plan and the parts of a task plan (its frontmatter keys,
    its body, and its attachments), as served  */
export type TaskAttachment = { type: string, desc: string, created?: string, modified?: string, file?: string, data?: string }
export type TaskParts      = { keys: Map<string, string>, body: string, atts: TaskAttachment[], sketchable: boolean }

/*  the board chats, as pushed by the service: whether its pseudo-terminal sessions are enabled,
    and the names of the running board chats, in the order of their start  */
export type BoardChats = { enabled: boolean, names: string[] }

/*  the handlers of the event stream of the service: a change of the task store (resp. a
    reconnection, as changes may have been missed meanwhile), the kind and connection state
    of the task store, the agents passed by the agent relay (null without an agent relay), the
    board chats, and the connection state of the event stream itself  */
export type BoardEvents = {
    change: () => void
    store:  (state: StoreState) => void
    agents: (state: AgentsState | null) => void
    chats:  (state: BoardChats) => void
    online: (online: boolean) => void
}

/*  the response of a request: its HTTP status and its JSON data (with the error message of a failure)  */
type Reply<T> = { status: number, data: Partial<T> & { error?: string } }

/*  a started chat: the key of its pseudo-terminal session, and the language, mode, and key of its
    voice dictation (null for none)  */
export type ChatDictation = { language: string, mode: ChatVoiceMode, key: ChatVoiceKey }
export type ChatSession   = { key: string, voice: ChatDictation | null }

/*  the client of the board API of the ASE service of the project (see
    "ase-task-board-web-server"), through which the terminal boards access the task
    store and the agent relay, exactly like the web boards  */
export class BoardClient {
    private origin  = ""
    private base    = ""
    private headers = {} as Record<string, string>
    private constructor (private log: Log) {}

    /*  connect to the ASE service of the project, starting it on demand, and check it serves
        the board (a service running other ASE code is only warned about, as restarting it
        would break the MCP connections of all agent sessions using it)  */
    static async connect (log: Log): Promise<BoardClient> {
        const client = new BoardClient(log)
        await client.resolve()
        const res = await client.call<{ build: string }>("GET", "/api/ping")
        if (res.status !== 200)
            throw client.failure(res)
        const { BOARD_BUILD } = await import("./ase-task-board-web-server.js")
        if (res.data.build !== BOARD_BUILD)
            log.write("warning", "board: ASE service runs other ASE code " +
                "(restart it with \"ase service stop\" once no agent session uses it)")
        return client
    }

    /*  resolve (and start on demand) the ASE service of the project, as its port and token
        change once it is restarted  */
    private async resolve (): Promise<void> {
        const { port, token } = await serviceEnsure(this.log, "board")
        this.origin  = `http://${SERVICE_HOST}:${port}`
        this.base    = `${this.origin}/task-board`
        this.headers = serviceAuth(token)
    }

    /*  a request to the board API (resp. with <root>, to another route of the service, like the
        task chat), resolving its HTTP status and JSON data, where a missing route (answered by
        hapi itself, i.e. with a status code in its data) means older ASE code  */
    private async call<T> (method: "GET" | "POST" | "PUT" | "DELETE", route: string, body?: Record<string, unknown>, root = false): Promise<Reply<T>> {
        type Data = Partial<T> & { error?: string, statusCode?: number }
        const res = await ofetch.raw<Data>(`${root ? this.origin : this.base}${route}`, {
            method, headers: this.headers, body, ignoreResponseError: true, timeout: REQUEST_MS
        }).catch((err: unknown) => {
            throw new Error("board: ASE service not reachable", { cause: err })
        })
        const data: Data = res._data ?? {} as Data
        if (res.status === 404 && typeof data.statusCode === "number")
            throw new Error("board: ASE service runs older ASE code without this board functionality " +
                "(restart it with \"ase service stop\" once no agent session uses it)")
        if (res.status === 401)
            throw new Error("board: ASE service rejects the token")
        return { status: res.status, data }
    }

    /*  the error of a failed request  */
    private failure (res: Reply<unknown>): Error {
        return new Error(res.data.error ?? `ASE service failed (HTTP status ${res.status})`)
    }

    /*  the data of a request, which has to succeed  */
    private async data<T> (method: "GET" | "POST" | "PUT" | "DELETE", route: string, body?: Record<string, unknown>): Promise<T> {
        const res = await this.call<T>(method, route, body)
        if (res.status !== 200)
            throw this.failure(res)
        return res.data as T
    }

    /*  the route of a task  */
    private static task (id: string): string {
        return `/api/task/${encodeURIComponent(id)}`
    }

    /*  the board model  */
    async model (): Promise<BoardModel> {
        const model = await this.data<{ board: BoardWire, lifecycle: TaskLifecycle, project: string }>("GET", "/api/model")
        return { board: boardFromWire(model.board), lifecycle: model.lifecycle, project: model.project }
    }

    /*  the users of "project.users" and the current user  */
    async users (): Promise<{ users: string[], self: string }> {
        return this.data("GET", "/api/users")
    }

    /*  the colors of the terminal boards (null for the default color of the terminal)  */
    async tuiColors (): Promise<PaletteColors> {
        return this.data("GET", "/api/tui-colors")
    }

    /*  the statistics of the tasks matching a filter query within a time range  */
    async stats (filter: string, range: StatsRange): Promise<Stats> {
        return this.data("GET", `/api/stats?${new URLSearchParams({ filter, range }).toString()}`)
    }

    /*  the parts of a task plan (null if not existing)  */
    async parts (id: string): Promise<TaskParts | null> {
        const res = await this.call<{ keys: [ string, string ][], body: string, atts: TaskAttachment[], sketchable: boolean }>("GET", `${BoardClient.task(id)}/parts`)
        if (res.status === 404)
            return null
        if (res.status !== 200)
            throw this.failure(res)
        return { keys: new Map(res.data.keys), body: res.data.body ?? "", atts: res.data.atts ?? [], sketchable: res.data.sketchable === true }
    }

    /*  the file content of an attachment of a task plan (null if not existing)  */
    async attachment (id: string, n: number): Promise<Buffer | null> {
        return this.bytes(`${BoardClient.task(id)}/attachment/${n}`)
    }

    /*  the raw content of a route of the board API (null if not existing)  */
    private async bytes (route: string): Promise<Buffer | null> {
        const res = await ofetch.raw<ArrayBuffer, "arrayBuffer">(`${this.base}${route}`, {
            headers: this.headers, responseType: "arrayBuffer", ignoreResponseError: true, timeout: REQUEST_MS
        }).catch((err: unknown) => {
            throw new Error("board: ASE service not reachable", { cause: err })
        })
        if (res.status === 404)
            return null
        const data = Buffer.from(res._data ?? new ArrayBuffer(0))
        if (res.status !== 200) {
            let error = `ASE service failed (HTTP status ${res.status})`
            try {
                error = (JSON.parse(data.toString("utf8")) as { error?: string }).error ?? error
            }
            catch {
                /*  keep the generic error  */
            }
            throw new Error(error)
        }
        return data
    }

    /*  the text of a task plan with its entity tag and the editor key bindings (null if not existing)  */
    async source (id: string): Promise<{ text: string, tag: string, keymap: EditorKeymap } | null> {
        const res = await this.call<{ text: string, base: string, keymapTUI: EditorKeymap }>("GET", `${BoardClient.task(id)}/source`)
        if (res.status === 404)
            return null
        if (res.status !== 200)
            throw this.failure(res)
        return { text: res.data.text ?? "", tag: res.data.base ?? "", keymap: res.data.keymapTUI ?? "default" }
    }

    /*  save an edited task plan, conditionally on its entity tag (throwing a TaskConflict
        if changed or deleted meanwhile), resolving its resulting id (on a rename) and a warning  */
    async save (id: string, text: string, tag: string): Promise<{ id: string, warning: string }> {
        const res = await this.call<{ id: string, warning: string, base: string | null }>("POST", `${BoardClient.task(id)}/source`, { text, base: tag })
        if (res.status === 409)
            throw new TaskConflict(id, res.data.base ?? null)
        if (res.status !== 200)
            throw this.failure(res)
        return { id: res.data.id ?? id, warning: res.data.warning ?? "" }
    }

    /*  create a task plan under a new id, resolving a warning  */
    async create (id: string, text: string): Promise<string> {
        return (await this.data<{ warning: string }>("PUT", `${BoardClient.task(id)}/source`, { text })).warning ?? ""
    }

    /*  delete a task plan, resolving whether it existed  */
    async remove (id: string): Promise<boolean> {
        const res = await this.call<{ ok: boolean }>("DELETE", BoardClient.task(id))
        if (res.status === 404)
            return false
        if (res.status !== 200)
            throw this.failure(res)
        return true
    }

    /*  move a task to another lifecycle state  */
    async move (id: string, status: string): Promise<{ from: string, to: string }> {
        return this.data("POST", "/api/move", { id, status })
    }

    /*  assign a task ("me" for the current user, and empty or "none" to unassign it),
        resolving the previous and the new assignee, and a warning about an unknown assignee  */
    async assign (id: string, assignee: string): Promise<{ from: string, to: string, warning: string }> {
        return this.data("POST", "/api/assign", { id, assignee })
    }

    /*  the prompt of the most recent failed edit request of a task (else empty)  */
    async editPrompt (id: string): Promise<string> {
        return (await this.data<{ prompt: string }>("GET", `${BoardClient.task(id)}/edit`)).prompt
    }

    /*  request a task by a prompt under a request name ("edit" for an edit request)  */
    async request (id: string, name: string, prompt: string): Promise<void> {
        await this.data("POST", `${BoardClient.task(id)}/request`, { name, prompt })
    }

    /*  the pre-filled text of a new task, with the editor key bindings  */
    async newText (): Promise<{ text: string, keymap: EditorKeymap }> {
        const data = await this.data<{ text: string, keymapTUI?: EditorKeymap }>("GET", "/api/new")
        return { text: data.text, keymap: data.keymapTUI ?? "default" }
    }

    /*  start the chat about a task at a terminal size (unless it runs already), like the web
        board, with the agent tool of "$ASE_TOOL" (if set, else the one of the service), resolving
        the key of its pseudo-terminal session, and its voice dictation (if any)  */
    async chatStart (id: string, size: { cols: number, rows: number }): Promise<ChatSession> {
        const tool = process.env.ASE_TOOL ?? ""
        return this.chatSession(`/task-chat/${encodeURIComponent(id)}`, { ...size, ...(tool !== "" ? { tool } : {}) })
    }

    /*  open the sketch of a task (see "ase-task-sketch") on its last page (else on a new empty page),
        resolving the URL of its editor and the tab of its pages  */
    async sketchOpen (id: string): Promise<{ url: string, tab: number }> {
        return this.data<{ url: string, tab: number }>("POST", `${BoardClient.task(id)}/sketch`, {})
    }

    /*  get the content of a file of a task (null if not existing), add (resp. replace) it, and delete
        it, resolving whether it existed (see "ase-task-file")  */
    async fileGet (id: string, name: string): Promise<Buffer | null> {
        return this.bytes(`${BoardClient.task(id)}/file/${encodeURIComponent(name)}`)
    }
    async filePut (id: string, name: string, content: Buffer, replace: boolean): Promise<void> {
        const res = await ofetch.raw<{ error?: string }>(`${this.base}${BoardClient.task(id)}/file/${encodeURIComponent(name)}`, {
            method: replace ? "PUT" : "POST", headers: { ...this.headers, "Content-Type": "application/octet-stream" },
            body: content, ignoreResponseError: true, timeout: REQUEST_MS
        }).catch((err: unknown) => {
            throw new Error("board: ASE service not reachable", { cause: err })
        })
        if (res.status !== 200)
            throw new Error(res._data?.error ?? `ASE service failed (HTTP status ${res.status})`)
    }
    async fileDelete (id: string, name: string): Promise<boolean> {
        const res = await this.call<{ ok: boolean }>("DELETE", `${BoardClient.task(id)}/file/${encodeURIComponent(name)}`)
        if (res.status === 404)
            return false
        if (res.status !== 200)
            throw this.failure(res)
        return true
    }

    /*  start the board chat of a name at a terminal size (unless it runs already), like the web
        board, always with Claude, resolving the same as "chatStart"  */
    async boardChatStart (name: string, size: { cols: number, rows: number }): Promise<ChatSession> {
        return this.chatSession(`/board-chat/${encodeURIComponent(name)}`, size)
    }

    /*  start a chat by a route of the service, resolving the same as "chatStart"  */
    private async chatSession (route: string, body: Record<string, unknown>): Promise<ChatSession> {
        const res = await this.call<{
            url: string, voice: string, voiceMode: ChatVoiceMode, voiceKey: ChatVoiceKey | null, microphone?: string
        }>("POST", route, body, true)
        if (res.status !== 200)
            throw this.failure(res)
        const m = /^\/pty\/([^/?]+)\/attach/.exec(res.data.url ?? "")
        if (m === null)
            throw new Error("chat: ASE service answered no session")

        /*  no dictation with the microphone of the browser, which only the web board has  */
        const { voice, voiceMode, voiceKey, microphone } = res.data
        return {
            key:   decodeURIComponent(m[1]),
            voice: voice && voiceKey && microphone === undefined ? { language: voice, mode: voiceMode ?? "tap", key: voiceKey } : null
        }
    }

    /*  subscribe to the event stream of the service, re-opening it after a connection loss
        (re-resolving the service, as it may have been restarted), and assembling the agents
        out of their pushed presence and their pushed processing log lines; returns a function
        to unsubscribe  */
    subscribe (on: BoardEvents): () => void {
        /*  the dispatcher of the event stream, without a body timeout, as the stream is silent while nothing changes  */
        const dispatcher = new Agent({ bodyTimeout: 0 })
        let stopped = false
        let abort: AbortController | null = null
        let timer:  ReturnType<typeof setTimeout> | null = null
        let delay   = RECONNECT_MIN_MS

        /*  the pushed presence of the agents (undefined until pushed) and their processing log lines  */
        type Presence = { connected: boolean, agents: Omit<AgentPresence, "recent">[] } | null
        let presence: Presence | undefined
        let logs = new Map<string, AgentLine[]>()
        const agents = () => {
            if (presence !== undefined)
                on.agents(presence === null ? null : {
                    connected: presence.connected,
                    agents:    presence.agents.map((agent) => ({ ...agent, recent: logs.get(agent.id) ?? [] }))
                })
        }

        /*  dispatch an event of the stream  */
        const dispatch = (event: string, data: string) => {
            if (event === "change")
                on.change()
            else if (event === "store")
                on.store(JSON.parse(data) as StoreState)
            else if (event === "agents") {
                presence = JSON.parse(data) as Presence
                const present = new Set(presence?.agents.map((agent) => agent.id) ?? [])
                logs = new Map([ ...logs ].filter(([ id ]) => present.has(id)))
                agents()
            }
            else if (event === "logs") {
                const delta = JSON.parse(data) as Record<string, { reset: boolean, lines: AgentLine[] }>
                for (const [ id, { reset, lines } ] of Object.entries(delta))
                    logs.set(id, reset ? lines : appendLines(logs.get(id) ?? [], lines))
                agents()
            }
            else if (event === "chats")
                on.chats(JSON.parse(data) as BoardChats)
        }

        /*  run the event stream until it is lost, then schedule its re-opening,
            where a re-opened stream reports a change, as changes may have been missed,
            and drops the known processing log lines, as the service passes all of them again  */
        const run = async (): Promise<void> => {
            abort = new AbortController()
            let opened = false
            try {
                const res = await undiciFetch(`${this.base}/events`, { headers: this.headers, signal: abort.signal, dispatcher })
                if (res.status !== 200 || res.body === null) {
                    await res.body?.cancel()
                    throw new Error(`ASE service refused the event stream (HTTP status ${res.status})`)
                }
                opened = true
                delay  = RECONNECT_MIN_MS
                logs   = new Map()
                on.online(true)
                on.change()
                const decoder = new TextDecoder()
                let buffer = ""
                for await (const chunk of res.body) {
                    buffer += decoder.decode(chunk, { stream: true })
                    let end: number
                    while ((end = buffer.indexOf("\n\n")) >= 0) {
                        const block = buffer.slice(0, end)
                        buffer = buffer.slice(end + 2)
                        let event = "message"
                        const data = [] as string[]
                        for (const line of block.split("\n")) {
                            const m = /^(event|data): ?(.*)$/.exec(line)
                            if (m !== null && m[1] === "event")
                                event = m[2]
                            else if (m !== null)
                                data.push(m[2])
                        }
                        if (data.length > 0) {
                            try {
                                dispatch(event, data.join("\n"))
                            }
                            catch (err: unknown) {
                                this.log.write("warning", `board: invalid "${event}" event: ${err instanceof Error ? err.message : String(err)}`)
                            }
                        }
                    }
                }
            }
            catch (err: unknown) {
                if (!stopped && opened)
                    this.log.write("warning", `board: event stream of ASE service lost: ${err instanceof Error ? err.message : String(err)}`)
            }
            if (stopped)
                return
            on.online(false)
            timer = setTimeout(() => {
                timer = null
                this.resolve().catch((err: unknown) => {
                    this.log.write("debug", `board: ASE service not available: ${err instanceof Error ? err.message : String(err)}`)
                }).finally(() => {
                    if (!stopped)
                        run().catch(() => {})
                })
            }, delay)
            delay = Math.min(delay * 2, RECONNECT_MAX_MS)
        }
        run().catch(() => {})
        return () => {
            stopped = true
            abort?.abort()
            if (timer !== null)
                clearTimeout(timer)
            dispatcher.close().catch(() => {})
        }
    }
}

