/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { render, Box, Text, useInput, useCursor, measureElement } from "ink"
import stringWidth                            from "string-width"

import type Log                               from "./ase-lib-log.js"
import { toneOf, viewLabels }                 from "./ase-task-board-core.js"
import { BoardClient }                        from "./ase-task-board-client.js"
import type { BoardModel }                    from "./ase-task-board-client.js"
import pkg                                    from "../package.json" with { type: "json" }
import { mouseReporting, requestChoices, assignChoices, assignUnknown } from "./ase-task-board-tui-model.js"
import { useBoardState }                      from "./ase-task-board-tui-state.js"
import type { BoardCtx }                      from "./ase-task-board-tui-state.js"
import { handleMouse, handleMotion, handleKey } from "./ase-task-board-tui-control.js"
import { h, renderLanes, renderGraph, renderFlow, renderStats } from "./ase-task-board-tui-view.js"
import { renderAgents }                       from "./ase-task-board-tui-agents.js"
import { palette, applyPalette, cx }          from "./ase-task-board-tui-style.js"
import {
    sanitize, renderDialog, renderConfirm, renderTransfer, renderAssign, renderPrompt, renderNewChat, renderBusy, renderViewMenu, viewMenuBox
}                                             from "./ase-task-board-tui-popup.js"
import { useMouseReports }                    from "./ase-task-board-tui-hooks.js"
import {
    renderEditorPane, renderChatPane, renderEditorWindow, renderFrame, renderChats, paneLines, windowLines, windowLayout, chatsLines
}                                             from "./ase-task-board-tui-term.js"
import { ptyTermProbe }                       from "./ase-pty-term.js"

/*  render the header, enclosed on its left and right side by the upward lines of the rule below
    it, with the view value and the filter field (disabled in the agents view, the agent graph,
    and the chats view, which are not filtered) in boxes of their own, so that they are
    measurable for the mouse hit-testing; the parts are centered as a single box, as centering
    them individually places them on half columns, which rounds the text and box parts apart by
    one column  */
const renderHeader = (ctx: BoardCtx, project: string) => {
    const { board, view, filter, typing, dim, headRef, carry } = ctx

    /*  the counted tasks (without the context tasks of a filtered graph), and
        the (inversely rendered) filter field of the header: the tail of the
        filter query (with the cursor while typing), padded to a fixed width,
        followed by its clear button (shown with a filter query only)  */
    const tasks = [ ...board.cards.values() ].filter((c) => !board.context.has(c.id))
    const field = (sanitize(filter) + (typing ? "▏" : "")).slice(-14).padEnd(14)

    /*  the filter field is disabled (and dimmed) in the agents view, the agent graph, and the chats view, which are not filtered  */
    const off   = view === "agents" || view === "flow" || view === "chats"

    /*  the view value, centered within the fixed width of the longest view name  */
    const viewW = Math.max(...Object.values(viewLabels).map((v) => v.length))
    const shown = (" ".repeat(Math.floor((viewW - viewLabels[view].length) / 2)) + viewLabels[view]).padEnd(viewW)

    return h(Box, { paddingX: 1 },
        h(Box, cx("fixed"), h(Text, cx("dim", dim && "dimmed"), "│")),
        h(Box, cx("grow", "bar"),
            h(Box, { flexShrink: 1, minWidth: 0 },
                h(Text, cx("normal", "truncate", dim && "dimmed"),
                    "⧉ ASE: ",
                    h(Text, cx("bold"), "Task Board"),
                    " · project: ",
                    h(Text, cx("bold"), project),
                    " · mode: ",
                    h(Text, cx("bold"), board.mode),
                    " · tasks: ",
                    h(Text, cx("bold"), `${tasks.filter((c) => toneOf(board, c) !== "done").length}/${tasks.length}`),
                    " · view: "),
                h(Box, { ref: headRef("view"), ...cx("fixed") },
                    h(Text, cx("dim", "badge", dim && "dimmed"), ` ${shown} `)),
                h(Text, cx("normal", "truncate", (dim || off) && "dimmed"), " · filter: "),
                h(Box, { ref: headRef("filter"), ...cx("fixed") },
                    h(Text, cx(typing ? "signal" : "dim", off ? "inverse" : "badge", dim && "dimmed"), field)),
                h(Box, { ref: headRef("clear"), ...cx("fixed") },
                    h(Text, cx(typing ? "signal" : "dim", off ? "inverse" : "badge", dim && "dimmed"),
                        filter !== "" && !off && carry === null ? "✕ " : "  ")))),
        h(Box, cx("fixed"), h(Text, cx("dim", dim && "dimmed"), "│")))
}

