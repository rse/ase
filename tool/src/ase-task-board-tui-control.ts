/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { measureElement }                     from "ink"
import type { Key }                           from "ink"

import { reachableStates, rowLanes, splitHeight, laneWeight } from "./ase-task-board-core.js"
import { nearestPlace }                       from "./ase-task-board-graph.js"
import { groupItems, relocate, requestChoices, assignChoices } from "./ase-task-board-tui-model.js"
import type { PromptFocus }                   from "./ase-task-board-tui-model.js"
import type { BoardCtx }                      from "./ase-task-board-tui-state.js"
import { gridColumns }                        from "./ase-task-board-tui-view.js"
import {
    refSegs, tabFirst, tabLayout, confirmBox, transferBox, assignBox, promptBox, promptIgnored, promptNext, dropFirst, newChatBox, fileBox, viewMenuBox,
    CONFIRM_BUTTON, DIALOG_CLOSE, DROP_ROWS
}                                             from "./ase-task-board-tui-popup.js"
import { paneBar, chatsTabs }                 from "./ase-task-board-tui-term.js"
import type { TermArea }                      from "./ase-task-board-tui-term.js"

/*  cancel moving the carried task (if any), returning the selection to the task at its
    original position (by ESC, resp. by switching the view)  */
const cancelCarry = (ctx: BoardCtx): void => {
    const { board, surface, sel, setSel, setNotice, carry, setCarry } = ctx
    if (carry === null)
        return
    setCarry(null)
    setSel(relocate(board, { g: sel.g, l: sel.l, id: carry.id }, surface))
    setNotice(`moving task "${carry.id}" cancelled`)
}

/*  handle a mouse press onto the button bar of the chat pane (pressing its item), resp. into a
    pane (focusing it, where the input of a focused pane passes on the mouse reports into it, and
    else the wheel scrolls the scrollback of the chat pane), answering whether it was one of them  */
const handlePaneMouse = (ctx: BoardCtx, btn: number, mx: number, my: number): boolean => {
    const { panes, areas } = ctx
    const inside = (area: TermArea | null) =>
        area !== null && mx >= area.x && mx < area.x + area.w && my >= area.y && my < area.y + area.h
    if (inside(areas.bar) && panes.chat !== null) {
        const item = paneBar(areas.bar!.w, panes.place, panes.chat).find((it) =>
            mx >= areas.bar!.x + it.x && mx < areas.bar!.x + it.x + it.text.length)
        if (btn === 0 && item !== undefined)
            panes.press(item.action)
        return true
    }
    for (const kind of [ "chat", "editor" ] as const) {
        if (!inside(areas[kind]))
            continue
        if (btn === 0)
            panes.setFocus(kind)
        else if ((btn === 64 || btn === 65) && kind === "chat" && panes.focus !== kind)
            panes.scroll(btn === 64 ? -3 : 3)
        return true
    }
    return false
}

/*  handle a mouse press onto the chats view: onto its panes (see "handlePaneMouse"), resp. onto
    its tab bar (a tab shows its board chat, the scroll arrows show the previous resp. next one,
    and the tab starting a new chat opens the new chat popup), where any other click focuses the
    board  */
const handleChatsMouse = (ctx: BoardCtx, btn: number, mx: number, my: number): void => {
    const { panes, chats, chatShown, chatsGeo, showBoardChat, selectBoardChat, startNewChat } = ctx
    if (handlePaneMouse(ctx, btn, mx, my) || btn !== 0)
        return
    const area = chatsGeo.tabs
    if (my === area.y && mx >= area.x && mx < area.x + area.w) {
        const tabs = chatsTabs(chats?.names ?? [], chatShown, area.w)
        const x    = mx - area.x
        const item = tabs.items.find((it) => x >= it.x && x < it.x + it.text.length)
        if (item !== undefined && item.index === tabs.chats.length)
            startNewChat()
        else if (item !== undefined)
            showBoardChat(tabs.chats[item.index], false)
        else if (x === 0 && tabs.less)
            selectBoardChat(-1)
        else if (x === area.w - 1 && tabs.more)
            selectBoardChat(1)
        return
    }
    panes.setFocus("dialog")
}

/*  handle a mouse press onto the read dialog, its button bar, its chat pane, or its editor pane  */
const handleDialogMouse = (ctx: BoardCtx, dialog: NonNullable<BoardCtx["dialog"]>, btn: number, mx: number, my: number): void => {
    const { columns, all, setDialog, setNotice, dialogW, tabLabels, dialogSel, dialogScroll, watched, panes } = ctx

    /*  a click onto the button bar or into a pane (see "handlePaneMouse"), and while the editor
        pane runs, a click elsewhere is refused, as the dialog has to stay open, and else focuses
        the dialog  */
    if (handlePaneMouse(ctx, btn, mx, my))
        return
    if (panes.editor !== null) {
        if (btn === 0)
            setNotice("write and quit the editor first to save the task")
        return
    }

    /*  a click beside the read dialog closes it, like in the web board
        (the task viewer spans the whole screen and is closed only by "q")  */
    const dialogX = Math.floor((columns - dialogW) / 2)
    if (btn === 0 && (mx < dialogX || mx >= dialogX + dialogW)) {
        if (watched === undefined)
            setDialog(null)
        return
    }
    if (btn === 0)
        panes.setFocus("dialog")

    /*  a click onto the " X " of the header (the second dialog row) closes
        (the task viewer has no " X " at all, as only "q" quits it)  */
    const barX   = dialogX + 1
    const closeX = dialogX + dialogW - DIALOG_CLOSE
    if (btn === 0 && my === 1 && mx >= closeX && mx < closeX + 3 && watched === undefined)
        setDialog(null)
    else if (btn === 0 && my === 3 && mx >= barX && mx < barX + dialogW - 2) {
        /*  a click onto a predecessor or successor id (in the fourth dialog row) jumps to its task view  */
        let x = barX
        for (const seg of refSegs(all.pred.get(dialog.id) ?? [], all.succ.get(dialog.id) ?? [], () => undefined, dialogW - 2)) {
            if (mx >= x && mx < x + seg.text.length) {
                if (seg.ref !== undefined && all.cards.has(seg.ref))
                    setDialog({ id: seg.ref, tab: 0, first: 0, scrolls: {} })
                break
            }
            x += seg.text.length
        }
    }
    else if (btn === 0 && my === 5 && mx >= barX && mx < barX + dialogW - 2) {
        /*  a click onto the tab bar (the sixth dialog row) selects the clicked
            tab, or the previous/next tab on a scroll arrow, but never closes  */
        const lay  = tabLayout(tabLabels, dialog.first, dialogSel, dialogW - 2)
        const x    = mx - barX
        const item = lay.items.find((it) => x >= it.x && x < it.x + it.text.length)
        let   tab  = dialogSel
        if (item !== undefined)
            tab = item.index
        else if (x === 0 && lay.less)
            tab = dialogSel - 1
        else if (x === dialogW - 3 && lay.more)
            tab = dialogSel + 1
        if (tab !== dialogSel)
            setDialog({ ...dialog, tab, first: tabFirst(tabLabels, dialog.first, tab, dialogW - 4) })
    }
    else if (btn === 64 || btn === 65)
        dialogScroll(btn === 64 ? -3 : 3)
}

