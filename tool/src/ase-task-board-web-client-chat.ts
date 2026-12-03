/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { ref, watch } from "vue"
import type { GhosttyTheme, ResttyFontInput, Restty, PtyTransport } from "restty"

import {
    api, openTask, task, surface, toggle, setSplit, notify, actionError, actionNote, popupOpen,
    SHARE_MIN, SHARE_MAX, SPLIT_DEFAULT
} from "./ase-task-board-web-client-model"
import { chatButtonSend }                       from "./ase-task-chat-buttons"
import type { ChatButton }                      from "./ase-task-chat-buttons"

/*  the task whose task dialog shows the chat about it (as opening another task must not start
    its chat), cleared on closing the task dialog resp. switching it to another task (as opening
    it again must not start the chat either, like in the terminal board), whether the chat has
    the focus (and hence all keys), and whether its agent tool ended with a failure  */
export const chatTask    = ref<string | null>(null)
export const chatFocused = ref(false)
export const chatEnded   = ref(false)
const chatGone = (id: string) => chatEnded.value ?
    `chat about task "${id}" closed` : `chat about task "${id}" suspended (it keeps running)`
watch(() => task.value?.id, (shown, prev) => {
    if (chatTask.value !== null && prev === chatTask.value && shown !== chatTask.value) {
        /*  keep an error resp. extend a notice of the action closing the task dialog (like a save)  */
        if (actionError.value === null)
            notify(actionNote.value !== null ? `${actionNote.value}; ${chatGone(chatTask.value)}` : chatGone(chatTask.value))
        chatTask.value = null
    }
})

/*  the smallest window width for the chat beside the task plan (two columns of 600 pixels)  */
const BESIDE_MIN = 1200

/*  place the chat beside resp. below the task plan of the task dialog (remembered like the other
    display state), answering a note on its new place, resp. why it stays  */
export const placeChat = (): string => {
    if (!surface.value.beside && window.innerWidth < BESIDE_MIN)
        return "chat: the window is too narrow to place the chat beside the task plan"
    toggle("beside", "")
    return `chat: placed ${surface.value.beside ? "beside" : "below"} the task plan`
}

/*  grow (resp. with a negative step shrink) the task plan against the chat by a step, resp. with
    no step reset it, in the place of the chat (remembered like dragging the bar between both,
    and like the keys of the terminal board)  */
const SPLIT_STEP = 0.05
export const stepSplit = (step: -1 | 0 | 1): void => {
    const place = surface.value.beside ? "beside" : "below"
    const share = step === 0 ? SPLIT_DEFAULT[place] : Math.round((surface.value.split[place] + step * SPLIT_STEP) * 100) / 100
    setSplit(place, Math.min(SHARE_MAX, Math.max(SHARE_MIN, share)))
}

/*  show the chat about a task in its task dialog (opening it), resp. hide it again  */
export const toggleChat = (id: string): void => {
    if (task.value?.id === id && chatTask.value === id) {
        chatTask.value = null
        notify(chatGone(id))
    }
    else {
        chatTask.value = id
        if (task.value?.id !== id)
            openTask(id)
    }
}

/*  the terminal size a chat starts with, until the emulator tells its own  */
const COLS_INIT = 80
const ROWS_INIT = 24

/*  the fonts of the terminal emulator, which takes TrueType fonts only: the code font of the
    board in its four faces (selected by the "Bold" and "Oblique" in their names), followed by
    the fallbacks for the punctuation, technical symbols (like the "⎇" of the statusline, which
    is less flat in DejaVu Sans than in Noto Sans Symbols), symbols, mathematical symbols,
    arrows, and emojis the agent tool draws (which the code font lacks)  */
const fonts: ResttyFontInput[] = [
    { url: "/task-chat/font/DejaVuSansMono.ttf",             name: "DejaVu Sans Mono",              weight: 400 },
    { url: "/task-chat/font/DejaVuSansMono-Bold.ttf",        name: "DejaVu Sans Mono Bold",         weight: 700 },
    { url: "/task-chat/font/DejaVuSansMono-Oblique.ttf",     name: "DejaVu Sans Mono Oblique",      weight: 400, style: "italic" },
    { url: "/task-chat/font/DejaVuSansMono-BoldOblique.ttf", name: "DejaVu Sans Mono Bold Oblique", weight: 700, style: "italic" },
    { url: "/task-chat/font/NotoSansMono.ttf",               name: "Noto Sans Mono",                weight: 400 },
    { url: "/task-chat/font/DejaVuSans.ttf",                 name: "DejaVu Sans",                   weight: 400 },
    { url: "/task-chat/font/NotoSansSymbols.ttf",            name: "Noto Sans Symbols",             weight: 400 },
    { url: "/task-chat/font/NotoSansSymbols2.ttf",           name: "Noto Sans Symbols 2",           weight: 400 },
    { url: "/task-chat/font/NotoSansMath.ttf",               name: "Noto Sans Math",                weight: 400 },
    { url: "/task-chat/font/NotoEmoji.ttf",                  name: "Noto Emoji",                    weight: 400 }
]