/*  render the status line in the last line of the screen, below the key hints, enclosed
    on its left and right side by the downward lines of the rule above it,
    showing the connection state of the ASE service, the kind and connection state of the
    task store, the number of agents and the connection state of the agent relay (if
    any), each disconnected one in signal color, and the ASE version (dimmed) while
    there is nothing else to report  */
const renderStatus = (ctx: BoardCtx) => {
    const { notice, carry, typing, dim, online, store, agents } = ctx
    const report = notice !== null ? sanitize(notice) :
        carry !== null ? `moving task "${carry.id}" from ${carry.from}: select a bold lane, SPACE drops, ESC cancels` :
            typing ? "filtering tasks by fuzzy matched keywords or effort:<size> (SPACE: and, COMMA: or): ⏎ keeps, ESC clears" : null
    return h(Box, { key: "status", paddingX: 1 },
        h(Box, cx("fixed"), h(Text, cx("dim", dim && "dimmed"), "│")),
        h(Box, cx("grow", "bar"),
            h(Text, cx("hint", report !== null && "signal", dim && "dimmed"),
                report ?? [ "⧉ ASE: ", h(Text, { key: "app", ...cx("bold") }, "Task Board"),
                    " · service: ", h(Text, { key: "service", ...cx(!online && "signal") }, online ? "●" : "○"),
                    ...(store !== null ? [ " · store: ", h(Text, { key: "store", ...cx("bold") }, `${store.kind} `),
                        h(Text, { key: "state", ...cx(!store.connected && "signal") }, store.connected ? "●" : "○") ] : []),
                    ...(agents !== null ? [ " · agents: ", h(Text, { key: "agents", ...cx("bold") }, `${agents.agents.length} `),
                        h(Text, { key: "relay", ...cx(!agents.connected && "signal") }, agents.connected ? "●" : "○") ] : []),
                    " · version: ", h(Text, { key: "version", ...cx("bold") }, `ASE ${pkg.version}`) ])),
        h(Box, cx("fixed"), h(Text, cx("dim", dim && "dimmed"), "│")))
}

