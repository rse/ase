/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { ref, watch, nextTick } from "vue"
import type { GhosttyTheme, ResttyFontInput, ResttyFontUrlInput, Restty, PtyTransport } from "restty"

import {
    api, openTask, task, view, surface, toggle, setSplit, notify, notifyStop, actionError, actionNote, popupOpen, newChat, chatNames,
    SHARE_MIN, SHARE_MAX, SPLIT_DEFAULT
} from "./ase-task-board-web-client-model"
import { chatButtons, chatButtonSend }          from "./ase-chat-buttons"
import type { ChatButton, ChatVoiceKey }        from "./ase-chat-buttons"
import {
    chatRecording, chatPrompt, chatPromptShown, chatHold, chatDictationNote, ChatKept, CHAT_STOP_INPUT,
    CHAT_DICTATION_MS, CHAT_SPACE_MS, CHAT_DICTATION_FAILED, CHAT_DICTATION_REFUSED, CHAT_DICTATION_HIDDEN
}                                               from "./ase-chat-dictation"
import type { ChatPrompt, ChatVoiceMode }       from "./ase-chat-dictation"
import { micOpen }                              from "./ase-task-board-web-client-microphone"
import type { Microphone }                      from "./ase-task-board-web-client-microphone"
import { ChatColors, chatRewriter, rgbOf, hexOf, darken, xterm } from "./ase-chat-colors"

/*  the task whose task dialog shows the chat about it (as opening another task must not start
    its chat), cleared on closing the task dialog resp. switching it to another task (as opening
    it again must not start the chat either, like in the terminal board), whether the chat has
    the focus (and hence all keys), and whether its agent tool ended with a failure  */
export const chatTask    = ref<string | null>(null)
export const chatFocused = ref(false)
export const chatEnded   = ref(false)

/*  the dictation of the shown chat: not offered, off, starting, or on (while the agent tool
    records), whether it is in the hold mode, the names of its language and key, and whether text in the
    prompt keeps it from starting  */
type Dictation = "none" | "off" | "starting" | "on"
export const chatDictation = ref<Dictation>("none")
export const chatHolding   = ref(false)
export const chatVoice     = ref("")
export const chatVoiceName = ref("")
export const chatPrompted  = ref(false)

/*  the notice on the running recording (empty for none), cleared (if still shown) on its end  */
let chatNoted = ""

const chatGone = (label: string) => chatEnded.value ?
    `${label} closed` : `${label} suspended (it keeps running)`
const taskLabel = (id: string) => `chat about task "${id}"`
watch(() => task.value?.id, (shown, prev) => {
    if (chatTask.value !== null && prev === chatTask.value && shown !== chatTask.value) {
        /*  keep an error resp. extend a notice of the action closing the task dialog (like a save),
            but not the one on a recording, which ends with it  */
        if (actionError.value === null) {
            const gone = chatGone(taskLabel(chatTask.value))
            notify(actionNote.value !== null && actionNote.value !== chatNoted ? `${actionNote.value}; ${gone}` : gone)
        }
        chatTask.value = null
    }
})

/*  the smallest window width for the chat beside the task plan (two columns of 512 pixels, as on an iPad in landscape)  */
const BESIDE_MIN = 1024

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
        notify(chatGone(taskLabel(id)))
    }
    else {
        chatTask.value = id
        if (task.value?.id !== id)
            openTask(id)
    }
}

/*  the chat a Chat component attaches to: its start route, label (naming it in the notes), and buttons
    of the button bar, whether the bar offers to place the chat, whether it takes the keys on its
    start, how to toggle it, and how to hide it (answering whether it was shown)  */
export type ChatTarget = {
    route: string, label: string, buttons: ChatButton[], place: boolean, focus: () => boolean, toggle: () => void, close: () => boolean
}
export const taskChat = (id: string): ChatTarget => ({
    route: `/task-chat/${encodeURIComponent(id)}`, label: taskLabel(id), buttons: chatButtons, place: true,
    focus: () => true,
    toggle: () => toggleChat(id),
    close: () => {
        const shown = chatTask.value === id
        if (shown)
            chatTask.value = null
        return shown
    }
})

/*  the board chat shown by the chats view: the selected one (none once suspended or ended), where
    the first one running is selected initially only, and one ended (by the service) stays selected
    while shown, so its note stays readable, but not while another view is shown  */
