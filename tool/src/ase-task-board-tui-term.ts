/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import React                                  from "react"
import { Box, Text, useStdin }                from "ink"
import { parseMouse }                         from "better-ink-ui"
import { Editor, editorModes, syntaxLanguage, syntaxLoad } from "@rse/ink-editor"
import type { EditorMode, EditorModeFactory, EditorHost, EditorResult, Syntax } from "@rse/ink-editor"

import type Log                               from "./ase-lib-log.js"
import { PtyClient, DETACH }                  from "./ase-pty-client.js"
import type { PtyStream }                     from "./ase-pty-client.js"
import { PtyTerm, ptyTermColors }             from "./ase-pty-term.js"
import type { PtyRun }                        from "./ase-pty-term.js"
import { ChatColors, chatBases, hexOf, rgbOf } from "./ase-chat-colors.js"
import { webColorNames }                      from "./ase-config-schema.js"
import type { EditorKeymap, ChatSession, ChatDictation } from "./ase-task-board-client.js"
import { CHAT_LAYOUT, CHAT_SHARE_MIN, CHAT_SHARE_MAX, viewCycleHint } from "./ase-task-board-core.js"
import type { ChatLayout }                    from "./ase-task-board-core.js"
import { chatButtonSend }                     from "./ase-chat-buttons.js"
import type { ChatButton, ChatVoiceKey }      from "./ase-chat-buttons.js"
import {
    chatRecording, chatPrompt, chatPromptShown, chatHold, chatDictationNote, ChatKept, CHAT_STOP_INPUT,
    CHAT_DICTATION_MS, CHAT_SPACE_MS, CHAT_DICTATION_FAILED, CHAT_DICTATION_REFUSED, CHAT_DICTATION_HIDDEN
}                                             from "./ase-chat-dictation.js"
import { chatBusyScan }                       from "./ase-chat-core.js"
import type { ChatBusy }                      from "./ase-chat-core.js"
import { h, keysHint }                        from "./ase-task-board-tui-view.js"
import { cx, palette, pulseFrames }           from "./ase-task-board-tui-style.js"
import { useStdinData }                       from "./ase-task-board-tui-hooks.js"
import { DIALOG_BODY, DIALOG_WIDTH, dialogChrome, tabLayout, sanitize } from "./ase-task-board-tui-popup.js"
import type { BoardCtx }                      from "./ase-task-board-tui-state.js"

/*  the panes of the terminal board: the chat pane of the task of the read dialog (below resp.
    beside its plan, with a button bar on its top row), resp. of the board chat of the chats view,
    a terminal emulated for a program in a pseudo-terminal session of the ASE service (like the
    chats of the web board), and the editor pane of its plan editor (replacing the body of its plan,
    resp. of a new task in a window of its own), a text editor within the board (like the plan
    editor of the web board), where the read dialog (resp. the board), the chat pane, or the
    editor pane has the focus  */
export type PaneKind  = "chat" | "editor"
export type PaneFocus = "dialog" | PaneKind
export type PanePlace = ChatLayout["place"]
export type TermSize  = { cols: number, rows: number }
export type TermArea  = { x: number, y: number, w: number, h: number }

/*  the chat a chat pane attaches to: how to start it at a terminal size (resolving the key of its
    session), its label (naming it in the notices), the hint on closing and restarting an ended
    one, the id of its task (null for a chat bound to no task), the name of its board chat (null
    for a chat about a task), the chat buttons of its button bar, and whether it can be placed
    (and resized) against the plan of its task  */
export type ChatTarget = {
    start:   (size: TermSize) => Promise<ChatSession>
    label:   string
    restart: string
    task:    string | null
    board:   string | null
    buttons: ChatButton[]
    place:   boolean
}

/*  the chat pane: its target, the client and key of its session, its emulated terminal and
    the colors of its cells, its stream, its terminal size, whether its program ended (with the
    pane kept, showing its last screen), whether its program works on a turn, its voice
    dictation (null for none), the times of the last key of the dictation into it and of its last start
    of one (0 for none), whether it records, whether this pane started resp. stopped the recording, the
    prompt text left by one which stopped by itself, whether text in the prompt keeps one from starting,
    the timer of one starting by the button, and the release of the key held by the button  */
export type TermPane = {
    kind:     "chat"
    target:   ChatTarget
    client:   PtyClient
    key:      string
    term:     PtyTerm
    colors:   ChatColors
    stream:   PtyStream
    size:     TermSize
    ended:    boolean
    busy:     ChatBusy
    voice:    ChatDictation | null
    spaced:   number
    asked:    number
    live:     boolean
    own:      boolean
    stopped:  boolean
    kept:     ChatKept
    refused:  boolean
    starting: ReturnType<typeof setTimeout> | null
    held:     (() => void) | null
}

/*  follow the voice dictation of a chat pane by the indicator on its screen, whoever started it
    (this pane, or another board showing the same chat)  */
const listen = (pane: TermPane): void => {
    if (pane.voice === null || pane.ended)
        return
    const live = chatRecording(pane.term.text(), pane.voice.mode)
    if (live && !pane.live) {
        pane.own     = Date.now() - pane.spaced < CHAT_DICTATION_MS
        pane.asked   = 0
        pane.stopped = false
        pane.kept.forget()
        started(pane)
    }
    else if (!live && pane.live) {
        pane.own = false
        if (pane.stopped)
            pane.kept.forget()
        else
            pane.kept.keep()
    }
    pane.live = live
    if (pane.voice.mode === "tap") {
        const prompt = promptOf(pane)
        const resume = pane.kept.resumable(prompt)
        pane.refused = !live && prompt !== null && prompt.filled && !resume
    }
}
const promptOf = (pane: TermPane) => {
    const { col, row } = pane.term.cursor()
    return chatPrompt(pane.size.rows, col, row, (i, cols) => pane.term.row(i, cols))
}

/*  end the starting of a dictation by the button of a chat pane, and release the key held by it  */
const started = (pane: TermPane): void => {
    if (pane.starting !== null)
        clearTimeout(pane.starting)
    pane.starting = null
}
const unhold = (pane: TermPane): void => {
    if (pane.held === null)
        return
    pane.held()
    pane.held  = null
    pane.asked = 0
}

/*  note a key of the dictation into a chat pane as its start, but only in a prompt taking it, as in a
    dialog of the program it is an answer (which the Escape of "cancelDictation" would discard)  */
const askDictation = (pane: TermPane): void => {
    if (!pane.refused && promptOf(pane) !== null)
        pane.asked = Date.now()
}

