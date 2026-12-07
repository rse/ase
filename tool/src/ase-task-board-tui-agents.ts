/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import React                                  from "react"
import { Box, Text }                          from "ink"

import { clampLines, agentLabel, agentUser, agentUptime, agentUsage, agentDuration, viewCycleHint } from "./ase-task-board-core.js"
import type { AgentsState }                   from "./ase-task-board-core.js"
import type { AgentPresence }                 from "./ase-agent-relay-core.js"
import { h, clean, keysHint }                 from "./ase-task-board-tui-view.js"
import { agentLogLines, agentLogKey }         from "./ase-task-board-tui-popup.js"
import type { BoardCtx }                      from "./ase-task-board-tui-state.js"
import { palette, cx, pulseFrames }           from "./ase-task-board-tui-style.js"

/*  the agents view of the terminal board: its layout helpers, its state hook, and its rendering  */

/*  the width of the master list (incl. its frame) and the height of an agent card of the agents view,
    and the height of its panes with the process and accounting of the selected agent (incl. their frames)  */
const AGENT_W = 36
const AGENT_H = 6
export const AGENT_INFO_H = 6

/*  the inner width of the detail view of the agents view on a screen width (without the side paddings
    of the screen, the frame and its left padding, the master list, the gap between the master list
    and the detail view, and the always reserved scroll bar)  */
export const agentLogWidth = (columns: number): number =>
    Math.max(10, columns - 2 - AGENT_W - 1 - 3 - 2)

/*  the pane with the operation of the selected agent of the agents view on a screen width: its
    name and title on its first line and its description, word-wrapped onto the inner width of the
    pane (the one of the detail view plus the scroll bar, minus the right padding) and clamped to at
    most six lines, and the height of this pane (incl. its frame)  */
export type AgentOp = { name: string, title: string, desc: string[] }
export const agentOpLines = (agent: AgentPresence | undefined, columns: number): AgentOp => ({
    name:  clean(agent?.name ?? ""),
    title: clean(agent?.title ?? ""),
    desc:  clampLines(clean(agent?.description ?? ""), agentLogWidth(columns) + 1, 6)
})
export const agentOpHeight = (op: AgentOp): number =>
    2 + 1 + op.desc.length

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

/*  render the agents view: on the left the framed master list "agents" of the agents as vertically
    aligned cards (name and state, kind and mode of operation, and the ids of the tasks it is
    busy with, inversely with the task icon, else "none (waiting)"), scrolled to keep the selected agent visible, and on
    the right (taking the remaining width) the framed pane of the operation of the selected agent (its
    name inversely with the agent icon, its title in bold, and its description), below it two equally wide framed panes of the selected agent
    (in accent color, like the efficiency of the statistics view): its process (host, process id,
    user name and id, and working directory, cut at its start) and its accounting (uptime, age of its
    heartbeat, and total and last usage of the agent tool), and below them the framed detail view "agent log" with the recent processing log of
    the selected agent, scrolled to the bottom unless scrolled up, and with the scroll position
    overlaid onto its frame  */
