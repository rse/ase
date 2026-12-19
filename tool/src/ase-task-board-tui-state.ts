/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import fs                                     from "node:fs"
import os                                     from "node:os"
import path                                   from "node:path"

import React                                  from "react"
import open                                   from "open"
import { useApp, useWindowSize }              from "ink"

import type Log                               from "./ase-lib-log.js"
import {
    BoardState, byCreation, toneOf, busyAgents, agentsDigest, assignable, viewOrder, attachmentGroups
}                                             from "./ase-task-board-core.js"
import type { Board, Surface, SurfaceFlag, SurfaceList, SurfaceView, StoreState, AgentsState, ChatLayout } from "./ase-task-board-core.js"
import type { BoardClient, BoardModel, BoardChats } from "./ase-task-board-client.js"
import { chatButtons }                        from "./ase-chat-buttons.js"
import type * as TaskFormat                   from "./ase-task-format.js"
import { filterBoard, dropStandalone }        from "./ase-task-board-filter.js"
import { statsRanges }                        from "./ase-task-board-stats.js"
import type { Stats, StatsRange }             from "./ase-task-board-stats.js"
import { layoutGraph }                        from "./ase-task-board-graph.js"
import type { GraphLayout }                   from "./ase-task-board-graph.js"
import { flowOf, layoutFlow, flowState }      from "./ase-task-board-flow.js"
import type { Flow }                          from "./ase-task-board-flow.js"
import { fitGroups }                          from "./ase-task-board-tui-view.js"
import { dialogTabs, dialogSketchable, planLines, planDiffLines, attachmentLines, filesLines, dialogFoot } from "./ase-task-board-tui-popup.js"
import { fileNameOf, fileNameFor }            from "./ase-task-file.js"
import { pulseFrames }                        from "./ase-task-board-tui-style.js"
import { assignOptions, relocate, transferEntries, mouseReporting } from "./ase-task-board-tui-model.js"
import type { Sel, Carry, DialogState, Confirm, PromptState, AssignState, NewChatState, FileState } from "./ase-task-board-tui-model.js"
import {
    useBusy, useHitBoxes, boxAt, placesOf, useAgentsView, useBeats, usePromptActions, useEditorActions,
    useDialogContent
}                                             from "./ase-task-board-tui-hooks.js"
import { useTermPanes, paneLayout, windowLayout, dialogWidth, chatsLayout, chatsList } from "./ase-task-board-tui-term.js"
import type { TermArea, TermSize, ChatTarget } from "./ase-task-board-tui-term.js"

/*  the surface state of the terminal boards (shared with the other terminal boards
    of the project, except the view) and its persisting actions  */
