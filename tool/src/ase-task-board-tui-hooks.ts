/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import fs                                     from "node:fs"
import os                                     from "node:os"
import path                                   from "node:path"
import { StringDecoder }                      from "node:string_decoder"

import React                                  from "react"
import { useStdin, measureElement }           from "ink"
import type { DOMElement }                    from "ink"

import type Log                               from "./ase-lib-log.js"
import { TaskConflict, BoardState, requestNames, requestPrompt, dataLoad, attachmentGroups } from "./ase-task-board-core.js"
import type { Board, SurfaceView, AgentsState } from "./ase-task-board-core.js"
import type { BoardClient }                   from "./ase-task-board-client.js"
import * as TaskFormat                        from "./ase-task-format.js"
import { editRefused }                        from "./ase-task-request.js"
import { requestNameInvalid }                 from "./ase-task-request-name.js"
import { fileNameOf, fileNameFor }            from "./ase-task-file.js"
import type { StatsRange }                    from "./ase-task-board-stats.js"
import type { GraphLayout, Place }            from "./ase-task-board-graph.js"
import { agentLogWidth, agentOpLines, agentOpHeight, AGENT_INFO_H } from "./ase-task-board-tui-view.js"
import { agentLogLines, agentLogKey, planChanged } from "./ase-task-board-tui-popup.js"
import type { PlanParts }                     from "./ase-task-board-tui-popup.js"
import { BUSY_DELAY }                         from "./ase-task-board-tui-model.js"
import type { Sel, DialogState, PromptState, BusyLabel, FileState } from "./ase-task-board-tui-model.js"
import type { TermPanes }                     from "./ase-task-board-tui-term.js"

/*  the duration (in ms) the heart of an agent card stays filled after a received heartbeat  */
const BEAT_SHOWN_MS = 1000

/*  track the task store operations: once the oldest of the pending operations
    lasts longer than BUSY_DELAY, the modal busy popup shows it (with an animation tick)  */
export const useBusy = () => {
    const pending = React.useRef(new Map<number, BusyLabel>())
    const seq     = React.useRef(0)
    const [ busy,     setBusy     ] = React.useState<{ label: BusyLabel, since: number } | null>(null)
    const [ busyTick, setBusyTick ] = React.useState(0)
    const track = <T>(label: BusyLabel, op: Promise<T>): Promise<T> => {
        const n = ++seq.current
        pending.current.set(n, label)
        const timer = setTimeout(() => {
            setBusy((b) => b ?? { label: pending.current.values().next().value ?? label, since: Date.now() - BUSY_DELAY })
        }, BUSY_DELAY)
        return op.finally(() => {
            clearTimeout(timer)
            pending.current.delete(n)
            const next = pending.current.values().next()
            setBusy((b) => b === null || next.done === true ? null : { ...b, label: next.value })
        })
    }
    React.useEffect(() => {
        if (busy === null)
            return
        const timer = setInterval(() => {
            setBusyTick((n) => n + 1)
        }, 50)
        return () => {
            clearInterval(timer)
        }
    }, [ busy ])
    return { busy, busyTick, track }
}

/*  the rendered boxes for the mouse hit-testing: the card, lane, and group boxes of the
    lane view, the agent cards of the agents view, the time range buttons of the statistics
    view, the view value, filter field, and clear button of the header, and the graph viewport content  */
export const useHitBoxes = () => {
    const cardBoxes  = React.useRef(new Map<string, DOMElement>())
    const laneBoxes  = React.useRef(new Map<string, DOMElement>())
    const groupBoxes = React.useRef(new Map<string, DOMElement>())
    const headBoxes  = React.useRef(new Map<string, DOMElement>())
    const agentBoxes = React.useRef(new Map<string, DOMElement>())
    const rangeBoxes = React.useRef(new Map<StatsRange, DOMElement>())
    const graphView  = React.useRef<DOMElement | null>(null)
    const register   = <K extends string>(map: Map<K, DOMElement>, key: K) => (el: DOMElement | null) => {
        if (el !== null)
            map.set(key, el)
        else
            map.delete(key)
    }
    const cardRef    = (id: string) => register(cardBoxes.current, id)
    const laneRef    = (g: number, l: number) => register(laneBoxes.current, `${g}:${l}`)
    const groupRef   = (g: number) => register(groupBoxes.current, String(g))
    const headRef    = (key: "view" | "filter" | "clear") => register(headBoxes.current, key)
    const agentRef   = (id: string) => register(agentBoxes.current, id)
    const rangeRef   = (range: StatsRange) => register(rangeBoxes.current, range)
    return { cardBoxes, laneBoxes, groupBoxes, headBoxes, agentBoxes, rangeBoxes, graphView, cardRef, laneRef, groupRef, headRef, agentRef, rangeRef }
}

