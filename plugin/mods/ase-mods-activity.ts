/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  Claude Code function hooks module ("mod", EARLY ACCESS):
    Activity pane: hides the bookkeeping of the skills in the transcript (the
    status lines and the successful calls of the own tools), and shows it on
    request in a pane beside the transcript.  */

import type { Elements, RenderElement } from "claude-code"

/*  the command toggling the pane, and the id of the pane  */
export const COMMAND = {
    name:         "ase-mods-activity",
    description:  "ASE: show resp. hide the bookkeeping of the skills in a pane",
    argumentHint: "",
    immediate:    true
} as const
export const PANE = "ase-activity"

/*  the status line of a skill, what always stays visible, and what is bookkeeping
    (where the hints of the level "minimal" stay visible, as they are essential)  */
const LINE   = /^\s*(?:>\s*)?⧉ \*{0,2}ASE\*{0,2}:/
const KEEP   = /\b(?:ERROR|WARNING|NOTICE|VERDICT)\b/
const STATUS = "skill (?:started|finished)|plan (?:loaded|saved|preserved|generated|finalized)|" +
    "(?:task|topic|instruction) given|task (?:switched|allocated)|command executing|staging|issue retrieved|" +
    "session located|.*hand-off to .*"
const HIDE   = new RegExp(`▷ hint \\[(?:normal|verbose)\\]|✦ purpose:|▶ options:|◎ objective:|▶ status: (?:${STATUS})|◉ task: .*\\((?:updated|unchanged)\\)`)

/*  the tools which are pure bookkeeping  */
const TOOLS  = /^mcp__(?:plugin_ase_ase|ase)__ase_(?!mods_)/

type Call = { tool_use_id?: string, tool: string, input: unknown, isErrored: boolean, isInterrupted: boolean }

/*  whether a tool call is bookkeeping: a call or loading of an own tool, or an own skill  */
const plumbing = (call: Call): boolean => {
    if (call.isErrored || call.isInterrupted)
        return false
    const input = (typeof call.input === "object" && call.input !== null ? call.input : {}) as Record<string, unknown>
    return TOOLS.test(call.tool)
        || (call.tool === "ToolSearch" && /^select:mcp__(?:plugin_ase_ase|ase)__[^,]+(?:,mcp__(?:plugin_ase_ase|ase)__[^,]+)*$/
            .test(String(input.query)))
        || (call.tool === "Skill" && (input.skill === undefined || /^ase:/.test(String(input.skill))))
}

/*  split a message into its visible text and its hidden status lines, where
    a status line extends to its next blank or status line  */
export const split = (text: string): { shown: string, hidden: string[] } => {
    const shown: string[]  = []
    const hidden: string[] = []
    let fence = false
    let drop  = false
    for (const line of text.split("\n")) {
        if (/^\s*(?:```|~~~)/.test(line))
            fence = !fence
        const plain = line.replace(/\*/g, "")
        if (!fence && LINE.test(line))
            drop = HIDE.test(plain) && !KEEP.test(plain)
        else if (fence || line.trim() === "" || /^[╭│╰]/.test(line))
            drop = false
        if (drop)
            hidden.push(plain.replace(/`/g, "").trim())
        else if (line.trim() !== "" || (shown[shown.length - 1] ?? "").trim() !== "")
            shown.push(line)
    }
    return { shown: shown.join("\n").trimEnd(), hidden }
}

/*  the activity pane  */
export const modActivity = () => {
    /*  the hidden activities by the id of their row, in the order of their appearance  */
    const log = new Map<string, string[]>()

    /*  whether a skill is active in the current turn  */
    let active = false

    /*  note the activities of a row  */
    const note = (id: string, lines: string[]) => {
        if (lines.length > 0) {
            active = true
            log.set(id, lines)
        }
    }

    /*  the text of a summarized thought to show: none while a skill is active  */
    const thought = (id: string, text: string): string => {
        if (!active && !log.has(id))
            return text
        note(id, [ `  thought: ${text}` ])
        return ""
    }

    /*  the text of a message to show  */
    const message = (id: string, text: string): string => {
        const { shown, hidden } = split(text)
        note(id, hidden)
        return hidden.length > 0 ? shown : text
    }

    /*  whether to hide the calls of a row  */
    const calls = (id: string, list: readonly Call[], expanded: boolean): boolean => {
        if (expanded || list.length === 0 || !list.every(plumbing))
            return false
        note(list[0]?.tool_use_id ?? id, list.map((call) => {
            const input = call.input as { skill?: string, args?: string } | undefined
            return call.tool === "Skill" ? `→ skill: ${input?.skill ?? ""} ${input?.args ?? ""}`.trimEnd()
                : `  tool: ${call.tool.replace(/^.*__/, "")}`
        }))
        return true
    }

    /*  draw the pane  */
    const pane = (ui: Elements["terminal"]): RenderElement => {
        const lines = [ ...log.values() ].flat()
        return ui.Box({ flexDirection: "column", children: [
            ui.Text({ bold: true, children: `⧉ ASE: Activity (${lines.length})` }),
            ui.Box({ flexDirection: "column", overflowY: "scroll", children:
                lines.map((line) => ui.Text({ dimColor: true, children: line.replace(/^⧉ ASE: /, "") })) })
        ] })
    }
    return { message, thought, calls, pane, turn: () => { active = false } }
}
