/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import xterm                                    from "@xterm/headless"
import type { Terminal }                        from "@xterm/headless"
import unicode11                                from "@xterm/addon-unicode11"

import pkg                                      from "../package.json" with { type: "json" }

/*  the lines of the scrollback of an emulated terminal  */
const SCROLLBACK = 1000

/*  a run of equally styled cells of a line of an emulated terminal: its text, its width in cells,
    and its style (colors as understood by Ink, undefined for the default ones)  */
export type PtyRun = {
    text: string, width: number, fg?: string, bg?: string,
    bold: boolean, italic: boolean, underline: boolean, inverse: boolean, dim: boolean, strike: boolean
}

/*  a color of a cell (an ANSI color index, "#rrggbb", or null for the default one) as understood by
    Ink, and the recoloring of the foreground and background colors of a cell (with its reverse video)  */
const inkColor = (color: PtyColor): string | undefined =>
    typeof color === "number" ? `ansi256(${color})` : color ?? undefined
type PtyColor = number | string | null
export type PtyRecolor = (fg: PtyColor, bg: PtyColor, inverse: boolean) => [ string | undefined, string | undefined ]

/*  the foreground and background colors of the terminal of this process (as answered to the
    queries OSC 10 and 11, i.e. "rgb:<r>/<g>/<b>"), its ANSI colors (as answered to the queries
    OSC 4, as "#rrggbb"), and whether it supports the kitty keyboard protocol, unknown until
    probed (see "ptyTermProbe")  */
const outer = { fg: null as string | null, bg: null as string | null, ansi: [] as (string | undefined)[], kitty: false }

/*  the color "#rrggbb" of an answer "rgb:<r>/<g>/<b>" (with 1 to 4 hex digits per channel)  */
const rgbHex = (spec: string): string => "#" + spec.substring(4).split("/").map((c) =>
    Math.round(parseInt(c, 16) / (16 ** c.length - 1) * 255).toString(16).padStart(2, "0")).join("")

/*  the probed colors of the terminal of this process (as "#rrggbb", null resp. undefined where unknown)  */
export const ptyTermColors = () => ({
    fg:   outer.fg !== null ? rgbHex(outer.fg) : null,
    bg:   outer.bg !== null ? rgbHex(outer.bg) : null,
    ansi: outer.ansi as readonly (string | undefined)[]
})

/*  probe the colors and the keyboard protocol of the terminal of this process once, before an
    emulated terminal answers the same queries of its program with them (as the keys of the
    program pass through this terminal), where the query of the device attributes ends the
    waiting early, as every terminal answers it, and where standard input has to be in raw
    mode and must not be read by anybody else meanwhile  */
export const ptyTermProbe = (): Promise<void> => {
    if (!process.stdin.isTTY || !process.stdout.isTTY)
        return Promise.resolve()
    return new Promise((resolve) => {
        let data = ""
        const done = () => {
            clearTimeout(timer)
            process.stdin.off("data", onData)
            process.stdin.pause()
            /*  eslint-disable-next-line no-control-regex  */
            for (const m of data.matchAll(/\x1b\]4;(\d+);(rgb:[0-9a-fA-F]+\/[0-9a-fA-F]+\/[0-9a-fA-F]+)(?:\x07|\x1b\\)/g))
                if (Number(m[1]) <= 255)
                    outer.ansi[Number(m[1])] = rgbHex(m[2])
            resolve()
        }
        const onData = (chunk: Buffer | string) => {
            data += typeof chunk === "string" ? chunk : chunk.toString("latin1")
            /*  eslint-disable no-control-regex  */
            for (const m of data.matchAll(/\x1b\](1[01]);(rgb:[0-9a-fA-F]+\/[0-9a-fA-F]+\/[0-9a-fA-F]+)(?:\x07|\x1b\\)/g))
                outer[m[1] === "10" ? "fg" : "bg"] = m[2]
            outer.kitty = /\x1b\[\?\d*u/.test(data)
            if (/\x1b\[\?[\d;]*c/.test(data))
                done()
            /*  eslint-enable no-control-regex  */
        }
        const timer = setTimeout(done, 200)
        process.stdin.on("data", onData)
        process.stdout.write("\x1b]10;?\x1b\\\x1b]11;?\x1b\\" +
            Array.from({ length: 256 }, (_, i) => `\x1b]4;${i};?\x1b\\`).join("") + "\x1b[?u\x1b[c")
    })
}

