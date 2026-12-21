/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the control of the browser client of the web board: the actions on the
    tasks, the popups of these actions, and the dispatching of all keys  */
import { ref, computed, nextTick, watch, type Directive } from "vue"
import Mousetrap                                          from "mousetrap"
import {
    type Board, type Card, type Confirm, type Group, type Sel, type Surface,
    api, groupItems, rowLanes, relocate, setHeights, lanePreview, stopSnap, laneGeometry, snapLane,
    board, actionError, view, graph, task, sel, grow, editing, confirm, confirmFile, transfer, assign, prompt, newChat, watched,
    tab, taskDiff, drag, busy, boardEl, graphEl, flowEl, flowSel, planEl, filterEl,
    agentList, agentCards, agentCard, agentDef, fleet, fleetValid, logEl, defEl, showFlowAgent,
    surface, growable, grown, openTask, closeTask, clearDiff, selectTab, selectAgent, stepSource, toggle, cycleView,
    stepStatsRange, notify, notifyStop, notifyClear, popupOpen
} from "./ase-task-board-web-client-model"
import {
    startEdit, startNew, onEditorKey, focusEdit, forgetDraft
} from "./ase-task-board-web-client-editor"
import {
    toggleChat, placeChat, chatTask, chatSel, boardChat, chatShown, onChatsKey, onNewChatKey, stepSplit, focusChat
} from "./ase-task-board-web-client-chat"
import { sketch, toggleSketch }           from "./ase-task-board-web-client-sketch"
import { pickFiles, answerFile, confirmFileYes } from "./ase-task-board-web-client-files"
import { requestNameInvalid }             from "./ase-task-request-name"

/*  delete a task (after its confirmation), closing its task dialog
    (the task viewer stays open and notices the vanished task on its reload),
    and forgetting its draft  */
