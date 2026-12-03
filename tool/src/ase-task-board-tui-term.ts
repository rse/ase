/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import React                                  from "react"
import { Box, Text }                          from "ink"

import type Log                               from "./ase-lib-log.js"
import { PtyClient, DETACH }                  from "./ase-pty-client.js"
import type { PtyStream }                     from "./ase-pty-client.js"
import { PtyTerm }                            from "./ase-pty-term.js"
import type { PtyRun }                        from "./ase-pty-term.js"
import type { BoardClient }                   from "./ase-task-board-client.js"
import { CHAT_LAYOUT, CHAT_SHARE_MIN, CHAT_SHARE_MAX } from "./ase-task-board-core.js"
import type { ChatLayout }                    from "./ase-task-board-core.js"
import { chatButtons, chatButtonSend }        from "./ase-task-chat-buttons.js"
import type { ChatButton }                    from "./ase-task-chat-buttons.js"
import { h }                                  from "./ase-task-board-tui-view.js"
import { cx }                                 from "./ase-task-board-tui-style.js"
import { useStdinData }                       from "./ase-task-board-tui-hooks.js"
import { DIALOG_BODY, DIALOG_WIDTH, dialogChrome } from "./ase-task-board-tui-popup.js"

/*  the panes of the terminal board, each a terminal emulated for a program in a pseudo-terminal
    session of the ASE service (like the task chat of the web board): the chat pane of the task of
    the read dialog (below resp. beside its plan, with a button bar on its top row), and the editor
    pane of its $EDITOR (replacing the body of its plan, resp. of a new task in a window of its own),
    where the read dialog, the chat pane, or the editor pane has the focus  */
export type PaneKind  = "chat" | "editor"
export type PaneFocus = "dialog" | PaneKind
export type PanePlace = ChatLayout["place"]
export type TermSize  = { cols: number, rows: number }
export type TermArea  = { x: number, y: number, w: number, h: number }

/*  a pane: its kind, its task id (null for a new task), the client and key of its session,
    its emulated terminal, its stream, its terminal size, and whether its program ended (with
    the pane kept, showing its last screen)  */
export type TermPane = {
    kind:   PaneKind
    id:     string | null
    client: PtyClient
    key:    string
    term:   PtyTerm
    stream: PtyStream
    size:   TermSize
    ended:  boolean
}

/*  the delay of coalescing the redraws, and the step of resizing the chat pane (in shares of
    the body of the read dialog)  */
const REDRAW_MS  = 20
const SHARE_STEP = 0.05

/*  the keys of the panes: switching the focus (Alt+Y, as an input chunk of its own, like the
    detach key "DETACH", resp. the "¥" which Option+Y types on macOS), and scrolling the scrollback
    (Shift+PgUp/PgDn), and the mouse reports in SGR encoding  */