/*  the numeric parameter <k> of a control sequence (its first sub-parameter), else <dflt>  */
const param = (params: (number | number[])[], k: number, dflt: number): number => {
    const p = params[k]
    const n = Array.isArray(p) ? p[0] : p
    return n === undefined || n < 0 ? dflt : n
}

/*  a terminal emulated for a program in a pseudo-terminal session (like for the panes of the
    terminal board), which answers the queries of its program through <reply>, and provides
    its screen as styled runs of cells, its cursor, and its modes of mouse reporting, bracketed
    paste, and keyboard protocol (the latter tracked by itself, as the emulator lacks it)  */
export class PtyTerm {
    private term:    Terminal
    private visible = true
    private flags   = { normal: [ 0 ], alternate: [ 0 ] }

    constructor (cols: number, rows: number, reply: (data: string) => void) {
        this.term = new xterm.Terminal({ cols, rows, scrollback: SCROLLBACK, allowProposedApi: true })
        this.term.loadAddon(new unicode11.Unicode11Addon())
        this.term.unicode.activeVersion = "11"

        /*  answer the device attributes and status reports (by the emulator itself), the version,
            and the colors (if known), and pass the clipboard writes on to the terminal of this process  */
        this.term.onData(reply)
        this.term.parser.registerCsiHandler({ prefix: ">", final: "q" }, () => {
            reply(`\x1bP>|ASE ${pkg.version}\x1b\\`)
            return true
        })
        for (const [ code, key ] of [ [ 10, "fg" ], [ 11, "bg" ] ] as const)
            this.term.parser.registerOscHandler(code, (data) => {
                const color = outer[key]
                if (data !== "?" || color === null)
                    return false
                reply(`\x1b]${code};${color}\x1b\\`)
                return true
            })
        this.term.parser.registerOscHandler(52, (data) => {
            if (!data.endsWith(";?"))
                process.stdout.write(`\x1b]52;${data}\x07`)
            return true
        })

        /*  track the shown cursor (DECTCEM), which the emulator does not expose, and its reset  */
        for (const final of [ "h", "l" ])
            this.term.parser.registerCsiHandler({ prefix: "?", final }, (params) => {
                if (params.some((p) => p === 25))
                    this.visible = final === "h"
                return false
            })
        this.term.parser.registerEscHandler({ final: "c" }, () => {
            this.visible = true
            this.flags   = { normal: [ 0 ], alternate: [ 0 ] }
            return false
        })

        /*  track the stacks (one per screen) of the flags of the kitty keyboard protocol: push, pop,
            set, and query (answered only where the terminal of this process supports the protocol)  */
        this.term.parser.registerCsiHandler({ prefix: ">", final: "u" }, (params) => {
            this.stack().push(param(params, 0, 0))
            return true
        })
        this.term.parser.registerCsiHandler({ prefix: "<", final: "u" }, (params) => {
            const stack = this.stack()
            stack.splice(Math.max(1, stack.length - Math.max(1, param(params, 0, 1))))
            return true
        })
        this.term.parser.registerCsiHandler({ prefix: "=", final: "u" }, (params) => {
            const flags = param(params, 0, 0)
            const mode  = param(params, 1, 1)
            const stack = this.stack()
            const top   = stack.length - 1
            stack[top]  = mode === 2 ? stack[top] | flags : mode === 3 ? stack[top] & ~flags : flags
            return true
        })
        this.term.parser.registerCsiHandler({ prefix: "?", final: "u" }, () => {
            if (outer.kitty)
                reply(`\x1b[?${this.kitty()}u`)
            return true
        })
    }

    /*  pass output of the program, calling <done> once it is processed  */
    write (data: Buffer, done?: () => void): void {
        this.term.write(data, done)
    }

    /*  resize the terminal  */
    resize (cols: number, rows: number): void {
        this.term.resize(cols, rows)
    }