const deleteTask = async (id: string) => {
    const res = await api<{ ok: boolean }>(`/task-board/api/task/${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.error !== undefined && res.error !== `no task "${id}"`) {
        actionError.value = `deleting task "${id}" failed: ${res.error}`
        return
    }
    forgetDraft(id)

    /*  the chat of a deleted task is hidden silently, keeping the notice of the deletion  */
    if (chatTask.value === id)
        chatTask.value = null
    if (res.error !== undefined)
        actionError.value = `task "${id}" no longer exists`
    else
        notify(`task "${id}" deleted`)
    if (task.value?.id === id && watched === null)
        closeTask()
}

/*  open the confirmation <ask> (with its cancel button selected), resp. run its action after
    closing it, or cancel it, noting what <cancelled>  */
export const confirmYes = ref(false)
const askConfirm = (ask: Confirm) => {
    confirmYes.value = false
    confirm.value    = ask
}
export const runConfirm = () => {
    const run = confirm.value?.run
    confirm.value = null
    run?.()
}
export const cancelConfirm = () => {
    if (confirm.value !== null)
        notify(confirm.value.cancelled)
    confirm.value = null
}
const confirmDelete = (id: string) => {
    const cancelled = `deleting task "${id}" cancelled`
    askConfirm({ ask: "Delete task", id, yes: "delete", cancelled, run: () => deleteTask(id) })
}

/*  the current state of a task and the states reachable from it (from its actual status, if it
    is foreign to the model): of its card on the board, else (for a task not on the possibly
    filtered board, e.g. opened via a dependency link) of its open task dialog (undefined if
    the task is unknown resp. vanished)  */
const stateOf = (id: string): { status: string, moves: string[] } | undefined => {
    const b = board.value
    if (b === null)
        return undefined
    const lane = b.groups.flatMap((g) => g.lanes).find((l) => l.cards.some((c) => c.id === id))
    if (lane !== undefined)
        return { status: lane.status, moves: lane.cards.find((c) => c.id === id)?.moves ?? b.moves[lane.status] ?? [] }
    return task.value?.id === id ? { status: task.value.status, moves: b.moves[task.value.status] ?? [] } : undefined
}

/*  the entries of the transfer popup: all lane states (with their group), where only the
    current state and the states reachable from it are selectable (none if the task vanished)  */
export const transferList = computed(() => {
    const t     = transfer.value
    const b     = board.value
    const state = t !== null ? stateOf(t.id) : undefined
    if (t === null || b === null || state === undefined)
        return []
    return b.groups.flatMap((g) => g.lanes.map((l) => ({
        group: g.title, status: l.status, current: l.status === state.status,
        ok:    l.status === state.status || state.moves.includes(l.status)
    })))
})

/*  open the transfer popup of a task, starting at its current state  */
const openTransfer = (id: string) => {
    const state = stateOf(id)
    if (state === undefined)
        actionError.value = `transferring task "${id}" refused: task not found`
    else
        transfer.value = { id, at: state.status }
}

/*  cancel the transfer popup  */
export const cancelTransfer = () => {
    if (transfer.value !== null)
        notify(`transferring task "${transfer.value.id}" cancelled`)
    transfer.value = null
}

/*  transfer a task (from its popup) to a state, where its current state cancels  */
export const transferTo = (id: string, to: string) => {
    const entry = transferList.value.find((e) => e.status === to)
    transfer.value = null
    if (entry !== undefined && entry.current)
        notify(`transferring task "${id}" cancelled`)
    else if (entry !== undefined && entry.ok)
        moveTask(id, to)
}

/*  the assignee field and the assign and cancel buttons of the assign popup  */
export const assignEl = ref<HTMLInputElement | null>(null)
export const assignOk = ref<HTMLButtonElement | null>(null)
export const assignNo = ref<HTMLButtonElement | null>(null)

/*  the suggested assignees of the assign popup: "none", the users of "project.users" (else
    the current user), and the agents present at the agent relay which claim tasks by their
    assignee (neither request agents nor unclaimed phase agents), the latter two each sorted
    (where the users win on name clashes), and those matching the assignee as last typed (all
    of them for an empty or an exactly suggested assignee, to offer the alternatives, and else
    those containing it)  */
export type AssignChoice = { name: string, kind: "none" | "user" | "agent" }
const assignOptions = computed<AssignChoice[]>(() => {
    const users  = board.value !== null && board.value.users.length > 0 ? board.value.users : [ board.value?.self ?? "" ].filter((u) => u !== "")
    const agents = new Set(agentList.value.filter((a) => a.kind !== "editor" && a.request === undefined
        && (a.states === undefined || a.states.activity !== undefined)).map((a) => a.name))
    return [
        { name: "none", kind: "none" },
        ...[ ...new Set(users) ].sort().map((name) => ({ name, kind: "user" as const })),
        ...[ ...agents ].filter((name) => !users.includes(name)).sort().map((name) => ({ name, kind: "agent" as const }))
    ]
})
export const assignChoices = computed(() => {
    const typed = assign.value?.typed.toLowerCase() ?? ""
    return typed === "" || assignOptions.value.some((choice) => choice.name === assign.value?.typed) ? assignOptions.value :
        assignOptions.value.filter((choice) => choice.name.toLowerCase().includes(typed))
})

/*  whether the assignee of the assign popup is unknown (with a non-empty "project.users" only)  */
export const assignUnknown = computed(() => {
    const name = assign.value?.name.trim() ?? ""
    return (board.value?.users.length ?? 0) > 0 && name !== "" && name !== "me" && name !== board.value?.self
        && !assignOptions.value.some((choice) => choice.name === name)
})

/*  open the assign popup of a task, prefilled with its assignee, where the assignee of a task not
    on the (possibly filtered) board, e.g. opened via a dependency link, is fetched from the service  */
const openAssign = async (id: string) => {
    const card = board.value?.groups.flatMap((g) => g.lanes).flatMap((l) => l.cards).find((c) => c.id === id)
    let name = card?.assignee
    if (name === undefined) {
        const res = await api<{ plan: { keys: [ string, string ][] } }>(`/task-board/api/task/${encodeURIComponent(id)}`)
        if (res.error !== undefined) {
            actionError.value = `assigning task "${id}" failed: ${res.error}`
            return
        }
        name = (res.plan.keys.find(([ k ]) => k === "Assignee")?.[1] ?? "").trim()

        /*  never open the popup over another one opened meanwhile  */
        if (confirm.value !== null || confirmFile.value !== null || transfer.value !== null || assign.value !== null || prompt.value !== null || newChat.value !== null)
            return
    }
    assign.value = { id, name, typed: "" }
    nextTick(() => assignEl.value?.select())
}

/*  track the typing into the assignee field, and cancel the assign popup  */
export const typeAssign = () => {
    if (assign.value === null)
        return

    /*  drop the commas (and control characters), as an assignee is a single name, like in the terminal board  */
    assign.value.name  = assign.value.name.replace(/[\p{Cc},]/gu, "")
    assign.value.typed = assign.value.name
}
export const cancelAssign = () => {
    if (assign.value !== null)
        notify(`assigning task "${assign.value.id}" cancelled`)
    assign.value = null
}

/*  assign a task (from its popup) to an assignee ("me" for the current user, and empty
    or "none" to unassign it), where an unknown assignee is assigned with a warning  */
export const assignTo = async (id: string, name: string) => {
    assign.value = null
    const res = await api<{ from: string, to: string, warning: string }>("/task-board/api/assign", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, assignee: name })
    })
    if (res.error !== undefined)
        actionError.value = `assigning task "${id}" failed: ${res.error}`
    else
        notify(`task "${id}" assigned from "${res.from || "(nobody)"}" to "${res.to || "(nobody)"}"` +
            (res.warning !== "" ? ` -- warning: ${res.warning}` : ""))
}
export const submitAssign = () => {
    if (assign.value !== null)
        assignTo(assign.value.id, assign.value.name)
}

/*  the drafts of the prompts of cancelled (or failed to be sent) edit requests, per task  */
const promptDrafts = new Map<string, string>()

/*  the drafts of the cancelled (or failed to be sent) requests by prompt, per task  */
const requestDrafts = new Map<string, { name: string, text: string }>()

/*  the prompt text area, the request name field, and the request and cancel buttons of the prompt popup  */
export const promptEl   = ref<HTMLTextAreaElement | null>(null)
export const promptName = ref<HTMLInputElement | null>(null)
export const promptOk   = ref<HTMLButtonElement | null>(null)
export const promptNo   = ref<HTMLButtonElement | null>(null)

/*  the request name of the prompt popup as last typed (filtering the suggested request names
    of its drop-down, while the up/down arrows select them), and whether it is focused  */
export const promptTyped = ref("")
export const promptFocus = ref(false)

/*  open the prompt popup of an edit request of a task (refused for a finished task, and
    while an edit of it is in progress, as a new request would change the task under the
    running edit), prefilled with its draft of a cancelled (or failed to be sent) prompt, else
    with the prompt of its most recent failed edit request (for a retry), where a task not on
    the (possibly filtered) board, e.g. opened via a dependency link, is checked by the service  */
const openPrompt = async (id: string) => {
    const card = board.value?.groups.flatMap((g) => g.lanes).flatMap((l) => l.cards).find((c) => c.id === id)
    if (card?.finished === true) {
        actionError.value = `editing task "${id}" by prompt refused: task is finished`
        return
    }
    if (card?.edit === "active") {
        actionError.value = `editing task "${id}" by prompt refused: edit in progress`
        return
    }
    let text = promptDrafts.get(id)
    if (text === undefined || card === undefined) {
        const res = await api<{ prompt: string }>(`/task-board/api/task/${encodeURIComponent(id)}/edit`)
        if (res.error !== undefined) {
            /*  (a refusal of the service names the action itself already)  */
            actionError.value = res.error.startsWith("editing task") ? res.error : `editing task "${id}" by prompt failed: ${res.error}`
            return
        }
        text ??= res.prompt

        /*  never open the popup over another one opened meanwhile  */
        if (confirm.value !== null || confirmFile.value !== null || transfer.value !== null || assign.value !== null || prompt.value !== null || newChat.value !== null)
            return
    }
    prompt.value = { id, text, name: null }
    nextTick(() => promptEl.value?.focus())
}

/*  the names of the requests processed by the agents announced to the agent relay (for their
    suggestion on requesting a task by prompt): "edit" of the editor agent, and the request
    names of the request agents of the definitions (e.g. of "ase agent adhoc")  */
export const requestNames = computed(() =>
    [ ...new Set(agentList.value.map((a) => a.kind === "editor" ? "edit" : a.request ?? "").filter((n) => n !== "")) ].sort())

/*  the suggested request names of the drop-down of the prompt popup, matching its request
    name as last typed (all of them for an empty or an exactly suggested request name, to
    offer the alternatives, and else those containing it)  */
export const requestChoices = computed(() => {
    const typed = promptTyped.value.trim().toLowerCase()
    return typed === "" || requestNames.value.includes(typed) ? requestNames.value :
        requestNames.value.filter((name) => name.toLowerCase().includes(typed))
})

/*  track the typing into and the focus of the request name field of the prompt popup  */
export const typeRequest = () => {
    /*  restrict the request name to lower-case letters, digits, and dashes, like in the terminal board  */
    if (prompt.value !== null && prompt.value.name !== null)
        prompt.value.name = prompt.value.name.toLowerCase().replace(/[^a-z0-9-]/g, "")
    promptTyped.value = prompt.value?.name ?? ""
}
export const focusRequest = (focus: boolean) => {
    promptFocus.value = focus
}

/*  the use of the prompt of a request of a name by the agents announced to the agent relay
    processing it: ignored if ignored by all of them (e.g. the "estimate" requests of "ase
    agent estimator"), optional if optional or ignored by all of them (e.g. the "research"
    requests of "ase agent researcher"), else (also without any such agent) required  */
const requestPrompt = (name: string): "required" | "optional" | "ignored" => {
    const agents = agentList.value.filter((a) => (a.kind === "editor" ? "edit" : a.request ?? "") === name)
    return agents.length === 0 || agents.some((a) => a.prompt === undefined) ? "required" :
        agents.every((a) => a.prompt === "ignored") ? "ignored" : "optional"
}

/*  whether the prompt of the prompt popup is ignored (and hence disabled): of a request
    by prompt whose request name is only processed by agents ignoring their prompts  */
export const promptIgnored = computed(() =>
    prompt.value !== null && prompt.value.name !== null && requestPrompt(prompt.value.name.trim()) === "ignored")

/*  focus the field of the prompt popup after the request name: the prompt,
    resp. the request button if the prompt is ignored  */
const focusNext = () => {
    nextTick(() => (promptIgnored.value ? promptOk.value : promptEl.value)?.focus())
}

/*  pick a suggested request name of the drop-down of the prompt popup and switch to the prompt  */
export const pickRequest = (name: string) => {
    if (prompt.value === null)
        return
    prompt.value.name = name
    focusNext()
}

/*  open the prompt popup of a request by prompt of any name of a task (see "ase task request",
    refused for a finished task), with the request name suggested from the request agents
    announced to the agent relay, prefilled with its draft of a cancelled (or failed to be
    sent) request, where a missing request name is to be entered first  */
const openRequest = (id: string) => {
    /*  a task not on the (possibly filtered) board, e.g. opened via a dependency link,
        is finished if its task dialog shows it in a terminal lane state  */
    const card     = board.value?.groups.flatMap((g) => g.lanes).flatMap((l) => l.cards).find((c) => c.id === id)
    const finished = card !== undefined ? card.finished : task.value?.id === id
        && board.value?.groups.flatMap((g) => g.lanes).find((l) => l.status === task.value?.status)?.kind === "terminal"
    if (finished === true) {
        actionError.value = `requesting task "${id}" by prompt refused: task is finished`
        return
    }
    const draft = requestDrafts.get(id)
    const name  = draft?.name ?? requestNames.value[0] ?? ""
    prompt.value = { id, text: draft?.text ?? "", name }
    promptTyped.value = ""
    promptFocus.value = false
    if (name === "")
        nextTick(() => promptName.value?.focus())
    else
        focusNext()
}

/*  cancel the prompt popup, keeping its prompt as the draft of the task (even if
    empty, so that a cleared prompt is not prefilled again on reopening)  */
export const cancelPrompt = () => {
    if (prompt.value !== null && prompt.value.name !== null) {
        requestDrafts.set(prompt.value.id, { name: prompt.value.name, text: prompt.value.text })
        notify(`requesting task "${prompt.value.id}" by prompt cancelled`)
    }
    else if (prompt.value !== null) {
        promptDrafts.set(prompt.value.id, prompt.value.text)
        notify(`editing task "${prompt.value.id}" by prompt cancelled`)
    }
    prompt.value = null
}

/*  request a task by the prompt of its popup under its request name (processed by a request
    agent of a definition, resp. by "ase agent editor" for "edit"), dropping the draft of
    the task once sent, resp. keeping the request as its draft on failure, where the prompt
    may be empty only for the requests of agents not requiring their prompts, and is dropped
    for the requests of agents ignoring their prompts  */
const submitRequest = async (p: { id: string, text: string, name: string }) => {
    const use     = requestPrompt(p.name.trim())
    const invalid = requestNameInvalid(p.name.trim())
    if (invalid !== null) {
        actionError.value = `requesting task "${p.id}" by prompt failed: ${invalid}`
        return
    }
    if (p.text.trim() === "" && use === "required") {
        actionError.value = `requesting "${p.name.trim()}" of task "${p.id}" failed: empty prompt`
        return
    }
    prompt.value = null
    const res = await api<{ ok: boolean }>(`/task-board/api/task/${encodeURIComponent(p.id)}/request`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: p.name.trim(), prompt: use === "ignored" ? "" : p.text })
    })
    if (res.error !== undefined) {
        requestDrafts.set(p.id, { name: p.name, text: p.text })
        actionError.value = `requesting "${p.name}" of task "${p.id}" failed: ${res.error}`
    }
    else {
        requestDrafts.delete(p.id)
        notify(`"${p.name.trim()}" of task "${p.id}" requested`)
    }
}

/*  place the chat beside resp. below the task plan of the task dialog, with a note  */
export const chatPlace = () => {
    notify(placeChat())
}

/*  copy a login URL of the web board for another browser, with a fresh one-time nonce,
    into the clipboard (resp. show it in the status line, if the clipboard is unavailable)  */
export const copyLoginURL = async () => {
    const res = await api<{ nonce: string, ttl: number }>("/task-board/api/nonce", { method: "POST" })
    if (res.error !== undefined) {
        actionError.value = `issuing login URL failed: ${res.error}`
        return
    }
    const url   = `${window.location.origin}${window.location.pathname}${window.location.search}#nonce=${res.nonce}`
    const valid = `valid once, for ${Math.round(res.ttl / 60000)} minutes`
    try {
        await navigator.clipboard.writeText(url)
        notify(`login URL for another browser copied to clipboard (${valid})`)
    }
    catch {
        notify(`login URL for another browser (${valid}): ${url}`, true)
    }
}

/*  cycle the color theme (auto, light, dark) of the page and of the shown task document,
    overriding the configured one in this browser until cycled back to it
    (silently not remembered if the browser storage is unavailable), where
    the page itself applies the remembered theme before its first paint, and
    the shown theme (and the one to cycle to) is reactive, for the header button on touch devices  */
const themes          = [ "auto", "light", "dark" ]
const themeKey        = "ase-task-board:theme"
const themeConfigured = document.documentElement.dataset.themeConfigured ?? "auto"
export const colorTheme = ref(document.documentElement.dataset.theme ?? "auto")
export const nextTheme  = computed(() => themes[(themes.indexOf(colorTheme.value) + 1) % themes.length])
const applyTheme = (theme: string) => {
    document.documentElement.dataset.theme = theme
    colorTheme.value = theme
    const root = planEl.value?.contentDocument?.documentElement
    if (root !== undefined)
        root.dataset.theme = theme
}
export const cycleTheme = () => {
    const theme = nextTheme.value
    applyTheme(theme)
    try {
        if (theme === themeConfigured)
            localStorage.removeItem(themeKey)
        else
            localStorage.setItem(themeKey, theme)
    }
    catch {
        /*  not remembered  */
    }
    notify(`theme: ${theme}`)
}

/*  request the edit of a task by the prompt of its popup (processed by "ase agent editor"),
    dropping the draft of the task once sent, resp. keeping the prompt as its draft on failure  */
export const submitPrompt = async () => {
    const p = prompt.value
    if (p === null)
        return
    if (p.name !== null) {
        await submitRequest({ ...p, name: p.name })
        return
    }
    if (p.text.trim() === "") {
        actionError.value = `requesting edit of task "${p.id}" failed: empty edit prompt`
        return
    }
    prompt.value = null
    const res = await api<{ ok: boolean }>(`/task-board/api/task/${encodeURIComponent(p.id)}/request`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "edit", prompt: p.text })
    })
    if (res.error !== undefined) {
        promptDrafts.set(p.id, p.text)
        actionError.value = `requesting edit of task "${p.id}" failed: ${res.error}`
    }
    else {
        promptDrafts.delete(p.id)
        notify(`edit of task "${p.id}" requested`)
    }
}

