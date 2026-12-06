/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import fs                             from "node:fs"
import path                           from "node:path"
import type { IncomingMessage }       from "node:http"
import type { Duplex }                from "node:stream"
import { createRequire }              from "node:module"

import { WebSocket, WebSocketServer } from "ws"
import type * as NodePty              from "node-pty"
import type { IPty }                  from "node-pty"

import type Log                       from "./ase-lib-log.js"
import { chatIdleMax }                from "./ase-config-schema.js"

/*  the shared pseudo-terminal sessions, each running a program in a pseudo-terminal of the
    optional dependency "node-pty", keyed by an opaque string, kept running while detached until
    they are idle, and shared by all clients attached to them over a (by the caller already
    authenticated) WebSocket, where a binary frame to a client is output of the program (the
    retained part replayed on attaching), a text frame to a client is { type: "exit", code } resp.
    { type: "error", message }, and a text frame from a client is { type: "input", data } resp.
    { type: "resize", cols, rows }, and where the terminal of a session has the smallest size of
    all its clients (as in tmux)  */

/*  the limits of the sessions: the replayed output (the screen plus a long scrollback, as the data
    of an inline image is sent only once), the not yet sent data of a client (a full replay plus a
    margin, beyond which it cannot keep up), the size of a message of a client (a pasted text),
    the running sessions, the clients of a session, and the terminal size  */
const HISTORY_MAX  = 4 * 1024 * 1024
const BUFFER_MAX   = 8 * 1024 * 1024
const PAYLOAD_MAX  = 1024 * 1024
const SESSIONS_MAX = 16
const CLIENTS_MAX  = 8
export const SIZE_MAX = 1000

/*  the smallest size of a client that counts (a hidden or detaching emulator reports a tiny one,
    which the program would redraw its screen for), and the delay of the second step of a forced
    redraw of the program  */
const SIZE_MIN_COLS = 20
const SIZE_MIN_ROWS = 5
const REDRAW_MS     = 100

/*  the maximum idle minutes of a session (the one of a detachable chat)  */
export const IDLE_MAX = chatIdleMax

/*  the interval of the keepalive pings of the clients, the time without a client after which an
    ended session is forgotten, the grace period of a program between its hangup and its forced
    end, and the interval of re-checking an idle session whose program is still working  */
const PING_MS  = 15 * 1000
const ENDED_MS = 30 * 60 * 1000
const KILL_MS  = 5 * 1000
const BUSY_MS  = 15 * 1000

/*  the longest a started session waits for a client to tell its terminal size before its program starts  */
const START_MS = 5 * 1000

/*  whether the optional dependency "node-pty" is installed (without loading it)  */
export const ptyInstalled = (): boolean => {
    try {
        createRequire(import.meta.url).resolve("node-pty/package.json")
        return true
    }
    catch {
        return false
    }
}

/*  the environment of a program in a terminal emulator of ASE (the task chat of the web board and
    the panes of the terminal board): without the identity of the terminal which launched ASE,
    and with all colors (as all these emulators are emulating xterm)  */
export const ptyTermEnv = (env: Record<string, string | undefined>): Record<string, string> => {
    const foreign = [ "TMUX", "TMUX_PANE", "STY", "KITTY_WINDOW_ID", "GHOSTTY_RESOURCES_DIR",
        "TERM_PROGRAM", "TERM_PROGRAM_VERSION" ]
    const out: Record<string, string> = {}
    for (const [ name, value ] of Object.entries(env))
        if (value !== undefined && !foreign.includes(name))
            out[name] = value
    return { ...out, TERM: "xterm-256color", COLORTERM: "truecolor" }
}

/*  load the optional dependency "node-pty" (once), after ensuring that it is installed, that its
    prebuilt binaries match the C library under Linux (as the ones of the GNU C library crash the
    process under the musl C library), and that its "spawn-helper" under macOS is executable
    (as its install script is not run by every package manager)  */