export const chatSel = ref("")
let chatsInit = true
watch(chatNames, (names, prev) => {
    if (chatsInit && chatSel.value === "")
        chatSel.value = names[0] ?? ""
    else if (view.value !== "chats" && prev.includes(chatSel.value) && !names.includes(chatSel.value))
        chatSel.value = ""
    chatsInit = false
})

/*  whether a chat is shown: in the task dialog, resp. without it in the chats view  */
export const chatShown = (): boolean =>
    task.value !== null ? chatTask.value === task.value.id : view.value === "chats" && chatSel.value !== ""

/*  the board chat started by the new chat popup, which takes the keys once on its start (while a
    board chat selected by its tab does not, like in the terminal board)  */
let chatFocusNext = ""

/*  the board chat of a name: only exited resp. interrupted by the buttons of its bar, and not placed  */
export const boardChat = (name: string): ChatTarget => {
    const label = `board chat "${name}"`
    return {
        route: `/board-chat/${encodeURIComponent(name)}`, label,
        buttons: chatButtons.filter((button) => button.id === "exit" || button.id === "esc"), place: false,
        focus: () => {
            const take = chatFocusNext === name
            chatFocusNext = ""
            return take
        },
        toggle: () => {
            chatSel.value = ""
            notify(chatGone(label))
        },
        close: () => {
            const shown = chatSel.value === name
            if (shown)
                chatSel.value = ""
            return shown
        }
    }
}

/*  the name field of the new chat popup, and its opening and cancelling  */
export const newChatEl = ref<HTMLInputElement | null>(null)
export const openNewChat = () => {
    newChat.value = { name: "" }
    nextTick(() => newChatEl.value?.focus())
}
export const cancelNewChat = () => {
    if (newChat.value !== null)
        notify("starting a board chat cancelled")
    newChat.value = null
}

/*  start the board chat of the name of the new chat popup (by showing it, which starts it unless it
    runs already), where an invalid name keeps the popup open  */
