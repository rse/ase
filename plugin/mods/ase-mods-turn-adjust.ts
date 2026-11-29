/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  Claude Code function hooks module ("mod", EARLY ACCESS):
    Turn adjusting, running the turn of a prompt prefixed with "__" on Haiku,
    resp. with "$$" on Fable, resp. with "++" at maximum, resp. with "--" at
    low effort (the prefix followed by a blank and stripped), together
    with the subagents the turn starts, while the prefix is highlighted in the
    prompt, the adjustment is named in the hint line under the prompt and in
    the spinner, and the model which answered resp. the effort it answered at
    is named under the answer (derived from "use-haiku" and "think-hard" of
    "midudev/better-claude").  */

import type { AgentSpawnInput, Elements, Frozen, MatchedEvent, ModelEffort, PromptEditResult,
    PromptOrigin, PromptSubmitInput, RenderElement, TurnCompleteInput, TurnCompleteResult,
    TurnStepInput } from "claude-code"

/*  an adjustment of a turn: the model resp. the effort of its requests, and
    its name resp. phrase as shown  */
type Adjustment = {
    model?:  string,
    effort?: ModelEffort,
    name:    string,
    phrase:  string
}

/*  the adjustments by their prefix characters  */
const ADJUSTMENTS: Record<string, Adjustment> = {
    "$": { model:  "fable", name: "Fable",      phrase: "on Fable model" },
    "_": { model:  "haiku", name: "Haiku",      phrase: "on Haiku model" },
    "+": { effort: "max",   name: "Max Effort", phrase: "at max effort" },
    "-": { effort: "low",   name: "Low Effort", phrase: "at low effort" }
}

/*  the doubled prefix character at the start of a prompt (followed by a blank,
    so "__init__.py" or "--force" never match, and by a non-empty prompt), the
    origins of the own prompts of the person (typed, through the bridge or
    "-p", scheduled, or submitted by a plugin for them), and the color of the
    prefix and the hint  */
const PREFIX = /^([_$+-])\1 (?=\S)/
const OWN    = new Set<PromptOrigin["kind"]>([ "composer", "bridge", "sdk", "scheduled-trigger", "plugin" ])
const COLOR  = "suggestion"

/*  an adjusted turn of the main loop: its id, its adjustment, and whether a
    request of it took the adjusted effort  */
type Turn = {
    id:         string,
    adjustment: Adjustment,
    effort:     boolean
}

/*  the event of drawing the hint line under the prompt  */
type HintRender = Frozen<MatchedEvent<"ui.render", { component: "PromptHint", surface: "terminal" }>>

/*  the note telling the model of an adjusted turn which model it is (as it
    otherwise names the model of the session, known from the earlier context)  */
const note = (adjustment: Adjustment) =>
    `the person sent this prompt to model "${adjustment.name}": you are this model while you answer it, ` +
    "whatever model earlier context names."