const useSurface = (log: Log) => {
    const [ surface, setSurface ] = React.useState<Surface>(() => BoardState.load().tui)

    /*  take over the surface state changed by other terminal boards of the project, except
        their view, as each terminal board keeps its own view (taken from the surface on start only)  */
    React.useEffect(() => BoardState.watch(log, (state) => {
        setSurface(state.tui)
    }), [ log ])

    /*  toggle a minimized lane or a collapsed phase (resp. multiple at once) of the TUI surface  */
    const toggle = (list: SurfaceList, entry: string | string[]): void => {
        BoardState.toggle("tui", list, entry).then((state) => {
            setSurface(state.tui)
        }).catch((err: unknown) => {
            log.write("warning", `board: toggling ${list} failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  set (resp. with null reset) the height weights of lanes of the TUI surface  */
    const setHeights = (entries: Record<string, number | null>): void => {
        BoardState.setHeights("tui", entries).then((state) => {
            setSurface(state.tui)
        }).catch((err: unknown) => {
            log.write("warning", `board: resizing lanes failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  toggle a flag (task titles, key hints, or standalone tasks) of the TUI surface  */
    const toggleFlag = (flag: SurfaceFlag): void => {
        BoardState.toggleFlag("tui", flag).then((state) => {
            setSurface(state.tui)
        }).catch((err: unknown) => {
            log.write("warning", `board: toggling ${flag} failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  change the layout of the chat pane of the TUI surface  */
    const setChat = (patch: Partial<ChatLayout>): Promise<void> =>
        BoardState.setChat("tui", patch).then((state) => {
            setSurface(state.tui)
        }).catch((err: unknown) => {
            log.write("warning", `board: changing chat layout failed: ${err instanceof Error ? err.message : String(err)}`)
        })

    return { surface, toggle, setHeights, toggleFlag, setChat }
}

/*  the state of the terminal board (resp. with a task id, of the task viewer): all state,
    the derived values, and the actions, where the task store and the agent relay are
    accessed exclusively through the board API of the ASE service  */
export const useBoardState = (log: Log, client: BoardClient, initial: BoardModel, watched?: string) => {
    const { exit } = useApp()
    const { columns, rows } = useWindowSize()
    const [ all,     setAll     ] = React.useState<Board>(initial.board)
    const { surface, toggle, setHeights, toggleFlag, setChat } = useSurface(log)
    const [ view,    setView    ] = React.useState<SurfaceView>(() => watched !== undefined ? "lanes" : surface.view)
    const [ filter,  setFilter  ] = React.useState("")
    const [ typing,  setTyping  ] = React.useState(false)

    /*  the shown board: all tasks reduced onto the ones matching the filter
        query (plus, in the graph view, their direct dependencies as context,
        and optionally without the standalone tasks)  */
    const board = React.useMemo(() => {
        const found = filterBoard(all, filter, view === "graph")
        return view === "graph" && !surface.standalone ? dropStandalone(found) : found
    }, [ all, filter, view, surface.standalone ])
    const [ sel,     setSel     ] = React.useState<Sel>(() => relocate(board, { g: 0, l: 0, id: "" }, surface))
    const [ dialog,  setDialog  ] = React.useState<DialogState | null>(
        watched !== undefined ? { id: watched, tab: 0, first: 0, scrolls: {} } : null)
    const [ first,   setFirst   ] = React.useState(0)
    const [ scroll,  setScroll  ] = React.useState({ x: 0, y: 0 })
    const [ layout,  setLayout  ] = React.useState<{ board: Board, graph: GraphLayout, titles: boolean } | null>(null)
    const [ flowLayout, setFlowLayout ] = React.useState<{ key: string, graph: GraphLayout } | null>(null)
    const [ flowSel, setFlowSel ] = React.useState("")
    const followed = React.useRef("")
    const [ notice,  setNoticeText ] = React.useState<string | null>(null)
    const [ noticed, setNoticed ] = React.useState(0)
    const setNotice = React.useCallback((text: string | null) => {
        setNoticeText(text)
        if (text !== null)
            setNoticed((n) => n + 1)
    }, [])
    const [ carry,   setCarry   ] = React.useState<Carry | null>(null)
    const [ cycle,   setCycle   ] = React.useState<TaskFormat.TaskLifecycle | null>(initial.lifecycle)
    const [ confirm, setConfirm ] = React.useState<Confirm | null>(null)
    const [ transfer, setTransfer ] = React.useState<{ id: string, at: string } | null>(null)
    const [ prompt,  setPrompt  ] = React.useState<PromptState | null>(null)
    const [ assign,  setAssign  ] = React.useState<AssignState | null>(null)
    const [ newChat, setNewChat ] = React.useState<NewChatState | null>(null)
    const [ filePrompt, setFilePrompt ] = React.useState<FileState | null>(null)
    const [ chats,   setChats   ] = React.useState<BoardChats | null>(null)
    const [ online,  setOnline  ] = React.useState(false)
    const [ store,   setStore   ] = React.useState<StoreState | null>(null)
    const [ relayed, setRelayed ] = React.useState<AgentsState | null | undefined>(undefined)
    const [ stats,   setStats   ] = React.useState<Stats | null>(null)
    const [ range,   setRange   ] = React.useState<StatsRange>("total")
    const [ grow,    setGrow    ] = React.useState(false)
    const editing = React.useRef(false)

    /*  the busy popup of slow task store operations  */
    const { busy, busyTick, track } = useBusy()

    /*  the rendered boxes for the mouse hit-testing  */
    const { cardBoxes, laneBoxes, groupBoxes, headBoxes, agentBoxes, rangeBoxes, graphView, cardRef, laneRef, groupRef, headRef, agentRef, rangeRef } = useHitBoxes()

    /*  report mouse clicks while the board runs and mouse support is enabled
        (disabling it gives the regular text selection of the terminal back)  */
    const [ mouse, setMouse ] = React.useState(true)
    React.useEffect(() => {
        mouseReporting(mouse)
        return () => {
            mouseReporting(false)
        }
    }, [ mouse ])

    /*  the last left click (cell and time), for detecting double clicks  */
    const lastClick = React.useRef<{ x: number, y: number, at: number } | null>(null)

    /*  persist the shown view for the next start of the terminal board  */
    React.useEffect(() => {
        if (watched !== undefined)
            return
        BoardState.setView("tui", view).catch((err: unknown) => {
            log.write("warning", `board: persisting view failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }, [ log, view ])

    /*  auto-clear a status notice after 5 seconds (restarted by every notice, also a repeated one)  */
    React.useEffect(() => {
        if (notice === null)
            return
        const timer = setTimeout(() => {
            setNotice(null)
        }, 5 * 1000)
        return () => {
            clearTimeout(timer)
        }
    }, [ notice, noticed ])

    /*  drop a carried task if it vanished from the shown (possibly filtered) board or changed its
        status in the meantime, like in the web board  */
    React.useEffect(() => {
        if (carry !== null && board.cards.get(carry.id)?.status !== carry.from) {
            setCarry(null)
            setNotice(`moving task "${carry.id}" cancelled: task changed in the meantime`)
        }
    }, [ board, carry ])

    /*  close the transfer, assign, resp. prompt popup if its task vanished in the meantime from the
        shown (possibly filtered) board, unless the read dialog still shows it (e.g. opened via a
        dependency link), like in the web board  */
    const onBoard = (id: string) => board.cards.has(id) || (dialog?.id === id && all.cards.has(id))
    React.useEffect(() => {
        if (transfer !== null && !onBoard(transfer.id)) {
            setTransfer(null)
            setNotice(`transferring task "${transfer.id}" cancelled: task vanished in the meantime`)
        }
    }, [ all, board, dialog?.id, transfer ])
    React.useEffect(() => {
        if (assign !== null && !onBoard(assign.id)) {
            setAssign(null)
            setNotice(`assigning task "${assign.id}" cancelled: task vanished in the meantime`)
        }
    }, [ all, board, dialog?.id, assign ])
    React.useEffect(() => {
        if (prompt !== null && !onBoard(prompt.id)) {
            setPrompt(null)
            setNotice(`${prompt.request !== null ? "requesting" : "editing"} task "${prompt.id}" by prompt cancelled: task vanished in the meantime`)
        }
    }, [ all, board, dialog?.id, prompt ])

    /*  quit the task viewer once its dialog is closed, resp. with a warning once
        its task vanished (except while an edit or a task chat holds the terminal, as an edit
        follows a rename of it, and a task chat closes its dialog once it vanished)  */
    const seen = React.useRef("")
    React.useEffect(() => {
        if (watched === undefined)
            return
        if (dialog === null)
            exit()
        else if (all.cards.has(dialog.id))
            seen.current = dialog.id
        else if (seen.current === dialog.id && !editing.current) {
            log.write("warning", `board: task "${dialog.id}" no longer exists`)
            exit()
        }
    }, [ all, dialog?.id ])

    /*  remember the box of every graph node for the spatial navigation and the scrolling  */
    const places = React.useMemo(() => placesOf(layout?.graph), [ layout ])

    /*  follow the events of the service: the changes of the task storage and of the lifecycle
        mode (re-fetching the board model in the background, i.e. without the busy popup, one at a
        time, coalescing the changes meanwhile), the kind and connection state of the task store,
        and the agents passed by the agent relay (if any, else null, and undefined until known),
        where the agents view and the agent graph fall back to the lanes view without an agent
        relay, and where, outside of them, a frame of the agents is taken over only if it
        visibly changes the agents there (and not on a mere heartbeat or on new processing log
        lines), in order to not needlessly re-render the board, while the latest frame is taken
        over as soon as the agents view or the agent graph is entered, and the board chats (null
        until known); a lost connection to the service marks the task store and the agent relay
        as disconnected  */
    const viewRef   = React.useRef(view)
    viewRef.current = view
    const latest    = React.useRef<AgentsState | null | undefined>(undefined)
    React.useEffect(() => {
        let running = false
        let pending = false
        const refresh = async (): Promise<void> => {
            if (running) {
                pending = true
                return
            }
            running = true
            try {
                const model = await client.model()
                setAll(model.board)
                setCycle(model.lifecycle)
            }
            catch (err: unknown) {
                log.write("warning", `board: refresh failed: ${err instanceof Error ? err.message : String(err)}`)
            }
            finally {
                running = false
                if (pending) {
                    pending = false
                    refresh().catch(() => {})
                }
            }
        }
        const agentsOf = (next: AgentsState | null) => {
            latest.current = next
            setRelayed((prev) => viewRef.current === "agents" || viewRef.current === "flow"
                || agentsDigest(prev) !== agentsDigest(next) ? next : prev)
        }
        return client.subscribe({
            change: () => {
                refresh().catch(() => {})
            },
            store:  setStore,
            agents: agentsOf,
            chats:  setChats,
            online: (up) => {
                setOnline(up)
                if (!up) {
                    setStore((s) => s !== null ? { ...s, connected: false } : s)
                    if (latest.current !== undefined && latest.current !== null)
                        agentsOf({ ...latest.current, connected: false })
                }
            }
        })
    }, [ log, client ])
    React.useEffect(() => {
        if ((view === "agents" || view === "flow") && latest.current !== undefined)
            setRelayed(latest.current)
    }, [ view ])
    const agents  = relayed ?? null
    const working = React.useMemo(() => busyAgents(agents), [ agents ])
    React.useEffect(() => {
        if ((view === "agents" || view === "flow") && relayed === null)
            setView("lanes")
    }, [ view, relayed ])

    /*  the chats view falls back to the lanes view once it is known that the service runs no
        pseudo-terminal sessions  */
    const chatsEnabled = chats?.enabled ?? false
    React.useEffect(() => {
        if (view === "chats" && chats !== null && !chats.enabled)
            setView("lanes")
    }, [ view, chats ])

    /*  cycle (forward or backward) through the views: lanes, graph, stats, (with an agent relay)
        agents and flow, and (with pseudo-terminal sessions) chats  */
    const cycleView = (back = false): void => {
        const views = viewOrder(agents !== null, chatsEnabled)
        setView(views[(views.indexOf(view) + (back ? views.length - 1 : 1)) % views.length])
    }

    /*  the pulldown menu of the view value of the header, open while hovered (with the hovered view
        highlighted), offering the views of the cycle order for selecting one directly  */
    const [ viewMenu, setViewMenu ] = React.useState<{ hover: SurfaceView | null } | null>(null)
    const viewMenuViews = viewOrder(agents !== null, chatsEnabled)

    /*  the agent graph of the agents (with the lifecycle states placed as in the lanes), laid out
        only whenever its structure changes (and not on a mere change of the contents of its cards),
        with the selected agent card kept valid  */
    const flow    = React.useMemo((): Flow => flowOf(agents?.agents ?? [], all.groups), [ agents, all ])
    const flowKey = JSON.stringify([ [ ...flow.cards.keys() ], flow.states, flow.edges ])
    React.useEffect(() => {
        if (view !== "flow" || flowLayout?.key === flowKey)
            return
        let live = true
        layoutFlow(flow, "cell").then((g) => {
            if (live)
                setFlowLayout({ key: flowKey, graph: g })
        }).catch((err: unknown) => {
            log.write("warning", `board: agent graph layout failed: ${err instanceof Error ? err.message : String(err)}`)
        })
        return () => {
            live = false
        }
    }, [ log, view, flowKey ])
    React.useEffect(() => {
        if (!flow.cards.has(flowSel) && !flow.states.some((s) => flowState(s) === flowSel) && flow.cards.size > 0)
            setFlowSel(flow.cards.keys().next().value!)
    }, [ flow, flowSel ])
    const flowPlaces = React.useMemo(() => placesOf(flowLayout?.graph), [ flowLayout ])

    /*  fetch the statistics of the tasks matching the filter query within the time range
        whenever the statistics view is shown, the board changes, the filter query changes
        (debounced), or the time range changes, but only while the statistics view is shown
        (as each fetching loads all plans), and once known in the background, i.e. without the busy popup  */
    const statsKnown = stats !== null
    React.useEffect(() => {
        if (view !== "stats")
            return
        let live = true
        const timer = setTimeout(() => {
            const load = client.stats(filter, range)
            const run  = !statsKnown ? track({ text: "loading statistics of tasks" }, load) : load
            run.then((next) => {
                if (live)
                    setStats(next)
            }).catch((err: unknown) => {
                log.write("warning", `board: loading statistics failed: ${err instanceof Error ? err.message : String(err)}`)
            })
        }, statsKnown ? 200 : 0)
        return () => {
            live = false
            clearTimeout(timer)
        }
    }, [ log, client, all, view, filter, range ])

    /*  step the time range of the statistics to the previous or next one (without wrapping around)  */
    const stepRange = (delta: number): void => {
        const k = statsRanges.indexOf(range) + delta
        if (k >= 0 && k < statsRanges.length)
            setRange(statsRanges[k])
    }

    /*  the content of the read dialog: the plan (with its attachments) of its task
        and the file content of the attachment of its selected tab  */
    const dialogId  = dialog?.id
    const dialogTab = dialog?.tab ?? 0
    const { plan, setPlan, files } = useDialogContent({ log, client, all, dialogId, dialogTab, track })

    /*  the selected file of the files tab of the read dialog (reset for another task)  */
    const [ fileSel, setFileSel ] = React.useState(0)
    React.useEffect(() => {
        setFileSel(0)
    }, [ dialogId ])

    /*  the names of the files of the task of the read dialog (as loaded)  */
    const dialogFileNames = (id: string): string[] => {
        const parts = plan?.id === id ? plan.parts : undefined
        return parts === undefined || parts === null || parts instanceof Error ? [] :
            parts.atts.flatMap((att) => fileNameOf(att.type) ?? [])
    }

    /*  lay out the dependency graph whenever it is shown, the board changes,
        the showing of task titles is toggled, or the window width changes
        (as every task box gets a fixed quarter of the graph viewport width)  */
    const graphTitles = surface.titles
    const graphNodeW  = Math.max(12, Math.floor((columns - 6) / 4))
    React.useEffect(() => {
        if (view !== "graph")
            return
        let live = true
        layoutGraph(board, "cell", graphTitles, graphNodeW).then((g) => {
            if (live)
                setLayout({ board, graph: g, titles: graphTitles })
        }).catch((err: unknown) => {
            log.write("warning", `board: graph layout failed: ${err instanceof Error ? err.message : String(err)}`)
        })
        return () => {
            live = false
        }
    }, [ log, board, view, graphTitles, graphNodeW ])

    /*  the heights of the header, footer, and board area, and the inner board width  */
    const headH  = 3
    const footH  = surface.keys ? ([ "agents", "stats", "flow", "chats" ].includes(view) ? 5 : view === "lanes" ? 7 : 6) : 3
    const boardH = rows - headH - footH
    const innerW = columns - 2

    /*  the chat pane and the editor pane, the width of the read dialog (widened by a chat pane
        of its task beside the plan), and the areas of its body, of its panes, of the window of the
        editor pane of a new task, and of the chats view, where an editor pane runs in the read
        dialog of its task, else in its own window, and a chat pane of a board chat in the chats view  */
    const panes    = useTermPanes(log, setNotice, surface.chat, setChat)
    const dialogAt = (chat: boolean) => {
        const width = dialogWidth(columns, watched !== undefined, chat && panes.place === "beside")
        const foot  = dialogFoot(width, surface.keys, chat, watched !== undefined)
        return { width, foot, ...paneLayout(columns, rows, width, chat, panes.layout, foot) }
    }
    const inChats  = panes.chat !== null && panes.chat.target.board !== null
    const geo      = dialogAt(panes.chat !== null && !inChats)
    const chatsGeo = chatsLayout(columns, headH, boardH)
    const winArea  = windowLayout(columns, rows).body
    const inDialog = panes.editor !== null && panes.editor.id !== null && dialog?.id === panes.editor.id
    const areas    = {
        chat:   inChats ? chatsGeo.term : geo.chat?.term ?? null,
        bar:    inChats ? chatsGeo.bar  : geo.chat?.bar  ?? null,
        editor: panes.editor === null ? null : inDialog ? geo.plan : winArea
    }
    panes.areas.current = { chat: areas.chat }
    panes.modal.current = confirm !== null || transfer !== null || assign !== null || prompt !== null || newChat !== null
        || filePrompt !== null || busy !== null

    /*  the terminal size of an area, and the size of the chat pane of a task to be opened  */
    const sizeOfArea = (area: TermArea): TermSize => ({ cols: area.w, rows: area.h })
    const sizeOf     = (): TermSize => sizeOfArea(dialogAt(true).chat!.term)

    /*  resize the chat pane to its area, and suspend the chat once the read dialog of its task is
        closed (resp. shows another task)  */
    React.useEffect(() => {
        panes.resize(areas.chat !== null ? sizeOfArea(areas.chat) : null)
    })
    React.useEffect(() => {
        const task = panes.chat?.target.task ?? null
        if (task !== null && dialog?.id !== task)
            panes.closeChat()
    }, [ dialog?.id, panes.chat ])

    /*  re-enable the mouse reporting once the editor pane lost the focus, as its text area
        disables it on losing the focus  */
    React.useEffect(() => {
        if (mouse && panes.focus !== "editor")
            mouseReporting(true)
    }, [ panes.focus ])

    /*  the cursor of the program of the focused chat pane, placed on the screen (while the
        text area of the editor pane draws its cursor itself)  */
    const focusArea = panes.focused !== null ? areas[panes.focused.kind] : null
    const focusCur  = panes.focused?.term.cursor()
    const cursor    = focusArea !== null && focusCur !== undefined && focusCur.visible
        && focusCur.col < focusArea.w && focusCur.row < focusArea.h ?
        { x: focusArea.x + focusCur.col, y: focusArea.y + focusCur.row } : undefined

    /*  the actions of the plan editor (with the drafts of the texts which failed to be saved, per task)  */
    const { edit, create, hasDraft, dropDraft } = useEditorActions({ log, client, setSel, setDialog, setNotice, track, panes })

    /*  the token of the pending loading of a popup (the prompt of an edit request, resp. the users
        of the assign popup), invalidated by every later loading and every change of the popups,
        the read dialog, the selection, or the view (so a slowly loaded popup never opens over
        another one or for another task)  */
    const popupLoad = React.useRef(0)
    React.useEffect(() => {
        popupLoad.current++
    }, [ confirm, transfer, assign, prompt, filePrompt, dialog?.id, sel.id, view ])

    /*  delete a task (after its confirmation), closing its read dialog once it is gone, i.e.,
        not on a failure, like the web board (in the task viewer only once it vanished, as
        closing it quits the process), with its chat suspended first (so that the notice of the
        deletion is the last one), and its draft dropped  */
    const remove = (id: string): void => {
        track({ text: "deleting task", id }, client.remove(id)).then((existed) => {
            if (watched === undefined) {
                if (panes.chat?.target.task === id)
                    panes.closeChat()
                setDialog((d) => d?.id === id ? null : d)
            }
            dropDraft(id)
            setNotice(existed ? `task "${id}" deleted` : `task "${id}" no longer exists`)
        }).catch((err: unknown) => {
            setNotice(`deleting task "${id}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  delete a file of a task (after its confirmation)  */
    const removeFile = (id: string, name: string): void => {
        track({ text: `deleting file "${name}" of task`, id }, client.fileDelete(id, name)).then((existed) => {
            setNotice(existed ? `file "${name}" deleted` : `file "${name}" no longer exists`)
        }).catch((err: unknown) => {
            setNotice(`deleting file "${name}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  transfer a task (from its popup) to a state, where its current state cancels  */
    const transferTo = (id: string, to: string): void => {
        setTransfer(null)
        if (to === all.cards.get(id)?.status) {
            setNotice(`transferring task "${id}" cancelled`)
            return
        }
        track({ text: "moving task", id, suffix: `to ${to}` }, client.move(id, to)).then((result) => {
            setNotice(`task "${id}" moved from ${result.from} to ${result.to}`)
        }).catch((err: unknown) => {
            setNotice(`moving task "${id}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  open the assign popup of a task, prefilled with its assignee, suggesting the users of
        "project.users" (else the current user) and the assignable agents present at the agent relay  */
    const startAssign = (id: string): void => {
        const card = all.cards.get(id)
        if (card === undefined)
            return
        const token = ++popupLoad.current
        track({ text: "loading users" }, client.users()).then(({ users, self }) => {
            if (token !== popupLoad.current)
                return
            const present = (latest.current ?? agents)?.agents.filter(assignable).map((a) => a.name) ?? []
            const choices = assignOptions(users.length > 0 ? users : [ self ], present)
            setAssign({ id, name: card.assignee, typed: "", choices, self, strict: users.length > 0, focus: "name" })
        }).catch((err: unknown) => {
            setNotice(`assigning task "${id}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  assign a task (from its popup) to an assignee ("me" for the current user, and
        empty or "none" to unassign it), where an unknown assignee is assigned with a warning  */
    const assignTo = (id: string, name: string): void => {
        setAssign(null)
        const to = name.trim()
        track({ text: "assigning task", id, suffix: `to ${to === "" ? "none" : to}` }, client.assign(id, to)).then((result) => {
            setNotice(`task "${id}" assigned from "${result.from === "" ? "(nobody)" : result.from}" to "${result.to === "" ? "(nobody)" : result.to}"` +
                (result.warning !== "" ? ` -- warning: ${result.warning}` : ""))
        }).catch((err: unknown) => {
            setNotice(`assigning task "${id}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  drop a carried task onto a lane state, keeping it selected  */
    const drop = (id: string, to: string): void => {
        setCarry(null)
        track({ text: "moving task", id, suffix: `to ${to}` }, client.move(id, to)).then((result) => {
            setSel({ g: sel.g, l: sel.l, id })
            setNotice(`task "${id}" moved from ${result.from} to ${result.to}`)
        }).catch((err: unknown) => {
            setNotice(`moving task "${id}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  edit an existing task in its read dialog (opened on its plan tab, and closed again
        after the edit, unless it was already open), or create a new one (without id), where
        a draft which failed to save earlier is first offered for restoring (resp. discarding),
        like in the web board, and the editing then started with the answer  */
    const startEdit = (id: string | null, restore?: boolean) => {
        if (editing.current)
            return
        if (restore === undefined && hasDraft(id ?? "")) {
            setConfirm({ kind: "draft", id: id ?? "", yes: true })
            return
        }
        const action = id !== null ? `editing task "${id}"` : "creating task"
        const opened = id !== null && dialog?.id !== id
        if (id !== null)
            setDialog((d) => d?.id === id ? { ...d, tab: 0 } : { id, tab: 0, first: 0, scrolls: {} })
        editing.current = true
        setNotice(null)
        const run = id !== null ? edit(id, restore === true) : create(restore === true)
        run.catch((err: unknown) => {
            setNotice(`${action} failed: ${err instanceof Error ? err.message : String(err)}`)
        }).finally(() => {
            editing.current = false
            if (opened)
                setDialog(null)
        })
    }

    /*  answer the confirmation popup (true: delete resp. restore, false: cancel resp. discard,
        null: cancel), where cancelling the restoring of a draft keeps the draft  */
    const answerConfirm = (yes: boolean | null) => {
        if (confirm === null)
            return
        setConfirm(null)
        if (confirm.kind === "delete") {
            if (yes === true)
                remove(confirm.id)
            else
                setNotice(`deleting task "${confirm.id}" cancelled`)
        }
        else if (confirm.kind === "file") {
            if (yes === true)
                removeFile(confirm.id, confirm.name ?? "")
            else
                setNotice(`deleting file "${confirm.name ?? ""}" cancelled`)
        }
        else if (yes !== null)
            startEdit(confirm.id !== "" ? confirm.id : null, yes)
        else
            setNotice(`${confirm.id !== "" ? `editing task "${confirm.id}"` : "creating task"} cancelled (draft kept)`)
    }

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
        fp !== null && (fp.name !== null || dialogFileNames(fp.id).includes(fileNameFor(fp.path.trim())))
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

    /*  open the sketch of a task in the default browser (naming its URL, as the browser may not open),
        on its last page (else on a new empty page), selecting the tab of its pages  */
    const startSketch = (id: string) => {
        const opened = client.sketchOpen(id).then(async ({ url, tab }) => {
            if (tab > 0)
                setDialog((d) => d?.id === id ? { ...d, tab } : d)
            await open(url).catch(() => {
                throw new Error(`cannot open browser, please visit ${url}`)
            })
            return url
        })
        track({ text: "opening sketch of task", id }, opened).then((url) => {
            setNotice(`sketch of task "${id}" opened in the browser (${url})`)
        }).catch((err: unknown) => {
            setNotice(`opening sketch of task "${id}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  open the chat pane of a task in its read dialog (resp. suspend the chat of an open one)  */
    const startChat = (id: string) => {
        if (panes.chat?.target.task === id) {
            panes.closeChat()
            return
        }
        if (dialog?.id !== id)
            setDialog({ id, tab: 0, first: 0, scrolls: {} })
        setNotice(null)
        panes.openChat({
            start:   (size) => client.chatStart(id, size),
            label:   `chat about task "${id}"`,
            restart: "x closes the chat, x again restarts it",
            task:    id,
            board:   null,
            buttons: chatButtons,
            place:   true
        }, sizeOf()).catch((err: unknown) => {
            setNotice(`chatting about task "${id}" failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  the board chat shown in the chats view (else empty), and the last one shown (shown again by
        "x", resp. on entering the chats view, if it still runs)  */
    const chatShown = panes.chat?.target.board ?? ""
    const chatLast  = React.useRef("")
    if (chatShown !== "")
        chatLast.current = chatShown

    /*  show the board chat of a name in the chats view (resp. focus it, if shown already and not
        to be restarted after its end), starting it unless it runs already, always with Claude,
        and with only the button exiting it, like the web board  */
    const showBoardChat = (name: string, focus: boolean, restart = false) => {
        if (chatShown === name && !(restart && panes.chat?.ended === true)) {
            if (focus)
                panes.setFocus("chat")
            return
        }
        const target: ChatTarget = {
            start:   (size) => client.boardChatStart(name, size),
            label:   `board chat "${name}"`,
            restart: "x closes the chat, x again restarts it",
            task:    null,
            board:   name,
            buttons: chatButtons.filter((button) => button.id === "exit" || button.id === "esc"),
            place:   false
        }
        setNotice(null)
        panes.openChat(target, sizeOfArea(chatsGeo.term), focus).then(() => {
            /*  suspend the board chat again, if the chats view was left while it was opened  */
            if (viewRef.current !== "chats")
                panes.closeChat()
        }).catch((err: unknown) => {
            setNotice(`starting ${target.label} failed: ${err instanceof Error ? err.message : String(err)}`)
        })
    }

    /*  show the previous (resp. next) board chat of the tabs of the chats view (staying on the
        first resp. last one), without focusing it  */
    const selectBoardChat = (step: -1 | 1) => {
        const list = chatsList(chats?.names ?? [], chatShown)
        if (list.length === 0) {
            setNotice("no board chat running: n starts one")
            return
        }
        const i = list.indexOf(chatShown)
        showBoardChat(list[i < 0 ? (step > 0 ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, i + step))], false)
    }

    /*  suspend the shown board chat, resp. show and focus the last shown one (restarting it, if it
        ended), else the first running one  */
    const toggleBoardChat = () => {
        const names = chats?.names ?? []
        if (chatShown !== "")
            panes.closeChat()
        else if (chatLast.current !== "" || names.length > 0)
            showBoardChat(chatLast.current !== "" ? chatLast.current : names[0], true)
        else
            setNotice("no board chat running: n starts one")
    }

    /*  focus the shown board chat, resp. show and focus one (see "toggleBoardChat")  */
    const focusBoardChat = () => {
        if (chatShown !== "")
            panes.setFocus("chat")
        else
            toggleBoardChat()
    }

    /*  open, cancel, and submit the new chat popup, where submitting starts the board chat of its
        name (resp. shows it, if it runs already), and the service refuses an invalid name  */
    const startNewChat = () => {
        setNewChat({ name: "", focus: "name" })
    }
    const cancelNewChat = () => {
        setNewChat(null)
        setNotice("starting a board chat cancelled")
    }
    const submitNewChat = () => {
        const name = newChat?.name.trim() ?? ""
        if (name === "") {
            setNewChat({ name: "", focus: "name" })
            setNotice("starting a board chat needs its name")
            return
        }
        setNewChat(null)
        const running = chats?.names.includes(name) ?? false
        showBoardChat(name, true, true)
        setNotice(running ? `board chat "${name}" shown` : `starting board chat "${name}"`)
    }

    /*  suspend the shown board chat on leaving the chats view, and on entering it (resp. once the
        board chats are known), show the last shown board chat (else the first one), if it still
        runs, without focusing it  */
    const entered = React.useRef(false)
    React.useEffect(() => {
        if (view !== "chats") {
            entered.current = false
            if (chatShown !== "")
                panes.closeChat()
            return
        }
        if (entered.current || chats === null || !chats.enabled)
            return
        entered.current = true
        const name = chats.names.includes(chatLast.current) ? chatLast.current : chats.names[0]
        if (name !== undefined && panes.chat === null)
            showBoardChat(name, false)
    }, [ view, chats ])

    /*  the actions of the prompt popup (with the drafts of its prompts and requests, per task)  */
    const { startPrompt, startRequest, cancelPrompt, submitPrompt } =
        usePromptActions({ client, all, cycle, agents, prompt, setPrompt, setNotice, track, promptLoad: popupLoad })

    /*  keep the selection valid on every board, surface, or view change
        (the graph view shows all nodes, so it ignores minimized lanes and collapsed phases)  */
    React.useEffect(() => {
        setSel((s) => relocate(board, s, view === "graph" ? { ...surface, minimized: [], collapsed: [] } : surface))
    }, [ board, surface, view ])

    /*  the selected lane is grown to the full board only while it is neither
        minimized nor within a collapsed phase (else it shrinks back for good)  */
    const growable = board.groups[sel.g] !== undefined
        && !surface.collapsed.includes(board.groups[sel.g].title)
        && !surface.minimized.includes(board.groups[sel.g].lanes[sel.l]?.status ?? "")
    const grown    = grow && growable
    React.useEffect(() => {
        if (grow && !growable)
            setGrow(false)
    }, [ grow, growable ])

    /*  the agents view: its agents, the selected one, and the scrolled processing log of the latter  */
    const { agentList, agentIdx, agent, agentOp, logLines, logH, logFirst, logMax, selectAgent, scrollLog, focusAgent } =
        useAgentsView(agents, columns, boardH)

    /*  the tabs of the read dialog, the lines of its selected tab (clamped to
        the existing tabs, and wrapped to the text width of its plan), and the maximum
        scroll offset of these lines  */
    const dialogW     = geo.width
    const dialogTxtW  = Math.max(1, geo.plan.w - 3)
    const dialogBodyH = geo.plan.h
    const dialogParts = dialog !== null && plan?.id === dialog.id ? plan.parts : undefined
    const tabLabels   = dialogTabs(dialogParts)
    const sketchable  = dialogSketchable(dialogParts)
    const dialogSel   = Math.min(dialogTab, tabLabels.length - 1)
    const dialogAtts  = dialogSel > 0 && dialogParts !== undefined && dialogParts !== null && !(dialogParts instanceof Error) ?
        attachmentGroups(dialogParts.atts)[dialogSel - 1]?.map((n) => dialogParts.atts[n]) : undefined
    const planDiff    = React.useMemo(() => plan?.before !== undefined ?
        planDiffLines(plan.before, plan.parts, plan.id, dialogTxtW) : null, [ plan, dialogTxtW ])
    const dialogDiff  = planDiff !== null && dialogSel === 0 && plan?.id === dialog?.id
    const filesShown  = dialogAtts !== undefined && dialogAtts.length > 0 && fileNameOf(dialogAtts[0].type) !== null
    const fileCount   = filesShown ? dialogAtts.length : 0
    const fileAt      = Math.max(0, Math.min(fileSel, fileCount - 1))
    const dialogLines = dialog === null ? [] : filesShown ? filesLines(dialogAtts, fileAt, dialogTxtW) : dialogAtts !== undefined ?
        dialogAtts.flatMap((att, k) => [ ...(k > 0 ? [ { text: "" } ] : []),
            ...attachmentLines(att, files.get(`${dialog.id}:${dialogSel}`), dialogTxtW) ]) :
        dialogDiff ? planDiff : planLines(dialogParts, dialog.id, dialogTxtW)
    const fileName    = filesShown ? fileNameOf(dialogAtts[fileAt].type) : null
    const dialogMax   = Math.max(0, dialogLines.length - dialogBodyH)

    /*  drop the diff of the last change from the read dialog, so just the latest state remains  */
    const clearDiff = () => {
        setPlan((prev) => prev !== null ? { ...prev, before: undefined } : prev)
    }

    /*  the entries of the transfer popup of its (still existing) task  */
    const transferCard = transfer !== null ? all.cards.get(transfer.id) : undefined
    const transferList = transferCard !== undefined && cycle !== null ? transferEntries(all, cycle, transferCard) : []

    /*  scroll the selected tab of the read dialog  */
    const dialogScroll = (delta: number) => {
        if (dialog === null)
            return
        const scroll = Math.max(0, Math.min(dialogMax, (dialog.scrolls[dialogSel] ?? 0) + delta))
        setDialog({ ...dialog, scrolls: { ...dialog.scrolls, [dialogSel]: scroll } })
    }

    /*  select the previous resp. next file of the files tab of the read dialog, scrolling its row
        (behind the two heading lines) into view  */
    const selectFile = (delta: number) => {
        if (dialog === null || fileCount === 0)
            return
        const k    = Math.max(0, Math.min(fileCount - 1, fileAt + delta))
        const row  = k + 2
        const s    = dialog.scrolls[dialogSel] ?? 0
        const next = row < s ? row : row >= s + dialogBodyH ? row - dialogBodyH + 1 : s
        setFileSel(k)
        if (next !== s)
            setDialog({ ...dialog, scrolls: { ...dialog.scrolls, [dialogSel]: next } })
    }

    /*  determine the visible groups, following the selection
        (storing the derived state during rendering is idempotent)  */
    let fit = fitGroups(board.groups, surface.collapsed, Math.min(first, board.groups.length - 1), innerW)
    while (sel.g < fit.first)
        fit = fitGroups(board.groups, surface.collapsed, fit.first - 1, innerW)
    while (sel.g > fit.last && fit.first < board.groups.length - 1)
        fit = fitGroups(board.groups, surface.collapsed, fit.first + 1, innerW)
    if (fit.first !== first)
        setFirst(fit.first)

    /*  scroll the viewport of the graph (resp. the agent graph) so the box of the selected node
        stays visible, with the rows of a surrounding group frame (padding) above and below it,
        where the agent graph follows its selection only once per change of it, as its viewport
        can also be scrolled freely (to its state boxes, which are not selectable)  */
    const viewH  = boardH - 2
    const viewW  = innerW - 4
    let   { x, y } = scroll
    const box    = view === "graph" ? places.get(sel.id) : view === "flow" ? flowPlaces.get(flowSel) : undefined
    const graph  = view === "graph" ? layout?.graph : view === "flow" ? flowLayout?.graph : undefined
    const height = graph?.height
    const follow = `${view}:${flowSel}`
    if (box !== undefined && height !== undefined && (view !== "flow" || followed.current !== follow)) {
        const top    = Math.max(0, box.top - 2)
        const bottom = Math.min(height, box.bottom + 1)
        if (top < y)                       y = top
        if (bottom > y + viewH - 1)        y = bottom - viewH + 1
        if (box.bl < x)                    x = Math.max(0, box.bl - 2)
        if (box.br > x + viewW - 1)        x = box.br - viewW + 3
        if (view === "flow")
            followed.current = follow
    }
    if (view !== "flow")
        followed.current = ""

    /*  keep the viewport within the bounds of the shown graph, as the scroll position is shared
        by both graphs (and else, a position carried over from the other one may show only its tail)  */
    if (graph !== undefined) {
        x = Math.max(0, Math.min(Math.max(0, graph.width  + 2 - viewW), x))
        y = Math.max(0, Math.min(Math.max(0, graph.height + 1 - viewH), y))
    }
    if (x !== scroll.x || y !== scroll.y)
        setScroll({ x, y })

    /*  scroll the viewport of the agent graph freely (within its bounds)  */
    const scrollFlow = (dx: number, dy: number): void => {
        const g = flowLayout?.graph
        if (g === undefined)
            return
        setScroll((s) => ({
            x: Math.max(0, Math.min(Math.max(0, g.width  + 2 - viewW), s.x + dx)),
            y: Math.max(0, Math.min(Math.max(0, g.height + 1 - viewH), s.y + dy))
        }))
    }

    /*  the graph navigation order: by level, then by creation time  */
    const nodes = React.useMemo(() => [ ...board.cards.values() ].sort((a, b) =>
        board.levels.get(a.id)! - board.levels.get(b.id)! || byCreation(a, b)), [ board ])

    /*  the board is dimmed while a dialog or popup is shown (incl. the busy popup)  */
    const dim = dialog !== null || confirm !== null || transfer !== null || assign !== null || prompt !== null || newChat !== null
        || filePrompt !== null || busy !== null || panes.editor !== null

    /*  pulse the tasks of active lanes (or the active nodes of the graph, or the busy agents), but only while
        any of them (or its pulse) is actually visible, in order to not needlessly re-render the board  */
    const shown      = grown ? [ { ...board.groups[sel.g], lanes: [ board.groups[sel.g].lanes[sel.l] ] } ] : board.groups.slice(fit.first, fit.last + 1)
    const agentsBusy = (view === "agents" && agentList.some((a) => a.state === "busy"))
        || (view === "flow" && flowLayout !== null && [ ...flowLayout.graph.nodes.values() ].some((n) => flow.cards.get(n.id)?.busy === true
            && n.y >= y && n.y < y + viewH && n.x + n.w - 3 >= x && n.x + n.w - 3 < x + viewW))
    const pulsing    = !dim && (agentsBusy || (view === "lanes" ?
        shown.some((g) => !surface.collapsed.includes(g.title)
            && g.lanes.some((l) => l.active && !surface.minimized.includes(l.status) && (board.lanes.get(l.status)?.length ?? 0) > 0)) :
        view === "graph" && layout !== null && [ ...layout.graph.nodes.values() ].some((n) => !layout.board.context.has(n.id)
            && toneOf(layout.board, layout.board.cards.get(n.id)!) === "active"
            && n.y >= y && n.y < y + viewH && n.x + n.w - 3 >= x && n.x + n.w - 3 < x + viewW)))
    const [ pulseTick, setPulseTick ] = React.useState(0)
    React.useEffect(() => {
        if (!pulsing)
            return
        const timer = setInterval(() => {
            setPulseTick((n) => (n + 1) % pulseFrames.length)
        }, 250)
        return () => {
            clearInterval(timer)
        }
    }, [ pulsing ])
    const pulse = pulsing ? pulseTick : -1

    /*  the wall-clock and the heartbeats of the agents (for the agents view and the agent graph)  */
    const { now, beatOf } = useBeats(agents, view)

    return {
        log, exit, watched, columns, rows, all, board, surface, view, setView, filter, setFilter, typing, setTyping,
        sel, setSel, dialog, setDialog, scroll, layout, notice, setNotice, carry, setCarry, cycle,
        confirm, setConfirm, answerConfirm, transfer, setTransfer, assign, setAssign, prompt, setPrompt, mouse, setMouse, lastClick, grown, setGrow,
        cardBoxes, laneBoxes, groupBoxes, headBoxes, agentBoxes, rangeBoxes, cardRef, laneRef, groupRef, headRef, agentRef, rangeRef, boxAt, graphView,
        places, graphTitles, boardH, dialogW, dialogBodyH, tabLabels, sketchable, dialogSel, dialogLines, dialogScroll, dialogDiff, clearDiff,
        panes, geo, areas, inDialog, cursor,
        transferCard, transferList, fit, viewH, viewW, x, y, nodes, dim, pulse, now, beatOf, online, store, busy, busyTick,
        agents, working, cycleView, viewMenu, setViewMenu, viewMenuViews, agentList, agentIdx, agent, agentOp, logLines, logH, logFirst, logMax, selectAgent, scrollLog, stats, range, setRange, stepRange,
        flow, flowLayout, flowSel, setFlowSel, flowPlaces, focusAgent, scrollFlow,
        toggle, toggleFlag, setHeights, startEdit, startChat, startSketch, startPrompt, startRequest, cancelPrompt, submitPrompt, remove, transferTo,
        startAssign, assignTo, drop,
        chats, chatsEnabled, chatShown, chatsGeo, showBoardChat, selectBoardChat, toggleBoardChat, focusBoardChat,
        newChat, setNewChat, startNewChat, cancelNewChat, submitNewChat,
        filePrompt, setFilePrompt, startFileUpload, cancelFile, submitFile, fileReplace, downloadFile,
        filesShown, fileName, selectFile
    }
}

/*  the state of the terminal board, as shared by its controller and view  */
export type BoardCtx = ReturnType<typeof useBoardState>