export const submitNewChat = () => {
    const name = newChat.value?.name.trim() ?? ""
    if (name === "") {
        newChatEl.value?.focus()
        return
    }
    if (!/^[A-Za-z0-9#][A-Za-z0-9#_-]*$/.test(name)) {
        notify(`invalid board chat name "${name}" (expected [A-Za-z0-9#][A-Za-z0-9#_-]*)`)
        newChatEl.value?.focus()
        return
    }
    newChat.value = null

    /*  give the keys to the chat on its start (resp. at once, if shown already), and re-show an
        ended chat, to restart it  */
    const restart = chatSel.value === name && !chatNames.value.includes(name)
    if (chatSel.value === name && !restart)
        focusChat()
    else
        chatFocusNext = name
    chatSel.value = restart ? "" : name
    if (restart)
        nextTick(() => { chatSel.value = name })
    notify(chatNames.value.includes(name) ? `board chat "${name}" selected` : `starting board chat "${name}"`)
}

/*  answer the new chat popup: RETURN starts the chat, ESC cancels, and all other keys belong to the
    name field, as do all keys while an input method composes text  */
export const onNewChatKey = (ev: KeyboardEvent) => {
    if (ev.isComposing || ev.keyCode === 229)
        return
    if (ev.key === "Enter" && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault()
        submitNewChat()
    }
    else if (ev.key === "Escape") {
        ev.preventDefault()
        cancelNewChat()
    }
    else if (ev.key === "Tab")
        ev.preventDefault()
}

/*  in the chats view, the left/right arrows select the previous/next board chat (staying on the
    first resp. last one), and "n" opens the popup starting a new one  */
export const onChatsKey = (ev: KeyboardEvent) => {
    if (ev.target instanceof HTMLInputElement || ev.ctrlKey || ev.metaKey || ev.altKey)
        return
    const names = chatNames.value
    if ((ev.key === "ArrowLeft" || ev.key === "ArrowRight") && names.length > 0) {
        const i = names.indexOf(chatSel.value) + (ev.key === "ArrowLeft" ? -1 : 1)
        chatSel.value = names[Math.max(0, Math.min(names.length - 1, i))]
    }
    else if (ev.key === "n")
        openNewChat()
    else
        return
    ev.preventDefault()
}

/*  the terminal size a chat starts with, until the emulator tells its own, and the maximum
    width (see "SIZE_MAX" of "ase-pty-process")  */
const COLS_INIT = 80
const ROWS_INIT = 24
const COLS_MAX  = 1000

/*  the fonts of the terminal emulator, which takes TrueType fonts only: the code font of the
    board in its four faces (selected by the "Bold" and "Oblique" in their names), followed by
    the fallbacks for the punctuation, technical symbols (like the "⎇" of the statusline, which
    is less flat in DejaVu Sans than in Noto Sans Symbols), symbols, mathematical symbols,
    arrows, and emojis the agent tool draws (which the code font lacks), all served below FONT_URL  */
const FONT_URL = "/task-chat/font/"
const fonts: ResttyFontInput[] = ([
    { url: "DejaVuSansMono.ttf",             name: "DejaVu Sans Mono",              weight: 400 },
    { url: "DejaVuSansMono-Bold.ttf",        name: "DejaVu Sans Mono Bold",         weight: 700 },
    { url: "DejaVuSansMono-Oblique.ttf",     name: "DejaVu Sans Mono Oblique",      weight: 400, style: "italic" },
    { url: "DejaVuSansMono-BoldOblique.ttf", name: "DejaVu Sans Mono Bold Oblique", weight: 700, style: "italic" },
    { url: "NotoSansMono.ttf",               name: "Noto Sans Mono",                weight: 400 },
    { url: "DejaVuSans.ttf",                 name: "DejaVu Sans",                   weight: 400 },
    { url: "NotoSansSymbols.ttf",            name: "Noto Sans Symbols",             weight: 400 },
    { url: "NotoSansSymbols2.ttf",           name: "Noto Sans Symbols 2",           weight: 400 },
    { url: "NotoSansMath.ttf",               name: "Noto Sans Math",                weight: 400 },
    { url: "NotoEmoji.ttf",                  name: "Noto Emoji",                    weight: 400 }
] satisfies ResttyFontUrlInput[]).map((font) => ({ ...font, url: FONT_URL + font.url }))

/*  the delay of the answer of the emulator to the device attributes queries, and the answer to
    the secondary one (the one of Ghostty: a VT220 of version 10), with the primary and secondary
    queries (see "chatAttach")  */
const DA1_DELAY_MS = 50
const DA2_ANSWER   = "\x1b[>1;10;0c"
/*  eslint-disable-next-line no-control-regex  */
const DA_QUERY     = /\x1b\[(>?)0?c/g

/*  the escape sequences telling whether Claude works on a turn (its status report, resp. the glyph of its
    window title, see "chatBusyScan"), and the input of a Space  */
/*  eslint-disable no-control-regex  */
const WORKING     = /\x1b\]7501;(?:[^\x07\x1b]*:)?state=([a-z]+)[:\x07\x1b]|\x1b\][02];([^\p{L}\p{N}\s]) /gu
const SPACE_INPUT = /^(?: |\x1b\[32(?:;[\d:]+)?(?<!:3)u)$/
/*  eslint-enable no-control-regex  */

/*  the colors of the terminal, as the agent tool draws in its light color theme (as started for
    the web board, see "chatTaskStart"): the color configuration of a Ghostty, in its format,
    with its 16 ANSI colors (the light sources of the mapped colors of the output, see
    "ChatColors") and the xterm palette for the other ones, where its default, cursor, and
    selection colors are inverted onto dark ones (see "darken") for the dark color theme, with its
    background (light blue, resp. white for "board.web.chat.ground" "neutral") dimmed a little
    further by CHAT_BG_DIM  */
const CHAT_BG_DIM = 0.75
const chatPalette = (dark: boolean): string => {
    const c = (hex: string): string => dark ? hexOf(darken(rgbOf(hex))) : hex
    const d = (hex: string): string => {
        const { r, g, b } = rgbOf(hex)
        return hexOf({ r: Math.round(r * CHAT_BG_DIM), g: Math.round(g * CHAT_BG_DIM), b: Math.round(b * CHAT_BG_DIM) })
    }
    const ground = document.documentElement.dataset.chatGround === "neutral" ? "#ffffff" : "#ddeeff"
    return `
    background           = ${dark ? d(c(ground)) : c(ground)}
    foreground           = ${c("#000000")}
    cursor-color         = ${c("#336699")}
    selection-background = ${c("#b2d7ff")}
    selection-foreground = cell-foreground
    palette              = 0=#000000
    palette              = 1=#a37116
    palette              = 2=#009640
    palette              = 3=#999900
    palette              = 4=#2c70bb
    palette              = 5=#b200b2
    palette              = 6=#009aa6
    palette              = 7=#646464
    palette              = 8=#646464
    palette              = 9=#bf9100
    palette              = 10=#00d940
    palette              = 11=#d5d500
    palette              = 12=#378ddf
    palette              = 13=#e500e5
    palette              = 14=#00e5e5
    palette              = 15=#f0f0f0
`
}
const chatTheme = (emulator: typeof import("./ase-task-board-web-client-restty"), dark: boolean): GhosttyTheme => {
    const theme = emulator.parseGhosttyTheme(chatPalette(dark))
    for (let i = 16; i < 256; i++)
        theme.colors.palette[i] ??= xterm(i)
    return theme
}

/*  whether the board shows its dark color theme, by the lightness of its paper color, resolved by
    the browser from its CSS variable  */
const boardDark = (): boolean => {
    const probe = document.createElement("span")
    probe.style.color = "var(--c-paper)"
    document.body.appendChild(probe)
    const value = getComputedStyle(probe).color
    probe.remove()
    const n     = (value.match(/[\d.]+/g) ?? [ "0", "0", "0" ]).map(Number)
    const scale = value.startsWith("color(") ? 255 : 1
    return (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]) * scale < 128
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

/*  give the keys to the attached chat (if any), like the click into it  */
let focuser: (() => void) | null = null
export const focusChat = (): void => {
    focuser?.()
}

/*  the URL of a WebSocket path of the service, and the time the last words of a dictation get to
    reach the agent tool from the microphone of the browser  */
const boardSocket  = (route: string): string =>
    `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}${route}`
const MIC_DRAIN_MS = 300

/*  attach the terminal emulator in the element <root> to the chat <target>, started by
    the ASE service unless it runs already (as an ended one starts again when shown again),
    reporting its starting, its end, and its failures by <note>, following the color theme of the
    board, and return the detaching of it (on hiding the chat) and the pressing of a button of
    the button bar above it, and the starting resp. stopping of its dictation, where a chat hidden
    meanwhile (<hidden>) is not attached at all  */
export type ChatAttached = { detach: () => void, press: (button: ChatButton) => void, dictate: () => void }
export const chatAttach = async (target: ChatTarget, root: HTMLElement,
    note: (text: string | null) => void, hidden: () => boolean): Promise<ChatAttached> => {
    const unattached: ChatAttached = { detach: () => {}, press: () => {}, dictate: () => {} }
    chatEnded.value     = false
    chatDictation.value = "none"
    chatPrompted.value  = false
    const [ state, emulator ] = await Promise.all([
        api<{
            url: string, neutral: string, accent: string,
            voice: string, voiceMode: ChatVoiceMode, voiceKey: ChatVoiceKey | null, microphone?: string
        }>(target.route, {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ cols: COLS_INIT, rows: ROWS_INIT })
        }, true),
        import("./ase-task-board-web-client-restty").catch((err: unknown) => err instanceof Error ? err : new Error(String(err)))
    ])
    if (hidden())
        return unattached
    if (state.error !== undefined || emulator instanceof Error) {
        chatEnded.value = true
        note(`starting the chat failed: ${state.error ?? (emulator as Error).message}`)
        actionError.value = `starting the ${target.label} failed: ${state.error ?? (emulator as Error).message}`
        return unattached
    }

    /*  a failed agent tool gives the keys back to the task dialog, like in the terminal board  */
    const focused = () => document.activeElement instanceof HTMLElement && root.contains(document.activeElement)
    const release = () => {
        if (focused())
            (document.activeElement as HTMLElement).blur()
    }
    supersample()

    /*  follow the dictation of the agent tool by its footer on the screen (see "start" below), whoever
        started it (this client, another one, or this one before a reload of the page), where <own>
        tells whether it followed a Space of this client  */
    let own    = false
    let spaced = 0
    let timer  = null as ReturnType<typeof setTimeout> | null

    /*  the prompt text left by a recording which stopped by itself (none, if <stopped> by an input of
        this client)  */
    const kept  = new ChatKept()
    let stopped = false

    /*  the last text of the screen, and the release of the key held by the button in the hold mode  */
    let screen  = ""
    let held    = null as (() => void) | null
    const dictation = (value: Dictation) => {
        if (timer !== null)
            clearTimeout(timer)
        timer = null
        if (value === "none") {
            held?.()
            held = null
        }
        own = value === "on" && Date.now() - spaced <= CHAT_DICTATION_MS
        if (value === "off" && chatDictation.value === "on" && !stopped)
            kept.keep()
        else
            kept.forget()
        stopped = false
        if (chatNoted !== "" && actionNote.value === chatNoted) {
            notifyStop()
            actionNote.value = null
        }
        chatNoted = ""
        chatDictation.value = value
        if (value === "off" || value === "none")
            micClose()
        else if (own && mic === null)
            micStart().catch(() => {})
    }

    /*  the microphone of the browser (if the machine of the agent tool has none), open while an own
        dictation starts and runs, and the sending of the last words ahead of the key stopping it  */
    let mic      = null as Microphone | null
    let opening  = 0
    let attempt  = 0
    let stopping = false
    const micClose = () => {
        attempt++
        opening  = 0
        stopping = false
        mic?.close()
        mic = null
    }
    const micStart = async (): Promise<boolean> => {
        if (state.microphone === undefined || opening !== 0)
            return false
        const mine = opening = ++attempt
        try {
            const opened = await micOpen(boardSocket(state.microphone), (regular) => {
                if (attempt !== mine)
                    return
                mic = null
                if (!regular)
                    notify("chat: the connection of the microphone was lost (press the button to stop the dictation)")
            })
            if (attempt !== mine) {
                opened.close()
                return false
            }
            mic     = opened
            opening = 0
            return true
        }
        catch (err: unknown) {
            if (attempt === mine) {
                opening = 0
                notify(`chat: the microphone is not available: ${err instanceof Error ? err.message : String(err)}`)
            }
            return false
        }
    }

    /*  stop a recording of the tap mode by the key of the dictation  */
    const finish = (input: string) => {
        if (mic === null) {
            stopped = true
            current.transport.sendInput(input)
            return
        }
        if (stopping)
            return
        stopping = true
        const mine = attempt
        setTimeout(() => {
            if (attempt !== mine || chatDictation.value !== "on")
                return
            stopping = false
            stopped  = true
            current.transport.sendInput(input)
        }, MIC_DRAIN_MS)
    }
    const follow = (recording: boolean) => {
        if (recording && (chatDictation.value === "off" || chatDictation.value === "starting")) {
            dictation("on")
            chatNoted = chatDictationNote(chatVoice.value, holding ? "hold" : "tap", chatVoiceName.value, held !== null)
            notify(chatNoted, false, true)
        }
        else if (!recording && chatDictation.value === "on")
            dictation("off")
    }
    const unhold = () => {
        held?.()
        held = null
        if (holding && chatDictation.value === "starting")
            dictation("off")
    }

    /*  follow whether the agent tool works on a turn by its output  */
    let tail    = ""
    let working = false
    const listen = (text: string) => {
        const all  = tail + text
        const last = [ ...all.matchAll(WORKING) ].at(-1)
        tail = all.slice(-256)
        if (last !== undefined)
            working = last[1] !== undefined ? last[1] === "working" : last[2] !== "✳"
    }
    const voiceKey = state.voiceKey
    const spacing  = voiceKey?.input === " "
    const holding  = state.voiceMode === "hold"
    chatHolding.value   = holding
    chatVoice.value     = state.voice
    chatVoiceName.value = voiceKey?.label ?? ""
    if (state.voice !== "" && voiceKey !== null)
        dictation("off")

    /*  tell whether a key press is the one of the dictation, by its position if the modifiers change
        its character (like Option on macOS)  */
    const isVoiceKey = (ev: KeyboardEvent): boolean => {
        if (voiceKey === null || ev.isComposing)
            return false
        const mods = (ev.shiftKey ? 1 : 0) | (ev.altKey ? 2 : 0) | (ev.ctrlKey ? 4 : 0) | (ev.metaKey ? 8 : 0)
        if (spacing)
            return ev.code === "Space"
        const char = /^[\x20-\x7e]$/.test(ev.key) ? ev.key.toLowerCase() : ev.code.replace(/^(?:Key|Digit)/, "").toLowerCase()
        return mods === voiceKey.mods && char === voiceKey.char
    }

    /*  drop the repetitions of the held key of the dictation while it starts resp. runs (as they would
        stop it again), and those of its first moment (as it is not yet known whether it starts any),
        unless in the hold mode (which depends on them), and send a key other than Space on our own, as
        the browser can turn it into another character  */
    let pressed = 0
    const onVoiceKey = (ev: KeyboardEvent) => {
        if (chatDictation.value === "none" || voiceKey === null || !isVoiceKey(ev))
            return
        const repeated = !holding && ev.repeat && (chatDictation.value !== "off" || Date.now() - pressed < CHAT_SPACE_MS)
        if (!ev.repeat)
            pressed = Date.now()
        if (repeated || !spacing) {
            ev.preventDefault()
            ev.stopImmediatePropagation()
        }
        if (!repeated && !spacing) {
            unhold()
            if (chatDictation.value === "off")
                spaced = Date.now()
            if (chatDictation.value === "on" && !holding)
                finish(voiceKey.input)
            else {
                stopped = chatDictation.value === "on"
                current.transport.sendInput(voiceKey.input)
            }
        }
    }
    root.addEventListener("keydown", onVoiceKey, true)

    /*  start the emulator, attached to the chat, in the light resp. dark color theme of the board  */
    const start = (dark: boolean) => {
        /*  the colors of the output quantized onto the palette of the base colors of the board
            (see "ase-chat-colors"), with the ANSI colors of the terminal as their light
            sources, its default foreground mapped onto the palette, too, and the margins of the
            chat around the emulator in its default background  */
        const theme  = chatTheme(emulator, dark)
        const bg     = theme.colors.background ?? { r: 255, g: 255, b: 255 }
        const colors = new ChatColors(state.neutral, state.accent, {
            ansi: theme.colors.palette.map((c) => c !== undefined ? hexOf(c) : undefined),
            fg:   hexOf(theme.colors.foreground ?? { r: 0, g: 0, b: 0 }),
            bg:   hexOf(bg),
            dark
        })
        const rewrite = chatRewriter(colors)
        theme.colors.foreground = rgbOf(colors.fg ?? "#000000")
        if (root.parentElement !== null)
            root.parentElement.style.background = `rgb(${bg.r}, ${bg.g}, ${bg.b})`

        /*  report the end and the failure of the agent tool, which only the WebSocket tells
            (as the emulator shows neither), unless the emulator was replaced meanwhile, by
            wrapping the callbacks of its transport, recolor its output (see above), and set the
            answers of the emulator right (see below)  */
        const transport = emulator.createWebSocketPtyTransport()
        const queried: ("da1" | "da2")[] = []
        let   blurred = false
        let   live    = true
        const reporting: PtyTransport = {
            ...transport,
            connect: (options) => transport.connect({
                ...options,
                callbacks: {
                    ...options.callbacks,

                    /*  note the device attributes queries of the output (before its recoloring),
                        which the emulator answers while processing it (see below)  */
                    onData: (text) => {
                        listen(text)
                        for (const m of text.matchAll(DA_QUERY))
                            queried.push(m[1] === ">" ? "da2" : "da1")
                        options.callbacks.onData?.(rewrite(text))
                        queried.length = 0
                    },
                    onExit: (code) => {
                        options.callbacks.onExit?.(code)
                        if (!live)
                            return

                        /*  a regular end (like "/exit") hides the chat, a failed one stays with its note  */
                        dictation("none")
                        if (code === 0 && target.close())
                            notify(`${target.label} ended`)
                        else if (code !== 0) {
                            chatEnded.value = true
                            release()
                            note(`agent tool ended (exit code ${code}, show the chat again to restart it)`)
                            notify(`${target.label}: agent tool ended (exit code ${code})`)
                        }
                    },
                    onError: (message) => {
                        options.callbacks.onError?.(message)
                        if (!live)
                            return
                        chatEnded.value = true
                        dictation("none")
                        release()
                        note(message)
                        notify(`${target.label}: agent tool failed: ${message}`)
                    }
                }
            }),

            /*  the answers of the emulator to the queries of the program, set right for Claude:
                the emulator answers the device attributes query (DA1, which Claude sends after
                its other queries as their end) before the queries sent ahead of it, so that
                answer goes out a moment later, it answers the secondary one (DA2) like DA1, which
                a program like tmux takes as a key then, so that answer becomes the one of
                Ghostty, and it names itself "libghostty" (resp. its core) where Claude only knows
                "ghostty" for the terminal images it renders  */
            sendInput: (data) => {
                /*  drop the focus-out/focus-in pair the emulator reports on each press of a mouse
                    button (as it moves the focus from its input to its canvas and back), which
                    makes Claude cancel the drag of the press (and hence its selection), by holding
                    back a focus-out until the handling of the event is done  */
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

                /*  a Space (if it is its key) can start the dictation, and any key press ends it, and
                    releases the key held by the button  */
                if (CHAT_STOP_INPUT.test(data))
                    unhold()
                if (chatDictation.value === "off" && spacing && SPACE_INPUT.test(data))
                    spaced = Date.now()
                else if (chatDictation.value === "on" && mic !== null && !holding && spacing && SPACE_INPUT.test(data)) {
                    finish(data)
                    return true
                }
                else if (chatDictation.value === "on" && CHAT_STOP_INPUT.test(data))
                    stopped = true
                return transport.sendInput(data.replace("\x1bP>|libghostty", "\x1bP>|ghostty"))
            }
        }

        /*  read the rows of the screen (even while the user scrolled back) from the core of the
            emulator on each update of its screen, which only its session gives access to, for
            the indicator of a recording and for text in the prompt (the latter for the tap mode only)  */
        const session = emulator.getDefaultResttyRuntimeSession()
        const observing: typeof session = {
            ...session,
            getWasm: async () => {
                const core = await session.getWasm()
                const wasm = Object.create(core) as typeof core
                wasm.renderUpdate = (handle) => {
                    core.renderUpdate(handle)
                    if (!live || chatDictation.value === "none")
                        return
                    const { restty_scrollbar_total: total, restty_scrollbar_len: len, restty_scrollbar_offset: offset } = core.exports
                    const rows = len?.(handle) ?? 0
                    const last = (total?.(handle) ?? 0) - (offset?.(handle) ?? 0) - 1
                    if (rows === 0)
                        return
                    const first = last - rows + 1
                    const row   = (i: number, cols = COLS_MAX + 1) =>
                        cols <= 0 ? "" : core.getSelectionText(handle, first + i, 0, first + i, cols - 1)
                    const x     = core.exports.restty_active_cursor_x?.(handle) ?? -1
                    const y     = core.exports.restty_active_cursor_y?.(handle) ?? -1
                    let prompt: ChatPrompt | null
                    try {
                        screen = core.getSelectionText(handle, first, 0, last, COLS_MAX)
                        prompt = holding ? null : chatPrompt(rows, x, y, row)
                    }
                    catch {
                        /*  keep the state, as a failed reading must not break the rendering  */
                        return
                    }
                    follow(chatRecording(screen, state.voiceMode ?? "tap"))
                    const resume = kept.resumable(prompt)
                    chatPrompted.value = prompt !== null && prompt.filled && !resume
                }
                return wasm
            }
        }
        const restty: Restty = new emulator.Restty({
            root,
            session: observing,

            /*  the pane transparent and undimmed, as its default black background shines through
                the fractional pixels of the canvas edges as a thin grey line, and created without
                taking the keys (which only "focus" gives it, see below)  */
            surface: {
                paneStyles: { paneBackground: "transparent", splitBackground: "transparent", inactivePaneOpacity: 1 },
                createInitialPane: { focus: false }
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
        restty.connectPty(boardSocket(state.url))
        return {
            dark, restty, transport,
            stop: () => {
                live = false
                restty.destroy()
            }
        }
    }
    let current = start(boardDark())

    /*  paste resp. drop images into the chat (as the emulator takes texts only) by storing them at the
        service and pasting their paths, which the agent tool takes as images, except for an image
        which is just the rendering of a copied text (like the cells of a spreadsheet)  */
    const imagesOf = (data: DataTransfer | null): File[] => {
        if (data === null || (data.types.includes("text/plain") && data.types.includes("text/html")))
            return []
        return [ ...data.files ].filter((file) => file.type.startsWith("image/"))
    }
    const insert = async (images: File[]) => {
        for (const image of images) {
            const stored = await api<{ path?: string }>("/task-chat/image/new", {
                method: "POST", headers: { "Content-Type": image.type }, body: image
            })
            if (stored.error !== undefined || stored.path === undefined)
                notify(`chat: pasting the image failed: ${stored.error ?? "refused by the service"}`)
            else if (!hidden())
                current.transport.sendInput(`\x1b[200~${stored.path}\x1b[201~`)
        }
    }
    const onImages = (ev: ClipboardEvent | DragEvent) => {
        const images = imagesOf(ev instanceof DragEvent ? ev.dataTransfer : ev.clipboardData)
        if (images.length === 0)
            return
        ev.preventDefault()
        ev.stopImmediatePropagation()
        insert(images).catch(() => {})
    }
    const onDragOver = (ev: DragEvent) => {
        if (ev.dataTransfer?.types.includes("Files"))
            ev.preventDefault()
    }
    root.addEventListener("paste",    onImages,   true)
    root.addEventListener("drop",     onImages,   true)
    root.addEventListener("dragover", onDragOver, true)

    /*  the chat takes the keys on its start (if its target does), unless a popup took them
        meanwhile, and never once its agent tool ended, like in the terminal board  */
    const focus = () => {
        if (!popupOpen.value && !chatEnded.value)
            current.restty.focus()
    }
    if (target.focus())
        focus()
    focuser = focus

    /*  follow the color theme of the board, which is cycled by the board, resp. changed by the
        system for the theme "auto", by observing both, with the emulator started again in the
        other color theme (keeping the keys), as the colors of its output are mapped on their
        receipt, where the service replays the screen and scrollback of the chat on attaching  */
    const recolor = () => {
        const dark = boardDark()
        if (dark === current.dark)
            return
        const keys = focused()

        /*  keep an own dictation the own one, once the other emulator shows it again  */
        if (own)
            spaced = Date.now()
        current.stop()
        current = start(dark)
        if (keys)
            focus()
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
            root.removeEventListener("keydown",  onVoiceKey, true)
            root.removeEventListener("paste",    onImages,   true)
            root.removeEventListener("drop",     onImages,   true)
            root.removeEventListener("dragover", onDragOver, true)

            /*  cancel an own dictation, as nothing shows the recording here anymore (but not the one of
                another client), and not a merely starting one during a turn, as without a recording the
                Escape interrupts the turn, resp. while the microphone still opens  */
            if ((chatDictation.value === "on" && own) || (chatDictation.value === "starting" && !working && opening === 0))
                current.transport.sendInput("\x1b")
            dictation("none")
            current.stop()
        },

        /*  send the keystrokes of a button as input of the terminal (bypassing the filtering of the
            answers of the emulator above), keeping the keys where they are (as the buttons never take
            them, like in the terminal board)  */
        press: (button) => {
            unhold()
            stopped = chatDictation.value === "on"
            chatButtonSend(button, (data) => { current.transport.sendInput(data) }).catch(() => {})
        },

        /*  start resp. stop (and send) the dictation by the key of the agent tool for both, which
            (as Space) only types a space into a prompt which is not empty, so a failed start is
            told, while the screen tells its end, resp. in the hold mode by holding this key from one
            press of the button to the next one (but not while the page is hidden, as its timers and
            its screen stall then)  */
        dictate: () => {
            if (chatDictation.value === "none" || voiceKey === null)
                return
            const hold = () => {
                spaced = Date.now()
                if (chatDictation.value === "off")
                    dictation("starting")
                held = chatHold(
                    () => { current.transport.sendInput(voiceKey.input) },
                    () => document.hidden ? null : screen,
                    (why) => {
                        unhold()
                        if (why !== null)
                            notify(why, false, true)
                    }
                )
            }
            const tap = () => {
                spaced = Date.now()
                dictation("starting")
                timer = setTimeout(() => {
                    dictation("off")
                    notify(CHAT_DICTATION_FAILED, false, true)
                }, CHAT_DICTATION_MS)
                current.transport.sendInput(voiceKey.input)
            }
            const refused = () => {
                const why = chatPrompted.value ? CHAT_DICTATION_REFUSED : chatPromptShown(screen) ? null : CHAT_DICTATION_HIDDEN
                if (why !== null)
                    notify(why, false, true)
                return why !== null
            }
            if (held !== null)
                unhold()
            else if (chatDictation.value === "on" && !holding)
                finish(voiceKey.input)
            else if (chatDictation.value === "starting" && opening !== 0)
                dictation("off")
            else if (chatDictation.value === "off" && state.microphone !== undefined) {
                /*  open the microphone first, as this can ask the user for the permission  */
                if (!holding && refused())
                    return
                dictation("starting")
                const mine = attempt + 1
                micStart().then((opened) => {
                    if (opened && holding)
                        hold()
                    else if (opened && !refused())
                        tap()
                    else if (attempt === mine)
                        dictation("off")
                }).catch(() => {})
            }
            else if (holding)
                hold()
            else if (chatDictation.value === "off" && !refused())
                tap()
        }
    }
}