    /*  scroll the shown lines into the scrollback (negative) or back, resp. to its bottom  */
    scroll (lines: number): void {
        this.term.scrollLines(lines)
    }
    bottom (): void {
        this.term.scrollToBottom()
    }

    /*  the shown lines as runs of equally styled cells, with the foreground and background colors of
        the cells (an ANSI color index, "#rrggbb", or null for the default one) as understood by Ink,
        resp. mapped together by <recolor>, which also gets their reverse video  */
    lines (recolor: PtyRecolor = (fg, bg) => [ inkColor(fg), inkColor(bg) ]): PtyRun[][] {
        const buf  = this.term.buffer.active
        const cell = buf.getNullCell()
        const out  = [] as PtyRun[][]
        const color = (palette: boolean, rgb: boolean, value: number) =>
            palette ? value : rgb ? `#${value.toString(16).padStart(6, "0")}` : null
        for (let y = 0; y < this.term.rows; y++) {
            const line = buf.getLine(buf.viewportY + y)
            const runs = [] as PtyRun[]
            out.push(runs)
            if (line === undefined)
                continue
            for (let x = 0; x < this.term.cols; x++) {
                line.getCell(x, cell)
                const width = cell.getWidth()
                if (width === 0)
                    continue
                const fg      = color(cell.isFgPalette(), cell.isFgRGB(), cell.getFgColor())
                const bg      = color(cell.isBgPalette(), cell.isBgRGB(), cell.getBgColor())
                const inverse = cell.isInverse() !== 0
                const colors  = recolor(fg, bg, inverse)
                const run: PtyRun = {
                    text:      cell.isInvisible() !== 0 ? " ".repeat(width) : (cell.getChars() || " "),
                    width,
                    fg:        colors[0],
                    bg:        colors[1],
                    bold:      cell.isBold()          !== 0,
                    italic:    cell.isItalic()        !== 0,
                    underline: cell.isUnderline()     !== 0,
                    inverse,
                    dim:       cell.isDim()           !== 0,
                    strike:    cell.isStrikethrough() !== 0
                }
                const last = runs[runs.length - 1]
                if (last !== undefined && last.fg === run.fg && last.bg === run.bg && last.bold === run.bold
                    && last.italic === run.italic && last.underline === run.underline && last.inverse === run.inverse
                    && last.dim === run.dim && last.strike === run.strike) {
                    last.text  += run.text
                    last.width += run.width
                }
                else
                    runs.push(run)
            }
        }
        return out
    }

    /*  the text of a row of the screen (resp. of its first columns), and of all of its rows (even
        while scrolled into the scrollback)  */
    row (y: number, cols?: number): string {
        const buf = this.term.buffer.active
        return buf.getLine(buf.baseY + y)?.translateToString(true, 0, cols) ?? ""
    }
    text (): string {
        return Array.from({ length: this.term.rows }, (_, y) => this.row(y)).join("\n")
    }

    /*  the cursor on the shown lines, invisible while hidden or scrolled into the scrollback  */
    cursor (): { col: number, row: number, visible: boolean } {
        const buf = this.term.buffer.active
        return {
            col:     Math.min(buf.cursorX, this.term.cols - 1),
            row:     buf.cursorY,
            visible: this.visible && buf.viewportY === buf.baseY
        }
    }

    /*  whether the program requests mouse reports resp. bracketed pastes  */
    mouse (): boolean {
        return this.term.modes.mouseTrackingMode !== "none"
    }
    paste (): boolean {
        return this.term.modes.bracketedPasteMode
    }

    /*  whether the program requests the mouse motion reports (with a pressed button resp. without)  */
    motion (pressed: boolean): boolean {
        const mode = this.term.modes.mouseTrackingMode
        return mode === "any" || (pressed && mode === "drag")
    }

    /*  the current flags of the kitty keyboard protocol of the program  */
    kitty (): number {
        const stack = this.stack()
        return stack[stack.length - 1]
    }

    /*  the stack of the flags of the kitty keyboard protocol of the active screen  */
    private stack (): number[] {
        return this.flags[this.term.buffer.active.type]
    }

    /*  release the terminal  */
    dispose (): void {
        this.term.dispose()
    }
}