/*  handle a mouse press onto the new chat popup, the prompt popup, the confirmation popup, the
    transfer popup, the assign popup, or the read dialog, returning whether one of them was open  */
const handlePopupMouse = (ctx: BoardCtx, btn: number, mx: number, my: number): boolean => {
    const {
        columns, rows, dialog, setNotice, confirm, answerConfirm, transfer, setTransfer,
        assign, setAssign, assignTo, prompt, setPrompt, cancelPrompt, submitPrompt,
        transferList, transferTo, newChat, setNewChat, cancelNewChat, submitNewChat,
        filePrompt, setFilePrompt, cancelFile, submitFile, fileReplace
    } = ctx

    if (filePrompt !== null) {
        /*  a click onto the upload (resp. replace) or cancel button of the file popup presses it, a
            click onto the input box of the path focuses it, and a click outside the popup cancels  */
        const box = fileBox(columns, rows, fileReplace(filePrompt))
        if (btn !== 0)
            return true
        if (my === box.buttonY && mx >= box.okX && mx < box.okX + box.okW)
            submitFile()
        else if ((my === box.buttonY && mx >= box.cancelX && mx < box.cancelX + box.cancelW)
            || mx < box.left || mx >= box.left + box.width || my < box.top || my >= box.top + box.height)
            cancelFile()
        else if (mx >= box.pathX && mx < box.pathX + box.pathW && my >= box.pathY - 1 && my <= box.pathY + 1)
            setFilePrompt({ ...filePrompt, focus: "path" })
        return true
    }

    if (newChat !== null) {
        /*  a click onto the start or cancel button of the new chat popup presses it, a click onto
            the input box of the name focuses it, and a click outside the popup cancels  */
        const box = newChatBox(columns, rows)
        if (btn !== 0)
            return true
        if (my === box.buttonY && mx >= box.startX && mx < box.startX + box.startW)
            submitNewChat()
        else if ((my === box.buttonY && mx >= box.cancelX && mx < box.cancelX + box.cancelW)
            || mx < box.left || mx >= box.left + box.width || my < box.top || my >= box.top + box.height)
            cancelNewChat()
        else if (mx >= box.nameX && mx < box.nameX + box.nameW && my >= box.nameY - 1 && my <= box.nameY + 1)
            setNewChat({ ...newChat, focus: "name" })
        return true
    }

    if (prompt !== null) {
        /*  a click onto a suggested request name of the drop-down picks it (and switches to the
            prompt, resp. to the request button if the prompt is ignored), a click onto the request
            or cancel button presses it, a click onto the input box of the request name or the
            prompt (unless ignored) focuses it, and a click outside the popup cancels  */
        const box     = promptBox(columns, rows, prompt.request !== null)
        const choices = prompt.request !== null && prompt.focus === "name" ? requestChoices(prompt.request) : []
        const k       = dropFirst(choices, prompt.request?.name ?? "") + my - box.dropY - 1
        const inBox   = mx >= box.boxX && mx < box.boxX + box.boxW
        const inName  = mx >= box.boxX && mx < box.boxX + box.nameW
        if (btn !== 0)
            return true
        if (prompt.request !== null && inName && my > box.dropY && my <= box.dropY + Math.min(DROP_ROWS, choices.length)) {
            const picked = { ...prompt, request: { ...prompt.request, name: choices[k] } }
            setPrompt({ ...picked, focus: promptNext(picked) })
        }
        else if (my === box.buttonY && mx >= box.okX && mx < box.okX + box.okText.length)
            submitPrompt()
        else if (my === box.buttonY && mx >= box.noX && mx < box.noX + box.noText.length)
            cancelPrompt()
        else if (prompt.request !== null && inName && my >= box.nameY - 1 && my <= box.nameY + 1)
            setPrompt({ ...prompt, focus: "name" })
        else if (inBox && my >= box.promptY && my <= box.promptY + box.viewH + 1 && !promptIgnored(prompt))
            setPrompt({ ...prompt, focus: "prompt" })
        else if (mx < box.left || mx >= box.left + box.width || my < box.top || my >= box.top + box.height)
            cancelPrompt()
        return true
    }
    if (confirm !== null) {
        /*  a click onto the " delete " or " cancel " (resp. " restore " or " discard ") button
            of the confirmation popup presses it, while a click outside the popup cancels  */
        const box  = confirmBox(confirm.kind, columns, rows)
        const away = mx < box.left || mx >= box.left + box.width || my < box.top || my >= box.top + box.height
        if (btn === 0 && my === box.row && mx >= box.yesX && mx < box.yesX + box.yesW)
            answerConfirm(true)
        else if (btn === 0 && my === box.row && mx >= box.noX && mx < box.noX + box.noW)
            answerConfirm(false)
        else if (btn === 0 && away)
            answerConfirm(null)
        return true
    }
    if (assign !== null) {
        /*  a click onto a suggested assignee of the drop-down assigns the task to it, a click onto
            the " assign " or " cancel " button presses it, a click onto the input box of the
            assignee focuses it, while a click outside the popup cancels  */
        const box     = assignBox(columns, rows)
        const choices = assignChoices(assign)
        const k       = dropFirst(choices.map((choice) => choice.name), assign.name) + my - box.dropY - 1
        if (btn !== 0)
            return true
        if (my === box.buttonY && mx >= box.assignX && mx < box.assignX + CONFIRM_BUTTON)
            assignTo(assign.id, assign.name)
        else if ((my === box.buttonY && mx >= box.cancelX && mx < box.cancelX + CONFIRM_BUTTON)
            || mx < box.left || mx >= box.left + box.width || my < box.top || my >= box.top + box.height) {
            setNotice(`assigning task "${assign.id}" cancelled`)
            setAssign(null)
        }
        else if (mx >= box.nameX && mx < box.nameX + box.nameW
            && my > box.dropY && my <= box.dropY + Math.min(DROP_ROWS, choices.length))
            assignTo(assign.id, choices[k].name)
        else if (mx >= box.nameX && mx < box.nameX + box.nameW && my >= box.nameY - 1 && my <= box.nameY + 1)
            setAssign({ ...assign, focus: "name" })
        return true
    }
    if (transfer !== null) {
        /*  a click onto a selectable entry of the transfer popup transfers
            the task to its state, while a click outside the popup cancels  */
        const box = transferBox(transferList.length, transferList.findIndex((e) => e.status === transfer.at), columns, rows)
        const k   = box.first + my - box.row
        if (btn !== 0)
            return true
        if (mx < box.left || mx >= box.left + box.width || my < box.top || my >= box.top + box.height) {
            setNotice(`transferring task "${transfer.id}" cancelled`)
            setTransfer(null)
        }
        else if (k >= box.first && k < box.first + box.viewH && transferList[k]?.ok)
            transferTo(transfer.id, transferList[k].status)
        return true
    }
    if (dialog !== null) {
        handleDialogMouse(ctx, dialog, btn, mx, my)
        return true
    }
    return false
}

