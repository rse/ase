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
import { chatButtonSend }                       from "./ase-task-chat-buttons.js"
import type { ChatButton }                      from "./ase-task-chat-buttons.js"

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
export const DETACH = /^(?:\x1bx|\x1b\[120(?::\d*)*;(?:3|67|131|195)(?::1)?(?:;[\d:]*)?u|≈)$/

/*  the terminal modes a program may have set (mouse reporting, bracketed paste, focus events,
    kitty keyboard protocol, colors, hidden cursor, and the alternate screen), reset on leaving  */
const RESET = "\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?2004l\x1b[?1004l\x1b[<u\x1b[0m\x1b[?25h\x1b[?1049l"

/*  the escape sequences of the output resp. input the button bar handles: a complete resp.
    still incomplete control sequence (CSI), the cursor position report (CPR), and the mouse
    report in SGR encoding  */
/*  eslint-disable no-control-regex  */
const CSI_RE     = /\x1b\[([0-?]*)([ -/]*)([@-~])/y
const CSI_PART   = /\x1b(?:\[[0-?]*[ -/]*)?$/y
const CPR_RE     = /\x1b\[(\d+);(\d+)R/g
const MOUSE_RE   = /\x1b\[<(\d+);(\d+);(\d+)([Mm])/g
/*  eslint-enable no-control-regex  */

/*  the button bar on the top row of a client terminal (see "attach"): the program gets a
    terminal of one row less, whose rows are shifted down by one in its output (its absolute
    cursor positions and scroll margins, where the scroll margins of the terminal always keep
    the top row out) and up by one in the input (the cursor position and mouse reports), and the
    bar is drawn again whenever the program erased it (resp. the terminal was resized), where a
    button is pressed by a click (if the program reports the mouse), and a button suspending the
    chat also by the detach key  */
class PtyBar {
    private cols    = COLS_INIT
    private rows    = ROWS_INIT
    private tail    = ""
    private origin  = false
    private margins = ""
    private reports = 0
    private spans   = [] as { from: number, to: number, button: ChatButton }[]
    constructor (private buttons: ChatButton[], private press: (button: ChatButton) => void) {}

    /*  take the size of the terminal, resolving the size of the program, and the
        output (re)establishing the bar (initially resp. after a resize)  */
    resize (cols: number, rows: number): { cols: number, rows: number, output: string } {
        this.cols    = cols
        this.rows    = Math.max(2, rows)
        this.margins = `2;${this.rows}`
        return { cols, rows: this.rows - 1, output: `\x1b7\x1b[${this.margins}r\x1b8${this.draw()}` }
    }

    /*  the output restoring the terminal on leaving  */
    leave (): string {
        return "\x1b7\x1b[r\x1b8"
    }

    /*  the output drawing the bar: the buttons in reverse video (where a button suspending the chat
        is followed by the detach key), truncated to the width of the terminal (in Latin-1, like
        the output)  */
    private draw (): string {
        let text = ""
        let col  = 1
        this.spans = []
        const add = (str: string, sgr: string, button?: ChatButton) => {
            const fit = str.slice(0, Math.max(0, this.cols - col + 1))
            if (button !== undefined && fit !== "")
                this.spans.push({ from: col, to: col + fit.length - 1, button })
            text += `\x1b[0;${sgr}m${fit}`
            col  += fit.length
        }
        for (const button of this.buttons) {
            add(` ${button.label} `, "1;7", button)
            if (button.keys === null)
                add(" Alt+X", "2", button)
            add("   ", "0")
        }
        return "\x1b7\x1b[?6l\x1b[1;1H" + Buffer.from(text, "utf8").toString("latin1") + "\x1b[0m\x1b[K\x1b8"
    }

    /*  translate a control sequence of the output of the program  */
    private csi (seq: string, params: string, inter: string, final: string): string {
        const shift = (rows: number) => {
            const [ row, ...rest ] = params.split(";")
            return `\x1b[${[ String((parseInt(row, 10) || 1) + rows), ...rest ].join(";")}${final}`
        }
        const home = (): string => this.origin ? "" : "\x1b[2;1H"
        if (inter === "!" && final === "p") {
            /*  soft reset (DECSTR), resetting the scroll margins and the origin mode  */
            this.origin  = false
            this.margins = `2;${this.rows}`
            return `${seq}\x1b7\x1b[${this.margins}r\x1b8`
        }
        if (inter !== "")
            return seq
        if (params.startsWith("?") && (final === "h" || final === "l")) {
            let out = seq
            for (const mode of params.slice(1).split(";")) {
                /*  origin mode (DECOM), which also moves the cursor home  */
                if (mode === "6") {
                    this.origin = final === "h"
                    out += home()
                }

                /*  switch of the screen, which draws the bar onto the other screen, too  */
                else if (mode === "47" || mode === "1047" || mode === "1049")
                    out += `\x1b7\x1b[${this.margins}r\x1b8${this.draw()}`
            }
            return out
        }
        if (/^[\d;]*$/.test(params)) {
            /*  cursor position (CUP, HVP) and line position absolute (VPA), unless relative
                to the scroll margins in origin mode  */
            if ((final === "H" || final === "f" || final === "d") && !this.origin)
                return shift(1)

            /*  scroll margins (DECSTBM), which also move the cursor home  */
            if (final === "r") {
                const [ top, bottom ] = params.split(";").map((n) => parseInt(n, 10) || 0)
                const last = this.rows - 1
                this.margins = `${Math.min(top || 1, last) + 1};${Math.min(bottom || last, last) + 1}`
                return `\x1b[${this.margins}r${home()}`
            }

            /*  erasing of the screen above the cursor resp. entirely  */
            if (final === "J" && (params === "1" || params === "2" || params === "3"))
                return seq + this.draw()

            /*  query of the cursor position, whose report gets translated  */
            if (final === "n" && params === "6")
                this.reports++
        }
        return seq
    }

    /*  translate the output of the program (in Latin-1, as control sequences are ASCII), keeping
        an incomplete control sequence at its end back until the next output  */
    output (chunk: string): string {
        const data = this.tail + chunk
        let out = ""
        let pos = 0
        this.tail = ""
        while (pos < data.length) {
            const esc = data.indexOf("\x1b", pos)
            if (esc < 0) {
                out += data.slice(pos)
                break
            }
            out += data.slice(pos, esc)
            CSI_RE.lastIndex   = esc
            CSI_PART.lastIndex = esc
            const m = CSI_RE.exec(data)
            if (m !== null) {
                out += this.csi(m[0], m[1], m[2], m[3])
                pos  = CSI_RE.lastIndex
            }
            else if (CSI_PART.test(data)) {
                this.tail = data.slice(esc)
                break
            }
            else if (data[esc + 1] === "c") {
                /*  full reset (RIS), resetting the scroll margins, and erasing the screen  */
                this.origin  = false
                this.margins = `2;${this.rows}`
                out += `\x1bc\x1b[${this.margins}r${this.draw()}\x1b[2;1H`
                pos  = esc + 2
            }
            else {
                out += "\x1b"
                pos  = esc + 1
            }
        }
        return out
    }

    /*  translate the input of the terminal  */
    input (data: string): string {
        if (this.reports > 0)
            data = data.replace(CPR_RE, (_, row: string, col: string) => {
                this.reports = Math.max(0, this.reports - 1)
                return `\x1b[${Math.max(1, parseInt(row, 10) - 1)};${col}R`
            })
        return data.replace(MOUSE_RE, (_, code: string, col: string, row: string, final: string) => {
            if (row !== "1")
                return `\x1b[<${code};${col};${parseInt(row, 10) - 1}${final}`

            /*  a press of the left button onto the bar presses the button under it  */
            const x = parseInt(col, 10)
            const span = this.spans.find((span) => x >= span.from && x <= span.to)
            if (code === "0" && final === "M" && span !== undefined)
                this.press(span.button)
            return ""
        })
    }
}

/*  the response of the service: its HTTP status and JSON body  */
type PtyResponse = { status: number, data: { error?: string, running?: boolean, attached?: boolean } }

/*  the stream of a client to a session (see "PtyClient.stream"): its input, its terminal size,
    and its closing  */
export type PtyStream = {
    input:  (data: string) => void
    resize: (cols: number, rows: number) => void
    close:  () => void
}

/*  the handlers of a stream: its connection, its output (the retained part replayed first), the
    end of its program (with the exit code), and its refusal, failure, or lost connection  */
export type PtyStreamHandlers = {
    open?:  () => void
    output: (data: Buffer) => void
    exit:   (code: number) => void
    error:  (err: Error) => void
}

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
        or the program ends (resolving its exit code), with a bar of the <buttons> on the top row
        of the terminal (if any, see "PtyBar")  */
    attach (key: string, buttons: ChatButton[] = []): Promise<number | null> {
        return new Promise((resolve, reject) => {
            const decoder = new StringDecoder("utf8")
            let   settled = false
            const bar = buttons.length > 0 ? new PtyBar(buttons, (button) => {
                if (button.keys === null)
                    finish(null)
                else
                    chatButtonSend(button, (data) => { stream.input(data) }).catch(() => {})
            }) : null
            const resize = () => {
                const size = PtyClient.size()
                if (bar === null) {
                    stream.resize(size.cols, size.rows)
                    return
                }
                const { output, ...shrunk } = bar.resize(size.cols, size.rows)
                process.stdout.write(output)
                stream.resize(shrunk.cols, shrunk.rows)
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
                process.stdout.write((bar?.leave() ?? "") + RESET + "\r\n")
                stream.close()
                if (result instanceof Error)
                    reject(result)
                else
                    resolve(result)
            }

            /*  pass the input on, except the detach key and the input of the bar  */
            const input = (chunk: Buffer) => {
                const data = decoder.write(chunk)
                if (DETACH.test(data))
                    finish(null)
                else {
                    const passed = bar !== null ? bar.input(data) : data
                    if (passed !== "")
                        stream.input(passed)
                }
            }

            /*  pass the bytes through, and settle on the end, a refusal, or a failure  */
            const stream = this.stream(key, {
                open: () => {
                    process.stdout.write("\x1b[2J\x1b[H")
                    if (process.stdin.isTTY)
                        process.stdin.setRawMode(true)
                    process.stdin.resume()
                    process.stdin.on("data", input)
                    process.stdout.on("resize", resize)
                    resize()
                },
                output: (raw) => {
                    process.stdout.write(bar === null ? raw : Buffer.from(bar.output(raw.toString("latin1")), "latin1"))
                },
                exit:  (code) => { finish(code) },
                error: (err)  => { finish(err) }
            })
        })
    }

    /*  attach a stream to a session (for a terminal emulator of ASE, like the panes of the terminal
        board), passing its output, and its end, refusal, failure, or lost connection (each passed at
        most once, while closing the stream passes nothing anymore), where the terminal size is
        passed on once connected  */
    stream (key: string, on: PtyStreamHandlers): PtyStream {
        const ws    = new WebSocket(`ws://${this.path(key)}/attach`, { headers: this.headers, handshakeTimeout: REQUEST_MS })
        let   done  = false
        let   size  = null as { cols: number, rows: number } | null
        const send  = (msg: object) => {
            if (ws.readyState === WebSocket.OPEN)
                ws.send(JSON.stringify(msg))
        }
        const close = () => {
            done = true
            ws.close()
        }
        const finish = (result: number | Error) => {
            if (done)
                return
            close()
            if (result instanceof Error)
                on.error(result)
            else
                on.exit(result)
        }
        ws.on("open", () => {
            if (size !== null)
                send({ type: "resize", ...size })
            on.open?.()
        })
        ws.on("message", (raw: Buffer, binary: boolean) => {
            /*  ignore the output still arriving after closing  */
            if (done)
                return
            if (binary) {
                on.output(raw)
                return
            }
            let msg: { type?: unknown, code?: unknown, message?: unknown } | null = null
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
        return {
            input:  (data) => { send({ type: "input", data }) },
            resize: (cols, rows) => {
                size = { cols, rows }
                send({ type: "resize", cols, rows })
            },
            close
        }
    }
}