/*  whether a dragged (or carried) task can be dropped onto a lane, and the move of a task to another lane  */
export const canDrop = (status: string) =>
    drag.value !== null && (drag.value.moves ?? board.value?.moves[drag.value.from] ?? []).includes(status)
export const moveTask = async (id: string, status: string) => {
    const res = await api<{ from: string, to: string }>("/task-board/api/move", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status })
    })
    if (res.error !== undefined)
        actionError.value = `moving task "${id}" failed: ${res.error}`
    else
        notify(`task "${id}" moved from ${res.from} to ${res.to}`)
}

/*  keep the selection valid on every board, surface, or view change (the
    graph view keeps any selected node), drop a task carried by the
    keyboard if it vanished or changed its status in the meantime, and close
    the popups of a task which vanished in the meantime (also once the task
    dialog of a task not on the board noticed it)  */
watch([ board, surface, view, task ], () => {
    const b = board.value
    if (b === null || b.groups.length === 0)
        return
    const d = drag.value
    if (d?.key === true && b.groups.flatMap((g) => g.lanes).find((l) => l.cards.some((c) => c.id === d.id))?.status !== d.from) {
        drag.value        = null
        actionError.value = `moving task "${d.id}" cancelled: task changed in the meantime`
    }
    if (transfer.value !== null && transferList.value.length === 0) {
        actionError.value = `transferring task "${transfer.value.id}" cancelled: task vanished in the meantime`
        transfer.value    = null
    }
    if (assign.value !== null && stateOf(assign.value.id) === undefined) {
        actionError.value = `assigning task "${assign.value.id}" cancelled: task vanished in the meantime`
        assign.value      = null
    }
    if (prompt.value !== null && stateOf(prompt.value.id) === undefined) {
        actionError.value = `${prompt.value.name !== null ? "requesting" : "editing"} task "${prompt.value.id}" ` +
            "by prompt cancelled: task vanished in the meantime"
        prompt.value      = null
    }
    if (view.value === "lanes")
        sel.value = relocate(b, sel.value, surface.value)
})

/*  follow the selection with the lane a carried task is moved onto (the lanes and the
    graph view follow the selection with their marks, scroll positions, and lane focus)  */
watch([ sel, graph, view, task, grown ], () => {
    const d     = drag.value
    const group = board.value?.groups[sel.value.g]
    if (d?.key === true)
        d.over = group === undefined || surface.value.collapsed.includes(group.title) ? null : group.lanes[sel.value.l]?.status ?? null
})

/*  the single-key actions on a task (of the task dialog and of the board)  */
const dialogKeys: Record<string, (id: string) => void> = {
    E: openPrompt, R: openRequest, T: openTransfer, A: openAssign, D: confirmDelete
}

