/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { quantone }                            from "quantone"
import type { QuantoneOptions, QuantoneColor } from "quantone"

/*  the colors of the terminal of a chat (a task or board chat in the web and terminal board, shared
    by both): all colors of the output of its program quantized onto a toned palette by Quantone,
    with the parameters of the "default" profile of "ansi-quantone", whose neutral and accent base colors
    are the ones of the dim and accent roles of the board (defaulting to the ones of the profile),
    plus a lightness gamma (neutral, resp. lifting the middle tones on a dark terminal) and a
    lightness contrast of text colors of at least 30%  */
export const chatBases = { neutral: "#999999", accent: "#336699" }
const toned = (neutral: QuantoneColor, accent: QuantoneColor, dark: boolean): QuantoneOptions =>
    ({ neutral, accent, shades: 16, ceiling: 5, floor: 5, chromatic: 2, threshold: 0.02, shift: 34, gamma: dark ? 1.4 : 1.0, contrast: 30 })

/*  the color mapping rules "<fg>/<bg>: <fg>/<bg>" of the "default" and "claude" profiles of
    "ansi-quantone", from a source color pair (with "*" for any color) onto a target color pair
    (with "*" for the kept color), where all matching rules apply in order, before the quantizing  */
type RuleColor = ChatColor | "*"
const RULES: [ RuleColor, RuleColor, RuleColor, RuleColor ][] = [
    /*  green and cyan onto blue, resp. bright green and bright cyan onto bright blue  */
    [ 2,         "*",       4,         "*"  ],
    [ 10,        "*",       12,        "*"  ],
    [ 6,         "*",       4,         "*"  ],
    [ 14,        "*",       12,        "*"  ],

    /*  the removed and added lines and words of the unified diffs of Claude Code  */
    [ "*",       "#ffdcdc", 1,         254  ],
    [ "*",       "#dcffdc", 4,         153  ],
    [ "*",       "#ffc7c7", "#ffffff", 164  ],
    [ "*",       "#b2ffb2", "#ffffff", 62   ],

    /*  the text, bar, and prefix of the sent prompts of Claude Code  */
    [ "#000000", "#f0f0f0", "#ffffff", 4    ],
    [ "#666666", "#f0f0f0", "#ffffff", 4    ],
    [ null,      "#f0f0f0", "#ffffff", 4    ],

    /*  the dimmed text of Claude Code  */
    [ "#666666", null,      240,       null ]
]

/*  the largest number of cached mapped colors  */
const CACHE_MAX = 4096

/*  an RGB color, and its conversions from and to "#rrggbb"  */
export type RGB = { r: number, g: number, b: number }
export const rgbOf = (hex: string): RGB => {
    const n = parseInt(hex.substring(1), 16)
    return { r: (n >> 16) & 0xFF, g: (n >> 8) & 0xFF, b: n & 0xFF }
}
export const hexOf = (c: RGB): string =>
    "#" + ((1 << 24) | (c.r << 16) | (c.g << 8) | c.b).toString(16).slice(1)

/*  the RGB color of an index of the xterm palette (its 16 ANSI colors, color cube, and grey ramp)  */
const XTERM_ANSI = [
    "#000000", "#cd0000", "#00cd00", "#cdcd00", "#0000ee", "#cd00cd", "#00cdcd", "#e5e5e5",
    "#7f7f7f", "#ff0000", "#00ff00", "#ffff00", "#5c5cff", "#ff00ff", "#00ffff", "#ffffff"
]
export const xterm = (i: number): RGB => {
    if (i < 16)
        return rgbOf(XTERM_ANSI[i])
    if (i >= 232)
        return { r: 8 + (i - 232) * 10, g: 8 + (i - 232) * 10, b: 8 + (i - 232) * 10 }
    const level = (n: number): number => n === 0 ? 0 : 55 + n * 40
    return { r: level(Math.floor((i - 16) / 36)), g: level(Math.floor((i - 16) / 6) % 6), b: level((i - 16) % 6) }
}

/*  the dark color of a light one (as the agent tool keeps drawing in its light color theme on
    white), before its quantizing onto the palette, in the OKLab color space: hue and chroma are
    kept, while the lightness is inverted, from white (becoming DARK_GROUND, the one of the paper
    of the dark web board) down to black (becoming DARK_INK), with the middle tones lifted by
    DARK_GAMMA  */