/*  render the whole screen  */
const renderScreen = (ctx: BoardCtx, project: string) => {
    const {
        columns, rows, all, board, surface, view, dialog, notice, confirm, transfer, assign, prompt, newChat,
        tabLabels, dialogW, dialogSel, dialogLines, dialogDiff, transferCard, transferList, dim, busy, busyTick,
        watched, panes, geo, inDialog, chatShown, chatsGeo, boardH, viewMenu, viewMenuViews, headBoxes
    } = ctx

    /*  refuse to draw into a too small window (the highest popups, the assign popup and the prompt
        popup of a request, take 17 rows, and the read dialog with four key hint lines and the
        chat below its plan takes 18 rows)  */
    if (columns < 40 || rows < 18)
        return h(Box, { width: columns, height: rows, justifyContent: "center", alignItems: "center" },
            h(Text, cx("signal"), `window too small (${columns}×${rows}) — needs at least 40×18`))

    /*  the panes of the read dialog: the editor pane replacing its plan, and the chat pane (of its
        task, as the one of a board chat is shown by the chats view) below resp. beside it, with the
        key hints of the focused pane  */
    const edFocus  = panes.focus === "editor" && !panes.modal.current
    const editor   = panes.editor !== null && inDialog ? renderEditorPane(panes.editor, geo.plan.w, geo.plan.h, edFocus) : null
    const pane     = panes.chat !== null && panes.chat.target.task !== null && geo.chat !== null ? {
        below: panes.place === "below",
        size:  panes.place === "below" ? geo.plan.h : geo.plan.w,
        rows:  renderChatPane(panes.chat, geo.chat.bar.w, geo.chat.bar.h + geo.chat.term.h, panes.place)
    } : null
    const scrolls  = "⇧PgUp/⇧PgDn: scroll back"
    const paneKeys = panes.focus === "chat" ? `⌥Y: switch focus · ⌥X: suspend chat · ⌥+/⌥-: resize chat · ${scrolls}` :
        panes.focus === "editor" ? `${panes.chat !== null ? "⌥Y: switch focus · " : ""}write and quit the editor to save the task` : null

    /*  the frame of the focused pane, over the read dialog, the window of a new task, resp. the chats view  */
    const frame    = dialog !== null && panes.focus === "chat" && pane !== null && geo.chat !== null ?
        renderFrame(geo.chat.term, paneLines(columns, rows, geo.width, true, panes.layout, geo.foot)) :
        dialog !== null && panes.focus === "editor" && inDialog ?
            renderFrame(geo.plan, paneLines(columns, rows, geo.width, pane !== null, panes.layout, geo.foot)) :
            panes.focus === "editor" && panes.editor !== null && !inDialog ?
                renderFrame(windowLayout(columns, rows).body, windowLines(columns, rows)) :
                dialog === null && view === "chats" && panes.focus === "chat" && chatShown !== "" ?
                    renderFrame(chatsGeo.term, chatsLines(columns, chatsGeo.body.y - 1, boardH)) : []

    /*  the pulldown menu of the view value of the header (below the view value, as measured
        by the last layout), and the dialog and popups on top of the screen  */
    const head     = viewMenu !== null ? headBoxes.current.get("view") : undefined
    const overlays = [
        viewMenu !== null && head !== undefined ?
            renderViewMenu(viewMenuViews, view, viewMenu.hover, viewMenuBox(measureElement(head), viewMenuViews.length)) : null,
        dialog !== null ? renderDialog({
            card:    all.cards.get(dialog.id),
            group:   all.groups.find((g) => g.lanes.some((l) => l.status === all.cards.get(dialog.id)?.status))?.title,
            id:      dialog.id,
            pred:    all.pred.get(dialog.id) ?? [],
            succ:    all.succ.get(dialog.id) ?? [],
            tint:    (ref) => {
                const c    = all.cards.get(ref)
                const tone = c !== undefined ? toneOf(all, c) : "idle"
                return tone === "active" ? palette.accent : tone === "done" ? palette.dim : palette.normal
            },
            tabs:    tabLabels,
            tab:     dialogSel,
            first:   dialog.first,
            scroll:  dialog.scrolls[dialogSel] ?? 0,
            lines:   dialogLines,
            width:   dialogW,
            columns,
            rows,
            notice,
            viewer:  watched !== undefined,
            diffed:  dialogDiff,
            editor,
            pane,
            keys:    paneKeys,
            hints:   surface.keys,
            foot:    geo.foot
        }) : null,
        panes.editor !== null && !inDialog ? renderEditorWindow(panes.editor, columns, rows, edFocus) : null,
        ...frame,
        confirm !== null ? renderConfirm(confirm, columns, rows) : null,
        transfer !== null && transferCard !== undefined ?
            renderTransfer(transfer.id, transferCard.status, transferList, transfer.at, columns, rows) : null,
        assign !== null ? renderAssign(assign, assignChoices(assign), assignUnknown(assign), columns, rows) : null,
        prompt !== null ? renderPrompt(prompt, columns, rows, prompt.request !== null ? requestChoices(prompt.request) : []) : null,
        newChat !== null ? renderNewChat(newChat, columns, rows) : null,
        busy !== null ? renderBusy(busy.label, busy.since, busyTick, columns, rows) : null
    ]

    /*  the task viewer shows only the dialog and popups, without the board  */
    if (watched !== undefined)
        return h(Box, { width: columns, height: rows, flexDirection: "column" }, ...overlays)

    /*  render the screen, with the dialog and popups on top  */
    return h(Box, { width: columns, height: rows, flexDirection: "column" },
        renderHeader(ctx, project),

        /*  the horizontal rule below the header, turning upward with rounded corners at both ends  */
        h(Text, cx("dim", dim && "dimmed"), " ╰" + "─".repeat(Math.max(0, columns - 4)) + "╯ "),
        h(Box, { paddingX: 1 },
            h(Text, cx("signal", "truncate", dim && "dimmed"),
                board.warnings.length > 0 ? `⚠ ${board.warnings.map(sanitize).join(" · ")}` : " ")),
        ...(view === "lanes" ? renderLanes(ctx) : view === "graph" ? renderGraph(ctx) : view === "stats" ? renderStats(ctx) :
            view === "flow" ? renderFlow(ctx) : view === "chats" ? renderChats(ctx) : renderAgents(ctx))
            .filter((el) => surface.keys || !String(el.key).startsWith("keys")),

        /*  the horizontal rule between the key hints and the status line, turning downward with rounded corners at both ends  */
        h(Text, cx("dim", dim && "dimmed"), " ╭" + "─".repeat(Math.max(0, columns - 4)) + "╮ "),
        renderStatus(ctx),
        ...overlays)
}