/*  eslint-disable no-control-regex  */
const FOCUS    = /^(?:\x1by|\x1b\[121(?::\d*)*;(?:3|67|131|195)(?::[13])?(?:;[\d:]*)?u|¥)$/
const SCROLL   = /^\x1b\[([56]);2~$/
const MOUSE_RE = /\x1b\[<(\d+);(\d+);(\d+)([Mm])/g
const KITTY_RE = /^\x1b\[(\d+)(?::(\d*))?(?::\d*)?;(\d+)(?::1)?(?:;[\d:]*)?u$/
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

/*  the lines drawn around a body on the screen (its two border columns, a divider column within
    its rows, and the separator rows, each spanning the body with its borders resp. a column range
    of it), answering whether a vertical resp. horizontal line passes through a screen cell  */
type Lines = { vertical: (col: number, row: number) => boolean, horizontal: (col: number, row: number) => boolean }
const linesOf = (body: TermArea, rows: number, divider: number | null, rules: { row: number, from?: number }[]): Lines => {
    const left  = body.x - 1
    const right = body.x + body.w
    return {
        vertical: (col, row) => (col === left || col === right) ? row >= 0 && row < rows :
            col === divider && row >= body.y && row < body.y + body.h,
        horizontal: (col, row) => rules.some((rule) => rule.row === row && col >= (rule.from ?? left) && col <= right)
    }
}

/*  the lines of the read dialog with its panes (see "paneLayout"), resp. of the window of the
    editor pane of a new task (see "windowLayout")  */
export const paneLines = (columns: number, rows: number, width: number, chat: boolean, layout: ChatLayout, foot: number): Lines => {
    const { plan, chat: pane } = paneLayout(columns, rows, width, chat, layout, foot)
    const body    = { x: plan.x, y: plan.y, w: width - 2, h: rows - dialogChrome(foot) }
    const divider = pane !== null && layout.place === "beside" ? plan.x + plan.w : null
    const rules   = [ { row: body.y - 1 }, { row: body.y + body.h } ] as { row: number, from?: number }[]
    if (pane !== null && divider === null)
        rules.push({ row: plan.y + plan.h }, { row: pane.bar.y + 1 })
    else if (pane !== null)
        rules.push({ row: pane.bar.y + 1, from: divider! })
    return linesOf(body, rows, divider, rules)
}
export const windowLines = (columns: number, rows: number): Lines => {
    const { body } = windowLayout(columns, rows)
    return linesOf(body, rows, null, [ { row: body.y - 1 }, { row: body.y + body.h } ])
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
    (behind and before a margin column): the chat buttons on the left, and the buttons placing and
    closing (suspending) the chat on the right (like in the web board), with their columns, where
    items not fitting into the width are dropped  */
export type BarAction = ChatButton | "place" | "close"
export const paneBar = (width: number, place: PanePlace) => {
    const right = [ { text: place === "below" ? " ◧ " : " ⬓ ", action: "place" as BarAction }, { text: " ✕ ", action: "close" as BarAction } ]
    const rightW = right.reduce((n, item) => n + item.text.length + 1, 0)
    const items  = [] as { text: string, x: number, action: BarAction }[]
    let x = 1
    for (const button of chatButtons) {
        const text = ` ${button.label} `
        if (x + text.length > width - rightW)
            break
        items.push({ text, x, action: button })
        x += text.length + 1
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

/*  render the shown lines of the terminal of a pane into an area of a width and height, with
    every cell written (with spaces), cut resp. padded to the area, keyed by the pane kind
    (as the rows of the editor pane and the chat pane below it are siblings)  */
export const renderTermRows = (pane: TermPane, width: number, height: number) => {
    const lines = pane.term.lines()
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

/*  render the chat pane into its area: its button bar (with the chat buttons inverse in accent color,
    like the tabs of the read dialog, and the place and close buttons inverse in dim color, like its
    close button), followed by its terminal (the read dialog draws the separator between both)  */
export const renderChatPane = (pane: TermPane, width: number, height: number, place: PanePlace) => {
    const items = paneBar(width, place)
    const segs  = [] as React.ReactElement[]
    let   x     = 0
    for (const item of items) {
        const style = typeof item.action === "string" ? cx("dim", "inverse") : cx("accent", "bold", "inverse")
        segs.push(h(Text, { key: `gap-${item.x}` }, " ".repeat(item.x - x)))
        segs.push(h(Text, { key: `item-${item.x}`, ...style }, item.text))
        x = item.x + item.text.length
    }
    segs.push(h(Text, { key: "gap-end" }, " ".repeat(Math.max(0, width - x))))
    return [ h(Box, { key: "bar", width, flexShrink: 0 }, ...segs), ...renderTermRows(pane, width, height - 1) ]
}

/*  render the window of the editor pane of a new task, in the style of the read dialog  */
export const renderEditorWindow = (pane: TermPane, columns: number, rows: number) => {
    const { width, left, body } = windowLayout(columns, rows)
    const innerW = width - 2
    const separator = (key: string) => h(Box, { key, marginLeft: -1, width, flexShrink: 0 },
        h(Text, cx("dim"), "├" + "─".repeat(innerW) + "┤"))
    const keys = " quit the editor to create the task (an unchanged or emptied text creates none)".slice(0, innerW)
    return h(Box, { key: "editor-window", top: 0, left, width, height: rows, ...cx("popup", "border-dim") },
        h(Text, cx("normal", "bold"), " New task".padEnd(innerW)),
        separator("sep-title"),
        ...renderTermRows(pane, body.w, body.h),
        separator("sep-foot"),
        h(Text, cx("hint"), keys.padEnd(innerW)))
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
    the board API of the service, like the ones of the web board  */
export const useTermPanes = (log: Log, board: BoardClient, setNotice: (notice: string | null) => void,
    stored: ChatLayout, persist: (patch: Partial<ChatLayout>) => Promise<void>) => {
    const [ state,  setState  ] = React.useState({ chat: null as TermPane | null, editor: null as TermPane | null, focus: "dialog" as PaneFocus })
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
    const areas   = React.useRef<{ chat: TermArea | null, editor: TermArea | null }>({ chat: null, editor: null })
    const timer   = React.useRef<ReturnType<typeof setTimeout> | null>(null)
    const opening = React.useRef(false)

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
                setTick((n) => n + 1)
            }, REDRAW_MS)
    }

    /*  drop a pane, moving its focus to the other pane resp. to the read dialog  */
    const drop = (pane: TermPane) => {
        pane.stream.close()
        pane.term.dispose()
        const { chat, editor, focus } = current.current
        if (chat === pane)
            update({ chat: null, focus: focus === "chat" ? (editor !== null ? "editor" : "dialog") : focus })
        else if (editor === pane)
            update({ editor: null, focus: focus === "editor" ? "dialog" : focus })
    }

    /*  attach a pane to a session, passing the end of its program, resp. its failure, where the
        pane is dropped, unless kept (ended, with its last screen) as answered by <done>  */
    const attach = (kind: PaneKind, id: string | null, client: PtyClient, key: string, size: TermSize,
        done: (result: number | Error, pane: TermPane) => boolean): TermPane => {
        const term   = new PtyTerm(size.cols, size.rows, (data) => { stream.input(data) })
        const end    = (result: number | Error) => {
            if (done(result, pane)) {
                /*  keep the pane, but give its keys back (as its program takes no input anymore)  */
                pane.ended = true
                const { editor, focus } = current.current
                update(focus === kind ? { focus: editor !== null && kind !== "editor" ? "editor" : "dialog" } : {})
            }
            else
                drop(pane)
        }
        const stream = client.stream(key, {
            output: (data) => { term.write(data, redraw) },
            exit:   (code) => { end(code) },
            error:  (err)  => { end(err) }
        })
        const pane: TermPane = { kind, id, client, key, term, stream, size, ended: false }
        stream.resize(size.cols, size.rows)
        return pane
    }

    /*  open the chat pane of a task at a terminal size, starting the detachable chat about the
        task through the service (in the session of "ase task chat", like the web board), unless
        it runs already, and replacing the chat pane of another task  */
    const openChat = async (id: string, size: TermSize): Promise<void> => {
        if (opening.current)
            return
        opening.current = true
        try {
            const key    = await board.chatStart(id, size)
            const client = await PtyClient.connect(log, "chat")
            const other  = current.current.chat
            if (other !== null)
                drop(other)
            /*  a regular end (like "/exit") drops the chat pane, while a failed one keeps it
                (with its last screen and a note on the end), like the web board  */
            const pane = attach("chat", id, client, key, size, (result, ended) => {
                if (result === 0) {
                    setNotice(`chat about task "${id}" ended`)
                    return false
                }
                const why = result instanceof Error ? `failed: ${result.message}` : `ended (exit code ${result})`
                ended.term.write(Buffer.from(`\r\n\x1b[0;7m agent tool ${why}: x closes the chat, x again restarts it \x1b[0m\r\n`), redraw)
                setNotice(`chat about task "${id}": agent tool ${why}`)
                return true
            })
            update({ chat: pane, focus: "chat" })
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
        setNotice(pane.ended ? `chat about task "${pane.id}" closed` : `chat about task "${pane.id}" suspended (it keeps running)`)
    }

    /*  run $EDITOR of the service on a text in the editor pane of a task (resp. without one, of a
        new task) at a terminal size, until it ends (resp. fails with a non-zero exit code), and
        return the edited text, where the editing is ended through the service in any case  */
    const openEditor = async (id: string | null, text: string, size: TermSize): Promise<string> => {
        const key = await board.editorStart(id, text, size)
        let   code: number
        try {
            const client = await PtyClient.connect(log, "edit")
            code = await new Promise<number>((resolve, reject) => {
                const pane = attach("editor", id, client, key, size, (result) => {
                    if (result instanceof Error)
                        reject(result)
                    else
                        resolve(result)
                    return false
                })
                update({ editor: pane, focus: "editor" })
            })
        }
        catch (err: unknown) {
            await board.editorEnd(id).catch(() => null)
            throw err
        }
        const edited = await board.editorEnd(id)
        if (code !== 0)
            throw new Error(`edit: editor ended with exit code ${code}`)
        if (edited === null)
            throw new Error("edit: edited text lost")
        return edited
    }

    /*  resize the terminal of a pane to the size of its area  */
    const resize = (kind: PaneKind, size: TermSize | null): void => {
        const pane = current.current[kind]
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

    /*  focus the read dialog or a pane (unless its program ended)  */
    const setFocus = (focus: PaneFocus): void => {
        const pane = focus === "dialog" ? null : current.current[focus]
        if (focus === "dialog" ? current.current.editor === null : pane !== null && !pane.ended)
            update({ focus })
    }

    /*  scroll the scrollback of a pane  */
    const scroll = (kind: PaneKind, lines: number): void => {
        current.current[kind]?.term.scroll(lines)
        redraw()
    }

    /*  press an item of the button bar of the chat pane: a chat button sends its keystrokes
        (resp. suspends the chat), and the other buttons place resp. close (suspend) the chat  */
    const press = (action: BarAction): void => {
        const chat = current.current.chat
        if (action === "place") {
            const place = shown.current.place === "below" ? "beside" : "below"
            relayout({ place })
            setNotice(`chat: placed ${place} the task plan`)
        }
        else if (chat === null || action === "close" || action.keys === null)
            closeChat()
        else if (chat.ended)
            setNotice(`chat about task "${chat.id}" ended: x closes the chat, x again restarts it`)
        else
            chatButtonSend(action, (data) => { chat.stream.input(data) }).catch(() => {})
    }

    /*  pass the input on to the focused pane: switch the focus (Alt+Y), suspend the chat (Alt+X
        in the chat pane), resize the chat pane (Alt+"+"/"-" in the chat pane, as the read dialog
        takes "+"/"-" itself), scroll the scrollback (Shift+PgUp/PgDn, resp. the wheel where the
        program does not report the mouse), and pass the mouse reports within the terminal of the
        pane on (translated into it, where the program reports the mouse), and all other input
        (back at the bottom of the scrollback)  */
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
        const pane = focus === "chat" ? chat : focus === "editor" ? editor : null
        if (pane === null)
            return
        if (pane.kind === "chat" && DETACH.test(data)) {
            closeChat()
            return
        }
        const delta = pane.kind === "chat" ? chatResizeKey(data) : 0
        if (delta !== 0) {
            grow(delta)
            return
        }
        const page = SCROLL.exec(data)
        if (page !== null) {
            scroll(pane.kind, (page[1] === "5" ? -1 : 1) * Math.max(1, pane.size.rows - 1))
            return
        }
        const area = areas.current[pane.kind]
        const rest = data.replace(MOUSE_RE, (_all, code: string, col: string, row: string, final: string) => {
            if (area === null)
                return ""
            const x = Number(col) - 1 - area.x
            const y = Number(row) - 1 - area.y
            if (x < 0 || y < 0 || x >= area.w || y >= area.h)
                return ""
            if (pane.term.mouse())
                return `\x1b[<${code};${x + 1};${y + 1}${final}`
            if (final === "M" && (code === "64" || code === "65"))
                scroll(pane.kind, code === "64" ? -3 : 3)
            return ""
        })
        if (rest !== "" && !pane.ended) {
            pane.term.bottom()
            pane.stream.input(rest)
        }
    })

    /*  mirror the keyboard protocol and the bracketed paste of the focused pane  */
    const focused = state.focus === "chat" ? state.chat : state.focus === "editor" ? state.editor : null
    useModeMirror(focused)

    /*  on leaving the terminal board, suspend the chat and end the editing  */
    React.useEffect(() => () => {
        const { chat, editor } = current.current
        chat?.stream.close()
        if (editor !== null) {
            editor.stream.close()
            board.editorEnd(editor.id).catch(() => null)
        }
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