export const renderAgents = (ctx: BoardCtx) => {
    const { agents, agentList, agentIdx, agent, agentOp, logLines, logH, logFirst, logMax, boardH, dim, mouse, pulse, now, beatOf, agentRef } = ctx
    /*  the visible agent cards, where a line is reserved for the indicator of the hidden ones (like in the lanes)  */
    const room  = boardH - 2
    const all   = Math.max(1, Math.floor(room / AGENT_H))
    const fit   = agentList.length > all ? Math.max(1, Math.floor((room - 1) / AGENT_H)) : all
    const first = Math.max(0, Math.min(agentIdx - fit + 1, agentList.length - fit))
    const above = first
    const below = Math.max(0, agentList.length - first - fit)
    const empty = agents === null || !agents.connected ? "agent relay unreachable — reconnecting …" : "no agents running"
    const title = (text: string, accent = false) => h(Box, { key: "title", position: "absolute", top: 0, left: 0, width: "100%", justifyContent: "center" },
        h(Text, { ...cx(accent ? "accent" : "dim", dim && "dimmed"), wrap: "truncate" }, "[ ", h(Text, cx("bold"), text), " ]"))

    /*  the master list, where the top border of a card carries on its right side (like the
        task cards of the active lanes) the pulse of a busy agent, resp. the circle of a waiting one,
        and the top right corner inside the card carries the heart of the agent (filled for a
        second after each received heartbeat, else empty)  */
    const cardW = AGENT_W - 4
    const card  = (a: AgentPresence, n: number) => {
        const on    = n === agentIdx && !dim
        const tint  = on ? palette.signal : a.state === "busy" ? palette.accent : palette.normal
        const label = (text: string) => text.padEnd(6)
        const val   = (text: string) => h(Text, { bold: true }, text)
        const mode  = typeof a.mode === "string" && a.mode !== "" ? clean(a.mode) : "none"
        const [ cl, cm, cr ] = on ? [ "┏", "━", "┓" ] : [ "┌", "─", "┐" ]
        const mark  = a.state !== "busy" ? "○" : pulse >= 0 ? pulseFrames[pulse] : pulseFrames[0]
        return h(Box, { key: a.id, ref: agentRef(a.id), width: cardW, height: AGENT_H, flexShrink: 0, flexDirection: "column" },
            h(Text, { color: tint, dimColor: dim, wrap: "truncate" }, cl + cm.repeat(Math.max(0, cardW - 4)) + mark + cm + cr),
            h(Box, {
                height: AGENT_H - 1, flexDirection: "column", paddingX: 1,
                borderStyle: on ? "bold" : "single", borderTop: false, borderColor: tint, borderDimColor: dim
            },
            h(Box, { flexDirection: "row" },
                h(Box, { flexGrow: 1, flexShrink: 1 },
                    h(Text, { wrap: "truncate" }, h(Text, { ...cx("badge"), color: tint, dimColor: dim }, ` ⚉ ${clean(a.name)} `))),
                h(Box, { flexShrink: 0, marginLeft: 1 },
                    h(Text, { color: tint, dimColor: dim }, beatOf(a.id) ? "♥" : "♡"))),
            h(Text, { color: tint, dimColor: dim, wrap: "truncate" }, label("kind:"), val(clean(a.kind))),
            h(Text, { color: tint, dimColor: dim, wrap: "truncate" }, label("mode:"), val(mode)),
            h(Text, { color: tint, dimColor: dim, wrap: "truncate" }, label("task:"), ...(a.tasks.length === 0 ? [ val("none (waiting)") ] :
                a.tasks.flatMap((id, k) => [ k > 0 ? " " : "", h(Text, { key: id, ...cx("badge"), color: tint, dimColor: dim }, ` ≡ ${clean(id)} `) ])))))
    }

    /*  the space left besides the fully visible cards is filled by a partially visible
        card (like in the lanes), cut at its top above them if scrolled, else cut at its bottom below them  */
    const part  = above > 0 || below > 0 ? room - 1 - fit * AGENT_H : 0
    const clip  = (n: number, cut: "top" | "bottom") => h(Box, {
        key: `part-${cut}`, height: part, flexShrink: 0, overflow: "hidden", flexDirection: "column",
        justifyContent: cut === "top" ? "flex-end" : "flex-start"
    }, card(agentList[n], n))
    const cards = [
        ...(part > 0 && above > 0 ? [ clip(first - 1, "top") ] : []),
        ...agentList.slice(first, first + fit).map((a, i) => card(a, first + i)),
        ...(part > 0 && above === 0 && below > 0 ? [ clip(first + fit, "bottom") ] : [])
    ]
    const master = h(Box, { key: "master", width: AGENT_W, height: boardH, flexShrink: 0 },
        h(Box, { paddingX: 1, ...cx("grow", "column", "frame", "border-dim", dim && "border-dimmed") },
            ...(cards.length > 0 ? cards : [ h(Text, { key: "empty", ...cx("dim", dim && "dimmed") }, empty) ]),

            /*  the centered indicator of the hidden agent cards, pushed to the bottom by a growing spacer  */
            ...(above > 0 || below > 0 ? [ h(Box, { key: "spacer", flexGrow: 1 }),
                h(Box, { key: "more", justifyContent: "center" },
                    h(Text, cx("dim", dim && "dimmed"),
                        [ ...(above > 0 ? [ `△ ${above}` ] : []), ...(below > 0 ? [ `▽ ${below}` ] : []) ].join(" "))) ] : [])),
        title("Agents"))

    /*  the detail view, with a vertical scroll bar directly at its right border (like the read dialog)  */
    const lines  = logLines.slice(logFirst, logFirst + logH)
    const thumbH = Math.max(1, Math.round(logH * Math.min(1, logH / Math.max(1, logLines.length))))
    const thumbY = logMax === 0 ? 0 : Math.round((logH - thumbH) * logFirst / logMax)
    const field  = (name: string, value: string, width: number, wrap: "truncate" | "truncate-start" = "truncate") =>
        h(Box, { key: name },
            h(Box, { flexShrink: 0 },
                h(Text, cx("accent", dim && "dimmed"), name.padEnd(width))),
            h(Box, { flexGrow: 1, flexShrink: 1 },
                h(Text, { ...cx("accent", "bold", dim && "dimmed"), wrap }, value)))
    const pane   = (key: string, text: string, fields: (a: AgentPresence) => ReturnType<typeof field>[], first = false, accent = false) =>
        h(Box, { key, flexGrow: 1, flexBasis: 0, marginLeft: first ? 0 : 1 },
            h(Box, { paddingX: 1, ...cx("grow", "column", "frame", accent ? "border-accent" : "border-dim", dim && "border-dimmed") },
                ...(agent === undefined ? [ h(Text, { key: "none", ...cx("dim", "truncate", dim && "dimmed") }, empty) ] : fields(agent))),
            title(text, accent))
    const op     = h(Box, { key: "op", height: agentOpHeight(agentOp), flexShrink: 0 },
        pane("operation", "Operation", () => [
            h(Text, { key: "title", ...cx("normal", "truncate", dim && "dimmed") },
                h(Text, cx("normal", "badge", dim && "dimmed"), ` ⚉ ${agentOp.name} `), " ",
                agentOp.title !== "" ? h(Text, cx("bold"), agentOp.title) :
                    agentOp.desc.length === 0 ? h(Text, cx("dim"), "(no operation title and description)") : ""),
            ...agentOp.desc.map((line, i) => h(Text, { key: `desc-${i}`, ...cx("normal", "truncate", dim && "dimmed") }, line)) ], true))
    const info   = h(Box, { key: "info", height: AGENT_INFO_H, flexShrink: 0 },
        pane("process", "Process", (a) => [
            field("host:",              clean(a.host), 6),
            field("pid:",               String(a.pid), 6),
            field("uid:",               clean(agentUser(a)), 6),
            field("cwd:",               clean(a.cwd ?? "n/a"), 6, "truncate-start") ], true, true),
        pane("accounting", "Accounting", (a) => [
            field("uptime:",            agentUptime(a), 18),
            field("heartbeat:",         `${agentDuration(now - a.beat)} ago`, 18),
            field("usage (total):",     agentUsage(a.usage?.total), 18),
            field("usage (last job):",  agentUsage(a.usage?.last), 18) ], false, true))
    const log    = h(Box, { key: "log", flexGrow: 1 },
        h(Box, { paddingLeft: 1, ...cx("grow", "column", "frame", "border-dim", dim && "border-dimmed") },
            ...(agent === undefined ? [ h(Text, { key: "none", ...cx("dim", dim && "dimmed") }, empty) ] :
                lines.length === 0 ? [ h(Text, { key: "none", ...cx("dim", dim && "dimmed") }, "(no processing log lines yet)") ] :
                    lines.map((line, i) => h(Box, { key: logFirst + i },
                        h(Box, { flexGrow: 1, flexShrink: 1 },
                            h(Text, cx("truncate", dim && "dimmed"),
                                h(Text, cx("normal", dim && "dimmed"), line.prefix),
                                ...(line.task !== "" ? [ h(Text, cx(line.tone, "badge", dim && "dimmed"), ` ≡ ${line.task} `), " " ] : []),
                                h(Text, cx(line.tone, dim && "dimmed"), line.level),
                                h(Text, cx(line.tone, dim && "dimmed"), line.text))),
                        h(Text, cx("signal", dim && "dimmed"),
                            logLines.length <= logH ? "  " : i >= thumbY && i < thumbY + thumbH ? " █" : " ░"))))),
        title("Recent Log Entries"),
        ...(agent !== undefined ? [ h(Box, { key: "pos", position: "absolute", bottom: 0, right: 2 },
            h(Text, cx("dim", dim && "dimmed"), logLines.length <= logH ? `[ ${logLines.length} lines ]` :
                `[ lines ${logFirst + 1}–${logFirst + lines.length} of ${logLines.length} · ${logFirst >= logMax ? "following" : "scrolled"} ]`)) ] : []))
    const detail = h(Box, { key: "detail", flexGrow: 1, height: boardH, marginLeft: 1, flexDirection: "column" }, op, info, log)
    return [
        h(Box, { key: "agents", height: boardH, paddingX: 1 }, master, detail),
        h(Box, { key: "info", ...cx("bar") },
            h(Text, cx("hint", "truncate", dim && "dimmed"), keysHint(ctx.surface, agent === undefined ? " " : [
                "agent: ",    h(Text, { key: "agent",  ...cx("bold") }, clean(agentLabel(agent))),
                ...(agentOp.title !== "" ? [
                    " · operation: ", h(Text, { key: "op", ...cx("bold") }, agentOp.title) ] : []) ]))),
        h(Box, { key: "keys1", ...cx("bar") },
            h(Text, cx("hint", dim && "dimmed"),
                "↑/↓/Left-Click: select agent · ⇈/⇊/⇱/⇲: page/top/bottom agent log · ⇧↑/⇧↓/Mouse-Wheel: scroll agent log")),
        h(Box, { key: "keys2", ...cx("bar") },
            h(Text, cx("hint", dim && "dimmed"),
                `v/V: ${viewCycleHint("agents", agents !== null, ctx.chatsEnabled)} · M: ${mouse ? "disable" : "enable"} mouse · ?: hide key hints · q: quit`))
    ]
}