/*  the root component of the terminal board  */
const App = ({ log, client, initial, watched }: { log: Log, client: BoardClient, initial: BoardModel, watched?: string }) => {
    const ctx = useBoardState(log, client, initial, watched)

    /*  show the cursor of the program of the focused pane (and else none)  */
    const { setCursorPosition } = useCursor()
    setCursorPosition(ctx.cursor)

    /*  handle the mouse (its presses and motions), but ignore it while the modal busy popup is shown  */
    useMouseReports((button, col, row) => {
        if (ctx.busy === null)
            handleMouse(ctx, button, col, row)
    }, (col, row) => {
        handleMotion(ctx, col, row)
    })

    /*  handle the keyboard  */
    useInput((input, key) => {
        /*  ignore key releases (reported under the kitty keyboard protocol),
            as otherwise every toggling key would toggle twice  */
        if (key.eventType === "release")
            return

        /*  leave all input to a focused pane (see "useTermPanes"), except while a popup (resp. the
            busy popup) is open, which takes all keys, even if a pane got the focus meanwhile
            (e.g. a chat which finished starting after the popup opened)  */
        if (ctx.panes.focus !== "dialog" && !ctx.panes.modal.current)
            return

        /*  never take the focus switching key (Alt+Y resp. "¥", handled by "useTermPanes") for a key  */
        if ((key.meta && input === "y") || input === "¥")
            return

        /*  quit on Ctrl+C (only here, as it belongs to the program of a focused pane otherwise)  */
        if (key.ctrl && input === "c") {
            ctx.exit()
            return
        }

        /*  ignore all input while the modal busy popup is shown  */
        if (ctx.busy !== null)
            return

        /*  never take a mouse report for keys (handled by "useMouseReports" above)  */
        if (/^\[<\d+;\d+;\d+[Mm]$/.test(input))
            return
        handleKey(ctx, input, key)
    })
    return renderScreen(ctx, initial.project)
}

/*  wrap stdout to erase the tail of each changed line ("CSI <n> G" plus "CSI K" plus
    its styled text) after instead of before its text, as otherwise the line is shown
    blanked in terminals redrawing between the reads of a frame, like tmux popups;
    a text reaching the last column needs no erasing, which would there erase its
    last character, as the cursor rests on it  */
const lateErasing = (stream: NodeJS.WriteStream): NodeJS.WriteStream => {
    /*  eslint-disable-next-line no-control-regex  */
    const changed = /\x1b\[(\d+)G\x1b\[K((?:[^\x1b\n]|\x1b\[[\d;:]*m)*)/g
    const write = (data: unknown, ...args: unknown[]) =>
        (stream.write as (...args: unknown[]) => boolean)(typeof data !== "string" ? data :
            data.replace(changed, (_all, col: string, text: string) =>
                `\x1b[${col}G${text}` + (Number(col) - 1 + stringWidth(text) < stream.columns ? "\x1b[K" : "")), ...args)
    return new Proxy(stream, {
        get: (target, prop) => {
            if (prop === "write")
                return write
            const value: unknown = Reflect.get(target, prop, target)
            return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value
        }
    })
}

/*  run the terminal board (resp. with a task id, the task viewer) until the user quits,
    as a client of the board API of the ASE service of the project (started on demand)  */
export const runTUI = async (log: Log, watched?: string): Promise<void> => {
    const client  = await BoardClient.connect(log)
    const initial = await client.model()
    if (watched !== undefined && !initial.board.cards.has(watched))
        throw new Error(`board: no task "${watched}"`)
    applyPalette(await client.tuiColors())

    /*  defer stderr log output while Ink draws, as it bypasses patchConsole  */
    log.defer(true)

    /*  enter raw mode before Ink queries the kitty keyboard protocol, as otherwise the
        terminal response (e.g. of Ghostty) is echoed and shifts the first frame by a line  */
    const tty = process.stdin.isTTY ? process.stdin : null
    tty?.setRawMode(true)

    /*  probe the colors and the keyboard protocol of the terminal for the programs of the
        panes, before Ink reads the input  */
    await ptyTermProbe()

    /*  mark stdin as the mouse input of "better-ink-ui" for the text area of the plan editor,
        as its mouse events are passed on by the editor pane itself (see "useTermPanes"), while
        Ink keeps reading stdin directly  */
    Object.defineProperty(process.stdin, Symbol.for("better-ink-ui.stdin"), { value: true, configurable: true })

    /*  ensure the terminal never stays in mouse reporting mode,
        even on a premature process exit (e.g. an uncaught exception)  */
    const reset = () => {
        mouseReporting(false)
    }
    process.once("exit", reset)
    try {
        /*  enable the kitty keyboard protocol (if the terminal supports it),
            as only under it the Shift modifier of RETURN is reported,
            rewrite only the changed lines of a frame, as otherwise every frame
            is erased and redrawn entirely, which flickers in terminals not
            honoring synchronized output (DEC mode 2026), like tmux popups, and
            quit on Ctrl+C by the board itself (see "App")  */
        const app = render(h(App, { log, client, initial, watched }), {
            alternateScreen: true, exitOnCtrlC: false, patchConsole: true, kittyKeyboard: { mode: "auto" },
            incrementalRendering: true, stdout: lateErasing(process.stdout)
        })
        await app.waitUntilExit()
    }
    finally {
        process.off("exit", reset)
        mouseReporting(false)
        tty?.setRawMode(false)
        log.defer(false)
    }
}