let nodePty: Promise<typeof NodePty> | null = null
const ptyLoad = (): Promise<typeof NodePty> => {
    nodePty ??= (async () => {
        let base: string
        try {
            base = path.dirname(createRequire(import.meta.url).resolve("node-pty/package.json"))
        }
        catch {
            throw new Error("requires the optional dependency \"node-pty\" of ASE, which is not installed " +
                "(e.g., no prebuilt binary for this platform and no build tools)")
        }
        if (process.platform === "linux") {
            const report = process.report.getReport() as { header?: { glibcVersionRuntime?: string } }
            if (report.header?.glibcVersionRuntime === undefined
                && !fs.existsSync(path.join(base, "build/Release/pty.node")))
                throw new Error("musl libc (e.g. Alpine) is not supported by the prebuilt binaries of \"node-pty\" " +
                    "(reinstall ASE with build tools and \"npm_config_build_from_source=true\")")
        }
        if (process.platform === "darwin") {
            for (const dir of [ "build/Release", "build/Debug", `prebuilds/darwin-${process.arch}` ]) {
                const helper = path.join(base, dir, "spawn-helper")
                if (!fs.existsSync(helper))
                    continue
                try {
                    fs.accessSync(helper, fs.constants.X_OK)
                }
                catch {
                    fs.chmodSync(helper, 0o755)
                }
            }
        }
        return import("node-pty")
    })().catch((err: unknown) => {
        nodePty = null
        throw err
    })
    return nodePty
}

/*  send a signal to a program (on Windows, where signals are unsupported, end it instead),
    ignoring a program which ended already  */
const ptyKill = (child: IPty, signal: string): void => {
    try {
        child.kill(process.platform === "win32" ? undefined : signal)
    }
    catch {
        /*  ignored, as the program ended already  */
    }
}

/*  the start of a session: the program with its arguments, working directory, complete
    environment (where its "TERM" names the terminal type), initial terminal size, the
    minutes without a client after which it ends (0 for never), and an optional observer
    of its output  */
export type PtySpec = {
    file:    string
    args:    string[]
    cwd:     string
    env:     Record<string, string>
    cols:    number
    rows:    number
    idle:    number
    output?: (data: Buffer) => void
}

/*  a session: its program (null before the start and after the end), its start waiting for a
    client (see "start"), its exit code, its error of a failed start, its replayed output, its
    size, the private modes of its output dropped from the replay (see "ptyModes"), its clients
    with their sizes (null until told), its terminal size, its idle timer, and its idle time
    (in ms, 0 for never)  */
type Pending = { spec: PtySpec, pty: typeof NodePty, timer: ReturnType<typeof setTimeout> }
type Size    = { cols: number, rows: number }
type Session = {
    child:   IPty | null
    pending: Pending | null
    exited:  number | null
    failure: string | null
    history: Buffer[]
    size:    number
    modes:   Map<number, boolean>
    clients: Map<WebSocket, Size | null>
    cols:    number
    rows:    number
    idle:    ReturnType<typeof setTimeout> | null
    idleMs:  number
}

/*  the queries of a program to its terminal (device attributes, version, status, modes, sizes,
    keyboard flags, colors, capabilities, and image support), which are dropped from the replayed
    output, as each attaching terminal would answer them again into the input of the program
    (e.g., into a pane of tmux, which takes an answer it does not wait for as keys)  */