/*  in the task dialog, RETURN and ESC close it (except in the task viewer, as a browser tab
    cannot be closed by its page), "e" edits its plan, "E" edits it by a prompt, "R" requests it by a prompt,
    "s" shows or hides the sketch of its task, "u" uploads files to its task,
    "x" shows or hides the chat about it (as does Alt+X within the chat, see "onChatKey"), "X" places it beside resp.
    below the task plan, "D" deletes, "T" transitions, and "A" assigns its task,
    "#" clears the diff of its plan, "L" cycles the color theme, "?" toggles the key hints,
    "+"/"-"/"0" grow, shrink, resp. reset the task plan against a shown chat,
    the left/right arrows (also Tab/Shift+Tab) switch its tab, and the up/down arrows and PgUp/PgDn scroll its content  */
const onDialogKey = (ev: KeyboardEvent) => {
    const win = planEl.value?.contentWindow ?? null
    if (ev.key === "Escape" || ev.key === "Enter") {
        if (watched === null)
            closeTask()
    }
    else if (ev.key === "e" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault()
        startEdit()
    }
    else if (ev.key === "x" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && task.value !== null) {
        ev.preventDefault()
        toggleChat(task.value.id)
    }
    else if (ev.key === "s" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && task.value !== null && task.value.sketchable) {
        ev.preventDefault()
        toggleSketch(task.value.id)
    }
    else if (ev.key === "u" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && task.value !== null) {
        ev.preventDefault()
        pickFiles()
    }
    else if (ev.key === "X" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && task.value !== null && chatTask.value === task.value.id) {
        ev.preventDefault()
        chatPlace()
    }
    else if (Object.hasOwn(dialogKeys, ev.key) && !ev.ctrlKey && !ev.metaKey && !ev.altKey && task.value !== null) {
        ev.preventDefault()
        dialogKeys[ev.key](task.value.id)
    }
    else if (ev.key === "#" && tab.value === 0 && taskDiff.value !== null) {
        ev.preventDefault()
        clearDiff()
    }
    else if (ev.key === "L" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault()
        cycleTheme()
    }
    else if (ev.key === "?" && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault()
        toggle("keys", "")
    }
    else if ((ev.key === "+" || ev.key === "-" || ev.key === "0") && !ev.ctrlKey && !ev.metaKey && !ev.altKey
        && task.value !== null && chatTask.value === task.value.id) {
        ev.preventDefault()
        stepSplit(ev.key === "+" ? 1 : ev.key === "-" ? -1 : 0)
    }
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "Tab") {
        ev.preventDefault()
        selectTab(tab.value + (ev.key === "ArrowLeft" || (ev.key === "Tab" && ev.shiftKey) ? -1 : 1))
    }
    else if (win !== null && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
        ev.preventDefault()
        win.scrollBy({ top: ev.key === "ArrowUp" ? -40 : 40 })
    }
    else if (win !== null && (ev.key === "PageUp" || ev.key === "PageDown")) {
        ev.preventDefault()
        const page = Math.max(40, win.innerHeight - 40)
        win.scrollBy({ top: ev.key === "PageUp" ? -page : page })
    }
}

/*  the centers of the rendered nodes of a graph (resp. the agent graph), for the spatial navigation  */
const graphPlaces = (el: HTMLElement | null) => new Map([ ...(el?.querySelectorAll<SVGGElement>("g.node[data-id]") ?? []) ].map((n) => {
    const box = n.querySelector("foreignObject, rect")
    const num = (attr: string) => Number(box?.getAttribute(attr) ?? 0)
    return [ n.dataset.id!, { r: num("y") + num("height") / 2, c: num("x") + num("width") / 2 } ] as const
}))

/*  move spatially to the nearest graph node in the direction of the
    arrow, preferring nodes in the same row (left/right) or column
    (up/down), or initially to the first node of the left-to-right layout  */
const graphStep = (key: string, id: string, el = graphEl.value): string | undefined => {
    const places = graphPlaces(el)
    const cur    = places.get(id)
    if (cur === undefined)
        return [ ...places ].sort(([ , p ], [ , q ]) => p.c - q.c || p.r - q.r)[0]?.[0]
    let best = Infinity
    let next: string | undefined
    for (const [ other, p ] of places) {
        const dr = p.r - cur.r
        const dc = p.c - cur.c
        const ok = key === "ArrowRight" ? dc > 0 : key === "ArrowLeft" ? dc < 0 : key === "ArrowDown" ? dr > 0 : dr < 0
        if (other === id || !ok)
            continue
        const score = key === "ArrowLeft" || key === "ArrowRight" ?
            Math.abs(dc) + Math.abs(dr) * 4 : Math.abs(dr) + Math.abs(dc) / 4
        if (score < best) {
            best = score
            next = other
        }
    }
    return next
}

/*  step through the lanes of the expanded phases lane row by lane row: first
    left/right through the phases, then wrap into the next/previous
    lane row (and at the very end/start around the board)  */
const laneStep = (b: Board, s: Sel, surf: Surface, back: boolean): Sel | undefined => {
    const rows  = Math.max(...b.groups.map((x) => x.lanes.length))
    const lanes = [] as { g: number, l: number }[]
    for (let l = 0; l < rows; l++)
        b.groups.forEach((x, g) => {
            if (l < x.lanes.length && !surf.collapsed.includes(x.title))
                lanes.push({ g, l })
        })
    if (lanes.length === 0)
        return undefined
    const idx    = lanes.findIndex((p) => p.g === s.g && p.l === s.l)
    const target = idx < 0 ? lanes[back ? lanes.length - 1 : 0] :
        lanes[(idx + (back ? lanes.length - 1 : 1)) % lanes.length]
    return groupItems(b, target.g, surf).find((it) => it.l === target.l)
}

/*  the pixels of a line of the agent log, scrolled by Shift with the arrows  */
const LOG_LINE = 20

/*  activate resp. deactivate the agent <name> in the fleet configuration (the service then pushes
    the changed fleet), noting that it applies at the next fleet start  */
export const setAgentActive = async (name: string, active: boolean) => {
    const res = await api<{ ok: boolean }>(`/task-board/api/fleet/agent/${encodeURIComponent(name)}`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ active })
    })
    if (res.error !== undefined)
        actionError.value = `${active ? "activating" : "deactivating"} agent "${name}" failed: ${res.error}`
    else
        notify(`agent "${name}" ${active ? "activated (starts at the next fleet start)" :
            "deactivated (not started at the next fleet start)"}`)
}

/*  start resp. restart the fleet (the service then pushes the changed fleet)  */
const startFleet = async (action: "start" | "restart") => {
    const res = await api<{ ok: boolean }>("/task-board/api/fleet/start", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ action })
    })
    if (res.error !== undefined)
        actionError.value = `${action}ing the fleet failed: ${res.error}`
    else
        notify(action === "start" ? "fleet started" : "fleet restarting")
}

/*  ask for the confirmation of a start of the fleet, resp. of a restart of the running fleet
    (naming its busy agents), where an invalid configuration is refused at once with its error  */
export const confirmFleetStart = () => {
    if (fleet.value === null || !fleet.value.exists)
        return
    const action = fleet.value.running ? "restart" : "start"
    if (fleet.value.error !== null || fleet.value.restarting) {
        actionError.value = `${action}ing the fleet failed: ` +
            (fleet.value.error ?? "fleet: a restart of the fleet is in progress")
        return
    }
    const busy = agentCards.value.filter((c) => c.agent?.state === "busy").map((c) => c.name)
    const note = `${busy.length} ${busy.length === 1 ? "agent" : "agents"} busy: ${busy.join(", ")}`
    askConfirm({
        ask:       `${action === "restart" ? "Restart" : "Start"} fleet`,
        note:      busy.length > 0 ? note : undefined,
        yes:       action,
        cancelled: `${action}ing the fleet cancelled`,
        run:       () => startFleet(action)
    })
}