/*  show the agents view with the (first) agent of an agent card of the agent graph selected  */
const showAgent = (ctx: BoardCtx, id: string): void => {
    const card = ctx.flow.cards.get(id)
    if (card === undefined)
        return
    ctx.focusAgent(card.agents[0].id)
    ctx.setView("agents")
}

/*  handle a left click (resp. a double click) onto the agent graph, the lane view, or the
    dependency graph, selecting (resp. opening) the clicked agent card, phase, lane, or task  */
const handleBoardClick = (ctx: BoardCtx, mx: number, my: number, double: boolean): void => {
    const {
        board, surface, view, sel, setSel, setDialog, scroll, layout, carry, cardBoxes, laneBoxes,
        groupBoxes, boxAt, graphView, toggle, grown, setGrow, flowLayout, setFlowSel
    } = ctx

    /*  in the agent graph, a click selects the agent card or state under it (mapped into
        the graph grid via the measured viewport origin), and a double click onto an agent
        card additionally shows the agents view with its (first) agent selected  */
    if (view === "flow") {
        if (flowLayout === null || graphView.current === null)
            return
        const m  = measureElement(graphView.current)
        const gx = mx - m.x + scroll.x
        const gy = my - m.y + scroll.y
        for (const n of flowLayout.graph.nodes.values())
            if (gx >= n.x && gx < n.x + n.w && gy >= n.y && gy < n.y + n.h) {
                setFlowSel(n.id)
                if (double)
                    showAgent(ctx, n.id)
            }
        return
    }

    /*  a click onto a lane outside its cards (and while moving a task, anywhere
        onto a lane) selects the lane, like PgUp/PgDn, where a double click onto the
        lane minimizes/maximizes it (resp. shrinks a grown lane, resp. expands its
        collapsed phase), while a click onto the title of a phase selects it, like ←/→,
        and a double click onto it collapses/expands it (but a double click onto a card while
        moving a task does nothing, like in the web board)  */
    const card = view === "lanes" && carry === null ? boxAt(cardBoxes.current, mx, my) : undefined
    if (view === "lanes" && carry !== null && double && boxAt(cardBoxes.current, mx, my) !== undefined)
        return
    if (view === "lanes" && card === undefined) {
        const grp = boxAt(groupBoxes.current, mx, my)
        if (grp !== undefined && my === measureElement(groupBoxes.current.get(grp)!).y) {
            const g = Number(grp)
            if (double)
                toggle("collapsed", board.groups[g].title)
            else if (g !== sel.g) {
                const items = groupItems(board, g, surface)
                setSel(items.find((it) => it.l === sel.l) ?? items[0])
            }
            return
        }
        const at = boxAt(laneBoxes.current, mx, my)
        if (at !== undefined) {
            const [ g, l ] = at.split(":").map(Number)
            if (double && surface.collapsed.includes(board.groups[g].title))
                toggle("collapsed", board.groups[g].title)
            else if (double && grown)
                setGrow(false)
            else if (double)
                toggle("minimized", board.groups[g].lanes[l].status)
            const next = groupItems(board, g, surface).find((it) => it.l === l)
            if (next !== undefined && !(sel.g === g && sel.l === l))
                setSel(next)
        }
        return
    }
    if (carry !== null)
        return
    let hit: string | undefined
    if (view === "lanes")
        hit = card
    else if (layout !== null && graphView.current !== null) {
        /*  map the click into the graph grid via the measured viewport origin  */
        const m  = measureElement(graphView.current)
        const gx = mx - m.x + scroll.x
        const gy = my - m.y + scroll.y
        for (const n of layout.graph.nodes.values())
            if (gx >= n.x && gx < n.x + n.w && gy >= n.y && gy < n.y + n.h)
                hit = n.id
    }
    if (hit !== undefined && board.cards.has(hit)) {
        /*  a click selects the clicked task, a double click additionally opens its view  */
        setSel(relocate(board, { g: sel.g, l: sel.l, id: hit },
            view === "graph" ? { ...surface, minimized: [], collapsed: [] } : surface))
        if (double)
            setDialog({ id: hit, tab: 0, first: 0, scrolls: {} })
    }
}

/*  the position over the view value of the header and its pulldown menu (whether over the value,
    over the open menu, and over which view of the latter), on the plain board only (without the
    read dialog, a popup, the busy popup, or the window of a new task), else null  */
const viewMenuAt = (ctx: BoardCtx, mx: number, my: number) => {
    const { watched, dialog, confirm, transfer, assign, prompt, newChat, busy, panes, headBoxes, boxAt, viewMenu, viewMenuViews } = ctx
    const head = headBoxes.current.get("view")
    const plain = watched === undefined && dialog === null && confirm === null && transfer === null
        && assign === null && prompt === null && newChat === null && busy === null && panes.editor === null
    if (head === undefined || !plain)
        return null
    const box  = viewMenuBox(measureElement(head), viewMenuViews.length)
    const menu = viewMenu !== null && mx >= box.left && mx < box.left + box.width && my >= box.top && my < box.top + box.height
    const k    = my - box.top - 1
    return {
        head: boxAt(headBoxes.current, mx, my) === "view",
        menu,
        view: menu && k >= 0 && k < viewMenuViews.length && mx > box.left && mx < box.left + box.width - 1 ? viewMenuViews[k] : null
    }
}

/*  handle a mouse motion (0-based column/row): hovering over the view value of the header opens
    its pulldown menu, which stays open (with the hovered view highlighted) while hovering over
    the view value or the menu  */
export const handleMotion = (ctx: BoardCtx, mx: number, my: number): void => {
    const { viewMenu, setViewMenu } = ctx
    const at = viewMenuAt(ctx, mx, my)
    if (at === null || (!at.head && !at.menu)) {
        if (viewMenu !== null)
            setViewMenu(null)
    }
    else if (viewMenu === null || viewMenu.hover !== at.view)
        setViewMenu({ hover: at.view })
}

/*  handle a mouse press (0-based column/row, button 0: left press,
    64/65: wheel up/down): a click selects the clicked task and a double click
    opens it, while a click onto its " X " closes an open task view, a click onto a
    predecessor/successor id jumps to its task view, and the wheel scrolls it  */