/*  pass each chunk of the input (decoded as UTF-8), read directly from stdin alongside Ink, as
    Ink 8 drops mouse reports before "useInput" and parses all other input into keys; the "data"
    events accompany the reads of Ink, so no input is taken away (and none is read while Ink
    pauses its input)  */
export const useStdinData = (onData: (data: string) => void): void => {
    const { stdin } = useStdin()
    const handler   = React.useRef(onData)
    handler.current = onData
    React.useEffect(() => {
        const decoder = new StringDecoder("utf8")
        const onChunk = (chunk: Buffer | string) => {
            const data = typeof chunk === "string" ? chunk : decoder.write(chunk)
            if (data !== "")
                handler.current(data)
        }

        /*  listen only alongside the "readable" listener of Ink, which Ink detaches
            while it suspends the terminal, as a sole "data" listener would switch stdin into
            flowing mode and hence read the input away from Ink; a removed listener is
            reported after its removal, an added listener before its addition  */
        let tapped = false
        let live   = true
        const sync = () => {
            const reading = live && stdin.listenerCount("readable") > 0
            if (reading && !tapped)
                stdin.on("data", onChunk)
            else if (!reading && tapped)
                stdin.off("data", onChunk)
            tapped = reading
        }
        const onAdded = (event: string | symbol) => {
            if (event === "readable")
                queueMicrotask(sync)
        }
        const onRemoved = (event: string | symbol) => {
            if (event === "readable")
                sync()
        }
        stdin.on("newListener",    onAdded)
        stdin.on("removeListener", onRemoved)
        sync()
        return () => {
            stdin.off("newListener",    onAdded)
            stdin.off("removeListener", onRemoved)
            if (tapped)
                stdin.off("data", onChunk)
            tapped = false
            live   = false
        }
    }, [ stdin ])
}

/*  pass each pressed SGR mouse report ("ESC[<b;x;y" plus "M"/"m" for press/release, 1-based)
    with its 0-based column/row, resp. each motion report (button with bit 32) with its
    0-based column/row only, read directly from stdin (see "useStdinData")  */