/*  eslint-disable-next-line no-control-regex  */
const QUERIES = /\x1b\[[?>=]?\d*c|\x1b\[>\d*q|\x1b\[\??\d+n|\x1b\[\??\d+\$p|\x1b\[1[468]t|\x1b\[\?u|\x1b\](?:4;\d+|\d+);\?(?:\x07|\x1b\\)|\x1bP[+$]q[^\x07\x1b]*(?:\x07|\x1b\\)|\x1b_G[^\x1b]*a=q[^\x1b]*\x1b\\/g
const ptyQuiet = (data: Buffer): Buffer =>
    Buffer.from(data.toString("latin1").replace(QUERIES, ""), "latin1")

/*  the private modes a program sets once (like the mouse tracking, the bracketed paste, and the
    alternate screen), tracked over its output dropped from the replay (and cleared by a reset),
    and set again before the replay, as an attaching terminal would otherwise miss them (except
    the synchronized output, which the replay itself ends)  */
/*  eslint-disable-next-line no-control-regex  */
const MODES = /\x1bc|\x1b\[\?([\d;]+)([hl])/g
const ptyModes = (modes: Map<number, boolean>, data: Buffer): void => {
    for (const m of data.toString("latin1").matchAll(MODES)) {
        if (m[1] === undefined)
            modes.clear()
        else {
            for (const code of m[1].split(";"))
                if (code !== "" && code !== "2026")
                    modes.set(Number(code), m[2] === "h")
        }
    }
}
const ptyModesSet = (modes: Map<number, boolean>): Buffer => {
    const set = [ ...modes ].filter(([ , on ]) => on).map(([ code ]) => code)
    return Buffer.from(set.length > 0 ? `\x1b[?${set.join(";")}h` : "", "latin1")
}

/*  a terminal dimension of a client, if valid  */
const ptyDimension = (value: unknown): number | null =>
    typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= SIZE_MAX ? value : null

/*  the host of the sessions, with the area <label> of its log lines and errors  */
export class PtyHost {
    private sessions   = new Map<string, Session>()
    private wss        = new WebSocketServer({ noServer: true, maxPayload: PAYLOAD_MAX })
    private unanswered = new WeakSet<WebSocket>()
    private timer:      ReturnType<typeof setInterval>

    /*  <busy> tells whether the program of a session is working, which then keeps running without
        a client beyond its idle time (until it is done), and <changed> is called once the
        running sessions changed (a session started, ended, or was forgotten)  */
    constructor (private log: Log, private label: string, private busy: (key: string) => boolean = () => false,
        private changed: () => void = () => {}) {
        this.timer = setInterval(() => { this.keepalive() }, PING_MS)
        this.timer.unref()
    }

    /*  whether any session runs or has a client  */
    active (): boolean {
        return [ ...this.sessions.values() ].some((s) => s.child !== null || s.pending !== null || s.clients.size > 0)
    }

    /*  whether a session runs, whether a client is attached to it, and whether no further
        session may start  */
    running (key: string): boolean {
        const s = this.sessions.get(key)
        return s !== undefined && (s.child !== null || s.pending !== null)
    }
    attached (key: string): boolean {
        return (this.sessions.get(key)?.clients.size ?? 0) > 0
    }
    full (): boolean {
        return [ ...this.sessions.values() ].filter((s) => s.child !== null || s.pending !== null).length >= SESSIONS_MAX
    }

    /*  the keys of the running sessions, in the order of their first start  */
    keys (): string[] {
        return [ ...this.sessions ].filter(([ , s ]) => s.child !== null || s.pending !== null).map(([ key ]) => key)
    }

    /*  start a session, unless it runs already, where an ended session is cleared on its clients,
        and where its program starts once a client tells the size of its terminal (so the program
        asks that terminal its questions, e.g. whether it shows images, and starts at its size),
        resp. at once for an attached client, and at the latest after a short wait, resolving
        whether it was started  */
    async start (key: string, spec: PtySpec): Promise<boolean> {
        const pty = await ptyLoad().catch((err: unknown) => {
            throw new Error(`${this.label}: ${err instanceof Error ? err.message : String(err)}`)
        })
        let s = this.sessions.get(key)
        if (s !== undefined && (s.child !== null || s.pending !== null))
            return false
        if (this.full())
            throw new Error(`${this.label}: too many running sessions (maximum: ${SESSIONS_MAX})`)
        if (s === undefined) {
            s = {
                child:   null,
                pending: null,
                exited:  null,
                failure: null,
                history: [],
                size:    0,
                modes:   new Map(),
                clients: new Map(),
                cols:    spec.cols,
                rows:    spec.rows,
                idle:    null,
                idleMs:  0
            }
            this.sessions.set(key, s)
        }
        else if (s.exited !== null)
            this.send(s, Buffer.from("\x1bc"))
        const session = s
        session.exited  = null
        session.failure = null
        session.history = []
        session.size    = 0
        session.modes   = new Map()
        session.cols    = spec.cols
        session.rows    = spec.rows
        session.idleMs  = spec.idle * 60 * 1000
        this.fit(session, false)
        if (session.clients.size > 0)
            this.spawn(key, session, pty, spec)
        else {
            session.pending = { spec, pty, timer: setTimeout(() => { this.launch(key, session) }, START_MS) }
            this.idle(key, session)
        }
        this.changed()
        return true
    }

    /*  start the waiting program of a session, at its size  */
    private launch (key: string, s: Session): void {
        const pending = s.pending
        if (pending === null)
            return
        clearTimeout(pending.timer)
        s.pending = null
        this.spawn(key, s, pending.pty, pending.spec)
    }

    /*  run the program of a session in a pseudo-terminal, in its working directory, with its
        environment, at the size of the session, and with raw bytes instead of decoded strings
        in both directions  */
    private spawn (key: string, session: Session, pty: typeof NodePty, spec: PtySpec): void {
        /*  report the end by itself, where an end without any output is a failed start  */
        const ended = (code: number, error: string) => {
            session.child  = null
            session.exited = code
            if (code !== 0 && session.size === 0) {
                session.failure = `starting "${spec.file}" failed: ${error}`
                this.log.write("warning", `${this.label}: ${session.failure}`)
                this.send(session, JSON.stringify({ type: "error", message: session.failure }))
            }
            this.log.write("info", `${this.label}: "${key}" ended (exit code ${code})`)
            this.send(session, JSON.stringify({ type: "exit", code }))
            this.idle(key, session)
            this.changed()
        }

        /*  start the program  */
        let child: IPty
        try {
            child = pty.spawn(spec.file, spec.args, {
                name: spec.env.TERM ?? "xterm-256color", cols: session.cols, rows: session.rows,
                cwd: spec.cwd, env: spec.env, encoding: null
            })
        }
        catch (err: unknown) {
            ended(1, err instanceof Error ? err.message : String(err))
            return
        }
        session.child = child
        this.idle(key, session)

        /*  pass its output on (a "Buffer", as the pseudo-terminal has no encoding)  */
        child.onData((data) => {
            const chunk = data as unknown as Buffer
            spec.output?.(chunk)
            session.history.push(chunk)
            session.size += chunk.length
            while (session.size > HISTORY_MAX && session.history.length > 1) {
                const dropped = session.history.shift()!
                session.size -= dropped.length
                ptyModes(session.modes, dropped)
            }
            this.send(session, chunk)
        })
        child.onExit(({ exitCode, signal }) => {
            if (session.child === child)
                ended(signal !== undefined && signal > 0 ? 128 + signal : exitCode, "it ended without any output")
        })
        this.log.write("info", `${this.label}: "${key}" started (pid ${child.pid})`)
    }

    /*  attach a client by its (by the caller already authenticated) WebSocket handshake to a
        started session, replaying its retained output, resp. reject it with an HTTP status  */
    upgrade (req: IncomingMessage, socket: Duplex, head: Buffer, key: string,
        reject: (status: number, message: string) => void): void {
        const s = this.sessions.get(key)
        if (s === undefined) {
            reject(404, `${this.label}: no session "${key}" (start it first)`)
            return
        }
        if (s.clients.size >= CLIENTS_MAX) {
            reject(429, `${this.label}: too many clients of session "${key}" (maximum: ${CLIENTS_MAX})`)
            return
        }
        this.wss.handleUpgrade(req, socket, head, (ws) => {
            s.clients.set(ws, null)
            this.idle(key, s)
            if (s.history.length > 0)
                ws.send(ptyQuiet(Buffer.concat([ ptyModesSet(s.modes), ...s.history ])), { binary: true })
            if (s.failure !== null)
                ws.send(JSON.stringify({ type: "error", message: s.failure }))
            if (s.exited !== null)
                ws.send(JSON.stringify({ type: "exit", code: s.exited }))
            ws.on("message", (raw: Buffer, binary: boolean) => {
                let msg: { type?: unknown, data?: unknown, cols?: unknown, rows?: unknown } | null = null
                try {
                    msg = binary ? null : JSON.parse(raw.toString("utf8"))
                }
                catch {
                    /*  ignore a malformed message  */
                }
                const cols = ptyDimension(msg?.cols)
                const rows = ptyDimension(msg?.rows)
                try {
                    if (msg?.type === "input" && typeof msg.data === "string")
                        s.child?.write(msg.data)
                    else if (msg?.type === "resize" && cols !== null && rows !== null) {
                        /*  a tiny size counts as none, and the first size of a client redraws the
                            program, as the replayed output may lack its earlier mode settings and
                            screen state, resp. may end in a screen of another size  */
                        const first = s.clients.get(ws) === null
                        const size  = cols >= SIZE_MIN_COLS && rows >= SIZE_MIN_ROWS ? { cols, rows } : null
                        s.clients.set(ws, size)
                        if (s.pending === null)
                            this.fit(s, true, first && size !== null)
                        else if (size !== null) {
                            this.fit(s, false)
                            this.launch(key, s)
                        }
                    }
                }
                catch (err: unknown) {
                    /*  ignore a program which just ended, as its end is reported by itself  */
                    this.log.write("debug", `${this.label}: passing a message to "${key}" failed: ` +
                        `${err instanceof Error ? err.message : String(err)}`)
                }
            })
            ws.on("pong", () => {
                this.unanswered.delete(ws)
            })
            ws.on("close", () => {
                s.clients.delete(ws)

                /*  ignore a session which was ended and possibly restarted meanwhile  */
                if (this.sessions.get(key) === s) {
                    this.fit(s, true)
                    this.idle(key, s)
                }
            })
            ws.on("error", (err) => {
                this.log.write("debug", `${this.label}: WebSocket error on "${key}": ${err.message}`)
            })
        })
    }

    /*  end a running session on request, telling its clients, and answer whether it ran  */
    kill (key: string): boolean {
        const s = this.sessions.get(key)
        if (s === undefined || (s.child === null && s.pending === null))
            return false
        this.send(s, JSON.stringify({ type: "error", message: "the session was ended on request" }))
        for (const ws of s.clients.keys())
            ws.close(1000, "session ended")
        this.end(key, s)
        return true
    }

    /*  end all sessions and close all clients (on stopping the hosting server), resolving once
        all programs ended (resp. were killed, see "end")  */
    async stop (): Promise<void> {
        clearInterval(this.timer)
        const exits: Promise<void>[] = []
        for (const [ key, s ] of this.sessions) {
            const child = s.child
            if (child !== null)
                exits.push(new Promise((resolve) => { child.onExit(() => { resolve() }) }))
            for (const ws of s.clients.keys())
                ws.close(1001, "server shutting down")
            this.end(key, s)
        }
        this.wss.close()
        await Promise.all(exits)
    }

    /*  send output resp. a message to all clients of a session, terminating those which
        cannot keep up (as a skipped output would corrupt their screen)  */
    private send (s: Session, data: Buffer | string): void {
        for (const ws of s.clients.keys()) {
            if (ws.readyState !== WebSocket.OPEN)
                continue
            if (ws.bufferedAmount > BUFFER_MAX)
                ws.terminate()
            else
                ws.send(data, { binary: typeof data !== "string" })
        }
    }

    /*  size the terminal of a session to the smallest size of its clients, resizing the
        running program on a change (if requested), resp. (with <redraw>) without a change by a
        resize to one row less and back, as the program redraws its screen on a change only  */
    private fit (s: Session, resize: boolean, redraw = false): void {
        const sizes = [ ...s.clients.values() ].filter((size) => size !== null)
        if (sizes.length === 0)
            return
        const cols = Math.min(...sizes.map((size) => size.cols))
        const rows = Math.min(...sizes.map((size) => size.rows))
        if (cols === s.cols && rows === s.rows) {
            if (resize && redraw && s.child !== null) {
                this.resize(s, cols, Math.max(1, rows - 1))
                setTimeout(() => {
                    if (s.cols === cols && s.rows === rows)
                        this.resize(s, cols, rows)
                }, REDRAW_MS)
            }
            return
        }
        s.cols = cols
        s.rows = rows
        if (resize)
            this.resize(s, cols, rows)
    }

    /*  resize the running program of a session, ignoring a program which just ended (as its
        end is reported by itself)  */
    private resize (s: Session, cols: number, rows: number): void {
        try {
            s.child?.resize(cols, rows)
        }
        catch (err: unknown) {
            this.log.write("debug", `${this.label}: resizing failed: ${err instanceof Error ? err.message : String(err)}`)
        }
    }

    /*  end a running session after its idle time (unless 0), but not while its program is
        working (then once it is done, re-checked every BUSY_MS), resp. forget an ended one
        after a while, as long as no client is attached  */
    private idle (key: string, s: Session, busy = false): void {
        if (s.idle !== null)
            clearTimeout(s.idle)
        const ms = busy ? BUSY_MS : s.child !== null || s.pending !== null ? s.idleMs : ENDED_MS
        s.idle = s.clients.size > 0 || ms === 0 ? null : setTimeout(() => {
            if (s.child !== null && this.busy(key)) {
                this.idle(key, s, true)
                return
            }
            this.log.write("info", `${this.label}: "${key}" idle`)
            this.end(key, s)
        }, ms)
    }

    /*  end and forget a session, where the program is hung up (and killed if it does not end in
        time), and where the end is no end by itself, so it is not reported (as it keeps the
        session of the program, e.g. of an agent tool, resumable)  */
    private end (key: string, s: Session): void {
        if (s.idle !== null)
            clearTimeout(s.idle)
        s.idle = null
        if (s.pending !== null)
            clearTimeout(s.pending.timer)
        s.pending = null
        const child = s.child
        s.child = null
        if (child !== null) {
            ptyKill(child, "SIGHUP")
            const kill = setTimeout(() => { ptyKill(child, "SIGKILL") }, KILL_MS)
            kill.unref()
            child.onExit(() => { clearTimeout(kill) })
            this.log.write("info", `${this.label}: "${key}" ended by the host`)
        }
        if (this.sessions.get(key) === s)
            this.sessions.delete(key)
        this.changed()
    }

    /*  ping all clients, terminating those which have not answered the previous ping  */
    private keepalive (): void {
        for (const s of this.sessions.values())
            for (const ws of s.clients.keys()) {
                if (this.unanswered.has(ws)) {
                    ws.terminate()
                    continue
                }
                this.unanswered.add(ws)
                ws.ping()
            }
    }
}