export const handleMouse = (ctx: BoardCtx, btn: number, mx: number, my: number): void => {
    const {
        board, surface, view, setFilter, typing, setTyping, sel, setSel, carry, lastClick, laneBoxes, headBoxes,
        agentBoxes, boxAt, agentList, agentIdx, selectAgent, scrollLog, rangeBoxes, setRange, scrollFlow,
        panes, inDialog, setView, viewMenu, setViewMenu
    } = ctx

    /*  the window of the editor pane of a new task takes all mouse reports (see "useTermPanes")  */
    if (panes.editor !== null && !inDialog)
        return
    if (handlePopupMouse(ctx, btn, mx, my))
        return

    /*  a click onto a view of the open pulldown menu of the view value selects the view (and a
        click onto its frame does nothing), while a click elsewhere closes the menu  */
    const menu = btn === 0 ? viewMenuAt(ctx, mx, my) : null
    if (menu !== null && menu.menu) {
        if (menu.view !== null) {
            cancelCarry(ctx)
            setView(menu.view)
            setViewMenu(null)
        }
        return
    }
    if (btn === 0 && viewMenu !== null && (menu === null || !menu.head))
        setViewMenu(null)

    /*  a click onto the view value of the header does nothing (as only its pulldown menu
        selects a view), a click onto the filter field starts typing into it, a click onto
        its clear button clears it (both unless a task is moved), and any other click ends
        typing (keeping the filter query)  */
    const head = btn === 0 ? boxAt(headBoxes.current, mx, my) : undefined
    if (typing && head !== "filter")
        setTyping(false)
    if (head === "clear") {
        if (view !== "agents" && view !== "flow" && view !== "chats" && carry === null)
            setFilter("")
        return
    }
    if (head === "view")
        return

    /*  in the chats view, a click operates its tab bar or its chat pane  */
    if (view === "chats") {
        if (head === undefined)
            handleChatsMouse(ctx, btn, mx, my)
        return
    }

    /*  in the agents view, the wheel scrolls the log of the detail view
        and a click onto the card of an agent selects the agent  */
    if (view === "agents") {
        if (btn === 64 || btn === 65)
            scrollLog(btn === 64 ? -3 : 3)
        else if (btn === 0) {
            const id = boxAt(agentBoxes.current, mx, my)
            const k  = agentList.findIndex((agent) => agent.id === id)
            if (k >= 0 && k !== agentIdx)
                selectAgent(k - agentIdx)
        }
        return
    }
    if (head === "filter") {
        if (carry === null && view !== "flow")
            setTyping(true)
        return
    }
    if (view === "stats") {
        /*  a click onto a time range button of the statistics view selects the time range  */
        const range = btn === 0 ? boxAt(rangeBoxes.current, mx, my) : undefined
        if (range !== undefined)
            setRange(range)
        return
    }
    if ((btn === 64 || btn === 65) && view === "flow") {
        /*  the wheel scrolls the viewport of the agent graph  */
        scrollFlow(0, btn === 64 ? -3 : 3)
        return
    }
    if ((btn === 64 || btn === 65) && view === "lanes") {
        /*  the wheel over a lane scrolls it, by stepping the selection
            through its cards (entering the lane at its first card)  */
        const at = boxAt(laneBoxes.current, mx, my)
        if (at === undefined)
            return
        const [ g, l ] = at.split(":").map(Number)
        const lane = board.groups[g].lanes[l]
        const list = board.lanes.get(lane.status) ?? []
        if (list.length === 0 || surface.minimized.includes(lane.status) || surface.collapsed.includes(board.groups[g].title))
            return
        const idx  = sel.g === g && sel.l === l ? list.findIndex((c) => c.id === sel.id) : -1
        const next = idx < 0 ? 0 : Math.max(0, Math.min(list.length - 1, idx + (btn === 64 ? -1 : 1)))
        setSel({ g, l, id: list[next].id })
        return
    }
    if (btn !== 0)
        return

    /*  detect a double click: a second left click onto the same cell within 400ms  */
    const now    = Date.now()
    const last   = lastClick.current
    const double = last !== null && last.x === mx && last.y === my && now - last.at <= 400
    lastClick.current = double ? null : { x: mx, y: my, at: now }

    handleBoardClick(ctx, mx, my, double)
}

/*  handle a key press onto the prompt popup  */
const handlePromptKey = (ctx: BoardCtx, prompt: NonNullable<BoardCtx["prompt"]>, input: string, key: Key): void => {
    const { setPrompt, cancelPrompt, submitPrompt } = ctx

    /*  operate the prompt popup: TAB resp. Shift+TAB switch the focus to the next resp.
        previous field (the request name of a request by prompt, the prompt unless ignored, and
        the request and cancel buttons), and ESC cancels in every field  */
    if (key.tab || key.escape) {
        if (key.escape)
            cancelPrompt()
        else {
            const fields = ([ "name", "prompt", "request", "cancel" ] as PromptFocus[])
                .filter((field) => (field !== "name" || prompt.request !== null) && (field !== "prompt" || !promptIgnored(prompt)))
            const i      = Math.max(0, fields.indexOf(prompt.focus))
            setPrompt({ ...prompt, focus: fields[(i + (key.shift ? fields.length - 1 : 1)) % fields.length] })
        }
        return
    }

    /*  press the focused button of the prompt popup: RETURN (or SPACE) presses it,
        and the left/right arrows switch between the request and cancel buttons  */
    if (prompt.focus === "request" || prompt.focus === "cancel") {
        if ((key.return || input === " ") && prompt.focus === "request")
            submitPrompt()
        else if (key.return || input === " ")
            cancelPrompt()
        else if (key.leftArrow || key.rightArrow)
            setPrompt({ ...prompt, focus: prompt.focus === "request" ? "cancel" : "request" })
        return
    }
    if (prompt.request !== null && prompt.focus === "name") {
        /*  type the request name of a request by prompt: RETURN switches to the prompt (resp. to
            the request button if the prompt is ignored), the up/down arrows cycle through the
            suggested request names of the drop-down (matching the request name as last typed),
            BACKSPACE removes the last character, and all other input of letters, digits, and
            dashes is appended (lower-cased)  */
        const request = prompt.request
        const choices = requestChoices(request)
        const name    = (value: string, typed = value) => setPrompt({ ...prompt, request: { ...request, name: value, typed } })
        if (key.return)
            setPrompt({ ...prompt, focus: promptNext(prompt) })
        else if ((key.upArrow || key.downArrow) && choices.length > 0) {
            const i = choices.indexOf(request.name)
            const n = choices.length
            name(choices[i < 0 ? (key.upArrow ? n - 1 : 0) : (i + (key.upArrow ? n - 1 : 1)) % n], request.typed)
        }
        else if (key.backspace || key.delete)
            name([ ...request.name ].slice(0, -1).join(""))
        else if (!key.ctrl && !key.meta && /[A-Za-z0-9-]/.test(input))
            name(request.name + input.toLowerCase().replace(/[^a-z0-9-]/g, ""))
        return
    }

    /*  type the prompt of an edit request: RETURN requests the edit, Shift+RETURN
        (under the kitty keyboard protocol only), Alt+RETURN (under the kitty keyboard
        protocol, or where the terminal sends it as ESC+RETURN, e.g. with "Option as Meta"
        on macOS), and Ctrl+J (in every terminal, as a plain linefeed without the kitty
        keyboard protocol) insert a newline, the left/right arrows move the cursor by one
        character, HOME/END move it to the start/end, BACKSPACE removes the character before
        the cursor, DELETE removes the character at the cursor, and all other input (also
        pasted text, with its newlines kept and its other control characters turned into
        spaces) is inserted at the cursor  */
    const chars  = [ ...prompt.text ]
    const pos    = Math.max(0, Math.min(prompt.pos, chars.length))
    const insert = (text: string) => {
        const ins = [ ...text ]
        chars.splice(pos, 0, ...ins)
        setPrompt({ ...prompt, text: chars.join(""), pos: pos + ins.length })
    }
    if ((key.return && (key.shift || key.meta)) || (key.ctrl && input === "j"))
        insert("\n")
    else if (key.return)
        submitPrompt()
    else if (key.leftArrow || key.rightArrow)
        setPrompt({ ...prompt, pos: Math.max(0, Math.min(chars.length, pos + (key.leftArrow ? -1 : 1))) })
    else if (key.home || key.end)
        setPrompt({ ...prompt, pos: key.home ? 0 : chars.length })
    else if (key.backspace) {
        if (pos > 0) {
            chars.splice(pos - 1, 1)
            setPrompt({ ...prompt, text: chars.join(""), pos: pos - 1 })
        }
    }
    else if (key.delete) {
        if (pos < chars.length) {
            chars.splice(pos, 1)
            setPrompt({ ...prompt, text: chars.join(""), pos })
        }
    }
    else if (!key.ctrl && !key.meta && input !== "")
        insert(input.replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n]/gu, " "))
}