const DARK_GROUND = 0.22
const DARK_INK    = 0.93
const DARK_GAMMA  = 0.55
const oklab = (c: RGB): [ number, number, number ] => {
    const lin = (v: number): number => v <= 10.31475 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4
    const [ r, g, b ] = [ lin(c.r), lin(c.g), lin(c.b) ]
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return [
        0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    ]
}
export const darken = (c: RGB): RGB => {
    const [ L, A, B ] = oklab(c)
    const d = 1 - L
    const k = DARK_GROUND + (DARK_INK - DARK_GROUND) * Math.sign(d) * Math.abs(d) ** DARK_GAMMA
    const l = (k + 0.3963377774 * A + 0.2158037573 * B) ** 3
    const m = (k - 0.1055613458 * A - 0.0638541728 * B) ** 3
    const s = (k - 0.0894841775 * A - 1.2914855480 * B) ** 3
    const enc = (v: number): number =>
        Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)))
    return {
        r: enc( 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        g: enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        b: enc(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
    }
}

/*  a color of a terminal cell: an ANSI color index (0-255), an RGB color "#rrggbb", or null for
    the default color of the terminal  */
export type ChatColor = number | string | null

/*  a terminal: the RGB colors of its ANSI colors (else the ones of xterm), its default foreground
    color (mapped onto the palette, else kept) and background color (always kept, else unknown),
    and whether it is dark, while its program draws in its light color theme on white  */
export type ChatTerminal = {
    ansi?: readonly (string | undefined)[]
    fg?:   string | null
    bg?:   string | null
    dark?: boolean
}

/*  the mapping of the colors of a terminal onto the palette of the base colors <neutral> and
    <accent>, after the mapping rules (see "RULES"), with a text color (the foreground, resp. the
    background under reverse video) mapped in front of its back color (guarding their lightness
    contrast), and with the colors of the output inverted onto dark ones (see "darken") before
    their mapping on a dark terminal  */
export class ChatColors {
    readonly fg:     string | null
    private options: QuantoneOptions
    private ansi:    readonly (string | undefined)[]
    private dark:    boolean
    private back:    string | undefined
    private cache  = new Map<string, [ string | null, string | null ]>()

    constructor (neutral: QuantoneColor, accent: QuantoneColor, terminal: ChatTerminal = {}) {
        const fg = terminal.fg ?? null
        this.dark    = terminal.dark ?? false
        this.options = toned(neutral, accent, this.dark)
        this.ansi    = terminal.ansi ?? []
        this.back    = terminal.bg ?? undefined
        this.fg      = fg !== null ? quantone(this.options, fg, this.back) : null
    }

    /*  the color of the palette of a color of the output, with its lightness contrast to the
        color <back> (if any) guarded  */
    private tone (color: number | string, back?: string): string {
        let source: QuantoneColor = typeof color === "number" ? this.ansi[color] ?? color : color
        if (this.dark)
            source = hexOf(darken(typeof source === "number" ? xterm(source) : rgbOf(source)))
        return quantone(this.options, source, back)
    }

    /*  map the foreground and background colors of a cell, where the text color is mapped in front
        of the mapped back color (resp. a default background in front of the one of the terminal),
        and where a default color stays null, except a mapped default foreground  */
    cell (fg: ChatColor, bg: ChatColor, inverse = false): [ string | null, string | null ] {
        const key = `${fg}/${bg}/${inverse}`
        let result = this.cache.get(key)
        if (result === undefined) {
            const match = (rule: RuleColor, color: ChatColor) => rule === "*" || rule === color
            let [ f, b ] = [ fg, bg ]
            for (const [ fromFg, fromBg, toFg, toBg ] of RULES) {
                if (match(fromFg, fg) && match(fromBg, bg)) {
                    f = toFg !== "*" ? toFg : f
                    b = toBg !== "*" ? toBg : b
                }
            }
            if (inverse) {
                const fgOut = f !== null ? this.tone(f) : null
                result = [ fgOut ?? this.fg, b !== null ? this.tone(b, fgOut ?? undefined) : null ]
            }
            else {
                const bgOut = b !== null ? this.tone(b) : null
                result = [ f !== null ? this.tone(f, bgOut ?? this.back) : this.fg, bgOut ]
            }
            if (this.cache.size >= CACHE_MAX)
                this.cache.clear()
            this.cache.set(key, result)
        }
        return result
    }
}

/*  the SGR sequences (with numeric parameters only), the SGR sequences and an escape sequence at
    the end of a chunk, which could still become one resp. precede a placeholder, and the
    SGR sequences right in front of a Unicode placeholder of the Kitty Graphics Protocol  */
/*  eslint-disable no-control-regex  */
const SGR_RE         = /\x1b\[([\d;]*)m/g
const TAIL_RE        = /(?:\x1b\[[\d;]*m)*(?:\x1b(?:\[[\d;]*)?)?$/
const PLACEHOLDER_RE = /(?:\x1b\[[\d;]*m)*\u{10EEEE}/uy
/*  eslint-enable no-control-regex  */

/*  the rewriting of the output of a program, chunk by chunk, with the colors of its SGR sequences
    mapped onto the palette (as truecolor), and everything else passed byte-identical, where an
    escape sequence at the end of a chunk is held back until the next chunk completes it, and
    where the current colors and reverse video are tracked, as the mapping rules match the color
    pair and the text color is mapped in front of the back color: a sequence changing them emits
    both mapped colors anew, after its other parameters (see "cell"), except the text color in
    front of a placeholder, which is the id of its image, and the underline color, its placement  */
export const chatRewriter = (colors: ChatColors): (text: string) => string => {
    let held  = ""
    let state = { fg: null as ChatColor, bg: null as ChatColor, inverse: false }
    const truecolor = (kind: "fg" | "bg", color: string | null): string => {
        if (color === null)
            return kind === "fg" ? "39" : "49"
        const c = rgbOf(color)
        return `${kind === "fg" ? 38 : 48};2;${c.r};${c.g};${c.b}`
    }
    const rewrite = (params: string, keep: boolean): string => {
        const p   = params.split(";")
        const out = [] as string[]
        let touched = false
        const color = (kind: "fg" | "bg", value: ChatColor, args: string[]) => {
            state[kind] = value
            touched     = true
            if (keep && kind === "fg")
                out.push(...args)
        }
        for (let i = 0; i < p.length; i++) {
            const n = Number(p[i])
            if (n === 0 || n === 7 || n === 27) {
                out.push(p[i])
                state   = n === 0 ? { fg: null, bg: null, inverse: false } : { ...state, inverse: n === 7 }
                touched = true
            }
            else if (n === 39 || n === 49)
                color(n === 39 ? "fg" : "bg", null, p.slice(i, i + 1))
            else if ((n >= 30 && n <= 37) || (n >= 40 && n <= 47))
                color(n < 40 ? "fg" : "bg", n % 10, p.slice(i, i + 1))
            else if ((n >= 90 && n <= 97) || (n >= 100 && n <= 107))
                color(n < 100 ? "fg" : "bg", n % 10 + 8, p.slice(i, i + 1))
            else if ((n === 38 || n === 48) && p[i + 1] === "5" && i + 2 < p.length && Number(p[i + 2]) <= 255) {
                color(n === 38 ? "fg" : "bg", Number(p[i + 2]), p.slice(i, i + 3))
                i += 2
            }
            else if ((n === 38 || n === 48) && p[i + 1] === "2" && i + 4 < p.length
                && p.slice(i + 2, i + 5).every((v) => Number(v) <= 255)) {
                const [ r, g, b ] = p.slice(i + 2, i + 5).map(Number)
                color(n === 38 ? "fg" : "bg", hexOf({ r, g, b }), p.slice(i, i + 5))
                i += 4
            }
            else if (n === 58 && (p[i + 1] === "5" || p[i + 1] === "2")) {
                const span = p[i + 1] === "5" ? 3 : 5
                out.push(...p.slice(i, i + span))
                i += span - 1
            }
            else
                out.push(p[i])
        }
        if (touched) {
            const [ fg, bg ] = colors.cell(state.fg, state.bg, state.inverse)
            out.push(...(keep ? [] : [ truecolor("fg", fg) ]), truecolor("bg", bg))
        }
        return out.join(";")
    }
    return (text) => {
        let data = held + text
        const tail = TAIL_RE.exec(data)
        held = tail !== null ? tail[0] : ""
        if (tail !== null)
            data = data.substring(0, tail.index)
        return data.replace(SGR_RE, (match: string, params: string, offset: number) => {
            PLACEHOLDER_RE.lastIndex = offset + match.length
            return `\x1b[${rewrite(params, PLACEHOLDER_RE.test(data))}m`
        })
    }
}