/*  whether an input consists of the key of the dictation (resp. its repetitions) only, in its
    traditional form, resp. in the one of the Kitty Keyboard Protocol  */
const isVoiceKey = (key: ChatVoiceKey, data: string): boolean => {
    if (key.input === " ")
        return SPACE.test(data)
    const rest = data.replaceAll(key.input, "").replace(KITTY_KEYS_RE, (all, code: string, mods: string) =>
        Number(code) === key.char.charCodeAt(0) && ((Number(mods) - 1) & 15) === key.mods ? "" : all)
    return data !== "" && rest === ""
}

/*  cancel an own dictation of a chat pane, as nothing shows the recording anymore, but not a merely
    starting one during a turn, as without a recording the Escape interrupts the turn  */
const cancelDictation = (pane: TermPane): void => {
    const asked = Date.now() - pane.asked < CHAT_DICTATION_MS
    started(pane)
    unhold(pane)
    if (!pane.ended && (pane.live ? pane.own : asked && !pane.busy.busy))
        pane.stream.input("\x1b")
}

/*  the base color of the palette of the chat colors (see "ase-chat-colors") of a color of
    the board (see "board.tui.color.<role>"): a name as its base color of the web board (else as
    the ANSI color of the name), "ansi256(<n>)" as the ANSI color <n> of the terminal,
    "rgb(<r>,<g>,<b>)" as "#rrggbb", "#rgb" and "#rrggbb" as is, and the default color as <dflt>  */
const baseColor = (color: string | undefined, dflt: string, ansi: readonly (string | undefined)[]): string | number => {
    const index = /^ansi256\(\s?(\d+)\s?\)$/.exec(color ?? "")
    const rgb   = /^rgb\(\s?(\d+),\s?(\d+),\s?(\d+)\s?\)$/.exec(color ?? "")
    const level = (n: string) => Math.min(255, Number(n))
    if (color === undefined)
        return dflt
    else if (index !== null)
        return Number(index[1]) <= 255 ? ansi[Number(index[1])] ?? Number(index[1]) : dflt
    else if (rgb !== null)
        return hexOf({ r: level(rgb[1]), g: level(rgb[2]), b: level(rgb[3]) })
    return webColorNames[color] ?? color
}

/*  the colors of the cells of a chat pane, mapped onto the palette of the dim and accent colors of
    the board, with the probed colors of the terminal of this process as the sources of the ANSI
    colors and the default foreground, and inverted onto dark colors on a dark terminal (by the luma
    of its background, else light), as the agent tool draws in its light color theme on white
    (see "chatTaskStart"), while the default colors stay the ones of the terminal  */
const chatColors = (): ChatColors => {
    const { fg, bg, ansi } = ptyTermColors()
    const c    = rgbOf(bg ?? "#ffffff")
    const dark = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b < 128
    return new ChatColors(baseColor(palette.dim, chatBases.neutral, ansi),
        baseColor(palette.accent, chatBases.accent, ansi), { ansi, fg, bg, dark })
}

/*  the editor pane: its task id (null for a new task), its file name, its editing mode (created
    once, so it survives a re-mounting of its widget, e.g. on placing the chat pane), its syntax
    highlighting, its edited text and its last written text (both without the final newline,
    which the text had resp. gets again), whether its opening was reported, and its end  */
export type EditorPane = {
    kind:    "editor"
    id:      string | null
    name:    string
    mode:    EditorModeFactory
    syntax:  Syntax | null
    text:    string
    written: string
    eol:     boolean
    opened:  boolean
    quit:    (failed: boolean) => void
}

/*  the delay of coalescing the redraws, and the step of resizing the chat pane (in shares of
    the body of the read dialog)  */
const REDRAW_MS  = 20
const SHARE_STEP = 0.05