/*  the delay of the answer of the emulator to the device attributes queries, and the answer to
    the secondary one (the one of Ghostty: a VT220 of version 10), with the primary and secondary
    queries (see "chatAttach")  */
const DA1_DELAY_MS = 50
const DA2_ANSWER   = "\x1b[>1;10;0c"
/*  eslint-disable-next-line no-control-regex  */
const DA_QUERY     = /\x1b\[(>?)0?c/g

/*  the RGB color of an index from 16 to 255 of the xterm palette (its color cube and grey ramp)  */
const xterm = (i: number): { r: number, g: number, b: number } => {
    if (i >= 232)
        return { r: 8 + (i - 232) * 10, g: 8 + (i - 232) * 10, b: 8 + (i - 232) * 10 }
    const level = (n: number): number => n === 0 ? 0 : 55 + n * 40
    return { r: level(Math.floor((i - 16) / 36)), g: level(Math.floor((i - 16) / 6) % 6), b: level((i - 16) % 6) }
}

/*  the 16 ANSI colors the agent tool draws with in its light color theme (as started for the
    web board, see "chatTaskStart"), in the format of the color configuration of a Ghostty  */
const CHAT_COLORS = `
    palette = 0=#000000
    palette = 1=#a37116
    palette = 2=#009640
    palette = 3=#999900
    palette = 4=#2c70bb
    palette = 5=#b200b2
    palette = 6=#009aa6
    palette = 7=#646464
    palette = 8=#646464
    palette = 9=#bf9100
    palette = 10=#00d940
    palette = 11=#d5d500
    palette = 12=#378ddf
    palette = 13=#e500e5
    palette = 14=#00e5e5
    palette = 15=#f0f0f0
`

/*  a color of the board, resolved by the browser from its CSS variable  */
type RGB = { r: number, g: number, b: number }
const boardColor = (name: string): RGB => {
    const probe = document.createElement("span")
    probe.style.color = `var(${name})`
    document.body.appendChild(probe)
    const value = getComputedStyle(probe).color
    probe.remove()
    const n     = (value.match(/[\d.]+/g) ?? [ "0", "0", "0" ]).map(Number)
    const scale = value.startsWith("color(") ? 255 : 1
    return { r: Math.round(n[0] * scale), g: Math.round(n[1] * scale), b: Math.round(n[2] * scale) }
}

/*  the colors of the terminal in the current color theme of the board: its paper, text, accent,
    and accent fill as background, foreground, cursor, and selection, and the palette of the
    agent tool (which draws in its light color theme with 256 colors, see "chatTaskStart")
    mapped onto the board: each color takes the text of the board for the greys, its signal
    color for the warm hues, and its accent color for the cool ones, blended into the paper by
    its lightness (so the dark colors become the full colors of the board, and the light
    backgrounds faint tints of its paper)  */
const chatTheme = (emulator: typeof import("restty")): GhosttyTheme => {
    const theme = emulator.parseGhosttyTheme(CHAT_COLORS)
    const paper = boardColor("--c-paper")
    const kinds = { grey: boardColor("--c-text"), warm: boardColor("--c-signal"), cool: boardColor("--c-accent") }
    for (let i = 0; i < 256; i++) {
        const c   = (i < 16 ? theme.colors.palette[i] : undefined) ?? xterm(i)
        const max = Math.max(c.r, c.g, c.b)
        const min = Math.min(c.r, c.g, c.b)
        let kind: keyof typeof kinds = "grey"
        if (max > 0 && (max - min) / max >= 0.15) {
            const d   = max - min
            const hue = max === c.r ? (60 * (c.g - c.b) / d + 360) % 360 : max === c.g ? 60 * (c.b - c.r) / d + 120 : 60 * (c.r - c.g) / d + 240
            kind = hue < 75 || hue >= 285 ? "warm" : "cool"
        }
        const light = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255
        const share = Math.min(1, (1 - light) / (kind === "grey" ? 1 : 0.5))
        const to    = kinds[kind]
        theme.colors.palette[i] = {
            r: Math.round(to.r * share + paper.r * (1 - share)),
            g: Math.round(to.g * share + paper.g * (1 - share)),
            b: Math.round(to.b * share + paper.b * (1 - share))
        }
    }
    theme.colors.background          = paper
    theme.colors.foreground          = kinds.grey
    theme.colors.cursor              = kinds.cool
    theme.colors.selectionBackground = boardColor("--c-accent-fill")
    return theme
}

/*  let the emulator render with at least two device pixels per CSS pixel (by a floor on the
    ratio of the board's window, which nothing else of the board reads): it draws its glyphs
    itself, without the subpixel smoothing of the browser, and reads the ratio at its start only,
    so on a screen of a lower ratio, and after moving the window there, its glyphs get coarse,
    while the browser scales the denser canvas down smoothly  */
let supersampled = false
const supersample = (): void => {
    if (supersampled)
        return
    supersampled = true
    const own   = Object.getOwnPropertyDescriptor(window, "devicePixelRatio")
    const proto = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(window) as object, "devicePixelRatio")
    const read  = (own ?? proto)?.get?.bind(window)
    if (read !== undefined)
        Object.defineProperty(window, "devicePixelRatio", { configurable: true, get: () => Math.max(2, read() as number) })
}