/*  in the agents view, the arrows select an agent card of the master list, "a" activates resp.
    deactivates its agent (if configured), "F" starts resp. restarts the fleet, "d" toggles the detail
    view between the agent log and the definition of the agent, whose sources Tab steps through, while
    Shift with the arrows (by a line), PgUp/PgDn, and Home/End scroll the agent log resp. definition  */
const onAgentsKey = (ev: KeyboardEvent) => {
    if (ev.target instanceof HTMLInputElement || ev.ctrlKey || ev.metaKey || ev.altKey)
        return
    const list = agentCards.value
    const idx  = list.findIndex((c) => c.id === agentCard.value?.id)
    const el   = agentDef.value ? defEl.value : logEl.value
    if (el !== null && (ev.key === "ArrowUp" || ev.key === "ArrowDown") && ev.shiftKey)
        el.scrollBy({ top: ev.key === "ArrowUp" ? -LOG_LINE : LOG_LINE })
    else if ((ev.key === "ArrowUp" || ev.key === "ArrowDown") && list.length > 0)
        selectAgent(list[Math.max(0, Math.min(list.length - 1, idx + (ev.key === "ArrowUp" ? -1 : 1)))].id)
    else if (ev.key === "a" && fleetValid.value && agentCard.value !== null && agentCard.value.entry !== null)
        setAgentActive(agentCard.value.name, agentCard.value.entry.section !== "active")
    else if (ev.key === "F")
        confirmFleetStart()
    else if (ev.key === "d")
        agentDef.value = !agentDef.value
    else if (ev.key === "Tab" && !ev.shiftKey && agentDef.value)
        stepSource()
    else if (el !== null && (ev.key === "PageUp" || ev.key === "PageDown"))
        el.scrollBy({ top: (ev.key === "PageUp" ? -1 : 1) * Math.round(el.clientHeight * 0.9) })
    else if (el !== null && (ev.key === "Home" || ev.key === "End"))
        el.scrollTop = ev.key === "Home" ? 0 : el.scrollHeight
    else
        return
    ev.preventDefault()
}

/*  on the board, act on the selected task: view, edit, edit by prompt, request by prompt, chat about,
    delete, transition, or assign it, or create a new task (answering whether the key is such an action),
    where all of them are ignored while carrying a task, like in the terminal board  */
const onTaskKey = (ev: KeyboardEvent, id: string, carrying: boolean): boolean => {
    if (![ "Enter", "e", "N", "x", ...Object.keys(dialogKeys) ].includes(ev.key))
        return false
    if (carrying)
        return true
    if (ev.key === "Enter") {
        if (id !== "")
            openTask(id)
    }
    else if (ev.key === "e") {
        /*  open the task view of the selected task directly in the task plan editor  */
        if (id !== "")
            openTask(id).then(() => {
                if (task.value?.id === id)
                    startEdit(true)
            })
    }
    else if (ev.key === "N")
        startNew()
    else if (ev.key === "x") {
        /*  open the task dialog of the selected task with its chat  */
        if (id !== "")
            toggleChat(id)
    }
    else if (id !== "")
        dialogKeys[ev.key](id)
    return true
}

/*  within the grown lane, the arrows step through the grid of its cards (with
    the number of grid columns taken from the rendered grid), PgUp/PgDn step by
    the visible rows, Home/End jump to the first/last card, and ESC shrinks the
    lane (answering whether the key was handled, as the other lane keys are ignored)  */
const onGrownKey = (ev: KeyboardEvent, s: Sel, list: Card[]): boolean => {
    if (ev.key === "Escape") {
        grow.value = false
        return true
    }
    const grid  = boardEl.value?.querySelector<HTMLElement>(".lane.grown .cards") ?? null
    const cols  = grid === null ? 4 : Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(" ").length)
    const card  = grid?.querySelector<HTMLElement>(".card") ?? null
    const rows  = grid === null || card === null ? 1 : Math.max(1, Math.floor(grid.clientHeight / (card.offsetHeight + 8)))
    const page  = cols * rows
    const idx   = list.findIndex((c) => c.id === s.id)
    const step  = ev.key === "ArrowLeft" ? -1 : ev.key === "ArrowRight" ? 1 : ev.key === "ArrowUp" ? -cols : ev.key === "ArrowDown" ? cols :
        ev.key === "PageUp" ? -page : ev.key === "PageDown" ? page : ev.key === "Home" ? -list.length : ev.key === "End" ? list.length : 0
    if (step === 0)
        return false
    if (list.length > 0 && !(ev.key === "ArrowUp" && idx >= 0 && idx < cols)) {
        const next = idx < 0 ? 0 : Math.max(0, Math.min(list.length - 1, idx + step))
        sel.value = { ...s, id: list[next].id }
    }
    return true
}

/*  pick up the selected task, or drop the carried task onto the selected lane, if reachable  */
const onCarryKey = (s: Sel, group: Group, carry: NonNullable<typeof drag.value> | null) => {
    const card = group.lanes[s.l].cards.find((c) => c.id === s.id)
    const to   = group.lanes[s.l].status
    if (carry === null) {
        if (card !== undefined) {
            actionError.value = null
            drag.value = { id: card.id, from: to, moves: card.moves, over: null, key: true }
            grow.value = false
        }
    }
    else if (!surface.value.collapsed.includes(group.title)) {
        if (to === carry.from) {
            drag.value = null
            notify(`moving task "${carry.id}" cancelled`)
        }
        else if (!canDrop(to))
            actionError.value = `task "${carry.id}" cannot move from ${carry.from} to ${to}: not reachable in the lifecycle model`
        else {
            drag.value = null
            sel.value  = { ...s, id: carry.id }
            moveTask(carry.id, to)
        }
    }
}

/*  in the agent graph view, the arrows move spatially to the nearest agent card (resp.
    state), and ENTER shows the agents view with its (first) agent selected  */
const onFlowKey = (ev: KeyboardEvent) => {
    if (ev.target instanceof HTMLInputElement || ev.ctrlKey || ev.metaKey || ev.altKey)
        return
    if (ev.key === "Enter")
        showFlowAgent(flowSel.value)
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "ArrowUp" || ev.key === "ArrowDown") {
        const next = graphStep(ev.key, flowSel.value, flowEl.value)
        if (next !== undefined)
            flowSel.value = next
    }
    else
        return
    ev.preventDefault()
}

/*  in the statistics view, the left/right arrows step through its time ranges  */
const onStatsKey = (ev: KeyboardEvent) => {
    if (ev.target instanceof HTMLInputElement || ev.ctrlKey || ev.metaKey || ev.altKey)
        return
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        stepStatsRange(ev.key === "ArrowLeft" ? -1 : 1)
        ev.preventDefault()
    }
}

/*  on the board, navigate the selection like in the TUI (but not while typing the filter),
    where the statistics view has no selection at all, but steps through its time ranges  */