/*  answer the new chat popup: TAB resp. Shift+TAB switch the focus to the next resp. previous
    field (the name, and the start and cancel buttons), ESC cancels in every field, and on a
    button RETURN (or SPACE) presses it and the left/right arrows switch between both, while on
    the name RETURN starts the chat, BACKSPACE removes the last character, and all other input
    is appended (without control characters, up to the length the service accepts at most)  */
const handleNewChatKey = (ctx: BoardCtx, newChat: NonNullable<BoardCtx["newChat"]>, input: string, key: Key): void => {
    const { setNewChat, cancelNewChat, submitNewChat } = ctx
    const fields = [ "name", "start", "cancel" ] as const
    if (key.tab) {
        const i = fields.indexOf(newChat.focus)
        setNewChat({ ...newChat, focus: fields[(i + (key.shift ? fields.length - 1 : 1)) % fields.length] })
    }
    else if (key.escape)
        cancelNewChat()
    else if (newChat.focus !== "name") {
        if ((key.return || input === " ") && newChat.focus === "start")
            submitNewChat()
        else if (key.return || input === " ")
            cancelNewChat()
        else if (key.leftArrow || key.rightArrow)
            setNewChat({ ...newChat, focus: newChat.focus === "start" ? "cancel" : "start" })
    }
    else if (key.return)
        submitNewChat()
    else if (key.backspace || key.delete)
        setNewChat({ ...newChat, name: [ ...newChat.name ].slice(0, -1).join("") })
    else if (!key.ctrl && !key.meta && input.replace(/\p{Cc}/gu, "") !== "")
        setNewChat({ ...newChat, name: (newChat.name + input.replace(/\p{Cc}/gu, "")).slice(0, 100) })
}

/*  answer the file popup like the new chat popup (see "handleNewChatKey"), on its path of the local
    file (with all other input appended, also pasted text, without control characters)  */
const handleFileKey = (ctx: BoardCtx, file: NonNullable<BoardCtx["filePrompt"]>, input: string, key: Key): void => {
    const { setFilePrompt, cancelFile, submitFile } = ctx
    const fields = [ "path", "upload", "cancel" ] as const
    if (key.tab) {
        const i = fields.indexOf(file.focus)
        setFilePrompt({ ...file, focus: fields[(i + (key.shift ? fields.length - 1 : 1)) % fields.length] })
    }
    else if (key.escape)
        cancelFile()
    else if (file.focus !== "path") {
        if ((key.return || input === " ") && file.focus === "upload")
            submitFile()
        else if (key.return || input === " ")
            cancelFile()
        else if (key.leftArrow || key.rightArrow)
            setFilePrompt({ ...file, focus: file.focus === "upload" ? "cancel" : "upload" })
    }
    else if (key.return)
        submitFile()
    else if (key.backspace || key.delete)
        setFilePrompt({ ...file, path: [ ...file.path ].slice(0, -1).join("") })
    else if (!key.ctrl && !key.meta && input.replace(/\p{Cc}/gu, "") !== "")
        setFilePrompt({ ...file, path: (file.path + input.replace(/\p{Cc}/gu, "")).slice(0, 1000) })
}

/*  answer the assign popup: TAB resp. Shift+TAB switch the focus to the next resp. previous
    field (the assignee, and the assign and cancel buttons), ESC cancels in every field,
    and on a button RETURN (or SPACE) presses it and the left/right arrows switch between
    both, while on the assignee RETURN assigns the task to it, the up/down arrows cycle
    through the suggested assignees of the drop-down (matching the assignee as last typed),
    BACKSPACE removes the last character, and all other input is appended (without control
    characters and commas)  */
const handleAssignKey = (ctx: BoardCtx, assign: NonNullable<BoardCtx["assign"]>, input: string, key: Key): void => {
    const { setNotice, setAssign, assignTo } = ctx
    const choices = assignChoices(assign).map((choice) => choice.name)
    const name    = (value: string, typed = value) => setAssign({ ...assign, name: value, typed })
    const fields  = [ "name", "assign", "cancel" ] as const
    const cancel  = () => {
        setNotice(`assigning task "${assign.id}" cancelled`)
        setAssign(null)
    }
    if (key.tab) {
        const i = fields.indexOf(assign.focus)
        setAssign({ ...assign, focus: fields[(i + (key.shift ? fields.length - 1 : 1)) % fields.length] })
    }
    else if (key.escape)
        cancel()
    else if (assign.focus !== "name") {
        if ((key.return || input === " ") && assign.focus === "assign")
            assignTo(assign.id, assign.name)
        else if (key.return || input === " ")
            cancel()
        else if (key.leftArrow || key.rightArrow)
            setAssign({ ...assign, focus: assign.focus === "assign" ? "cancel" : "assign" })
    }
    else if (key.return)
        assignTo(assign.id, assign.name)
    else if ((key.upArrow || key.downArrow) && choices.length > 0) {
        const i = choices.indexOf(assign.name)
        const n = choices.length
        name(choices[i < 0 ? (key.upArrow ? n - 1 : 0) : (i + (key.upArrow ? n - 1 : 1)) % n], assign.typed)
    }
    else if (key.backspace || key.delete)
        name([ ...assign.name ].slice(0, -1).join(""))
    else if (!key.ctrl && !key.meta && input.replace(/[\p{Cc},]/gu, "") !== "")
        name(assign.name + input.replace(/[\p{Cc},]/gu, ""))
}

/*  handle a key press onto the prompt popup, the file popup, the new chat popup, the confirmation
    popup, the transfer popup, the assign popup, or the filter field (outside of the read dialog)  */
