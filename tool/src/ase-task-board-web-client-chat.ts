/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { ref, watch, nextTick } from "vue"
import type { GhosttyTheme, ResttyFontInput, ResttyShaderStage, Restty, PtyTransport } from "restty"

import {
    api, openTask, task, view, surface, toggle, setSplit, notify, actionError, actionNote, popupOpen, newChat, chatNames,
    SHARE_MIN, SHARE_MAX, SPLIT_DEFAULT
} from "./ase-task-board-web-client-model"
import { chatButtons, chatButtonSend }          from "./ase-task-chat-buttons"
import type { ChatButton }                      from "./ase-task-chat-buttons"

/*  the task whose task dialog shows the chat about it (as opening another task must not start
    its chat), cleared on closing the task dialog resp. switching it to another task (as opening
    it again must not start the chat either, like in the terminal board), whether the chat has
    the focus (and hence all keys), and whether its agent tool ended with a failure  */
export const chatTask    = ref<string | null>(null)
export const chatFocused = ref(false)
export const chatEnded   = ref(false)
const chatGone = (label: string) => chatEnded.value ?
    `${label} closed` : `${label} suspended (it keeps running)`
const taskLabel = (id: string) => `chat about task "${id}"`
watch(() => task.value?.id, (shown, prev) => {
    if (chatTask.value !== null && prev === chatTask.value && shown !== chatTask.value) {
        /*  keep an error resp. extend a notice of the action closing the task dialog (like a save)  */
        if (actionError.value === null) {
            const gone = chatGone(taskLabel(chatTask.value))
            notify(actionNote.value !== null ? `${actionNote.value}; ${gone}` : gone)
        }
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
        notify(chatGone(taskLabel(id)))
    }
    else {
        chatTask.value = id
        if (task.value?.id !== id)
            openTask(id)
    }
}

/*  the chat a Chat component attaches to: its start route, label (naming it in the notes), and buttons
    of the button bar, whether the bar offers to place the chat, how to toggle it, and how to hide it
    (answering whether it was shown)  */
export type ChatTarget = {
    route: string, label: string, buttons: ChatButton[], place: boolean, toggle: () => void, close: () => boolean
}
export const taskChat = (id: string): ChatTarget => ({
    route: `/task-chat/${encodeURIComponent(id)}`, label: taskLabel(id), buttons: chatButtons, place: true,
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

/*  the board chat of a name: only suspended and exited by the buttons of its bar, and not placed  */
export const boardChat = (name: string): ChatTarget => {
    const label = `board chat "${name}"`
    return {
        route: `/board-chat/${encodeURIComponent(name)}`, label,
        buttons: chatButtons.filter((button) => [ "SUSPEND", "EXIT" ].includes(button.label)), place: false,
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
    runs already, where the service refuses an invalid name)  */
export const submitNewChat = () => {
    const name = newChat.value?.name ?? ""
    if (name === "") {
        newChatEl.value?.focus()
        return
    }
    newChat.value = null

    /*  re-show an ended chat, to restart it  */
    const restart = chatSel.value === name && !chatNames.value.includes(name)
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

/*  the light colors of the terminal, as the agent tool draws in its light color theme (as
    started for the web board, see "chatTaskStart"): the color configuration of a Ghostty, in
    its format, with its 16 ANSI colors and the xterm palette for the other ones  */
const CHAT_COLORS = `
    background           = #ddeeff
    foreground           = #000000
    cursor-color         = #7db4ea
    selection-background = #b2d7ff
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
const chatTheme = (emulator: typeof import("restty")): GhosttyTheme => {
    const theme = emulator.parseGhosttyTheme(CHAT_COLORS)
    for (let i = 16; i < 256; i++)
        theme.colors.palette[i] ??= xterm(i)
    return theme
}

/*  the dark colors of the terminal, mapped from its light ones (as the agent tool keeps drawing
    in its light color theme) on each pixel in the OKLab color space: hue and chroma are kept,
    while the lightness is inverted, from the one of the background (becoming DARK_GROUND) down
    to black (becoming DARK_INK), with the middle tones lifted by DARK_GAMMA  */
const DARK_GROUND = 0.22
const DARK_INK    = 0.93
const DARK_GAMMA  = 0.7
type RGB = { r: number, g: number, b: number }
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
const darken = (c: RGB, ground: number): RGB => {
    const [ L, A, B ] = oklab(c)
    const d = 1 - L / ground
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

/*  the same mapping as a shader stage of the emulator (with the lightness of the background,
    DARK_GROUND, DARK_INK, DARK_GAMMA, and whether WebGPU pixels are sRGB-encoded as its
    parameters), in GLSL for WebGL, whose pixels are sRGB-encoded, resp. in WGSL for WebGPU,
    whose pixels are linear in sRGB textures only (see "gpuEncoded"), generated from one body  */
const DARK_STAGE = (wgsl: boolean): string => {
    const decode = "c = mix(c / 12.92, pow((c + 0.055) / 1.055, V3(2.4)), step(V3(0.04045), c));"
    const encode = "c = mix(c * 12.92, 1.055 * pow(c, V3(1.0 / 2.4)) - 0.055, step(V3(0.0031308), c));"
    const body = `
        VEC c = color.rgb;
        ${wgsl ? `if (q.x > 0.5) { ${decode} }` : decode}
        VEC lms = pow(max(V3(
            dot(c, V3(0.4122214708, 0.5363325363, 0.0514459929)),
            dot(c, V3(0.2119034982, 0.6806995451, 0.1073969566)),
            dot(c, V3(0.0883024619, 0.2817188376, 0.6299787005))), V3(0.0)), V3(1.0 / 3.0));
        VEC lab = V3(
            dot(lms, V3(0.2104542553, 0.7936177850, -0.0040720468)),
            dot(lms, V3(1.9779984951, -2.4285922050, 0.4505937099)),
            dot(lms, V3(0.0259040371, 0.7827717662, -0.8086757660)));
        SCALAR d = 1.0 - lab.x / p.x;
        lab.x = p.y + (p.z - p.y) * sign(d) * pow(abs(d), p.w);
        lms = V3(
            dot(lab, V3(1.0, 0.3963377774, 0.2158037573)),
            dot(lab, V3(1.0, -0.1055613458, -0.0638541728)),
            dot(lab, V3(1.0, -0.0894841775, -1.2914855480)));
        lms = lms * lms * lms;
        c = clamp(V3(
            dot(lms, V3(4.0767416621, -3.3077115913, 0.2309699292)),
            dot(lms, V3(-1.2684380046, 2.6097574011, -0.3413193965)),
            dot(lms, V3(-0.0041960863, -0.7034186147, 1.7076147010))), V3(0.0), V3(1.0));
        ${wgsl ? `if (q.x > 0.5) { ${encode} }` : encode}
        return V4(c, color.a);`
        .replaceAll("V3(",     wgsl ? "vec3f(" : "vec3(")
        .replaceAll("V4(",     wgsl ? "vec4f(" : "vec4(")
        .replaceAll("VEC ",    wgsl ? "var "   : "vec3 ")
        .replaceAll("SCALAR ", wgsl ? "let "   : "float ")
    return wgsl ?
        `fn resttyStage(color: vec4f, uv: vec2f, time: f32, p: vec4f, q: vec4f) -> vec4f {${body}\n}\n` :
        `vec4 resttyStage(vec4 color, vec2 uv, float time, vec4 p, vec4 q) {${body}\n}\n`
}

/*  whether the WebGPU renderer of the emulator has sRGB-encoded pixels, like its WebGL one: it
    tries an sRGB format for its canvas first, which only some browsers accept (not Chrome), and
    else falls back to the plain format, so the same attempt tells  */
const gpuEncoded = async (): Promise<boolean> => {
    if (!("gpu" in navigator))
        return true
    let device: GPUDevice | null = null
    try {
        const adapter = await navigator.gpu.requestAdapter()
        if (adapter === null)
            return true
        device = await adapter.requestDevice()
        const preferred = navigator.gpu.getPreferredCanvasFormat()
        const format    = preferred === "bgra8unorm" ? "bgra8unorm-srgb" : preferred === "rgba8unorm" ? "rgba8unorm-srgb" : preferred
        const context   = document.createElement("canvas").getContext("webgpu") as GPUCanvasContext | null
        if (context === null || !format.endsWith("-srgb"))
            return true
        context.configure({ device, format, alphaMode: "opaque" })
        return false
    }
    catch {
        return true
    }
    finally {
        device?.destroy()
    }
}
let gpuEncodedOnce: Promise<boolean> | null = null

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

/*  attach the terminal emulator in the element <root> to the chat <target>, started by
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
export const chatAttach = async (target: ChatTarget, root: HTMLElement,
    note: (text: string | null) => void, hidden: () => boolean): Promise<ChatAttached> => {
    const unattached: ChatAttached = { detach: () => {}, press: () => {} }
    chatEnded.value = false
    const [ state, emulator, encoded ] = await Promise.all([
        api<{ url: string }>(target.route, {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ cols: COLS_INIT, rows: ROWS_INIT })
        }, true),
        import("restty").catch((err: unknown) => err instanceof Error ? err : new Error(String(err))),
        gpuEncodedOnce ??= gpuEncoded()
    ])
    if (hidden())
        return unattached
    if (state.error !== undefined || emulator instanceof Error) {
        chatEnded.value = true
        note(`starting the chat failed: ${state.error ?? (emulator as Error).message}`)
        actionError.value = `starting the ${target.label} failed: ${state.error ?? (emulator as Error).message}`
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
                    chatEnded.value = true
                    release()
                    note(message)
                    notify(`${target.label}: agent tool failed: ${message}`)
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

    /*  the light colors of the terminal, mapped onto its dark ones for the dark color theme of
        the board, with the margins of the chat around the emulator in its background  */
    const theme  = chatTheme(emulator)
    const bg     = theme.colors.background ?? { r: 255, g: 255, b: 255 }
    const ground = oklab(bg)[0]
    const stage: ResttyShaderStage = {
        id:       "dark",
        mode:     "after-main",
        uniforms: [ ground, DARK_GROUND, DARK_INK, DARK_GAMMA, encoded ? 1 : 0 ],
        shader:   { glsl: DARK_STAGE(false), wgsl: DARK_STAGE(true) }
    }
    const stages = (): ResttyShaderStage[] => {
        const dark = boardDark()
        const c    = dark ? darken(bg, ground) : bg
        if (root.parentElement !== null)
            root.parentElement.style.background = `rgb(${c.r}, ${c.g}, ${c.b})`
        return dark ? [ stage ] : []
    }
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
        system for the theme "auto", by observing both, with the stages set on the emulator (before
        its first frame), as the ones of its terminal configuration would stay below them  */
    const recolor = () => { restty.setShaderStages(stages()) }
    recolor()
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