const onBoardKey = (ev: KeyboardEvent) => {
    /*  consume TAB in the views not stepping through lanes with it (as it would else move the
        focus of the browser, e.g. into the filter field), like in the terminal board  */
    if (ev.key === "Tab" && !(ev.target instanceof HTMLInputElement) && (view.value !== "lanes" || grown.value))
        ev.preventDefault()
    if (view.value === "agents") {
        onAgentsKey(ev)
        return
    }
    if (view.value === "flow") {
        onFlowKey(ev)
        return
    }
    if (view.value === "stats") {
        onStatsKey(ev)
        return
    }
    if (view.value === "chats") {
        onChatsKey(ev)
        return
    }
    const b = board.value
    if (b === null || b.groups.length === 0 || ev.target instanceof HTMLInputElement || ev.ctrlKey || ev.metaKey || ev.altKey)
        return
    const s     = sel.value
    const surf  = surface.value
    const group = b.groups[s.g]
    const carry = drag.value?.key === true ? drag.value : null
    const arrow = ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "ArrowUp" || ev.key === "ArrowDown"
    if (onTaskKey(ev, s.id, carry !== null)) {
        ev.preventDefault()
        return
    }
    if (view.value === "graph") {
        if (!arrow)
            return
        const next = graphStep(ev.key, s.id)
        if (next !== undefined)
            sel.value = { ...s, id: next }
    }
    else if (ev.key === "g") {
        /*  grow the selected lane to the full board, or shrink it back again  */
        if (carry !== null)
            return
        if (!grown.value && !growable.value)
            actionError.value = "only a maximized lane of an expanded phase can grow"
        else {
            actionError.value = null
            grow.value = !grown.value
        }
    }
    else if (ev.key === "+" || ev.key === "-" || ev.key === "0") {
        /*  grow or shrink the selected lane against its neighbor lane by 45px, snapped
            onto the grid of the lanes, resp. reset the lane heights of its phase  */
        if (carry !== null)
            return
        if (grown.value || surf.collapsed.includes(group.title) || surf.minimized.includes(group.lanes[s.l].status))
            actionError.value = "only a maximized lane of an expanded phase can be resized"
        else if (ev.key === "0") {
            actionError.value = null
            stopSnap()
            lanePreview.value = null
            setHeights(Object.fromEntries(group.lanes.map((lane) => [ lane.status, null ])))
        }
        else {
            const geom = laneGeometry(s.g, s.l)
            if (geom === null || !snapLane(s.g, s.l, geom, ev.key === "+" ? 45 : -45))
                actionError.value = "only a lane with a maximized neighbor lane can be resized"
            else
                actionError.value = null
        }
    }
    else if (grown.value && ev.key !== " ") {
        if (!onGrownKey(ev, s, group.lanes[s.l].cards))
            return
    }
    else if (ev.key === "Escape") {
        /*  cancel the move and return the selection to the task at its original position  */
        if (carry === null)
            return
        drag.value = null
        sel.value  = relocate(b, { ...s, id: carry.id }, surf)
        notify(`moving task "${carry.id}" cancelled`)
    }
    else if (ev.key === " ")
        onCarryKey(s, group, carry)
    else if (ev.key === "m") {
        if (!surf.collapsed.includes(group.title))
            toggle("minimized", group.lanes[s.l].status)
    }
    else if (ev.key === "c")
        toggle("collapsed", group.title)
    else if (ev.key === "C") {
        const row = rowLanes(b, surf, s.l)
        if (row.length > 0)
            toggle("minimized", row)
    }
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        const g = Math.max(0, Math.min(b.groups.length - 1, s.g + (ev.key === "ArrowLeft" ? -1 : 1)))
        if (g !== s.g) {
            const items = groupItems(b, g, surf)
            sel.value = items.find((it) => it.l === s.l) ?? items[0]
        }
    }
    else if ((ev.key === "Home" || ev.key === "End") && carry === null) {
        /*  jump to the first or last item of the selected lane, like in the terminal board  */
        const items = groupItems(b, s.g, surf).filter((it) => it.l === s.l)
        const next  = ev.key === "Home" ? items[0] : items[items.length - 1]
        if (next !== undefined)
            sel.value = next
    }
    else if ((ev.key === "ArrowUp" || ev.key === "ArrowDown") && carry === null) {
        /*  within a collapsed phase, the items are the lanes themselves  */
        const items = groupItems(b, s.g, surf)
        const idx   = items.findIndex((it) => it.l === s.l && it.id === s.id)
        const next  = items[Math.max(0, Math.min(items.length - 1, idx + (ev.key === "ArrowUp" ? -1 : 1)))]
        if (next !== undefined)
            sel.value = next
    }
    else if (ev.key === "PageUp" || ev.key === "PageDown" || arrow) {
        /*  jump directly to the first item of the upper or lower lane of the group
            (while moving a task, also on up/down, as only the target lane matters)  */
        const up   = ev.key === "PageUp" || ev.key === "ArrowUp"
        const l    = Math.max(0, Math.min(group.lanes.length - 1, s.l + (up ? -1 : 1)))
        const next = groupItems(b, s.g, surf).find((it) => it.l === l)
        if (next !== undefined && l !== s.l)
            sel.value = next
    }
    else if (ev.key === "Tab") {
        const next = laneStep(b, s, surf, ev.shiftKey)
        if (next !== undefined)
            sel.value = next
    }
    else
        return
    ev.preventDefault()
}

/*  answer a confirmation (of a task deletion, resp. a fleet start): "y" confirms, ESC or "n"
    cancels, the left/right arrows and TAB/Shift+TAB switch the selected button, and RETURN or
    SPACE presses it, like in the terminal board (with every key consumed, which also suppresses
    the single-key bindings)  */
const onConfirmKey = (ev: KeyboardEvent) => {
    const press = ev.key === "Enter" || ev.key === " "
    const plain = !ev.ctrlKey && !ev.metaKey && !ev.altKey
    if ((plain && ev.key === "y") || (press && confirmYes.value))
        runConfirm()
    else if (ev.key === "Escape" || (plain && ev.key === "n") || press)
        cancelConfirm()
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "Tab")
        confirmYes.value = !confirmYes.value
    ev.preventDefault()
}

/*  answer the confirmation of replacing resp. deleting a file, like the one of a task deletion  */
const onConfirmFileKey = (ev: KeyboardEvent) => {
    const press = ev.key === "Enter" || ev.key === " "
    const plain = !ev.ctrlKey && !ev.metaKey && !ev.altKey
    if ((plain && ev.key === "y") || (press && confirmFileYes.value))
        answerFile(true)
    else if (ev.key === "Escape" || (plain && ev.key === "n") || press)
        answerFile(false)
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "Tab")
        confirmFileYes.value = !confirmFileYes.value
    ev.preventDefault()
}

/*  answer the transfer popup: the up/down arrows select the previous/next selectable
    state, RETURN transfers the task to it, and ESC cancels (with every key consumed,
    which also suppresses the single-key bindings)  */
const onTransferKey = (ev: KeyboardEvent, t: { id: string, at: string }) => {
    const list = transferList.value
    if (ev.key === "ArrowUp" || ev.key === "ArrowDown") {
        const step = ev.key === "ArrowUp" ? -1 : 1
        for (let k = list.findIndex((e) => e.status === t.at) + step; k >= 0 && k < list.length; k += step)
            if (list[k].ok) {
                transfer.value = { ...t, at: list[k].status }
                nextTick(() => document.querySelector("#transfer .sel")?.scrollIntoView({ block: "nearest" }))
                break
            }
    }
    else if (ev.key === "Enter")
        transferTo(t.id, t.at)
    else if (ev.key === "Escape")
        cancelTransfer()
    ev.preventDefault()
}

/*  answer the assign popup: TAB resp. Shift+TAB switch the focus to the next resp. previous
    field (the assignee, and the assign and cancel buttons, never leaving the popup), the
    left/right arrows switch between the buttons, the up/down arrows cycle through the
    suggested assignees of the drop-down (on the assignee, matching it as last typed), RETURN
    assigns the task to the assignee (on a button: presses it), ESC cancels, and all other keys
    belong to the assignee field, as do all keys while an input method composes text, like in
    the terminal board  */
const onAssignKey = (ev: KeyboardEvent, a: { id: string, name: string, typed: string }) => {
    if (ev.isComposing || ev.keyCode === 229)
        return
    const choices = assignChoices.value.map((choice) => choice.name)
    if (ev.key === "Tab" && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
        ev.preventDefault()
        const fields = [ assignEl.value, assignOk.value, assignNo.value ]
            .filter((el): el is HTMLInputElement | HTMLButtonElement => el !== null && el.isConnected)
        const i = fields.findIndex((el) => el === document.activeElement)
        const n = fields.length
        if (n > 0)
            fields[i < 0 ? 0 : (i + (ev.shiftKey ? n - 1 : 1)) % n].focus()
    }
    else if ((ev.key === "ArrowLeft" || ev.key === "ArrowRight") && ev.target instanceof HTMLButtonElement) {
        ev.preventDefault()
        const other = ev.target === assignOk.value ? assignNo.value : assignOk.value
        other?.focus()
    }
    else if ((ev.key === "ArrowUp" || ev.key === "ArrowDown") && ev.target === assignEl.value && choices.length > 0) {
        ev.preventDefault()
        const i  = choices.indexOf(a.name)
        const n  = choices.length
        const up = ev.key === "ArrowUp"
        a.name = choices[i < 0 ? (up ? n - 1 : 0) : (i + (up ? n - 1 : 1)) % n]
        nextTick(() => document.querySelector("#assign .sel")?.scrollIntoView({ block: "nearest" }))
    }
    else if (ev.key === "Enter" && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault()
        submitAssign()
    }
    else if (ev.key === "Escape") {
        ev.preventDefault()
        cancelAssign()
    }
    else if (ev.key === "Tab")
        ev.preventDefault()
}

