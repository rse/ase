/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { StringDecoder }                        from "node:string_decoder"

import { ofetch }                               from "ofetch"
import { WebSocket }                            from "ws"

import type Log                                 from "./ase-lib-log.js"
import { serviceEnsure, serviceAuth, SERVICE_HOST, loadServiceContext, probe } from "./ase-service.js"
import { PTY_KEY_RE }                           from "./ase-pty-server.js"
import type { PtyStart }                        from "./ase-pty-server.js"

/*  the time the ASE service may take to answer, and the size of a terminal
    which does not tell its own (the usual default of terminals)  */
const REQUEST_MS = 30 * 1000
const COLS_INIT  = 80
const ROWS_INIT  = 24

/*  the key detaching a client terminal (Alt+X, unbound in the agent tools), as an input chunk of
    its own (so a paste never detaches) in raw mode: ESC and "x", a kitty keyboard protocol press
    of "x" with Alt (also with Caps Lock or Num Lock), and the "≈" which Option+X types on macOS
    in most Latin layouts  */
/*  eslint-disable-next-line no-control-regex  */
const DETACH = /^(?:\x1bx|\x1b\[120(?::\d*)*;(?:3|67|131|195)(?::1)?(?:;[\d:]*)?u|≈)$/

/*  the terminal modes a program may have set (mouse reporting, bracketed paste, focus events,
    kitty keyboard protocol, colors, hidden cursor, and the alternate screen), reset on leaving  */
const RESET = "\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?2004l\x1b[?1004l\x1b[<u\x1b[0m\x1b[?25h\x1b[?1049l"

/*  the response of the service: its HTTP status and JSON body  */
type PtyResponse = { status: number, data: { error?: string, running?: boolean, attached?: boolean } }

/*  the client of the pseudo-terminal sessions of the ASE service of the project (see
    "ase-pty-server"), with the area <label> prefixing its errors  */
export class PtyClient {
    private constructor (private base: string, private headers: Record<string, string>,
        private label: string) {}

    /*  connect to the ASE service of the project, starting it on demand  */
    static async connect (log: Log, label: string): Promise<PtyClient> {
        const { port, token } = await serviceEnsure(log, label)
        return new PtyClient(`${SERVICE_HOST}:${port}/pty`, serviceAuth(token), label)
    }

    /*  whether the ASE service of the project permits sessions, i.e. authenticates its requests  */
    static permitted (log: Log): boolean {
        return loadServiceContext(log).auth !== "none"
    }

    /*  connect to the ASE service of the project only if it runs already (else resolve null)  */
    static async connectExisting (log: Log, label: string): Promise<PtyClient | null> {
        const { projectId, port, token } = loadServiceContext(log)
        if (port === null || await probe(port, projectId, token) !== true)
            return null
        return new PtyClient(`${SERVICE_HOST}:${port}/pty`, serviceAuth(token), label)
    }

    /*  the size of the terminal of this process  */
    static size (): { cols: number, rows: number } {
        return {
            cols: process.stdout.columns > 0 ? process.stdout.columns : COLS_INIT,
            rows: process.stdout.rows    > 0 ? process.stdout.rows    : ROWS_INIT
        }
    }

    /*  the URL path of a session  */
    private path (key: string): string {
        if (!PTY_KEY_RE.test(key))
            throw new Error(`${this.label}: invalid session key "${key}"`)
        return `${this.base}/${encodeURIComponent(key)}`
    }

    /*  a request to the service, resolving its JSON response and HTTP status  */
    private async request (key: string, method: "GET" | "POST" | "DELETE", body?: PtyStart): Promise<PtyResponse> {
        const res = await ofetch.raw<PtyResponse["data"]>(`http://${this.path(key)}`, {
            method, headers: this.headers, body, ignoreResponseError: true, timeout: REQUEST_MS
        }).catch((err: unknown) => {
            throw new Error(`${this.label}: ASE service not reachable`, { cause: err })
        })
        if (res.status === 404)
            throw new Error(`${this.label}: ASE service runs older ASE code without pseudo-terminal sessions ` +
                "(restart it with \"ase service stop\" once no agent session uses it)")
        return { status: res.status, data: res._data ?? {} }
    }

    /*  the error of a failed request, with the area of the service replaced by the own one  */
    private failure (res: PtyResponse): Error {
        const error = res.data.error?.replace(/^\w+: /, "") ?? `ASE service failed (HTTP status ${res.status})`
        return new Error(`${this.label}: ${error}`)
    }

    /*  whether a session runs  */
    async running (key: string): Promise<boolean> {
        const res = await this.request(key, "GET")
        if (res.status !== 200)
            throw this.failure(res)
        return res.data.running === true
    }

    /*  start a session, resolving false if it runs already  */
    async start (key: string, spec: PtyStart): Promise<boolean> {
        const res = await this.request(key, "POST", spec)
        if (res.status === 409)
            return false
        if (res.status !== 200)
            throw this.failure(res)
        return true
    }

    /*  end a session, resolving whether it ran  */
    async kill (key: string): Promise<boolean> {
        const res = await this.request(key, "DELETE")
        if (res.status !== 200)
            throw this.failure(res)
        return res.data.running === true
    }

    /*  attach the terminal of this process to a session, passing the bytes through in both
        directions (and the size of the terminal to it), until the user detaches (resolving null)
        or the program ends (resolving its exit code)  */
    attach (key: string): Promise<number | null> {
        return new Promise((resolve, reject) => {
            const ws      = new WebSocket(`ws://${this.path(key)}/attach`, { headers: this.headers, handshakeTimeout: REQUEST_MS })
            const decoder = new StringDecoder("utf8")
            let   settled = false
            const send = (msg: object) => {
                if (ws.readyState === WebSocket.OPEN)
                    ws.send(JSON.stringify(msg))
            }
            const resize = () => {
                send({ type: "resize", ...PtyClient.size() })
            }

            /*  restore the terminal and settle  */
            const finish = (result: number | null | Error) => {
                if (settled)
                    return
                settled = true
                process.stdin.off("data", input)
                process.stdout.off("resize", resize)
                if (process.stdin.isTTY)
                    process.stdin.setRawMode(false)
                process.stdin.pause()
                process.stdout.write(RESET + "\r\n")
                ws.close()
                if (result instanceof Error)
                    reject(result)
                else
                    resolve(result)
            }

            /*  pass the input on, except the detach key  */
            const input = (chunk: Buffer) => {
                const data = decoder.write(chunk)
                if (DETACH.test(data))
                    finish(null)
                else
                    send({ type: "input", data })
            }

            /*  pass the bytes through, and settle on the end, a refusal, or a failure  */
            ws.on("open", () => {
                process.stdout.write("\x1b[2J\x1b[H")
                if (process.stdin.isTTY)
                    process.stdin.setRawMode(true)
                process.stdin.resume()
                process.stdin.on("data", input)
                process.stdout.on("resize", resize)
                resize()
            })
            ws.on("message", (raw: Buffer, binary: boolean) => {
                /*  ignore the output still arriving after detaching (as the terminal is restored)  */
                if (settled)
                    return
                if (binary) {
                    process.stdout.write(raw)
                    return
                }
                let msg = null as { type?: unknown, code?: unknown, message?: unknown } | null
                try {
                    msg = JSON.parse(raw.toString("utf8"))
                }
                catch {
                    /*  ignore a malformed message  */
                }
                if (msg?.type === "error")
                    finish(new Error(`${this.label}: ${String(msg.message)}`))
                else if (msg?.type === "exit")
                    finish(typeof msg.code === "number" ? msg.code : 1)
            })
            ws.on("unexpected-response", (_req, res) => {
                /*  report the error text of the refusal (without the repeated area), else its status  */
                let body = ""
                res.on("data", (chunk: Buffer) => { body += chunk.toString("utf8") })
                res.on("end", () => {
                    let error = `HTTP status ${res.statusCode}`
                    try {
                        const parsed = JSON.parse(body) as { error?: unknown }
                        if (typeof parsed.error === "string")
                            error = parsed.error.replace(/^\w+: /, "")
                    }
                    catch {
                        /*  no error text, keeping the status  */
                    }
                    finish(new Error(`${this.label}: attaching refused: ${error}`))
                })
            })
            ws.on("close", () => {
                finish(new Error(`${this.label}: connection lost`))
            })
            ws.on("error", (err) => {
                finish(new Error(`${this.label}: connection failed: ${err.message}`))
            })
        })
    }
}