/*  the turn adjusting: its state and its operations  */
export const modTurnAdjust = () => {
    /*  whether the session has a person at the prompt, the adjustment of the
        draft in the prompt, the adjustment claimed by an idle submission for
        the next turn of the main loop, the adjusted turn of the main loop
        while it runs, and the adjusted subagents (which keep their adjustment
        beyond the turn which started them)  */
    let interactive = false
    let drafted: Adjustment | undefined
    let pending: Adjustment | undefined
    let turn:    Turn | undefined
    const agents = new Map<string, Adjustment>()

    /*  determine the adjustment of a prompt and the prompt without its prefix  */
    const parse = (text: string) => {
        const prefix = PREFIX.exec(text)
        return prefix !== null ?
            { adjustment: ADJUSTMENTS[prefix[1]!]!, text: text.slice(prefix[0].length) } : undefined
    }

    /*  remember whether the session has a person at the prompt  */
    const session = (isInteractive: boolean) => {
        interactive = isInteractive
    }

    /*  track the draft in the prompt (and tell whether its adjustment changed)  */
    const track = (text: string): boolean => {
        const prior = drafted
        drafted = parse(text)?.adjustment
        return drafted !== prior
    }

    /*  highlight the prefix of an adjusted draft in the prompt  */
    const decorate = (box: PromptEditResult): PromptEditResult =>
        drafted === undefined ? box : { ...box, decorations: [ ...(box.decorations ?? []),
            { start: 0, end: 2, color: COLOR, bold: true } ] }

    /*  strip the prefix of an own prompt of the person and adjust the next turn
        of the main loop for it, if submitted while the session is idle, else
        keep the running turn unadjusted (as the prompt is folded into it or
        queued behind it, which is unknown here) and tell so  */
    const submit = (e: Frozen<PromptSubmitInput>) => {
        drafted = undefined
        const parsed = OWN.has(e.origin.kind) ? parse(e.text) : undefined
        if (e.turnId === undefined)
            pending = parsed?.adjustment
        if (parsed === undefined)
            return { input: e }
        else if (e.turnId !== undefined)
            return { input: { ...e, text: parsed.text },
                toast: `sent mid-turn, so not ${parsed.adjustment.phrase}: the turn keeps its model and effort` }
        else if (parsed.adjustment.model === undefined)
            return { input: { ...e, text: parsed.text } }
        else
            return { input: { ...e, text: parsed.text, context: [ ...(e.context ?? []), note(parsed.adjustment) ] } }
    }

    /*  release the claim of an idle submission which did not enter  */
    const drop = () => {
        pending = undefined
    }

    /*  start a turn of the main loop, adjusted by the claim of an idle submission  */
    const start = (turnId: string) => {
        turn    = pending !== undefined ? { id: turnId, adjustment: pending, effort: false } : undefined
        pending = undefined
    }

    /*  adjust the model resp. the effort of a request of the adjusted turn of the
        main loop resp. of an adjusted subagent (the effort only where the model
        takes one at all, noted for the turn of the main loop)  */
    const step = (e: Frozen<TurnStepInput>) => {
        const main       = e.agentId === undefined && turn !== undefined && turn.id === e.turnId ? turn : undefined
        const adjustment = e.agentId === undefined ? main?.adjustment : agents.get(e.agentId)
        let input = e
        if (adjustment?.model !== undefined)
            input = { ...input, model: adjustment.model }
        if (adjustment?.effort !== undefined && input.effort !== undefined) {
            input = { ...input, effort: adjustment.effort }
            if (main !== undefined)
                main.effort = true
        }
        return input
    }

    /*  determine the adjustment a subagent inherits from the adjusted turn of the
        main loop resp. from its adjusted parent (none for a teammate), and spawn
        it on the adjusted model (except a fork, which inherits the model of its
        parent, and a workflow agent, which keeps its own, as their requests are
        adjusted anyway), remembering it once started  */
    const spawn = (e: Frozen<AgentSpawnInput>) => {
        const adjustment = e.isTeammate ? undefined :
            e.parentAgentId === undefined ? turn?.adjustment : agents.get(e.parentAgentId)
        return {
            input: adjustment?.model !== undefined && !e.fork && e.workflow === undefined ?
                { ...e, model: adjustment.model } : e,
            started: (agentId: string) => {
                if (adjustment !== undefined)
                    agents.set(agentId, adjustment)
            }
        }
    }

    /*  end the adjusted turn of the main loop (before the hooks beneath, as one
        of them may start the next turn), and tell it  */
    const complete = (turnId: string): Turn | undefined => {
        const ended = turn !== undefined && turn.id === turnId ? turn : undefined
        turn = undefined
        return ended
    }

    /*  name the model which answered an adjusted turn resp. the effort it
        answered at under its answer (as the API reports no effort, only whether
        a request took the adjusted one), for a person at the prompt only  */
    const answered = (e: Frozen<TurnCompleteInput>, result: TurnCompleteResult,
        ended: Turn | undefined): TurnCompleteResult => {
        if (ended === undefined || e.reason !== "answer" || e.usage === undefined || !interactive)
            return result
        const { adjustment } = ended
        const model = e.usage.model
        let line: string
        if (adjustment.model !== undefined)
            line = model.includes(adjustment.name.toLowerCase()) ? `answered by model "${model}"` :
                `⚠ asked for model "${adjustment.name}", but model "${model}" answered`
        else if (adjustment.effort !== undefined)
            line = ended.effort ? `answered at effort "${adjustment.effort}"` :
                `⚠ asked for effort "${adjustment.effort}", but model "${model}" takes no effort`
        else
            return result
        return { ...result, text: result.text === e.answer ? line : `${result.text}\n${line}` }
    }

    /*  name the adjustment of the running turn in the spinner (where the first
        frame of a turn comes before its word is sampled)  */
    const spinner = (word: string): string =>
        turn === undefined ? word : word === "" ? turn.adjustment.name : `${word} ${turn.adjustment.phrase}`

    /*  name the adjustment of the draft before the hint line under the prompt
        (terminal only), resp. warn that a draft submitted mid-turn stays unadjusted  */
    const hint = (e: HintRender, ui: Elements["terminal"], drawn: RenderElement): RenderElement => {
        if (!e.props.isDraft || drafted === undefined)
            return drawn
        const { Box, Text } = ui
        return Box({ flexDirection: "row", children: [
            e.props.isWorking ?
                Text({ color: "warning", children: `not ${drafted.phrase} mid-turn: wait for Claude to finish` }) :
                Text({ color: COLOR, children: `this prompt runs ${drafted.phrase}` }),
            Text({ children: "  " }),
            drawn
        ] })
    }

    return { session, track, decorate, submit, drop, start, step, spawn, complete, answered, spinner, hint }
}