/*  answer the prompt popup: TAB resp. Shift+TAB switch the focus to the next resp. previous
    field (the request name of a request by prompt, the prompt unless ignored, and the request
    and cancel buttons, like in the terminal board, and never leaving the popup), RETURN requests
    the edit (or the request, resp. switches from the request name to the prompt, or to the
    request button if the prompt is ignored), the up/down
    arrows cycle through the suggested request names of the drop-down (on the request name),
    ESC cancels, and all other keys (also Shift+RETURN resp. Alt+RETURN for a line break) belong to its text
    area (or request name field), as do all keys while an input method composes text (where
    Safari reports the composition-ending RETURN with the key code 229 only), while RETURN on
    a focused button presses it  */
const onPromptKey = (ev: KeyboardEvent) => {
    if (ev.isComposing || ev.keyCode === 229)
        return

    /*  on a touch device, RETURN in the text area inserts a line break (its on-screen keyboard has no
        Shift+RETURN), and the request button sends the prompt  */
    if (ev.key === "Enter" && ev.target === promptEl.value && matchMedia("(pointer: coarse)").matches)
        return
    const choices = requestChoices.value
    if (ev.key === "Tab" && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
        ev.preventDefault()
        const fields = ([ promptName.value, promptEl.value, promptOk.value, promptNo.value ] as (HTMLElement | null)[])
            .filter((el): el is HTMLElement => el !== null && el.isConnected)
        const i = fields.findIndex((el) => el === document.activeElement)
        const n = fields.length
        if (n > 0)
            fields[i < 0 ? 0 : (i + (ev.shiftKey ? n - 1 : 1)) % n].focus()
    }
    else if ((ev.key === "ArrowLeft" || ev.key === "ArrowRight") && ev.target instanceof HTMLButtonElement) {
        /*  switch between the request and cancel buttons, like in the terminal board  */
        ev.preventDefault()
        const other = ev.target === promptOk.value ? promptNo.value : promptOk.value
        other?.focus()
    }
    else if ((ev.key === "ArrowUp" || ev.key === "ArrowDown") && ev.target === promptName.value
        && prompt.value !== null && prompt.value.name !== null && choices.length > 0) {
        ev.preventDefault()
        const i  = choices.indexOf(prompt.value.name)
        const n  = choices.length
        const up = ev.key === "ArrowUp"
        prompt.value.name = choices[i < 0 ? (up ? n - 1 : 0) : (i + (up ? n - 1 : 1)) % n]
    }
    else if (ev.key === "Enter" && ev.altKey && ev.target === promptEl.value && promptEl.value !== null) {
        /*  Alt+RETURN inserts a line break, like Shift+RETURN and like in the terminal board  */
        ev.preventDefault()
        const el = promptEl.value
        el.setRangeText("\n", el.selectionStart, el.selectionEnd, "end")
        el.dispatchEvent(new Event("input"))
    }
    else if (ev.key === "Enter" && !ev.shiftKey && !ev.altKey && ev.target === promptName.value && promptName.value !== null) {
        ev.preventDefault()
        focusNext()
    }
    else if (ev.key === "Enter" && !ev.shiftKey && !ev.altKey && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault()
        submitPrompt()
    }
    else if (ev.key === "Escape") {
        ev.preventDefault()
        cancelPrompt()
    }
}

/*  whether a key is within the chat, whose terminal emulator takes all keys itself  */
const inChat = (target: EventTarget | null): boolean =>
    target instanceof Element && target.closest("#chat") !== null

/*  hide (suspend) the chat of the task dialog (resp. of the chats view) with Alt+X, resp. grow or
    shrink it with Alt+"+"/"-" (in the task dialog only, also with "=" for "+", as "+" is shifted on
    some keyboard layouts), only while the chat has the keys, like the terminal board (in the capture
    phase, before the terminal emulator sees the key, and by its code resp. by the characters Option
    types on macOS)  */
const onChatKey = (ev: KeyboardEvent) => {
    if (!chatShown() || popupOpen.value || !ev.altKey || ev.ctrlKey || ev.metaKey || !inChat(ev.target))
        return
    const size = task.value === null ? 0 : [ "+", "=", "±", "≠" ].includes(ev.key) || ev.code === "NumpadAdd" ? 1 :
        [ "-", "–" ].includes(ev.key) || ev.code === "NumpadSubtract" ? -1 : 0
    if (ev.code !== "KeyX" && size === 0)
        return
    ev.preventDefault()
    ev.stopImmediatePropagation()
    if (size !== 0)
        stepSplit(size === 1 ? -1 : 1)
    else if (task.value !== null)
        toggleChat(task.value.id)
    else
        boardChat(chatSel.value).toggle()
}

/*  move the keys between the task dialog (resp. its task plan editor, resp. the chats view) and the
    shown chat with Alt+Y, like the terminal board (in the capture phase, before the terminal emulator
    resp. the editor sees the key, and by its character, not its code, as the code follows the US layout,
    which differs for "Y" on QWERTZ, and with the "¥" Option+Y types on macOS)  */
const onFocusKey = (ev: KeyboardEvent) => {
    if (!chatShown() || !ev.altKey || ev.ctrlKey || ev.metaKey || ![ "y", "Y", "¥" ].includes(ev.key))
        return
    ev.preventDefault()
    ev.stopImmediatePropagation()

    /*  a popup (resp. the busy popup, resp. the sketch) keeps the keys, like the terminal board  */
    if (popupOpen.value || sketch.value?.shown === true)
        return
    if (!inChat(ev.target))
        focusChat()
    else if (editing.value !== null)
        focusEdit()
    else if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur()
}

/*  the keys pressed while the task plan editor was open (marked in the capture phase, before the
    editor sees them), so a key stopping the editor itself (like the Enter of the ":q" of the Vim
    key bindings) never reaches the task dialog afterwards, where it would close it  */
const editorKeys = new WeakSet<Event>()
const onKeyStart = (ev: KeyboardEvent) => {
    if (editing.value !== null)
        editorKeys.add(ev)
}

/*  while the sketch of a task is shown, ESC and "s" hide it (and only it) as long as the board page
    has the keys (not after a click into the sketch frame, nor within a focused chat or task plan
    editor), and no other key acts on the task dialog below  */
const onSketchKey = (ev: KeyboardEvent, id: string) => {
    if (ev.key === "Escape" || (ev.key === "s" && !ev.ctrlKey && !ev.metaKey && !ev.altKey)) {
        ev.preventDefault()
        toggleSketch(id)
    }
}

/*  dispatch a key to the confirmations, the transfer popup, the assign popup, the prompt popup, the
    new chat popup, the sketch, the task plan editor, the task dialog, or the board (except within
    the chat, except a key which meanwhile stopped the task plan editor, and except RETURN and SPACE
    on a focused button, like the view toggle of the header, which else would trigger two actions)  */
