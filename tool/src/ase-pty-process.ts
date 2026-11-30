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
    they are idle, and attached to by one client at a time over a (by the caller already
    authenticated) WebSocket, where a binary frame to the client is output of the program (the
    retained part replayed on attaching), a text frame to the client is { type: "exit", code } resp.
    { type: "error", message }, and a text frame from the client is { type: "input", data }
    resp. { type: "resize", cols, rows }  */

/*  the limits of the sessions: the replayed output (the screen plus a long scrollback, as the data
    of an inline image is sent only once), the not yet sent data of a client (a full replay plus a
    margin, beyond which it cannot keep up), the size of a message of a client (a pasted text),
    the running sessions, and the terminal size  */
const HISTORY_MAX  = 4 * 1024 * 1024
const BUFFER_MAX   = 8 * 1024 * 1024
const PAYLOAD_MAX  = 1024 * 1024
const SESSIONS_MAX = 16
export const SIZE_MAX = 1000

/*  the maximum idle minutes of a session (the one of a detachable chat)  */
export const IDLE_MAX = chatIdleMax

/*  the interval of the keepalive pings of the clients, the time without a client after which an
    ended session is forgotten, and the grace period of a program between its hangup and its
    forced end  */
const PING_MS  = 15 * 1000
const ENDED_MS = 30 * 60 * 1000
const KILL_MS  = 5 * 1000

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
    environment (where its "TERM" names the terminal type), initial terminal size, and the
    minutes without a client after which it ends (0 for never)  */
export type PtySpec = {
    file: string
    args: string[]
    cwd:  string
    env:  Record<string, string>
    cols: number
    rows: number
    idle: number
}

/*  a session: its program (null before the start and after the end), its start waiting for a
    client (see "start"), its exit code, its error of a failed start, its replayed output, its
    client, its idle timer, and its idle time (in ms, 0 for never)  */