export const useMouseReports = (onPress: (button: number, col: number, row: number) => void, onMove?: (col: number, row: number) => void): void => {
    const rest = React.useRef("")
    useStdinData((data) => {
        const parts = (rest.current + data).split("\x1b")
        const last  = parts.length - 1
        rest.current = ""
        parts.forEach((part, i) => {
            const report = /^\[<(\d+);(\d+);(\d+)([Mm])/.exec(part)
            if (report !== null && report[4] === "M" && (Number(report[1]) & 32) !== 0)
                onMove?.(Number(report[2]) - 1, Number(report[3]) - 1)
            else if (report !== null && report[4] === "M")
                onPress(Number(report[1]), Number(report[2]) - 1, Number(report[3]) - 1)
            else if (report === null && i === last && i > 0 && /^(\[(<[\d;]*)?)?$/.test(part))
                rest.current = "\x1b" + part
        })
    })
}

/*  find the registered box under a (0-based) mouse position  */
export const boxAt = <K extends string>(map: Map<K, DOMElement>, mx: number, my: number): K | undefined => {
    for (const [ key, el ] of map) {
        const m = measureElement(el)
        if (mx >= m.x && mx < m.x + m.width && my >= m.y && my < m.y + m.height)
            return key
    }
    return undefined
}

/*  the box of every node of a laid out graph, for the spatial navigation and the scrolling  */
export const placesOf = (graph: GraphLayout | undefined): Map<string, Place> => {
    const map = new Map<string, Place>()
    if (graph !== undefined)
        for (const n of graph.nodes.values())
            map.set(n.id, { r: n.y + Math.floor(n.h / 2), c: n.x + Math.floor(n.w / 2), top: n.y, bottom: n.y + n.h - 1, bl: n.x, br: n.x + n.w - 1 })
    return map
}

/*  the state of the agents view: the agents of the master list, the selected one (followed by its id,
    else, until explicitly selected again, the one at the index of the previously selected one),
    the lines of its operation pane, and the lines of its recent processing log in the detail view (within its frame), scrolled
    to the bottom unless explicitly scrolled up, where the scroll position is anchored to the
    processing log line at its top (as the oldest lines are dropped once the recent lines are
    complete), falling back to the top once this line was dropped, too  */
export const useAgentsView = (agents: AgentsState | null, columns: number, boardH: number) => {
    const [ agentSel,  setAgentSel  ] = React.useState("")
    const [ logScroll, setLogScroll ] = React.useState<{ key: string, offset: number } | null>(null)
    const agentList = agents?.agents ?? []
    const agentHit  = agentList.findIndex((a) => a.id === agentSel)
    const agentLast = React.useRef(0)
    const agentIdx  = agentHit >= 0 ? agentHit : Math.max(0, Math.min(agentLast.current, agentList.length - 1))
    const agent     = agentList.at(agentIdx)
    const agentOp   = React.useMemo(() => agentOpLines(agent, columns), [ agent, columns ])
    const logLines  = React.useMemo(() => agent !== undefined ? agentLogLines(agent, agentLogWidth(columns)) : [], [ agent, columns ])
    const logH      = Math.max(1, boardH - agentOpHeight(agentOp) - AGENT_INFO_H - 2)
    const logMax    = Math.max(0, logLines.length - logH)
    let   logFirst  = logMax
    if (logScroll !== null && agentHit >= 0 && agent !== undefined) {
        const entry = agent.recent.findIndex((line) => agentLogKey(line) === logScroll.key)
        logFirst = entry < 0 ? 0 :
            Math.max(0, Math.min(logMax, logLines.findIndex((line) => line.entry === entry) + logScroll.offset))
    }

    /*  remember the index of the selected agent, and once it vanished (or initially), explicitly
        select the agent at its previous index (resp. the first one), following its log at the bottom  */
    React.useEffect(() => {
        if (agentHit >= 0)
            agentLast.current = agentHit
        else if (agentList.length > 0) {
            setAgentSel(agentList[agentIdx].id)
            setLogScroll(null)
        }
    }, [ agentHit, agentIdx, agentList ])

    /*  select another agent (relative to the selected one), following its log at the bottom  */
    const selectAgent = (delta: number): void => {
        if (agentList.length === 0)
            return
        setAgentSel(agentList[Math.max(0, Math.min(agentList.length - 1, agentIdx + delta))].id)
        setLogScroll(null)
    }

    /*  scroll the log of the detail view (by lines, or to its top or bottom),
        anchored to the processing log line of its top row, and following it
        again at the bottom once scrolled down to it  */
    const scrollLog = (delta: number | "top" | "bottom"): void => {
        const next = delta === "top" ? 0 : delta === "bottom" ? logMax : Math.max(0, Math.min(logMax, logFirst + delta))
        const line = logLines[next]
        if (next >= logMax || line === undefined || agent === undefined) {
            setLogScroll(null)
            return
        }
        const start = logLines.findIndex((l) => l.entry === line.entry)
        setLogScroll({ key: agentLogKey(agent.recent[line.entry]), offset: next - start })
    }

    /*  select an agent by its id (e.g. from the agent graph), following its log at the bottom  */
    const focusAgent = (id: string): void => {
        setAgentSel(id)
        setLogScroll(null)
    }
    return { agentList, agentIdx, agent, agentOp, logLines, logH, logFirst, logMax, selectAgent, scrollLog, focusAgent }
}

/*  the wall-clock and the heartbeats of the agents of the agents view and the agent graph  */
export const useBeats = (agents: AgentsState | null, view: SurfaceView) => {
    /*  tick the wall-clock every second while the agents view is shown, for the live
        durations of its footer (the time in the current state and the age of the heartbeat)  */
    const [ now, setNow ] = React.useState(Date.now())
    React.useEffect(() => {
        if (view !== "agents")
            return
        setNow(Date.now())
        const timer = setInterval(() => {
            setNow(Date.now())
        }, 1000)
        return () => {
            clearInterval(timer)
        }
    }, [ view ])

    /*  the local time at which the latest heartbeat of each agent was received (measured
        locally, as the clock of the agent relay may be skewed), for the heart of its card
        (filled for BEAT_SHOWN_MS after a heartbeat, else empty), where the heartbeats are
        recognized by their changed time stamps and a filled heart is re-rendered once it is
        due to be emptied (as the wall-clock tick alone would empty it too early or too late)  */
    const beats     = React.useRef(new Map<string, { beat: number, seen: number }>())
    const beatsSeen = React.useMemo(() => {
        const at   = Date.now()
        const list = agents?.agents ?? []
        const next = new Map<string, { beat: number, seen: number }>()
        for (const a of list) {
            const prev = beats.current.get(a.id)
            next.set(a.id, prev !== undefined && prev.beat === a.beat ? prev : { beat: a.beat, seen: at })
        }
        beats.current = next
        return next
    }, [ agents ])
    React.useEffect(() => {
        if (view !== "agents" && view !== "flow")
            return
        const latest = Math.max(0, ...[ ...beatsSeen.values() ].map((b) => b.seen))
        const due    = latest + BEAT_SHOWN_MS - Date.now()
        if (latest === 0 || due <= 0)
            return
        const timer = setTimeout(() => {
            setNow(Date.now())
        }, due)
        return () => {
            clearTimeout(timer)
        }
    }, [ view, beatsSeen ])
    const beatOf = (id: string): boolean =>
        now - (beatsSeen.get(id)?.seen ?? 0) < BEAT_SHOWN_MS
    return { now, beatOf }
}

/*  the content of the read dialog of the terminal board: the plan (with its
    attachments) of its task and the file content of the attachment of its selected tab  */
export const useDialogContent = (ctx: {
    log:       Log
    client:    BoardClient
    all:       Board
    dialogId:  string | undefined
    dialogTab: number
    track:     ReturnType<typeof useBusy>["track"]
}) => {
    const { log, client, all, dialogId, dialogTab, track } = ctx
    const [ plan,  setPlan  ] = React.useState<{ id: string, parts: PlanParts, before?: PlanParts } | null>(null)
    const [ files, setFiles ] = React.useState<Map<string, Buffer | Error>>(new Map())

    /*  fetch the plan (with its attachments) of the read dialog whenever it is opened or the board changes
        (the latter in the background, i.e. without the busy popup), together with loading the
        syntax highlighter of YAML or JSON attachments (on the first opening only), where a
        change with a shown effect remembers its predecessor for the diff of the read dialog,
        and where closing the dialog forgets the plan, as its changes are followed only while open  */
    React.useEffect(() => {
        if (dialogId === undefined) {
            setPlan(null)
            return
        }
        let live = true
        const load = Promise.all([ client.parts(dialogId), dataLoad() ])
        const run  = plan?.id === dialogId ? load : track({ text: "loading task", id: dialogId }, load)
        run.then(([ next ]) => {
            if (live)
                setPlan((prev) => {
                    const same = prev?.id === dialogId && next !== null
                    return { id: dialogId, parts: next, before: !same ? undefined : planChanged(prev.parts, next) ? prev.parts : prev.before }
                })
        }).catch((err: unknown) => {
            log.write("warning", `board: loading plan failed: ${err instanceof Error ? err.message : String(err)}`)
            if (live)
                setPlan({ id: dialogId, parts: err instanceof Error ? err : new Error(String(err)) })
        })
        return () => {
            live = false
        }
    }, [ log, client, all, dialogId ])

    /*  fetch the file content of the attachment of the selected tab, whenever the tab is selected or the plan changes
        (the latter in the background, i.e. without the busy popup)  */
    React.useEffect(() => {
        if (plan === null || plan.id !== dialogId)
            return
        const { id, parts } = plan
        if (parts === undefined || parts === null || parts instanceof Error)
            return
        const groups = attachmentGroups(parts.atts)
        const tab    = Math.min(dialogTab, groups.length)
        if (tab === 0 || groups[tab - 1].length !== 1 || parts.atts[groups[tab - 1][0]].file === undefined)
            return
        const key = `${id}:${tab}`
        let live = true
        const load = client.attachment(id, groups[tab - 1][0])
        const run  = files.has(key) ? load : track({ text: "loading attachment of task", id }, load)
        run.then((content) =>
            content ?? new Error("no such attachment content")
        ).catch((err: unknown) =>
            err instanceof Error ? err : new Error(String(err))
        ).then((content) => {
            if (live)
                setFiles(new Map([[ key, content ]]))
        })
        return () => {
            live = false
        }
    }, [ client, plan, dialogId, dialogTab ])
    return { plan, setPlan, files }
}

/*  the actions of the prompt popup of the terminal board: opening it for an edit request
    or for a request by prompt of any name, cancelling it, and submitting it, with the
    drafts of the cancelled (or failed to be sent) prompts and requests, per task  */
export const usePromptActions = (ctx: {
    client:     BoardClient
    all:        Board
    cycle:      TaskFormat.TaskLifecycle | null
    agents:     AgentsState | null
    prompt:     PromptState | null
    setPrompt:  (prompt: PromptState | null) => void
    setNotice:  (notice: string | null) => void
    track:      ReturnType<typeof useBusy>["track"]
    promptLoad: React.RefObject<number>
}) => {
    const { client, all, cycle, agents, prompt, setPrompt, setNotice, track, promptLoad } = ctx

    /*  the drafts of the prompts of cancelled (or failed to be sent) edit requests, per task  */
    const promptDrafts = React.useRef(new Map<string, { text: string, pos: number }>())

    /*  the drafts of the cancelled (or failed to be sent) requests by prompt, per task  */
    const requestDrafts = React.useRef(new Map<string, { name: string, text: string, pos: number }>())

    /*  open the prompt popup of an edit request of a task (refused for a finished task, and
        while an edit of it is in progress, as a new request would change the task under the
        running edit), prefilled with its draft of a cancelled (or failed to be sent) prompt,
        else with the prompt of its most recent failed edit request (for a retry)  */
    const startPrompt = (id: string): void => {
        const card = all.cards.get(id)
        if (card === undefined)
            return
        if (cycle !== null && editRefused(cycle, card.actual)) {
            setNotice(`editing task "${id}" by prompt refused: task is finished`)
            return
        }
        if (card.edit === "active") {
            setNotice(`editing task "${id}" by prompt refused: edit in progress`)
            return
        }
        const draft = promptDrafts.current.get(id)
        if (draft !== undefined) {
            setPrompt({ id, ...draft, focus: "prompt", request: null })
            return
        }
        const token = ++promptLoad.current
        track({ text: "loading edit prompt of task", id }, client.editPrompt(id)).then((text) => {
            if (token === promptLoad.current)
                setPrompt({ id, text, pos: [ ...text ].length, focus: "prompt", request: null })
        }).catch((err: unknown) => {
            /*  (a refusal of the service names the action itself already)  */
            const msg = err instanceof Error ? err.message : String(err)
            if (token === promptLoad.current)
                setNotice(msg.startsWith("editing task") ? msg : `editing task "${id}" by prompt failed: ${msg}`)
        })
    }

    /*  open the prompt popup of a request by prompt of any name of a task (see "ase task
        request", refused for a finished task), with the request name suggested from the
        request agents announced to the agent relay, prefilled with its draft of a cancelled
        (or failed to be sent) request, where a missing request name is to be entered first  */
    const startRequest = (id: string): void => {
        const card = all.cards.get(id)
        if (card === undefined)
            return
        if (cycle !== null && editRefused(cycle, card.actual)) {
            setNotice(`requesting task "${id}" by prompt refused: task is finished`)
            return
        }
        const choices = requestNames(agents)
        const ignored = choices.filter((choice) => requestPrompt(agents, choice) === "ignored")
        const draft   = requestDrafts.current.get(id)
        const name    = draft?.name ?? choices[0] ?? ""
        const focus   = name === "" ? "name" : ignored.includes(name) ? "request" : "prompt"
        setPrompt({ id, text: draft?.text ?? "", pos: draft?.pos ?? 0, focus, request: { name, choices, ignored, typed: "" } })
    }

    /*  cancel the prompt popup, keeping its prompt as the draft of the task (even if
        empty, so that a cleared prompt is not prefilled again on reopening)  */
    const cancelPrompt = (): void => {
        if (prompt === null)
            return
        if (prompt.request !== null) {
            requestDrafts.current.set(prompt.id, { name: prompt.request.name, text: prompt.text, pos: prompt.pos })
            setNotice(`requesting task "${prompt.id}" by prompt cancelled`)
        }
        else {
            promptDrafts.current.set(prompt.id, { text: prompt.text, pos: prompt.pos })
            setNotice(`editing task "${prompt.id}" by prompt cancelled`)
        }
        setPrompt(null)
    }

    /*  request a task by the prompt of its popup under its request name (processed by a
        request agent of a definition, resp. by "ase agent editor" for "edit"), dropping
        the draft of the task once sent, resp. keeping the request as its draft on failure,
        where the prompt may be empty only for the requests of agents not requiring their prompts,
        and is dropped for the requests of agents ignoring their prompts  */
    const submitRequest = (id: string, text: string, pos: number, name: string): void => {
        /*  check the request name upfront, as an invalid one keeps the popup open  */
        const invalid = requestNameInvalid(name)
        if (invalid !== null) {
            setNotice(`requesting task "${id}" by prompt failed: ${invalid}`)
            return
        }
        const use = requestPrompt(agents, name)
        if (text.trim() === "" && use === "required") {
            setNotice(`requesting "${name}" of task "${id}" failed: empty prompt`)
            return
        }
        setPrompt(null)
        track({ text: `requesting "${name}" of task`, id }, client.request(id, name, use === "ignored" ? "" : text)).then(() => {
            requestDrafts.current.delete(id)
            setNotice(`"${name}" of task "${id}" requested`)
        }).catch((err: unknown) => {
            requestDrafts.current.set(id, { name, text, pos })
            setNotice(`requesting "${name}" of task "${id}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  request the edit of a task by the prompt of its popup (processed by "ase agent editor"),
        dropping the draft of the task once sent, resp. keeping the prompt as its draft on failure,
        or request a task by the prompt of its popup under its request name  */
    const submitPrompt = (): void => {
        if (prompt === null)
            return
        const { id, text, pos } = prompt
        if (prompt.request !== null) {
            submitRequest(id, text, pos, prompt.request.name)
            return
        }
        if (text.trim() === "") {
            setNotice(`requesting edit of task "${id}" failed: empty edit prompt`)
            return
        }
        setPrompt(null)
        track({ text: "requesting edit of task", id }, client.request(id, "edit", text)).then(() => {
            promptDrafts.current.delete(id)
            setNotice(`edit of task "${id}" requested`)
        }).catch((err: unknown) => {
            promptDrafts.current.set(id, { text, pos })
            setNotice(`requesting edit of task "${id}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }
    return { startPrompt, startRequest, cancelPrompt, submitPrompt }
}

/*  the actions of the plan editor of the terminal board: editing an existing task and
    creating a new one, in the editor pane (see "useTermPanes"), with the drafts of the
    failed to be saved texts, per task  */
export const useEditorActions = (ctx: {
    log:       Log
    client:    BoardClient
    setSel:    React.Dispatch<React.SetStateAction<Sel>>
    setDialog: React.Dispatch<React.SetStateAction<DialogState | null>>
    setNotice: (notice: string | null) => void
    track:     ReturnType<typeof useBusy>["track"]
    panes:     TermPanes
}) => {
    const { log, client, setSel, setDialog, setNotice, track, panes } = ctx

    /*  the drafts of the texts which failed to save, per task (under the empty id for a new task),
        persisted in the board state of the user, so they survive the end of the terminal board
        (like the drafts of the web board in its browser), and hence are only used once their
        restoring was confirmed (see "startEdit")  */
    const drafts = {
        get: (id: string): string | undefined => BoardState.load().drafts[id],
        set: (id: string, text: string | null): void => {
            if (text === null && BoardState.load().drafts[id] === undefined)
                return
            BoardState.setDraft(id, text).catch((err: unknown) => {
                log.write("warning", `board: keeping draft failed: ${err instanceof Error ? err.message : String(err)}`)
            })
        }
    }

    /*  edit a task with the plan editor, on its current plan, resp. on its draft (if restored, else
        the draft is discarded); a draft which failed to save is kept and offered again on the next
        edit of the same task  */
    const edit = async (id: string, restore: boolean): Promise<void> => {
        const src = await track({ text: "loading task", id }, client.source(id))
        if (src === null) {
            drafts.set(id, null)
            setNotice(`task "${id}" no longer exists`)
            return
        }
        const draft = restore ? drafts.get(id) : undefined
        if (!restore)
            drafts.set(id, null)
        const text = await panes.openEditor(id, draft ?? src.text, src.keymap)
        if (text === src.text) {
            drafts.set(id, null)
            setNotice(`task "${id}" unchanged`)
            return
        }
        try {
            /*  conditionally save with the entity tag, to refuse overwriting changes
                made meanwhile by others (e.g. an agent or the web board)  */
            const { id: next, warning } = await track({ text: "saving task", id }, client.save(id, text, src.tag))
            drafts.set(id, null)
            if (next !== id) {
                setSel((s) => s.id === id ? { ...s, id: next } : s)
                setDialog((d) => d?.id === id ? { ...d, id: next } : d)
            }
            setNotice((next !== id ? `task "${id}" saved and renamed to "${next}"` : `task "${id}" saved`) +
                (warning !== "" ? ` (${warning})` : ""))
        }
        catch (err: unknown) {
            if (err instanceof TaskConflict) {
                if (err.tag === null) {
                    drafts.set(id, null)
                    setNotice(`task "${id}" was deleted meanwhile (edit discarded)`)
                }
                else {
                    drafts.set(id, text)
                    setNotice(`task "${id}" was changed meanwhile (press "e" to re-edit and overwrite)`)
                }
                return
            }
            drafts.set(id, text)
            const msg = err instanceof Error ? err.message : String(err)
            setNotice(`saving task "${id}" failed: ${msg} (press "e" to re-edit)`)
        }
    }

    /*  create a new task with the plan editor on its pre-filled text (resp. on its draft, if
        restored, else the draft is discarded), under the id of its "Id:" key; an unchanged
        pre-filled text creates no task, and a text which failed to save is kept as a draft (under
        the empty id) for the next new task, where even an unchanged draft is created again, while
        an emptied text discards the draft (and any new task)  */
    const create = async (restore: boolean): Promise<void> => {
        const draft = restore ? drafts.get("") : undefined
        if (!restore)
            drafts.set("", null)
        const fresh = await track({ text: "preparing new task" }, client.newText())
        const orig  = draft ?? fresh.text
        const text  = await panes.openEditor(null, orig, fresh.keymap)
        if ((draft === undefined && text === orig) || text.trim() === "") {
            drafts.set("", null)
            setNotice(draft !== undefined ? "new task draft discarded" : "new task discarded")
            return
        }
        const id = TaskFormat.taskTextId(text)
        try {
            const warning = await track({ text: "creating task", id }, client.create(id, text))
            drafts.set("", null)
            setSel((s) => ({ ...s, id }))
            setNotice(`task "${id}" created` + (warning !== "" ? ` (${warning})` : ""))
        }
        catch (err: unknown) {
            drafts.set("", text)
            const msg = err instanceof Error ? err.message : String(err)
            setNotice(`creating task failed: ${msg} (press "N" to re-edit, or empty it to discard)`)
        }
    }
    return {
        edit, create,
        hasDraft:  (id: string): boolean => drafts.get(id) !== undefined,
        dropDraft: (id: string): void => { drafts.set(id, null) }
    }
}

/*  the actions of the files of the read dialog of the terminal board: uploading a file to a task
    (resp. replacing one of its files) through the file popup, and downloading a file of a task  */
export const useFileActions = (ctx: {
    client:        BoardClient
    filePrompt:    FileState | null
    setFilePrompt: (file: FileState | null) => void
    setDialog:     React.Dispatch<React.SetStateAction<DialogState | null>>
    setNotice:     (notice: string | null) => void
    track:         ReturnType<typeof useBusy>["track"]
    fileNames:     (id: string) => string[]
}) => {
    const { client, filePrompt, setFilePrompt, setDialog, setNotice, track, fileNames } = ctx

    /*  open the file popup for uploading a file to a task (resp., with a name, replacing one of its
        files), cancel it, and submit it: read the local file of its path (relative to the current
        directory, with a leading "~" for the home directory), and add it under its name (see
        "fileNameFor"), replacing the file of the name, if it exists, showing the files tab afterwards  */
    const startFileUpload = (id: string, name: string | null) => {
        setFilePrompt({ id, name, path: "", focus: "path" })
    }
    const cancelFile = () => {
        setFilePrompt(null)
        setNotice(filePrompt?.name !== null && filePrompt?.name !== undefined ?
            `replacing file "${filePrompt.name}" cancelled` : "uploading file cancelled")
    }
    const fileReplace = (fp: FileState | null): boolean =>
        fp !== null && (fp.name !== null || fileNames(fp.id).includes(fileNameFor(fp.path.trim())))
    const submitFile = () => {
        if (filePrompt === null)
            return
        const { id } = filePrompt
        const local  = filePrompt.path.trim().replace(/^~(?=$|\/)/, os.homedir())
        const name   = filePrompt.name ?? fileNameFor(local)
        if (local === "" || name === "") {
            setFilePrompt({ ...filePrompt, focus: "path" })
            setNotice(local === "" ? "uploading a file needs its path" : `no usable file name in "${local}"`)
            return
        }
        const replace = fileReplace(filePrompt)
        setFilePrompt(null)
        const run = fs.promises.readFile(path.resolve(local)).then(async (content) => {
            await client.filePut(id, name, content, replace)
            const parts = await client.parts(id)
            const tab   = parts !== null ? attachmentGroups(parts.atts).findIndex((group) => fileNameOf(parts.atts[group[0]].type) !== null) + 1 : 0
            if (tab > 0)
                setDialog((d) => d?.id === id ? { ...d, tab } : d)
            return content.length
        })
        track({ text: `${replace ? "replacing" : "uploading"} file "${name}" of task`, id }, run).then((size) => {
            setNotice(`file "${name}" ${replace ? "replaced" : "added"} (${size} bytes)`)
        }).catch((err: unknown) => {
            setNotice(`${replace ? "replacing" : "uploading"} file "${name}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  download a file of a task into the current directory (never overwriting a local file)  */
    const downloadFile = (id: string, name: string) => {
        const target = path.resolve(name)
        const run = client.fileGet(id, name).then(async (content) => {
            if (content === null)
                throw new Error("no such file")
            await fs.promises.writeFile(target, content, { flag: "wx" })
            return content.length
        })
        track({ text: `downloading file "${name}" of task`, id }, run).then((size) => {
            setNotice(`file "${name}" downloaded to "${target}" (${size} bytes)`)
        }).catch((err: unknown) => {
            const reason = (err as NodeJS.ErrnoException).code === "EEXIST" ? "local file exists already" :
                err instanceof Error ? err.message : String(err)
            setNotice(`downloading file "${name}" failed: ${reason}`)
        })
    }
    return { startFileUpload, cancelFile, fileReplace, submitFile, downloadFile }
}