const onKey = (ev: KeyboardEvent) => {
    if (inChat(ev.target) || (editing.value === null && editorKeys.has(ev)))
        return

    /*  any key (except a lone modifier, and within the task plan editor) clears the notices,
        like in the terminal board  */
    if (editing.value === null && ![ "Shift", "Control", "Alt", "Meta" ].includes(ev.key))
        notifyClear()
    if (confirm.value !== null)
        onConfirmKey(ev)
    else if (confirmFile.value !== null)
        onConfirmFileKey(ev)
    else if (transfer.value !== null)
        onTransferKey(ev, transfer.value)
    else if (assign.value !== null)
        onAssignKey(ev, assign.value)
    else if (prompt.value !== null)
        onPromptKey(ev)
    else if (newChat.value !== null)
        onNewChatKey(ev)
    else if (sketch.value?.shown === true)
        onSketchKey(ev, sketch.value.id)
    else if (editing.value !== null)
        onEditorKey(ev, editing.value.keymap)
    else if ((ev.key !== "Enter" && ev.key !== " ") || !(ev.target instanceof HTMLButtonElement)) {
        if (task.value !== null)
            onDialogKey(ev)
        else if (watched === null)
            onBoardKey(ev)
    }
}

/*  swallow all keys while the modal busy popup is shown (in the capture phase,
    so that neither the key dispatch, the key bindings, nor the editor see them)  */
const onBusyKey = (ev: KeyboardEvent) => {
    if (busy.value === null)
        return
    ev.preventDefault()
    ev.stopImmediatePropagation()
}

/*  a key hint (its key caps, resp. for the task dialog their sequence of key caps and separators, and its action),
    where the key to press by a tap (on touch devices, where the hints are buttons) is the first key or the "press" one,
    and a hint of an action done by a finger (a gesture, or a button of its own) is not shown there at all  */
export type Hint = { key?: string, keys?: string[], action: string, press?: string, finger?: boolean }
export const pressOf = (hint: Hint): string => hint.press ?? hint.key?.split("/")[0] ?? hint.keys?.[0] ?? ""

/*  the keys of the key hints by purpose (create and change, delete, and view ones), for
    their order on touch devices, where the keys not listed (yet) are ordered last among the view ones  */
const HINT_ORDER = [
    [ "N", "e", "E", "R", "x", "u", "A", "T", "⌘+S", "ESC" ],
    [ "D" ],
    [ "g", "C", "t", "s", "#" ]
]
export const hintOrder = (press: string): number => {
    for (let g = 0; g < HINT_ORDER.length; g++) {
        const i = HINT_ORDER[g].indexOf(press)
        if (i >= 0)
            return g * 1000 + i
    }
    return 2 * 1000 + 500
}

/*  the orders of the dividers between the groups of the shown key hints (given by their keys)  */
export const hintDividers = (presses: string[]): number[] =>
    [ ...new Set(presses.map((press) => Math.floor(hintOrder(press) / 1000))) ].sort((a, b) => a - b).slice(1).map((g) => g * 1000 - 1)

/*  press the key of a key hint (a character, "ESC", or "⌘+" and a letter) as on the keyboard, by a keydown and
    (for a character, unless the keydown was handled) a keypress event on the document, so that the key dispatching and the
    single-key bindings act as for the real key ("Mousetrap.trigger()" passes an empty event and skips the stop callback)  */
const pressKey = (name: string) => {
    const meta = name.startsWith("⌘+")
    const key  = name === "ESC" ? "Escape" : meta ? name.slice(2).toLowerCase() : name
    const init = { key, metaKey: meta, shiftKey: key.length === 1 && key !== key.toLowerCase(), bubbles: true, cancelable: true }
    const fire = (type: string, which: number) => {
        const ev = new KeyboardEvent(type, init)
        Object.defineProperties(ev, { keyCode: { value: which }, which: { value: which } })
        return document.dispatchEvent(ev)
    }
    if (fire("keydown", name === "ESC" ? 27 : key.toUpperCase().charCodeAt(0)) && key.length === 1 && !meta)
        fire("keypress", key.charCodeAt(0))
}

/*  the key hint element of a pointer event (only on touch devices, where the key hints are buttons,
    while on other devices a key hint does not react to a click at all)  */
const hintOf = (ev: Event) => matchMedia("(pointer: coarse)").matches ?
    (ev.target as Element).closest<HTMLElement>("[data-press]") : null

/*  press the key of a tapped key hint, where the press does not take the focus from a field (like the one of the task plan editor)  */
export const onHintDown = (ev: MouseEvent) => {
    if (hintOf(ev) !== null)
        ev.preventDefault()
}
export const onHintClick = (ev: MouseEvent) => {
    const hint = hintOf(ev)
    if (hint !== null)
        pressKey(hint.dataset.press!)
}

/*  hide the divider between two groups of key hints on touch devices where the hints wrap
    to a new line (a comparison of their positions, which CSS cannot do), on every resize and change  */
const hintBreaks = new WeakMap<Element, [ ResizeObserver, MutationObserver ]>()
export const vHintBreaks: Directive<HTMLElement> = {
    mounted (box) {
        const update = () => {
            const items = [ ...box.querySelectorAll<HTMLElement>(".hint:not(.finger), .hdiv") ]
                .sort((a, b) => Number(a.style.order) - Number(b.style.order))
            items.forEach((item, i) => {
                if (item.classList.contains("hdiv"))
                    item.classList.toggle("wrap", items[i - 1]?.offsetTop !== items[i + 1]?.offsetTop)
            })
        }
        const resize = new ResizeObserver(update)
        const change = new MutationObserver(update)
        resize.observe(box)
        change.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: [ "style" ] })
        hintBreaks.set(box, [ resize, change ])
        update()
    },
    unmounted (box) {
        hintBreaks.get(box)?.forEach((observer) => observer.disconnect())
        hintBreaks.delete(box)
    }
}

/*  the original stop callback of the single-key bindings, restored on stopping the key handling  */
const stopCallback = Mousetrap.stopCallback

/*  start the key handling: the single-key bindings of the board (the graph view binds its zoom
    keys itself), the dispatching of all other keys, and the swallowing of keys while busy  */
export const controlStart = () => {
    if (watched === null) {
        Mousetrap.bind("t", () => { if (board.value !== null && (view.value === "lanes" || view.value === "graph") && task.value === null) toggle("titles", "") })
        Mousetrap.bind("s", () => { if (board.value !== null && view.value === "graph" && task.value === null) toggle("standalone", "") })
        Mousetrap.bind("v", () => { if (task.value === null) cycleView() })
        Mousetrap.bind("V", () => { if (task.value === null) cycleView(true) })
        Mousetrap.bind("?", () => { if (board.value !== null && task.value === null) toggle("keys", "") })
        Mousetrap.bind("U", () => { if (task.value === null) copyLoginURL() })
        Mousetrap.bind("/", (ev) => {
            if (task.value !== null || [ "agents", "flow", "chats" ].includes(view.value) || drag.value?.key === true)
                return
            ev.preventDefault()
            filterEl.value?.focus()
        })
    }

    /*  the single-key bindings ignore the keys within the chat, too, and all keys while a popup is
        open (which takes all keys, like in the terminal board, also while one of its buttons is focused)  */
    Mousetrap.stopCallback = (ev, element, combo) => inChat(element) || popupOpen.value
        || stopCallback.call(Mousetrap, ev, element, combo)

    /*  (in the task dialog, "onDialogKey" handles it and "?", as only keydown passes from its document)  */
    Mousetrap.bind("L", () => { if (task.value === null) cycleTheme() })
    window.addEventListener("keydown", onBusyKey, true)
    window.addEventListener("keydown", onChatKey, true)
    window.addEventListener("keydown", onFocusKey, true)
    window.addEventListener("keydown", onKeyStart, true)
    document.addEventListener("keydown", onKey)
}

/*  stop the key handling and the timer of the transient notice  */
export const controlStop = () => {
    Mousetrap.reset()
    Mousetrap.stopCallback = stopCallback
    window.removeEventListener("keydown", onBusyKey, true)
    window.removeEventListener("keydown", onChatKey, true)
    window.removeEventListener("keydown", onFocusKey, true)
    window.removeEventListener("keydown", onKeyStart, true)
    document.removeEventListener("keydown", onKey)
    notifyStop()
}