const handlePopupKey = (ctx: BoardCtx, input: string, key: Key): void => {
    const {
        dialog, setFilter, typing, setTyping, setNotice, confirm, setConfirm, answerConfirm,
        transfer, setTransfer, transferList, transferTo, assign, prompt, newChat, filePrompt
    } = ctx

    /*  operate the prompt popup  */
    if (prompt !== null) {
        handlePromptKey(ctx, prompt, input, key)
        return
    }

    /*  answer the file popup (see "handleFileKey")  */
    if (filePrompt !== null) {
        handleFileKey(ctx, filePrompt, input, key)
        return
    }

    /*  answer the new chat popup (see "handleNewChatKey")  */
    if (newChat !== null) {
        handleNewChatKey(ctx, newChat, input, key)
        return
    }

    /*  answer the confirmation of a task deletion (resp. of restoring a draft): "y" deletes (resp.
        restores), "n" cancels (resp. discards), ESC cancels, the left/right arrows and TAB/Shift+TAB
        switch the selected button, RETURN and SPACE press it, and all other keys (also Shift+"y"
        resp. Shift+"n" under the kitty keyboard protocol) are ignored  */
    if (confirm !== null) {
        if (input === "y" && !key.shift)
            answerConfirm(true)
        else if (input === "n" && !key.shift)
            answerConfirm(false)
        else if (key.escape)
            answerConfirm(null)
        else if (key.return || input === " ")
            answerConfirm(confirm.yes)
        else if (key.leftArrow || key.rightArrow || key.tab)
            setConfirm({ ...confirm, yes: !confirm.yes })
        return
    }

    /*  answer the transfer popup: the up/down arrows select the previous/next
        selectable state, RETURN transfers the task to it, ESC cancels, and all
        other keys are ignored  */
    if (transfer !== null) {
        if (key.upArrow || key.downArrow) {
            const step = key.upArrow ? -1 : 1
            for (let k = transferList.findIndex((e) => e.status === transfer.at) + step; k >= 0 && k < transferList.length; k += step)
                if (transferList[k].ok) {
                    setTransfer({ ...transfer, at: transferList[k].status })
                    break
                }
        }
        else if (key.return && transferList.find((e) => e.status === transfer.at)?.ok)
            transferTo(transfer.id, transfer.at)
        else if (key.escape) {
            setNotice(`transferring task "${transfer.id}" cancelled`)
            setTransfer(null)
        }
        return
    }

    /*  answer the assign popup (see "handleAssignKey")  */
    if (assign !== null) {
        handleAssignKey(ctx, assign, input, key)
        return
    }

    /*  while typing into the filter field, all keys edit the filter query
        (applied live), until ENTER keeps it or ESC clears it  */
    if (typing && dialog === null) {
        if (key.return)
            setTyping(false)
        else if (key.escape) {
            setFilter("")
            setTyping(false)
        }
        else if (key.backspace || key.delete)
            setFilter((f) => f.slice(0, -1))
        else if (!key.ctrl && !key.meta && !/\p{Cc}/u.test(input))
            setFilter((f) => f + input)
    }
}

/*  handle a key press within the read dialog (where "X", which arrives as "x" with the shift
    modifier under the kitty keyboard protocol, places the chat pane below resp. beside the plan),
    where "u" uploads a file, and on the files tab, the up/down arrows select a file, "U" replaces,
    "o" downloads, and "d" deletes the selected file, and RETURN shows its preview, which RETURN
    and ESC leave  */
const handleDialogKey = (ctx: BoardCtx, dialog: NonNullable<BoardCtx["dialog"]>, input: string, key: Key): void => {
    const { setDialog, dialogW, dialogBodyH, tabLabels, sketchable, dialogSel, dialogScroll, dialogDiff, clearDiff, startEdit, startSketch, watched, panes, toggleFlag } = ctx
    const { setConfirm, startFileUpload, downloadFile, filesShown, fileName, selectFile, previewing, previewFile } = ctx
    const page = Math.max(1, dialogBodyH - 2)
    if (input === "u" && !key.shift && !key.meta) {
        startFileUpload(dialog.id, null)
        return
    }
    if (filesShown && fileName !== null) {
        const plain = !key.shift && !key.meta
        let handled = true
        if (input === "U" || (input === "u" && key.shift))
            startFileUpload(dialog.id, fileName)
        else if (input === "o" && plain)
            downloadFile(dialog.id, fileName)
        else if (input === "d" && plain)
            setConfirm({ kind: "file", id: dialog.id, name: fileName, yes: false })
        else if (key.upArrow || key.downArrow)
            selectFile(key.upArrow ? -1 : 1)
        else if (key.return || (key.escape && previewing))
            previewFile(!previewing)
        else
            handled = false
        if (handled)
            return
    }

    /*  (under the kitty keyboard protocol, "+" may arrive as "=" with the shift modifier)  */
    const plus = !key.meta && (input === "+" || (input === "=" && key.shift))
    if (watched !== undefined ? input === "q" && !key.shift : key.escape || key.return)
        setDialog(null)
    else if (input === "e")
        startEdit(dialog.id)
    else if (input === "s" && !key.shift && !key.meta && sketchable)
        startSketch(dialog.id)
    else if ((input === "X" || (input === "x" && key.shift)) && panes.chat !== null)
        panes.togglePlace()
    else if ((plus || (!key.meta && input === "-")) && panes.chat !== null)
        panes.grow(plus ? -1 : 1)
    else if (input === "0" && panes.chat !== null)
        panes.regrow()
    else if (input === "?")
        toggleFlag("keys")
    else if (input === "#" && dialogDiff)
        clearDiff()
    else if (key.leftArrow || key.rightArrow || key.tab) {
        const tab = Math.max(0, Math.min(tabLabels.length - 1, dialogSel + (key.leftArrow || (key.tab && key.shift) ? -1 : 1)))
        setDialog({ ...dialog, tab, first: tabFirst(tabLabels, dialog.first, tab, dialogW - 4) })
    }
    else if (key.upArrow)
        dialogScroll(-1)
    else if (key.downArrow)
        dialogScroll(1)
    else if (key.pageUp)
        dialogScroll(-page)
    else if (key.pageDown)
        dialogScroll(page)
}