/*  the input of a Space (resp. of its repetitions), and the one of a text  */
/*  eslint-disable no-control-regex  */
const SPACE = /^(?: +|(?:\x1b\[32(?:;1(?::[12])?)?u)+)$/
const TEXT  = /^[^\x1b]*[^\x00-\x20\x7f]$/

/*  the input which is no key press: the reports of the focus and mouse, and of released keys  */
const REPORT = /^(?:\x1b\[(?:[IO]|<[\d;]+[Mm]|[\d:;]*:3(?:;[\d:]*)?[A-Zu~]))+$/
/*  eslint-enable no-control-regex  */

/*  the keys of the panes: switching the focus (Alt+Y, as an input chunk of its own, like the
    detach key "DETACH", resp. the "¥" which Option+Y types on macOS), and scrolling the scrollback
    (Shift+PgUp/PgDn), and the mouse reports in SGR encoding  */
/*  eslint-disable no-control-regex  */
const FOCUS    = /^(?:\x1by|\x1b\[121(?::\d*)*;(?:3|67|131|195)(?::[13])?(?:;[\d:]*)?u|¥)$/
const SCROLL   = /^\x1b\[([56]);2~$/
const MOUSE_RE = /\x1b\[<(\d+);(\d+);(\d+)([Mm])/g
const KITTY_RE = /^\x1b\[(\d+)(?::(\d*))?(?::\d*)?;(\d+)(?::1)?(?:;[\d:]*)?u$/
const KITTY_KEYS_RE = /\x1b\[(\d+)(?::\d*)*;(\d+)(?::[12])?(?:;[\d:]*)?u/g
/*  eslint-enable no-control-regex  */

/*  the resizing keys of the chat pane, as an input chunk of its own: Alt+"+" (resp. Alt+"=",
    as "+" is shifted on some keyboard layouts) growing it, and Alt+"-" shrinking it, in the
    legacy encoding, in the kitty keyboard protocol (Alt with at most Shift, Caps Lock, and Num
    Lock), and as the "±" (resp. "≠") resp. "–" which Option+"+" (resp. Option+"=") resp.
    Option+"-" type on macOS  */
export const chatResizeKey = (data: string): 1 | -1 | 0 => {
    const grow = (c: number) => c === 0x2b || c === 0x3d ? 1 : c === 0x2d ? -1 : 0
    if (data === "±" || data === "≠")
        return 1
    if (data === "–")
        return -1
    if (data.length === 2 && data[0] === "\x1b")
        return grow(data.charCodeAt(1))
    const m = KITTY_RE.exec(data)
    if (m === null || ((Number(m[3]) - 1) & ~(1 | 64 | 128)) !== 2)
        return 0
    return grow(m[2] !== undefined && m[2] !== "" ? Number(m[2]) : Number(m[1]))
}

/*  the width of the read dialog: the whole screen in the task viewer, the whole board width
    with a chat pane beside the plan, and else at most its maximum width  */
export const dialogWidth = (columns: number, viewer: boolean, beside: boolean): number =>
    viewer ? columns : beside ? columns - 2 : Math.min(columns - 2, DIALOG_WIDTH)

/*  the areas of the body of the read dialog (see "renderDialog") of a width on a screen: the
    part of the plan (resp. of the editor pane), and the chat pane (if any) below resp. beside it
    (by the share of the plan of its layout), with its button bar and, below a separator, its
    terminal, where the read dialog has a number of footer lines (see "dialogFoot")  */
export const paneLayout = (columns: number, rows: number, width: number, chat: boolean, layout: ChatLayout, foot: number) => {
    const body = { x: Math.floor((columns - width) / 2) + 1, y: DIALOG_BODY, w: width - 2, h: rows - dialogChrome(foot) }
    if (!chat)
        return { plan: body, chat: null }
    let plan: TermArea
    let pane: TermArea
    if (layout.place === "below") {
        const planH = Math.max(1, Math.min(body.h - 4, Math.round((body.h - 1) * layout.below)))
        plan = { ...body, h: planH }
        pane = { ...body, y: body.y + planH + 1, h: Math.max(3, body.h - planH - 1) }
    }
    else {
        const planW = Math.max(4, Math.min(body.w - 11, Math.round((body.w - 1) * layout.beside)))
        plan = { ...body, w: planW }
        pane = { ...body, x: body.x + planW + 1, w: Math.max(1, body.w - planW - 1) }
    }
    return { plan, chat: { bar: { ...pane, h: 1 }, term: { ...pane, y: pane.y + 2, h: pane.h - 2 } } }
}

/*  the geometry of the window of the editor pane of a new task: like the read dialog, but
    with only a title row above the editor pane  */
export const windowLayout = (columns: number, rows: number) => {
    const width = Math.min(columns - 2, DIALOG_WIDTH)
    const left  = Math.floor((columns - width) / 2)
    return { width, left, body: { x: left + 1, y: 3, w: width - 2, h: rows - 6 } }
}

/*  the areas of the chats view (see "renderChats") in the board area of a top row and a height:
    within a frame, its tab row and, each below a separator, the button bar and the terminal of
    the chat pane  */
export const chatsLayout = (columns: number, top: number, height: number) => {
    const body = { x: 2, y: top + 1, w: Math.max(1, columns - 4), h: Math.max(5, height - 2) }
    return { body, tabs: { ...body, h: 1 }, bar: { ...body, y: body.y + 2, h: 1 }, term: { ...body, y: body.y + 4, h: body.h - 4 } }
}

/*  the lines drawn around a body on the screen (its two border columns within a row range, a
    divider column within its rows, and the separator rows, each spanning the body with its borders
    resp. a column range of it), answering whether a vertical resp. horizontal line passes through
    a screen cell  */
type Lines = { vertical: (col: number, row: number) => boolean, horizontal: (col: number, row: number) => boolean }
const linesOf = (body: TermArea, from: number, to: number, divider: number | null, rules: { row: number, from?: number }[]): Lines => {
    const left  = body.x - 1
    const right = body.x + body.w
    return {
        vertical: (col, row) => (col === left || col === right) ? row >= from && row < to :
            col === divider && row >= body.y && row < body.y + body.h,
        horizontal: (col, row) => rules.some((rule) => rule.row === row && col >= (rule.from ?? left) && col <= right)
    }
}

/*  the lines of the read dialog with its panes (see "paneLayout"), resp. of the window of the
    editor pane of a new task (see "windowLayout"), resp. of the chats view (see "chatsLayout")  */
export const paneLines = (columns: number, rows: number, width: number, chat: boolean, layout: ChatLayout, foot: number): Lines => {
    const { plan, chat: pane } = paneLayout(columns, rows, width, chat, layout, foot)
    const body    = { x: plan.x, y: plan.y, w: width - 2, h: rows - dialogChrome(foot) }
    const divider = pane !== null && layout.place === "beside" ? plan.x + plan.w : null
    const rules   = [ { row: body.y - 1 }, { row: body.y + body.h } ] as { row: number, from?: number }[]
    if (pane !== null && divider === null)
        rules.push({ row: plan.y + plan.h }, { row: pane.bar.y + 1 })
    else if (pane !== null && divider !== null)
        rules.push({ row: pane.bar.y + 1, from: divider })
    return linesOf(body, 0, rows, divider, rules)
}
export const windowLines = (columns: number, rows: number): Lines => {
    const { body } = windowLayout(columns, rows)
    return linesOf(body, 0, rows, null, [ { row: body.y - 1 }, { row: body.y + body.h } ])
}
export const chatsLines = (columns: number, top: number, height: number): Lines => {
    const { body } = chatsLayout(columns, top, height)
    return linesOf(body, top, top + height, null,
        [ { row: body.y - 1 }, { row: body.y + 1 }, { row: body.y + 3 }, { row: body.y + body.h } ])
}

/*  render the frame of the focused pane: thick lines in signal color around the area of its
    terminal (like the selected lanes of the task lanes view), overlaying the lines of the read
    dialog resp. of the window, with its corners joining their continuing (thin) lines  */
export const renderFrame = (area: TermArea, lines: Lines) => {
    const { x, y, w } = area
    const { vertical, horizontal } = lines
    const corner = (set: string, a: boolean, b: boolean) => set[(a ? 1 : 0) + (b ? 2 : 0)]
    const tl = corner("┏┢┲╆", vertical(x - 1, y - 2),          horizontal(x - 2, y - 1))
    const tr = corner("┓┪┱╅", vertical(x + w, y - 2),          horizontal(x + w + 1, y - 1))
    const bl = corner("┗┡┺╄", vertical(x - 1, y + area.h + 1), horizontal(x - 2, y + area.h))
    const br = corner("┛┩┹╃", vertical(x + w, y + area.h + 1), horizontal(x + w + 1, y + area.h))
    const side = "┃\n".repeat(Math.max(0, area.h - 1)) + "┃"
    const at   = (key: string, top: number, left: number, text: string) =>
        h(Box, { key, position: "absolute", top, left, flexShrink: 0 }, h(Text, cx("signal"), text))
    return [
        at("frame-top",    y - 1,      x - 1, tl + "━".repeat(w) + tr),
        at("frame-left",   y,          x - 1, side),
        at("frame-right",  y,          x + w, side),
        at("frame-bottom", y + area.h, x - 1, bl + "━".repeat(w) + br)
    ]
}

/*  the items of the button bar of the chat pane, in the style of the tab bar of the read dialog
    (behind and before a margin column): the chat buttons of its target on the left, and the buttons
    dictating (if it takes dictation), placing (if its target can be placed), and closing
    (suspending) the chat on the right (like in the web board), with their columns, where chat
    buttons not fitting into the width are dropped for an ellipsis (an inert item), and the other
    items not fitting are dropped  */
export type BarAction = ChatButton | "dictate" | "place" | "close" | "more"
export const paneBar = (width: number, place: PanePlace, { target, voice }: TermPane) => {
    const right = [
        ...(voice !== null ? [ { text: " ● ", action: "dictate" as BarAction } ] : []),
        ...(target.place ? [ { text: place === "below" ? " ◧ " : " ⬓ ", action: "place" as BarAction } ] : []),
        { text: " ✕ ", action: "close" as BarAction }
    ]
    const rightW = right.reduce((n, item) => n + item.text.length + 1, 0)
    const items  = [] as { text: string, x: number, action: BarAction }[]
    const more   = " … "
    const limit  = width - rightW
    const fits   = target.buttons.reduce((n, button) => n + button.label.length + 3, 0) < limit
    let x = 1
    for (const button of target.buttons) {
        const text = ` ${button.label} `
        if (x + text.length + (fits ? 0 : more.length + 1) >= limit)
            break
        items.push({ text, x, action: button })
        x += text.length + 1
    }
    if (!fits && x + more.length < limit) {
        items.push({ text: more, x, action: "more" })
        x += more.length + 1
    }
    let r = width - rightW
    for (const item of right) {
        if (r >= x) {
            items.push({ ...item, x: r })
            r += item.text.length + 1
        }
    }
    return items
}

/*  render the shown lines of the terminal of the chat pane into an area of a width and height,
    with every cell written (with spaces) in its mapped colors, cut resp. padded to the area, keyed
    by the pane kind (as the rows of the plan resp. the editor pane and the chat pane below it are
    siblings)  */
export const renderTermRows = (pane: TermPane, width: number, height: number) => {
    const lines = pane.term.lines((fg, bg, inverse) =>
        pane.colors.cell(fg, bg, inverse).map((c) => c ?? undefined) as [ string | undefined, string | undefined ])
    return Array.from({ length: height }, (_, y) => {
        const runs = [] as PtyRun[]
        let   used = 0
        for (const run of lines[y] ?? []) {
            if (used + run.width > width)
                break
            runs.push(run)
            used += run.width
        }
        return h(Box, { key: `${pane.kind}-${y}`, width, flexShrink: 0 },
            ...runs.map((run, k) => h(Text, {
                key: k, wrap: "truncate", color: run.fg, backgroundColor: run.bg, bold: run.bold, italic: run.italic,
                underline: run.underline, inverse: run.inverse, dimColor: run.dim, strikethrough: run.strike
            }, run.text)),
            h(Text, { key: "pad" }, " ".repeat(width - used)))
    })
}

/*  whether the dictation of a chat pane is starting, held by its button, or recording  */
export const chatDictating = (pane: TermPane): boolean =>
    pane.live || pane.starting !== null || pane.held !== null

/*  render the chat pane into its area: its button bar (with the chat buttons inverse in accent color,
    like the tabs of the read dialog, and the other buttons inverse in dim color, like its close
    button, with the one dictating in signal color while the chat records, not inverse while this is
    starting, pulsing by the current tick in both cases, and dim while text in the prompt keeps it
    from starting), followed by its terminal (the read dialog draws the separator between both)  */
export const renderChatPane = (pane: TermPane, width: number, height: number, place: PanePlace, tick: number) => {
    const items = paneBar(width, place, pane)
    const segs  = [] as React.ReactElement[]
    let   x     = 0
    for (const item of items) {
        let style = typeof item.action === "string" ? cx("dim", "inverse") : cx("accent", "bold", "inverse")
        if (item.action === "more")
            style = cx("dim", "bold")
        else if (item.action === "dictate" && pane.live)
            style = cx("signal", "bold", "inverse")
        else if (item.action === "dictate" && chatDictating(pane))
            style = cx("signal", "bold")
        else if (item.action === "dictate" && pane.refused)
            style = cx("dim")
        const text = item.action === "dictate" && chatDictating(pane) ? ` ${pulseFrames[tick]} ` : item.text
        segs.push(h(Text, { key: `gap-${item.x}` }, " ".repeat(item.x - x)))
        segs.push(h(Text, { key: `item-${item.x}`, ...style }, text))
        x = item.x + item.text.length
    }
    segs.push(h(Text, { key: "gap-end" }, " ".repeat(Math.max(0, width - x))))
    return [ h(Box, { key: "bar", width, flexShrink: 0 }, ...segs), ...renderTermRows(pane, width, height - 1) ]
}

/*  the tab bar of the chats view within its inner width (see "tabLayout"): the tabs of the
    running board chats (plus the shown one, if it ended meanwhile), each with the terminal glyph
    "❯" before its name, followed by the tab starting a new chat (at the index behind the chats),
    where the shown chat is selected (else the tab starting a new chat)  */
export const NEW_CHAT = "+ new chat"
export const chatsList = (names: string[], shown: string): string[] =>
    shown !== "" && !names.includes(shown) ? [ ...names, shown ] : names
export const chatsTabs = (names: string[], shown: string, innerW: number) => {
    const chats = chatsList(names, shown)
    const k     = chats.indexOf(shown)
    return { chats, ...tabLayout([ ...chats.map((name) => `❯ ${name}`), NEW_CHAT ], 0, k >= 0 ? k : chats.length, innerW) }
}

/*  render the chats view: within a frame, the tab bar of the board chats (inverse in accent
    color, the shown one in signal color, and the tab starting a new chat in dim color, like the
    tabs of the read dialog), and below it the chat pane of the shown board chat (resp. a muted note
    how to show or start one), followed by the info line and the key hints (resp. those of the
    focused chat pane)  */
export const renderChats = (ctx: BoardCtx) => {
    const { boardH, dim, mouse, agents, chats, chatsEnabled, chatShown, chatsGeo, panes, pulseTick, surface } = ctx
    const innerW = chatsGeo.body.w
    const pane   = panes.chat !== null && panes.chat.target.board !== null ? panes.chat : null
    const tabs   = chatsTabs(chats?.names ?? [], chatShown, innerW)
    const shownK = tabs.chats.indexOf(chatShown)
    const segs   = [
        { text: tabs.less ? "◁" : " ", style: cx("dim", dim && "dimmed") },
        ...tabs.items.flatMap((item, k) => [
            ...(k > 0 ? [ { text: " ", style: {} } ] : []),
            {
                text:  sanitize(item.text),
                style: cx(item.index === tabs.chats.length ? "dim" : item.index === shownK ? "signal" : "accent",
                    item.index === shownK && "bold", "inverse", dim && "dimmed")
            }
        ]),
        { text: " ".repeat(Math.max(0, tabs.width - tabs.used)) + (tabs.more ? "▷" : " "), style: cx("dim", dim && "dimmed") }
    ]

    /*  the horizontal separator, extended over the side borders to join them with T-glyphs  */
    const separator = (key: string) => h(Box, { key, marginLeft: -1, width: innerW + 2, flexShrink: 0 },
        h(Text, cx("dim", dim && "dimmed"), "├" + "─".repeat(innerW) + "┤"))
    const rows = pane !== null ? renderChatPane(pane, innerW, 1 + chatsGeo.term.h, "below", pulseTick) : []
    const body = pane !== null ? [ rows[0], separator("sep-bar"), ...rows.slice(1) ] : [
        h(Box, { key: "none", width: innerW, height: chatsGeo.body.h - 2, justifyContent: "center", alignItems: "center", flexShrink: 0 },
            h(Text, cx("dim", dim && "dimmed"), (chats?.names ?? []).length === 0 ?
                "no board chat running: n starts one" :
                "no board chat shown: ←/→ selects one, x shows the last one, n starts a new one")) ]

    /*  the key hints of the board, resp. of the focused chat pane (which takes all other keys)  */
    const focused = panes.focus === "chat" && pane !== null
    return [
        h(Box, { key: "chats", height: boardH, marginX: 1, flexShrink: 0 },
            h(Box, cx("grow", "column", "frame", "border-dim", dim && "border-dimmed"),
                h(Text, { key: "tabs", wrap: "truncate" }, ...segs.map((seg, k) => h(Text, { key: k, ...seg.style }, seg.text))),
                separator("sep-tabs"),
                ...body),
            h(Box, { key: "title", position: "absolute", top: 0, left: 0, width: "100%", justifyContent: "center" },
                h(Text, { ...cx("dim", dim && "dimmed"), wrap: "truncate" }, "[ ", h(Text, cx("bold"), "Board Chats"), " ]"))),
        h(Box, { key: "info", ...cx("bar") },
            h(Text, cx("hint", dim && "dimmed"), keysHint(surface, chatShown === "" ? " " : [
                "board chat: ", h(Text, { key: "name", ...cx("bold") }, sanitize(chatShown)),
                pane?.ended === true ? " (ended)" : "" ]))),
        h(Box, { key: "keys1", ...cx("bar") },
            h(Text, cx("hint", dim && "dimmed"), focused ?
                "⌥Y: switch focus · ⌥X: suspend chat · ⇧PgUp/⇧PgDn: scroll back" :
                "←/→/Left-Click: select chat · x: show/suspend chat · ⏎/⌥Y: focus chat · n: new chat")),
        h(Box, { key: "keys2", ...cx("bar") },
            h(Text, cx("hint", dim && "dimmed"), focused ?
                "all other keys go to the chat, until ⌥Y gives them back to the board" :
                `v/V: ${viewCycleHint("chats", agents !== null, chatsEnabled)} · M: ${mouse ? "disable" : "enable"} mouse · ?: hide key hints · q: quit`))
    ]
}

/*  the statistics of a written text (with its final newline)  */
const textStats = (text: string) => ({
    lines: text === "" ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0),
    bytes: Buffer.byteLength(text)
})

/*  the plan editor of the editor pane, where its text and its written text are kept in the pane
    (read by the commands of the editing mode before a re-render), and writing only marks the
    text as written (the result of the editing, saved once the editor is quit), like a text
    editor on a file of the task plan  */
const PlanEditor = ({ pane, width, height, focus }: { pane: EditorPane, width: number, height: number, focus: boolean }) => {
    const [ , redraw ] = React.useReducer((n: number) => n + 1, 0)
    const result = (): EditorResult =>
        ({ name: pane.name, isNew: false, crlf: false, ...textStats(pane.written + (pane.eol ? "\n" : "")) })
    const host: EditorHost = {
        name:     () => pane.name,
        modified: () => pane.text !== pane.written,
        write:    (file) => {
            if (file !== "" && file !== pane.name)
                return { error: "write", detail: `${file} (only the task plan itself can be written)` }
            pane.written = pane.text
            return result()
        },
        reload:   () => {
            pane.text = pane.written
            redraw()
            return result()
        },
        quit:     (failed = false) => { pane.quit(failed) }
    }

    /*  report the opened text only once, not again on a re-mounting  */
    const file = React.useMemo(() => pane.opened ? null : result(), [])
    React.useEffect(() => {
        pane.opened = true
    }, [])
    return h(Editor, {
        value:    pane.text,
        onChange: (value: string) => {
            pane.text = value
            redraw()
        },
        height:   Math.max(1, height - 1),
        width,
        focus,
        mode:     pane.mode,
        host,
        file,
        syntax:   pane.syntax
    })
}

/*  render the editor pane into an area of a width and height, over blank cells (as the plan
    editor writes only the cells of its text, and else the board would show through)  */
export const renderEditorPane = (pane: EditorPane, width: number, height: number, focus: boolean) =>
    h(Box, { key: "editor", width, height, flexShrink: 0 },
        h(Box, { position: "absolute", top: 0, left: 0, width, height },
            h(Text, {}, Array.from({ length: height }, () => " ".repeat(width)).join("\n"))),
        h(Box, { position: "absolute", top: 0, left: 0, width, height, flexDirection: "column" },
            h(PlanEditor, { pane, width, height, focus })))

/*  render the window of the editor pane of a new task, in the style of the read dialog  */
export const renderEditorWindow = (pane: EditorPane, columns: number, rows: number, focus: boolean) => {
    const { width, left, body } = windowLayout(columns, rows)
    const innerW = width - 2
    const separator = (key: string) => h(Box, { key, marginLeft: -1, width, flexShrink: 0 },
        h(Text, cx("dim"), "├" + "─".repeat(innerW) + "┤"))
    const keys = " write and quit the editor to create the task (an unchanged or emptied text creates none)".slice(0, innerW)
    return h(Box, { key: "editor-window", top: 0, left, width, height: rows, ...cx("popup", "border-dim") },
        h(Text, cx("normal", "bold"), " New task".padEnd(innerW)),
        separator("sep-title"),
        renderEditorPane(pane, body.w, body.h, focus),
        separator("sep-foot"),
        h(Text, cx("hint"), keys.padEnd(innerW)))
}

/*  the syntax highlighting of the task plans (Markdown), loaded once on the first editing  */
let markdown: Promise<Syntax | null> | null = null
const markdownSyntax = (log: Log): Promise<Syntax | null> => {
    markdown ??= syntaxLoad(syntaxLanguage("task.md")).catch((err: unknown) => {
        log.write("warning", `board: loading syntax highlighting failed: ${err instanceof Error ? err.message : String(err)}`)
        return null
    })
    return markdown
}

/*  the editing mode of a keymap (the VS Code mode for the default keymap, like the default key
    bindings of the plan editor of the web board), created once, where the focus switching key
    (Alt+Y resp. "¥", handled by "useTermPanes") never reaches the mode  */
const editorMode = (keymap: EditorKeymap): EditorModeFactory => {
    let mode: EditorMode | null = null
    return (value, ops) => {
        if (mode === null) {
            const created = editorModes[keymap === "default" ? "vscode" : keymap](value, ops)
            const key     = created.key.bind(created)
            created.key   = (input, k) => (k.meta && input === "y") || input === "¥" ? true : key(input, k)
            mode = created
        }
        return mode
    }
}

/*  mirror the keyboard protocol and the bracketed paste of the program of a focused pane
    onto the terminal of this process (pushing its flags of the kitty keyboard protocol onto
    the ones of Ink, popping them again on leaving the pane, and restoring both on unmount)  */
const useModeMirror = (focused: TermPane | null): void => {
    const mirrored = React.useRef<{ kitty: number, paste: boolean } | null>(null)
    React.useEffect(() => {
        const want = focused !== null ? { kitty: focused.term.kitty(), paste: focused.term.paste() } : null
        const have = mirrored.current
        let   out  = ""
        if (want === null && have !== null)
            out = "\x1b[<u" + (have.paste ? "\x1b[?2004l" : "")
        else if (want !== null && have === null)
            out = `\x1b[>${want.kitty}u` + (want.paste ? "\x1b[?2004h" : "")
        else if (want !== null && have !== null) {
            if (want.kitty !== have.kitty)
                out += `\x1b[=${want.kitty};1u`
            if (want.paste !== have.paste)
                out += want.paste ? "\x1b[?2004h" : "\x1b[?2004l"
        }
        mirrored.current = want
        if (out !== "")
            process.stdout.write(out)
    })
    React.useEffect(() => () => {
        if (mirrored.current !== null)
            process.stdout.write("\x1b[<u" + (mirrored.current.paste ? "\x1b[?2004l" : ""))
    }, [])
}

/*  the panes of the terminal board: the chat pane and the editor pane, the focus, the layout of
    the chat pane (taken from the persisted <stored> one, and changes persisted via <persist>),
    and their actions, where the areas of their terminals on the screen (for passing the mouse
    reports on) are set while rendering, and where their sessions are started and ended through
    the board API of the service, like the ones of the web board, and where <clearNotice> clears
    a notice only if it is still the shown one  */
export const useTermPanes = (log: Log, setNotice: (notice: string | null) => void, clearNotice: (notice: string) => void,
    stored: ChatLayout, persist: (patch: Partial<ChatLayout>) => Promise<void>) => {
    const [ state,  setState  ] = React.useState({ chat: null as TermPane | null, editor: null as EditorPane | null, focus: "dialog" as PaneFocus })
    const { stdin } = useStdin()
    const [ layout, setLayout ] = React.useState<ChatLayout>(stored)
    const [ ,       setTick   ] = React.useState(0)
    const current = React.useRef(state)
    const shown   = React.useRef(layout)
    const modal   = React.useRef(false)

    /*  take over the persisted layout (also as changed by other terminal boards of the project),
        but not while own changes are still persisted, as the layout persisted meanwhile lags
        behind the shown one (and else would make it jump back, e.g. on fast repeated resizing)  */
    const pending = React.useRef(0)
    React.useEffect(() => {
        if (pending.current > 0)
            return
        shown.current = stored
        setLayout(stored)
    }, [ stored ])

    /*  change the layout at once, and persist the change  */
    const relayout = (patch: Partial<ChatLayout>) => {
        shown.current = { ...shown.current, ...patch }
        setLayout(shown.current)
        pending.current++
        persist(patch).finally(() => {
            pending.current--
        })
    }

    /*  grow (resp. shrink) the chat pane in its placement by a step (against the plan), resp.
        reset it to its default size  */
    const grow = (delta: 1 | -1) => {
        const place = shown.current.place
        const share = Math.round((shown.current[place] - delta * SHARE_STEP) * 100) / 100
        relayout({ [place]: Math.min(CHAT_SHARE_MAX, Math.max(CHAT_SHARE_MIN, share)) })
    }
    const regrow = () => {
        const place = shown.current.place
        relayout({ [place]: CHAT_LAYOUT[place] })
    }
    const areas   = React.useRef<{ chat: TermArea | null }>({ chat: null })
    const timer   = React.useRef<ReturnType<typeof setTimeout> | null>(null)
    const opening = React.useRef(false)

    /*  the start of a held key of the dictation (0 if a filled prompt keeps it from starting one), its
        last repetition (0 once another key was pressed), and whether it follows a text  */
    const held  = React.useRef(0)
    const again = React.useRef(0)
    const typed = React.useRef(false)

    /*  the notice on the running recording (empty for none), cleared (if still shown) on its end  */
    const noted  = React.useRef("")
    const unnote = () => {
        if (noted.current !== "")
            clearNotice(noted.current)
        noted.current = ""
    }

    /*  update the panes and the focus, where the handlers of the streams and the input see the
        update at once  */
    const update = (next: Partial<typeof state>) => {
        current.current = { ...current.current, ...next }
        setState(current.current)
    }

    /*  redraw the panes on their changed output, coalesced  */
    const redraw = () => {
        if (timer.current === null)
            timer.current = setTimeout(() => {
                timer.current = null
                const pane = current.current.chat
                if (pane !== null) {
                    const live = pane.live
                    listen(pane)
                    if (pane.live && !live && pane.voice !== null) {
                        const { language, mode, key } = pane.voice
                        noted.current = chatDictationNote(language, mode, key.label, pane.held !== null)
                        setNotice(noted.current)
                    }
                    else if (!pane.live)
                        unnote()
                }
                setTick((n) => n + 1)
            }, REDRAW_MS)
    }

    /*  drop the chat pane, moving its focus to the editor pane resp. to the read dialog, and
        cancelling its dictation  */
    const drop = (pane: TermPane) => {
        cancelDictation(pane)
        unnote()
        pane.stream.close()
        pane.term.dispose()
        const { chat, editor, focus } = current.current
        if (chat === pane)
            update({ chat: null, focus: focus === "chat" ? (editor !== null ? "editor" : "dialog") : focus })
    }

    /*  attach the chat pane to a session, passing the end of its program, resp. its failure, where
        the pane is dropped, unless kept (ended, with its last screen) as answered by <done>  */
    const attach = (target: ChatTarget, client: PtyClient, { key, voice }: ChatSession, size: TermSize,
        done: (result: number | Error, pane: TermPane) => boolean): TermPane => {
        const term   = new PtyTerm(size.cols, size.rows, (data) => { stream.input(data) })
        const end    = (result: number | Error) => {
            /*  an ended program neither starts nor runs a dictation anymore  */
            started(pane)
            unhold(pane)
            pane.asked   = 0
            pane.live    = false
            pane.own     = false
            pane.refused = false
            if (done(result, pane)) {
                /*  keep the pane, but give its keys back (as its program takes no input anymore)  */
                pane.ended = true
                const { editor, focus } = current.current
                update(focus === "chat" ? { focus: editor !== null ? "editor" : "dialog" } : {})
            }
            else
                drop(pane)
        }
        const stream = client.stream(key, {
            output: (data) => {
                chatBusyScan(pane.busy, data)
                term.write(data, redraw)
            },
            exit:   (code) => { end(code) },
            error:  (err)  => { end(err) }
        })
        const pane: TermPane = {
            kind: "chat", target, client, key, term, colors: chatColors(), stream, size, ended: false,
            busy: { busy: false, tail: Buffer.alloc(0), status: false }, voice, spaced: 0, asked: 0, live: false, own: false,
            stopped: false, kept: new ChatKept(), refused: false, starting: null, held: null
        }
        stream.resize(size.cols, size.rows)
        return pane
    }

    /*  open the chat pane of a chat target at a terminal size, starting the detachable chat
        through the service (a task chat in the session of "ase task chat", resp. a board chat,
        like the web board), unless it runs already, replacing the chat pane of another chat, and
        focusing it (unless just shown)  */
    const openChat = async (target: ChatTarget, size: TermSize, focus = true): Promise<void> => {
        if (opening.current)
            return
        opening.current = true
        try {
            const chat   = await target.start(size)
            const client = await PtyClient.connect(log, "chat")
            const other  = current.current.chat
            if (other !== null)
                drop(other)
            /*  a regular end (like "/exit") drops the chat pane, while a failed one keeps it
                (with its last screen and a note on the end), like the web board  */
            const pane = attach(target, client, chat, size, (result, ended) => {
                if (result === 0) {
                    setNotice(`${target.label} ended`)
                    return false
                }
                const why = result instanceof Error ? `failed: ${result.message}` : `ended (exit code ${result})`
                ended.term.write(Buffer.from(`\r\n\x1b[0;7m agent tool ${why}: ${target.restart} \x1b[0m\r\n`), redraw)
                setNotice(`${target.label}: agent tool ${why}`)
                return true
            })
            update({ chat: pane, ...(focus ? { focus: "chat" as const } : {}) })
        }
        finally {
            opening.current = false
        }
    }

    /*  close the chat pane, suspending the chat (which keeps running)  */
    const closeChat = (): void => {
        const pane = current.current.chat
        if (pane === null)
            return
        drop(pane)
        setNotice(pane.ended ? `${pane.target.label} closed` : `${pane.target.label} suspended (it keeps running)`)
    }

    /*  edit a text in the editor pane of a task (resp. without one, of a new task) with the
        editing mode of a keymap, until the editor is quit (resp. quit as failed), and return
        the last written text (resp. the unchanged text, if never written)  */
    const openEditor = async (id: string | null, text: string, keymap: EditorKeymap): Promise<string> => {
        const syntax = await markdownSyntax(log)
        const eol    = text.endsWith("\n")
        const body   = eol ? text.slice(0, -1) : text
        return new Promise<string>((resolve, reject) => {
            const pane: EditorPane = {
                kind: "editor", id, name: `${id ?? "new-task"}.md`, mode: editorMode(keymap), syntax,
                text: body, written: body, eol, opened: false,
                quit: (failed) => {
                    const { focus } = current.current
                    update({ editor: null, focus: focus === "editor" ? "dialog" : focus })
                    if (failed)
                        reject(new Error("edit: editor quit as failed"))
                    else
                        resolve(pane.written + (pane.eol ? "\n" : ""))
                }
            }
            update({ editor: pane, focus: "editor" })
        })
    }

    /*  resize the terminal of the chat pane to the size of its area  */
    const resize = (size: TermSize | null): void => {
        const pane = current.current.chat
        if (pane === null || size === null || (pane.size.cols === size.cols && pane.size.rows === size.rows))
            return
        pane.size = size
        pane.term.resize(size.cols, size.rows)
        pane.stream.resize(size.cols, size.rows)
        redraw()
    }

    /*  move the focus onward: from the read dialog (resp. the editor pane replacing its plan) to the
        chat pane and back (but never into a chat pane whose program ended, as it takes no input)  */
    const cycleFocus = (): void => {
        const { chat, editor, focus } = current.current
        const order: PaneFocus[] = [ editor !== null ? "editor" : "dialog", ...(chat !== null && !chat.ended ? [ "chat" as const ] : []) ]
        update({ focus: order[(order.indexOf(focus) + 1) % order.length] })
    }

    /*  focus the read dialog (unless the editor pane replaces its plan) or a pane (unless the
        program of the chat pane ended)  */
    const setFocus = (focus: PaneFocus): void => {
        const { chat, editor } = current.current
        if (focus === "dialog" ? editor === null : focus === "editor" ? editor !== null : chat !== null && !chat.ended)
            update({ focus })
    }

    /*  scroll the scrollback of the chat pane  */
    const scroll = (lines: number): void => {
        current.current.chat?.term.scroll(lines)
        redraw()
    }

    /*  press an item of the button bar of the chat pane: a chat button sends its keystrokes, and
        the other buttons start resp. stop its dictation (by the key of the agent tool for both,
        which as Space only types a space into a prompt which is not empty, so a refused and a failed
        start is told, resp. in the hold mode by holding it from one press to the next one), place (if
        it can be placed) resp. close (suspend) the chat, while the ellipsis is inert  */
    const press = (action: BarAction): void => {
        const chat = current.current.chat
        if (action === "more" || (action === "place" && chat?.target.place === false))
            return
        if (action === "place") {
            const place = shown.current.place === "below" ? "beside" : "below"
            relayout({ place })
            setNotice(`chat: placed ${place} the task plan`)
        }
        else if (chat === null || action === "close")
            closeChat()
        else if (chat.ended)
            setNotice(`${chat.target.label} ended: ${chat.target.restart}`)
        else if (action === "dictate") {
            const voice = chat.voice
            if (voice === null || chat.starting !== null)
                return
            listen(chat)
            if (voice.mode === "hold") {
                if (chat.held !== null)
                    unhold(chat)
                else {
                    chat.spaced = Date.now()
                    askDictation(chat)
                    chat.held = chatHold(() => { chat.stream.input(voice.key.input) }, () => chat.term.text(), (why) => {
                        unhold(chat)
                        if (why !== null)
                            setNotice(why)
                        redraw()
                    })
                }
                redraw()
                return
            }
            if (chat.refused) {
                setNotice(CHAT_DICTATION_REFUSED)
                return
            }
            if (!chat.live && !chatPromptShown(chat.term.text())) {
                setNotice(CHAT_DICTATION_HIDDEN)
                return
            }
            if (chat.live)
                chat.stopped = true
            else {
                chat.spaced = Date.now()
                askDictation(chat)
                chat.kept.forget()
                chat.starting = setTimeout(() => {
                    chat.starting = null
                    setNotice(CHAT_DICTATION_FAILED)
                    redraw()
                }, CHAT_DICTATION_MS)
            }
            chat.stream.input(voice.key.input)
            redraw()
        }
        else {
            unhold(chat)
            chat.stopped = chat.live
            chatButtonSend(action, (data) => { chat.stream.input(data) }).catch(() => {})
        }
    }

    /*  pass the input on to the focused pane: switch the focus (Alt+Y), pass the mouse reports
        on to the editor pane (as decoded mouse events of the input, which the plan editor takes
        from the mouse input wrapped by "better-ink-ui", as Ink drops them, while Ink passes it all
        other input itself), and in the chat pane, suspend the chat (Alt+X), resize the chat
        pane of a placeable chat (Alt+"+"/"-", as the read dialog takes "+"/"-" itself), scroll
        the scrollback (Shift+PgUp/PgDn, resp. the wheel where the program does not report the
        mouse), and pass the mouse reports within its terminal on (translated into it, where the
        program reports the mouse), and all other input (back at the bottom of the scrollback)  */
    useStdinData((data) => {
        /*  a popup (resp. the busy popup) keeps the keys, like in the web board  */
        if (modal.current)
            return
        const { chat, editor, focus } = current.current
        if (FOCUS.test(data)) {
            if (chat !== null || editor !== null)
                cycleFocus()
            return
        }
        if (focus === "editor") {
            for (const event of parseMouse(data))
                stdin.emit("mouse", event)
            return
        }
        const pane = focus === "chat" ? chat : null
        if (pane === null)
            return
        if (DETACH.test(data)) {
            closeChat()
            return
        }
        const delta = chatResizeKey(data)
        if (delta !== 0 && pane.target.place) {
            grow(delta)
            return
        }
        const page = SCROLL.exec(data)
        if (page !== null) {
            scroll((page[1] === "5" ? -1 : 1) * Math.max(1, pane.size.rows - 1))
            return
        }
        const area = areas.current.chat
        const rest = data.replace(MOUSE_RE, (_all, code: string, col: string, row: string, final: string) => {
            if (area === null)
                return ""
            const x = Number(col) - 1 - area.x
            const y = Number(row) - 1 - area.y
            if (x < 0 || y < 0 || x >= area.w || y >= area.h)
                return ""

            /*  the motion reports (of the motion reporting of the board) only where the program requests them  */
            const n = Number(code)
            if ((n & 32) !== 0)
                return pane.term.motion((n & 3) !== 3) ? `\x1b[<${code};${x + 1};${y + 1}${final}` : ""
            if (pane.term.mouse())
                return `\x1b[<${code};${x + 1};${y + 1}${final}`
            if (final === "M" && (code === "64" || code === "65"))
                scroll(code === "64" ? -3 : 3)
            return ""
        })

        /*  drop the repetitions of the held key of the dictation while the chat records (as they would
            stop it again), and those of its first moment (as it is not yet known whether it starts
            any), but none following a text resp. starting in a filled prompt, as a Space just continues
            the prompt then, and none in the hold mode (which depends on them)  */
        const key = pane.voice !== null && isVoiceKey(pane.voice.key, rest)
        if (key) {
            const now    = Date.now()
            const repeat = now - again.current < CHAT_SPACE_MS
            const tap    = pane.voice?.mode === "tap"
            again.current = now
            pane.spaced   = now
            if (!repeat)
                held.current = pane.refused ? 0 : now
            else if (tap && !typed.current && (pane.live || now - held.current < CHAT_SPACE_MS))
                return
            if (tap && !pane.live)
                askDictation(pane)
        }
        else if (rest !== "") {
            if (!REPORT.test(rest))
                again.current = 0
            typed.current = TEXT.test(rest)
            if (typed.current) {
                pane.spaced = 0
                pane.asked  = 0
            }
        }

        /*  a key press ends the recording, and releases the key held by the button  */
        if (key || CHAT_STOP_INPUT.test(rest)) {
            unhold(pane)
            pane.stopped = pane.live
        }
        if (rest !== "" && !pane.ended) {
            pane.term.bottom()
            pane.stream.input(rest)
        }
    })

    /*  mirror the keyboard protocol and the bracketed paste of the focused chat pane  */
    const focused = state.focus === "chat" ? state.chat : null
    useModeMirror(focused)

    /*  on leaving the terminal board, suspend the chat  */
    React.useEffect(() => () => {
        if (current.current.chat !== null)
            cancelDictation(current.current.chat)
        current.current.chat?.stream.close()
        current.current.chat?.term.dispose()
        if (timer.current !== null)
            clearTimeout(timer.current)
    }, [])

    return {
        chat: state.chat, editor: state.editor, focus: state.focus, focused, place: layout.place, layout, areas, modal,
        openChat, closeChat, openEditor, resize, setFocus, scroll, press, grow, regrow, togglePlace: () => { press("place") }
    }
}

/*  the panes of the terminal board, as shared by its state, controller, and view  */
export type TermPanes = ReturnType<typeof useTermPanes>