/*  attach the terminal emulator in the element <root> to the chat about the task <id>, started by
    the ASE service unless it runs already (as an ended one starts again when shown again),
    reporting its starting, its end, and its failures by <note>, following the color theme of the
    board, and return the detaching of it (on hiding the chat) and the pressing of a button of
    the button bar above it, where a chat hidden meanwhile (<hidden>) is not attached at all  */
export type ChatAttached = { detach: () => void, press: (button: ChatButton) => void }

/*  give the keys to the attached chat (if any), like the click into it  */
let focuser: (() => void) | null = null
export const focusChat = (): void => {
    focuser?.()
}
export const chatAttach = async (id: string, root: HTMLElement,
    note: (text: string | null) => void, hidden: () => boolean): Promise<ChatAttached> => {
    const unattached: ChatAttached = { detach: () => {}, press: () => {} }
    chatEnded.value = false
    const [ state, emulator ] = await Promise.all([
        api<{ url: string }>(`/task-chat/${encodeURIComponent(id)}`, {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ cols: COLS_INIT, rows: ROWS_INIT })
        }, true),
        import("restty").catch((err: unknown) => err instanceof Error ? err : new Error(String(err)))
    ])
    if (hidden())
        return unattached
    if (state.error !== undefined || emulator instanceof Error) {
        chatEnded.value = true
        note(`starting the chat failed: ${state.error ?? (emulator as Error).message}`)
        actionError.value = `chatting about task "${id}" failed: ${state.error ?? (emulator as Error).message}`
        return unattached
    }

    /*  report the end and the failure of the agent tool, which only the WebSocket tells
        (as the emulator shows neither), by wrapping the callbacks of its transport, and set
        the answers of the emulator right (see below)  */
    const transport = emulator.createWebSocketPtyTransport()
    const queried: ("da1" | "da2")[] = []
    let   blurred = false

    /*  a failed agent tool gives the keys back to the task dialog, like in the terminal board  */
    const release = () => {
        if (document.activeElement instanceof HTMLElement && root.contains(document.activeElement))
            document.activeElement.blur()
    }
    const reporting: PtyTransport = {
        ...transport,
        connect: (options) => transport.connect({
            ...options,
            callbacks: {
                ...options.callbacks,

                /*  note the device attributes queries of the output, which the emulator answers
                    while processing it (see below)  */
                onData: (text) => {
                    for (const m of text.matchAll(DA_QUERY))
                        queried.push(m[1] === ">" ? "da2" : "da1")
                    options.callbacks.onData?.(text)
                    queried.length = 0
                },
                onExit: (code) => {
                    options.callbacks.onExit?.(code)

                    /*  a regular end (like "/exit") hides the chat, a failed one stays with its note  */
                    if (code === 0 && chatTask.value === id) {
                        chatTask.value = null
                        notify(`chat about task "${id}" ended`)
                    }
                    else if (code !== 0) {
                        chatEnded.value = true
                        release()
                        note(`agent tool ended (exit code ${code}, show the chat again to restart it)`)
                        notify(`chat about task "${id}": agent tool ended (exit code ${code})`)
                    }
                },
                onError: (message) => {
                    options.callbacks.onError?.(message)
                    chatEnded.value = true
                    release()
                    note(message)
                    notify(`chat about task "${id}": agent tool failed: ${message}`)
                }
            }
        }),

        /*  the answers of the emulator to the queries of the program, set right for Claude: the
            emulator answers the device attributes query (DA1, which Claude sends after its other
            queries as their end) before the queries sent ahead of it, so that answer goes out a
            moment later, it answers the secondary one (DA2) like DA1, which a program like tmux
            takes as a key then, so that answer becomes the one of Ghostty, and it names itself
            "libghostty" (resp. its core) where Claude only knows "ghostty" for the terminal
            images it renders  */
        sendInput: (data) => {
            /*  drop the focus-out/focus-in pair the emulator reports on each press of a mouse
                button (as it moves the focus from its input to its canvas and back), which makes
                Claude cancel the drag of the press (and hence its selection), by holding back a
                focus-out until the handling of the event is done  */
            if (data === "\x1b[O") {
                blurred = true
                queueMicrotask(() => {
                    if (blurred) {
                        blurred = false
                        transport.sendInput(data)
                    }
                })
                return true
            }
            if (data === "\x1b[I" && blurred) {
                blurred = false
                return true
            }
            if (data.startsWith("\x1b[?") && data.endsWith("c") && /^[\d;]*$/.test(data.slice(3, -1))) {
                const answer = queried.shift() === "da2" ? DA2_ANSWER : data
                setTimeout(() => { transport.sendInput(answer) }, DA1_DELAY_MS)
                return true
            }
            return transport.sendInput(data.replace("\x1bP>|libghostty", "\x1bP>|ghostty"))
        }
    }
    supersample()

    /*  the colors of the terminal in the color theme of the board, with the margins of the chat
        around the emulator in its background  */
    const theme    = chatTheme(emulator)
    const surround = (bg: RGB | undefined) => {
        if (root.parentElement !== null && bg !== undefined)
            root.parentElement.style.background = `rgb(${bg.r}, ${bg.g}, ${bg.b})`
    }
    surround(theme.colors.background)
    const restty: Restty = new emulator.Restty({
        root,

        /*  the pane transparent and undimmed, as its default black background shines through
            the fractional pixels of the canvas edges as a thin grey line  */
        surface: {
            paneStyles: { paneBackground: "transparent", splitBackground: "transparent", inactivePaneOpacity: 1 }
        },

        /*  the font size as the em size (instead of the font height), yielding the glyph size
            and nearly the line height of a Ghostty terminal with "font-size = 15"  */
        terminal: {
            fonts, ligatures: false, theme,
            fontSize: 15, fontSizeMode: "em",
            fontHinting: true, fontHintTarget: "light", alphaBlending: "linear-corrected"
        },
        services: {
            ptyTransport:       reporting,
            beforeRenderOutput: () => { note(null) }
        }
    })
    restty.connectPty(`${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}${state.url}`)

    /*  the chat takes the keys on its start, unless a popup took them meanwhile, and never once
        its agent tool ended, like in the terminal board  */
    const focus = () => {
        if (!popupOpen.value && !chatEnded.value)
            restty.focus()
    }
    focus()
    focuser = focus

    /*  follow the color theme of the board, which is cycled by the board, resp. changed by the
        system for the theme "auto", by observing both  */
    const recolor = () => {
        const theme = chatTheme(emulator)
        surround(theme.colors.background)
        restty.applyTheme(theme, "board")
    }
    const watcher = new MutationObserver(recolor)
    const scheme  = window.matchMedia("(prefers-color-scheme: dark)")
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: [ "data-theme" ] })
    scheme.addEventListener("change", recolor)
    return {
        detach: () => {
            if (focuser === focus)
                focuser = null
            watcher.disconnect()
            scheme.removeEventListener("change", recolor)
            restty.destroy()
        },

        /*  send the keystrokes of a button as input of the terminal (bypassing the filtering of the
            answers of the emulator above), keeping the keys where they are (as the buttons never take
            them, like in the terminal board)  */
        press: (button) => {
            chatButtonSend(button, (data) => { transport.sendInput(data) }).catch(() => {})
        }
    }
}