/*  handle a key press within the lane view: moving and growing, else navigating  */
const handleLaneKey = (ctx: BoardCtx, input: string, key: Key): void => {
    const { columns, board, surface, sel, setSel, setNotice, carry, setCarry, cycle, drop, grown, setGrow, setHeights, boardH } = ctx
    if (key.escape && carry !== null) {
        cancelCarry(ctx)
        return
    }
    if (input === " ") {
        /*  pick up the selected task, determining all lanes whose state
            is directly or indirectly reachable from its current state  */
        if (carry === null) {
            const card = board.cards.get(sel.id)
            if (card === undefined)
                return
            if (cycle === null) {
                setNotice("task lifecycle model not yet loaded")
                return
            }
            const targets = new Set(reachableStates(board, cycle, card))
            setCarry({ id: card.id, from: card.status, targets })
            setGrow(false)
            return
        }

        /*  drop the carried task onto the selected lane, if reachable  */
        if (surface.collapsed.includes(board.groups[sel.g].title))
            return
        const to = board.groups[sel.g].lanes[sel.l].status
        if (to === carry.from) {
            setCarry(null)
            setNotice(`moving task "${carry.id}" cancelled`)
            return
        }
        if (!carry.targets.has(to)) {
            setNotice(`task "${carry.id}" cannot move from ${carry.from} to ${to}: not reachable in the lifecycle model`)
            return
        }
        drop(carry.id, to)
        return
    }
    if (input === "g" && !key.shift) {
        /*  grow the selected lane to the full board, or shrink it back again  */
        if (carry !== null)
            return
        if (!grown && (surface.collapsed.includes(board.groups[sel.g].title)
            || surface.minimized.includes(board.groups[sel.g].lanes[sel.l].status)))
            setNotice("only a maximized lane of an expanded phase can grow")
        else
            setGrow(!grown)
        return
    }

    /*  grow or shrink the selected lane by one line against its neighbor lane (the nearest maximized
        lower one, resp. for the last lane the upper one), resp. reset the lane heights of its phase
        (under the kitty keyboard protocol, "+" may arrive as "=" with the shift modifier)  */
    const plus = input === "+" || (input === "=" && key.shift)
    if (plus || input === "-" || input === "0") {
        if (carry !== null)
            return
        const group = board.groups[sel.g]
        if (grown || surface.collapsed.includes(group.title) || surface.minimized.includes(group.lanes[sel.l].status))
            setNotice("only a maximized lane of an expanded phase can be resized")
        else if (input === "0")
            setHeights(Object.fromEntries(group.lanes.map((lane) => [ lane.status, null ])))
        else {
            const min   = group.lanes.map((lane) => surface.minimized.includes(lane.status))
            const below = min.findIndex((m, i) => !m && i > sel.l)
            const n     = below >= 0 ? below : min.findLastIndex((m, i) => !m && i < sel.l)
            if (n < 0)
                setNotice("only a lane with a maximized neighbor lane can be resized")
            else {
                /*  move the line between both lanes (as rendered by "renderGroup"), keeping both at
                    least at 7 lines (so their titles never vanish), and derive the weights of all
                    maximized lanes of the phase from their resulting lines above the minimum,
                    raised slightly, which the distribution of "splitHeight" by the largest
                    fractional parts then reproduces exactly  */
                const free = boardH - 1 - min.filter((m) => m).length * 3
                const rows = splitHeight(free, group.lanes.map((lane, i) => min[i] ? 0 : laneWeight(surface, lane)), 3)
                const step = plus ? 1 : -1
                if (rows[sel.l] + step >= 7 && rows[n] - step >= 7) {
                    rows[sel.l] += step
                    rows[n]     -= step
                    const base = Math.min(3, Math.floor(free / min.filter((m) => !m).length))
                    setHeights(Object.fromEntries(group.lanes.flatMap((lane, i) =>
                        min[i] ? [] : [ [ lane.status, rows[i] - base + 0.01 ] ])))
                }
            }
        }
        return
    }
    if (grown) {
        /*  within the grown lane, the arrows step through the grid of its cards,
            PgUp/PgDn step by (roughly) the visible rows, Home/End jump to the
            first/last card, ESC shrinks the lane, and the other lane keys are ignored  */
        if (key.escape) {
            setGrow(false)
            return
        }
        const list = board.lanes.get(board.groups[sel.g].lanes[sel.l].status) ?? []
        const cols = gridColumns(columns - 2)
        const page = cols * Math.max(1, Math.floor((boardH - 4) / (surface.titles ? 5 : 3)))
        const step = key.leftArrow ? -1 : key.rightArrow ? 1 : key.upArrow ? -cols : key.downArrow ? cols :
            key.pageUp ? -page : key.pageDown ? page : key.home ? -list.length : key.end ? list.length : 0
        const idx  = list.findIndex((c) => c.id === sel.id)
        if (step === 0 || list.length === 0 || (key.upArrow && idx >= 0 && idx < cols))
            return
        const next = idx < 0 ? 0 : Math.max(0, Math.min(list.length - 1, idx + step))
        setSel({ g: sel.g, l: sel.l, id: list[next].id })
        return
    }
    handleNavKey(ctx, input, key)
}

/*  handle a key press navigating the lanes and groups of the lane view  */
const handleNavKey = (ctx: BoardCtx, input: string, key: Key): void => {
    const { board, surface, sel, setSel, carry, toggle } = ctx
    if (input === "m" && !key.shift) {
        if (surface.collapsed.includes(board.groups[sel.g].title))
            return
        const lane = board.groups[sel.g].lanes[sel.l]
        toggle("minimized", lane.status)
        return
    }
    if (input === "c" && !key.shift) {
        toggle("collapsed", board.groups[sel.g].title)
        return
    }

    /*  collapse or expand the lane row of the selected lane in all expanded phases at once
        (under the kitty keyboard protocol, Shift+c arrives as "c" with the shift modifier)  */
    if (input === "C" || (input === "c" && key.shift)) {
        const row = rowLanes(board.groups, surface.collapsed, sel.l)
        if (row.length > 0)
            toggle("minimized", row)
        return
    }
    if (key.leftArrow || key.rightArrow) {
        const g = Math.max(0, Math.min(board.groups.length - 1, sel.g + (key.leftArrow ? -1 : 1)))
        if (g !== sel.g) {
            const items = groupItems(board, g, surface)
            setSel(items.find((it) => it.l === sel.l) ?? items[0])
        }
        return
    }
    if ((key.home || key.end) && carry === null) {
        /*  jump to the first or last item of the selected lane, scrolling it to its top or bottom  */
        const items = groupItems(board, sel.g, surface).filter((it) => it.l === sel.l)
        const next  = key.home ? items[0] : items[items.length - 1]
        if (next !== undefined)
            setSel(next)
        return
    }
    if ((key.upArrow || key.downArrow) && carry === null) {
        /*  within a collapsed phase, the items are the lanes themselves  */
        const items = groupItems(board, sel.g, surface)
        const idx   = items.findIndex((it) => it.l === sel.l && it.id === sel.id)
        const next  = items[Math.max(0, Math.min(items.length - 1, idx + (key.upArrow ? -1 : 1)))]
        if (next !== undefined)
            setSel(next)
        return
    }
    if (key.pageUp || key.pageDown || key.upArrow || key.downArrow) {
        /*  jump directly to the first item of the upper or lower lane of the group
            (while moving a task, also on up/down, as only the target lane matters)  */
        const up   = key.pageUp || key.upArrow
        const l    = Math.max(0, Math.min(board.groups[sel.g].lanes.length - 1, sel.l + (up ? -1 : 1)))
        const next = groupItems(board, sel.g, surface).find((it) => it.l === l)
        if (next !== undefined && l !== sel.l)
            setSel(next)
        return
    }
    if (key.tab) {
        /*  step through the lanes of the expanded phases lane row by lane row: first
            left/right through the phases, then wrap into the next/previous
            lane row (and at the very end/start around the board)  */
        const rows  = Math.max(...board.groups.map((g) => g.lanes.length))
        const lanes = [] as { g: number, l: number }[]
        for (let l = 0; l < rows; l++)
            board.groups.forEach((group, g) => {
                if (l < group.lanes.length && !surface.collapsed.includes(group.title))
                    lanes.push({ g, l })
            })
        if (lanes.length === 0)
            return
        const idx    = lanes.findIndex((p) => p.g === sel.g && p.l === sel.l)
        const target = idx < 0 ? lanes[key.shift ? lanes.length - 1 : 0] :
            lanes[(idx + (key.shift ? lanes.length - 1 : 1)) % lanes.length]
        const next   = groupItems(board, target.g, surface).find((it) => it.l === target.l)
        if (next !== undefined)
            setSel(next)
    }
}

/*  request the deletion, transfer, assignment, edit by prompt, request by prompt, or (by the
    lower-case "x") chat of a task in every view (under the kitty keyboard protocol, Shift+<letter>
    arrives as the lower-case letter with the shift modifier), answering whether the key was such
    a request  */