type Pending = { spec: PtySpec, pty: typeof NodePty, timer: ReturnType<typeof setTimeout> }
type Session = {
    child:   IPty | null
    pending: Pending | null
    exited:  number | null
    failure: string | null
    history: Buffer[]
    size:    number
    client:  WebSocket | null
    idle:    ReturnType<typeof setTimeout> | null
    idleMs:  number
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

    constructor (private log: Log, private label: string) {
        this.timer = setInterval(() => { this.keepalive() }, PING_MS)
        this.timer.unref()
    }

    /*  whether any session runs or has a client  */
    active (): boolean {
        return [ ...this.sessions.values() ].some((s) => s.child !== null || s.pending !== null || s.client !== null)
    }

    /*  whether a session runs, whether a client is attached to it, and whether no further
        session may start  */
    running (key: string): boolean {
        const s = this.sessions.get(key)
        return s !== undefined && (s.child !== null || s.pending !== null)
    }
    attached (key: string): boolean {
        return (this.sessions.get(key)?.client ?? null) !== null
    }
    full (): boolean {
        return [ ...this.sessions.values() ].filter((s) => s.child !== null || s.pending !== null).length >= SESSIONS_MAX
    }

    /*  start a session, unless it runs already, where an ended session is cleared on its client,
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
            s = { child: null, pending: null, exited: null, failure: null, history: [], size: 0, client: null, idle: null, idleMs: 0 }
            this.sessions.set(key, s)
        }
        else if (s.exited !== null)
            this.send(s, Buffer.from("\x1bc"))
        const session = s
        session.exited  = null
        session.failure = null
        session.history = []
        session.size    = 0
        session.idleMs  = spec.idle * 60 * 1000
        if (session.client !== null)
            this.spawn(key, session, pty, spec, spec.cols, spec.rows)
        else {
            session.pending = { spec, pty, timer: setTimeout(() => { this.launch(key, session) }, START_MS) }
            this.idle(key, session)
        }
        return true
    }

    /*  start the waiting program of a session, at the given terminal size (else its own)  */
    private launch (key: string, s: Session, size?: { cols: number, rows: number }): void {
        const pending = s.pending
        if (pending === null)
            return
        clearTimeout(pending.timer)
        s.pending = null
        this.spawn(key, s, pending.pty, pending.spec, size?.cols ?? pending.spec.cols, size?.rows ?? pending.spec.rows)
    }

    /*  run the program of a session in a pseudo-terminal, in its working directory, with its
        environment, and with raw bytes instead of decoded strings in both directions  */
    private spawn (key: string, session: Session, pty: typeof NodePty, spec: PtySpec, cols: number, rows: number): void {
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
        }

        /*  start the program  */
        let child: IPty
        try {
            child = pty.spawn(spec.file, spec.args, {
                name: spec.env.TERM ?? "xterm-256color", cols, rows, cwd: spec.cwd, env: spec.env, encoding: null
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
            session.history.push(chunk)
            session.size += chunk.length
            while (session.size > HISTORY_MAX && session.history.length > 1)
                session.size -= session.history.shift()!.length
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
        if (s.client !== null) {
            reject(409, `${this.label}: session "${key}" is attached elsewhere`)
            return
        }
        this.wss.handleUpgrade(req, socket, head, (ws) => {
            s.client = ws
            this.idle(key, s)

            /*  force a redraw of a running program on the first size of the client, as the
                replayed output may lack its earlier mode settings and screen state  */
            let redraw = s.child !== null
            if (s.history.length > 0)
                ws.send(Buffer.concat(s.history), { binary: true })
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
                    else if (msg?.type === "resize" && cols !== null && rows !== null && s.pending !== null)
                        this.launch(key, s, { cols, rows })
                    else if (msg?.type === "resize" && cols !== null && rows !== null) {
                        if (redraw)
                            s.child?.resize(cols, rows > 1 ? rows - 1 : rows + 1)
                        redraw = false
                        s.child?.resize(cols, rows)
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
                if (s.client === ws)
                    s.client = null

                /*  ignore a session which was ended and possibly restarted meanwhile  */
                if (this.sessions.get(key) === s)
                    this.idle(key, s)
            })
            ws.on("error", (err) => {
                this.log.write("debug", `${this.label}: WebSocket error on "${key}": ${err.message}`)
            })
        })
    }

    /*  end a running session on request, telling its client, and answer whether it ran  */
    kill (key: string): boolean {
        const s = this.sessions.get(key)
        if (s === undefined || (s.child === null && s.pending === null))
            return false
        this.send(s, JSON.stringify({ type: "error", message: "the session was ended on request" }))
        s.client?.close(1000, "session ended")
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
            s.client?.close(1001, "server shutting down")
            this.end(key, s)
        }
        this.wss.close()
        await Promise.all(exits)
    }

    /*  send output resp. a message to the client of a session, terminating it if it
        cannot keep up (as a skipped output would corrupt its screen)  */
    private send (s: Session, data: Buffer | string): void {
        const ws = s.client
        if (ws === null || ws.readyState !== WebSocket.OPEN)
            return
        if (ws.bufferedAmount > BUFFER_MAX)
            ws.terminate()
        else
            ws.send(data, { binary: typeof data !== "string" })
    }

    /*  end a running session after its idle time (unless 0), resp. forget an ended one after a
        while, as long as no client is attached  */
    private idle (key: string, s: Session): void {
        if (s.idle !== null)
            clearTimeout(s.idle)
        const ms = s.child !== null || s.pending !== null ? s.idleMs : ENDED_MS
        s.idle = s.client !== null || ms === 0 ? null : setTimeout(() => {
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
    }

    /*  ping all clients, terminating those which have not answered the previous ping  */
    private keepalive (): void {
        for (const s of this.sessions.values()) {
            const ws = s.client
            if (ws === null)
                continue
            if (this.unanswered.has(ws)) {
                ws.terminate()
                continue
            }
            this.unanswered.add(ws)
            ws.ping()
        }
    }
}

