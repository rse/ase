/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import path                            from "node:path"
import type { IncomingMessage }        from "node:http"
import type { Duplex }                 from "node:stream"

import type Hapi                       from "@hapi/hapi"
import * as v                          from "valibot"

import type Log                        from "./ase-lib-log.js"
import { PtyHost, SIZE_MAX, IDLE_MAX } from "./ase-pty-process.js"

/*  the key of a pseudo-terminal session (e.g. "chat:claude:task:foo" of a detachable chat)  */
export const PTY_KEY_RE = /^[A-Za-z0-9#][A-Za-z0-9#:_.-]{0,127}$/

/*  the start of a pseudo-terminal session by a client: an arbitrary program with its arguments,
    absolute working directory, complete environment, initial terminal size, and idle minutes  */
const startSchema = v.object({
    file: v.pipe(v.string(), v.minLength(1)),
    args: v.array(v.string()),
    cwd:  v.pipe(v.string(), v.check((dir) => path.isAbsolute(dir), "expected an absolute path")),
    env:  v.record(v.string(), v.string()),
    cols: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(SIZE_MAX)),
    rows: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(SIZE_MAX)),
    idle: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(IDLE_MAX))
})
export type PtyStart = v.InferOutput<typeof startSchema>

/*  the pseudo-terminal sessions of the ASE service: whether any of them is in use, their end, and
    the hand-over of a (by the service already authenticated) WebSocket handshake to the session
    of its path, answering whether the path is the one of a session at all  */
export type PtyBinding = {
    active:  () => boolean
    stop:    () => Promise<void>
    upgrade: (req: IncomingMessage, socket: Duplex, head: Buffer, pathname: string,
        reject: (status: number, message: string) => void) => boolean
}

/*  register the routes of the pseudo-terminal sessions: "GET /pty/{key}" for the state of a
    session, "POST /pty/{key}" for starting it (refused while it runs), "DELETE /pty/{key}" for
    ending it, and the WebSocket "/pty/{key}/attach" for attaching to it, which is handed over
    by the service, as it authenticates all handshakes, where starting and attaching are refused
    unless <enabled> (as without authentication every local user could run programs)  */
export const registerPtyRoutes = (server: Hapi.Server, log: Log, enabled: boolean): PtyBinding => {
    const host     = new PtyHost(log, "pty")
    const invalid  = (key: string) => `pty: invalid session key "${key}"`
    const disabled = "pty: pseudo-terminal sessions require the authentication of the ASE service " +
        "(\"project.service.auth\" other than \"none\")"

    /*  the state of a session  */
    server.route({
        method:  "GET",
        path:    "/pty/{key}",
        handler: (request, h) => {
            const key = String(request.params.key)
            if (!PTY_KEY_RE.test(key))
                return h.response({ error: invalid(key) }).code(400)
            return h.response({ running: host.running(key), attached: host.attached(key) })
        }
    })

    /*  start a session (unless it runs already)  */
    server.route({
        method:  "POST",
        path:    "/pty/{key}",
        options: { payload: { parse: true, allow: "application/json" } },
        handler: async (request, h) => {
            const key = String(request.params.key)
            if (!PTY_KEY_RE.test(key))
                return h.response({ error: invalid(key) }).code(400)
            if (!enabled)
                return h.response({ error: disabled }).code(403)
            const spec = v.safeParse(startSchema, request.payload)
            if (!spec.success)
                return h.response({ error: `pty: invalid start: ${v.summarize(spec.issues)}` }).code(400)
            if (host.running(key))
                return h.response({ error: `pty: session "${key}" runs already` }).code(409)
            if (host.full())
                return h.response({ error: "pty: too many running sessions" }).code(429)
            let started: boolean
            try {
                started = await host.start(key, spec.output)
            }
            catch (err: unknown) {
                const message = err instanceof Error ? err.message : String(err)
                log.write("warning", message)
                return h.response({ error: message }).code(500)
            }

            /*  refuse a start which a concurrent one preceded meanwhile  */
            if (!started)
                return h.response({ error: `pty: session "${key}" runs already` }).code(409)
            return h.response({ running: true })
        }
    })

    /*  end a session (if it runs), answering whether it ran  */
    server.route({
        method:  "DELETE",
        path:    "/pty/{key}",
        handler: (request, h) => {
            const key = String(request.params.key)
            if (!PTY_KEY_RE.test(key))
                return h.response({ error: invalid(key) }).code(400)
            return h.response({ running: host.kill(key) })
        }
    })

    /*  the binding of the sessions into the service  */
    return {
        active:  () => host.active(),
        stop:    () => host.stop(),
        upgrade: (req, socket, head, pathname, reject) => {
            const m = /^\/pty\/([^/]+)\/attach$/.exec(pathname)
            if (m === null)
                return false
            let key = m[1]
            try {
                key = decodeURIComponent(key)
            }
            catch {
                /*  keep a malformed escape undecoded, failing the key check  */
            }
            if (!PTY_KEY_RE.test(key))
                reject(400, invalid(key))
            else if (!enabled)
                reject(403, disabled)
            else
                host.upgrade(req, socket, head, key, reject)
            return true
        }
    }
}