const handleTaskKey = (ctx: BoardCtx, input: string, key: Key, target: string): boolean => {
    const { all, cycle, setNotice, setConfirm, setTransfer, startAssign, startPrompt, startRequest, startChat } = ctx
    const shifted = (letter: string) => input === letter.toUpperCase() || (input === letter && key.shift)
    if (shifted("d"))
        setConfirm({ kind: "delete", id: target, yes: false })
    else if (shifted("t")) {
        /*  the transfer starts at the current state of the task  */
        const card = all.cards.get(target)
        if (cycle === null)
            setNotice("task lifecycle model not yet loaded")
        else if (card !== undefined)
            setTransfer({ id: card.id, at: card.status })
    }
    else if (shifted("a"))
        startAssign(target)
    else if (shifted("e"))
        startPrompt(target)
    else if (shifted("r"))
        startRequest(target)
    else if (input === "x" && !key.shift && !key.meta)
        startChat(target)
    else
        return false
    return true
}

/*  handle a key press within the agents view, the statistics view, the agent graph, or the chats view  */
const handleViewKey = (ctx: BoardCtx, input: string, key: Key): void => {
    const {
        view, toggleFlag, selectAgent, scrollLog, logH, stepRange, flowSel, setFlowSel, flowPlaces, scrollFlow, viewH,
        selectBoardChat, toggleBoardChat, focusBoardChat, startNewChat
    } = ctx
    if (view === "chats") {
        /*  the left/right arrows show the previous/next board chat, "x" shows resp. suspends one,
            RETURN focuses one, and "n" opens the new chat popup  */
        if (key.leftArrow || key.rightArrow)
            selectBoardChat(key.leftArrow ? -1 : 1)
        else if (input === "x" && !key.shift)
            toggleBoardChat()
        else if (key.return)
            focusBoardChat()
        else if (input === "n" && !key.shift)
            startNewChat()
        else if (input === "?")
            toggleFlag("keys")
    }
    else if (view === "agents") {
        /*  the arrows select an agent of the master list, while Shift with the arrows,
            PgUp/PgDn, and Home/End scroll the log of the detail view  */
        if ((key.upArrow || key.downArrow) && key.shift)
            scrollLog(key.upArrow ? -1 : 1)
        else if (key.upArrow || key.downArrow)
            selectAgent(key.upArrow ? -1 : 1)
        else if (key.pageUp || key.pageDown)
            scrollLog((key.pageUp ? -1 : 1) * Math.max(1, logH - 1))
        else if (key.home || key.end)
            scrollLog(key.home ? "top" : "bottom")
        else if (input === "?")
            toggleFlag("keys")
    }
    else if (view === "stats") {
        /*  the left/right arrows step through the time ranges of the statistics  */
        if (key.leftArrow || key.rightArrow)
            stepRange(key.leftArrow ? -1 : 1)
        else if (input === "?")
            toggleFlag("keys")
    }
    else if (view === "flow") {
        /*  the arrows move spatially to the nearest agent card or state in their direction,
            and ENTER on an agent card shows the agents view with its (first) agent selected, while
            PgUp/PgDn and Home/End scroll the viewport  */
        const dir = key.leftArrow ? "left" : key.rightArrow ? "right" : key.upArrow ? "up" : key.downArrow ? "down" : null
        if (key.return)
            showAgent(ctx, flowSel)
        else if (key.pageUp || key.pageDown)
            scrollFlow(0, (key.pageUp ? -1 : 1) * Math.max(1, viewH - 1))
        else if (key.home || key.end)
            scrollFlow(0, key.home ? -Infinity : Infinity)
        else if (dir !== null) {
            const next = nearestPlace(flowPlaces, flowSel, dir)
            if (next !== undefined)
                setFlowSel(next)
        }
        else if (input === "?")
            toggleFlag("keys")
    }
}

/*  handle a key press  */
export const handleKey = (ctx: BoardCtx, input: string, key: Key): void => {
    const {
        exit, board, surface, view, typing, setTyping, sel, setSel, dialog, setDialog, notice, setNotice,
        carry, confirm, transfer, assign, prompt, newChat, filePrompt, mouse, setMouse, places, nodes, toggleFlag, startEdit, cycleView
    } = ctx
    if (notice !== null)
        setNotice(null)

    /*  answer the deletion confirmation, the transfer popup, the assign popup, the prompt popup,
        the new chat popup, the file popup, or the filter field  */
    if (confirm !== null || transfer !== null || assign !== null || prompt !== null || newChat !== null || filePrompt !== null
        || (typing && dialog === null)) {
        handlePopupKey(ctx, input, key)
        return
    }

    /*  toggle the mouse support in every view (under the kitty keyboard
        protocol, Shift+m arrives as "m" with the shift modifier)  */
    if (input === "M" || (input === "m" && key.shift)) {
        setMouse(!mouse)
        setNotice(mouse ? "mouse support disabled: regular text selection available" : "mouse support enabled")
        return
    }

    /*  request an action on a task in every view (see "handleTaskKey")  */
    const target = dialog !== null ? dialog.id : view === "lanes" || view === "graph" ? sel.id : ""
    if (target !== "" && carry === null && handleTaskKey(ctx, input, key, target))
        return
    if (dialog !== null) {
        handleDialogKey(ctx, dialog, input, key)
        return
    }
    if (input === "q" && !key.shift) {
        exit()
        return
    }
    if (input === "/") {
        if (carry === null && view !== "agents" && view !== "flow" && view !== "chats")
            setTyping(true)
        return
    }
    /*  cycle the views forward (resp. backward with "V", which arrives as "v"
        with the shift modifier under the kitty keyboard protocol)  */
    if (input === "v" || input === "V") {
        cancelCarry(ctx)
        cycleView(input === "V" || key.shift)
        return
    }
    if (view !== "lanes" && view !== "graph") {
        handleViewKey(ctx, input, key)
        return
    }
    /*  view resp. edit the selected task (but not while carrying a task, which refuses all
        actions on the tasks, see "handleTaskKey")  */
    if (key.return && sel.id !== "") {
        if (carry === null)
            setDialog({ id: sel.id, tab: 0, first: 0, scrolls: {} })
        return
    }
    if (input === "e") {
        if (sel.id !== "" && carry === null)
            startEdit(sel.id)
        return
    }
    if (input === "N" || (input === "n" && key.shift)) {
        if (carry === null)
            startEdit(null)
        return
    }
    if ((input === "t" && !key.shift) || input === "?") {
        toggleFlag(input === "t" ? "titles" : "keys")
        return
    }
    if (input === "s" && !key.shift && view === "graph") {
        toggleFlag("standalone")
        return
    }
    if (view === "graph") {
        /*  move spatially to the nearest node in the direction of the arrow  */
        const dir = key.leftArrow ? "left" : key.rightArrow ? "right" : key.upArrow ? "up" : key.downArrow ? "down" : null
        if (dir === null)
            return
        const next = places.has(sel.id) ? nearestPlace(places, sel.id, dir) : nodes[0]?.id
        if (next !== undefined && board.cards.has(next))
            setSel(relocate(board, { g: sel.g, l: sel.l, id: next }, { ...surface, minimized: [], collapsed: [] }))
        return
    }
    handleLaneKey(ctx, input, key)
}

