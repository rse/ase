/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import type { AgentDefinition } from "../ase-agent-definition-api.js"
import type { AgentKind }       from "../ase-agent-definition-loader.js"

/*  the tag of a task with competing implementation candidates still to
    be selected (see the mode "compete" of the implementer)  */
const candidates = "ase-agent-implementer:candidates"

/*  review the changeset of the task (a "worktree" one staged, a "branch:" one against its
    base, an "attachment:" one staged in a temporary Git worktree) and tag the task with the
    verdict "APPROVE" resp. "REJECT" of the review (or plain without a verdict, e.g. on a
    failed or skipped review), where the task is put back into "IMPLEMENTED" for a human
    decision, except where the verdict decides on its resulting status, and where a task with
    candidates still to be selected is skipped, as its changeset does not exist yet  */
const review = (verdicts: string[]): AgentDefinition => ({
    type:      "phase",
    lifecycle: "enterprise",
    workdir:   "changeset-read",
    state:     {
        incoming: "IMPLEMENTED", activity: "QUALIFYING", success: "IMPLEMENTED", failure: "IMPLEMENTED",
        phase: "QUALIFIED", passed: "QUALIFIED", verdict: verdicts
    },
    tag:       { name: "ase-agent-qualifier", exclude: candidates },
    prompt:    { skill: "ase-repo-review", args: "{?changeset-type=branch:--branch {changeset-name}}" },
    verdict:   { label: "REVIEW VERDICT", allow: [ "APPROVE", "REJECT" ] },
    success:   { criterion: [ "exit", "verdict" ] }
})

/*  agent "ase agent qualifier"  */
export default {
    kind: "qualifier",
    description:
        "Drive the \"Qualification\" phase of the \"enterprise\" task lifecycle model: " +
        "claim every \"IMPLEMENTED\" task unassigned or assigned to the qualifier (by its name), without tag " +
        "\"ase-agent-qualifier\" (i.e., without its verdict yet), and with qualified \"After:\" predecessors into " +
        "\"QUALIFYING\", review its \"Changeset:\" (a \"worktree\" one staged, a \"branch:\" one " +
        "against its base, an \"attachment:\" one staged in a temporary Git worktree) via the headless " +
        "agent tool and the \"ase-repo-review\" skill, tag it with its verdict \"ase-agent-qualifier:approve\" " +
        "or \"ase-agent-qualifier:reject\" (or plain \"ase-agent-qualifier\" without a verdict), and put it back " +
        "into \"IMPLEMENTED\" for a human decision (\"--mode judge\"), or into \"QUALIFIED\" resp. \"DECLINED\" by " +
        "its verdict (\"--mode qualify\", and back into \"IMPLEMENTED\" without a verdict), or, with " +
        "\"--mode select\", process only the tasks with competing implementation candidates (skipped by the " +
        "other modes) via the \"ase-task-compete\" skill, promoting the winner into the \"Changeset:\" " +
        "(\"QUALIFIED\") or none (\"DECLINED\"), " +
        "untagged into \"IMPLEMENTED\" on interrupt, " +
        "logging to stdout and to the \"agent\" attachment of the task",
    modeDesc:
        "\"judge\" to just add the verdict tag, \"qualify\" to additionally " +
        "qualify resp. decline the task by its verdict, or \"select\" to select " +
        "the winner of its competing implementation candidates",
    mode: "judge",
    modes: {
        /*  just add the verdict  */
        judge: {
            ...review([]),
            title:     "Review implemented tasks and tag their verdict",
            description:
                "Claims every IMPLEMENTED task unassigned or assigned to the qualifier, without a verdict " +
                "yet, and with qualified After: predecessors into QUALIFYING. Reviews its Changeset: via the " +
                "ase-repo-review skill, tags it with its verdict (approve or reject), and puts it back into " +
                "IMPLEMENTED for the final decision by a human."
        },

        /*  additionally decide on the resulting task status by the verdict  */
        qualify: {
            ...review([ "APPROVE=QUALIFIED", "REJECT=DECLINED" ]),
            title:     "Review implemented tasks and decide by verdict",
            description:
                "Claims every IMPLEMENTED task unassigned or assigned to the qualifier, without a verdict " +
                "yet, and with qualified After: predecessors into QUALIFYING. Reviews its Changeset: via the " +
                "ase-repo-review skill, tags it with its verdict (approve or reject), and puts it into " +
                "QUALIFIED resp. DECLINED by its verdict, or back into IMPLEMENTED without any verdict."
        },

        /*  select the winner of the competing candidates of the task and promote it into its
            changeset, which is hence handled like by the implementer (see its mode "implement"),
            where the skill itself puts the task into "QUALIFIED" once the winner is promoted, and
            where the task counts as free of candidates only after the winner was committed and
            published, so a successor stacked onto its branch never starts without the winner  */
        select: {
            title:     "Select the best of competing implementation candidates",
            description:
                "Claims every IMPLEMENTED task with competing implementation candidates, unassigned or " +
                "assigned to the qualifier, and with qualified After: predecessors into QUALIFYING. Proves, " +
                "reviews, and ranks the candidates via the ase-task-compete skill, and promotes the winner " +
                "into its Changeset: and the task into QUALIFIED, or, without a proven and approved " +
                "candidate, puts it into DECLINED, or back into IMPLEMENTED without any verdict.",
            type:      "phase",
            lifecycle: "enterprise",
            workdir:   "changeset",
            state:     {
                incoming: "IMPLEMENTED", activity: "QUALIFYING", success: "IMPLEMENTED", failure: "IMPLEMENTED",
                phase: "QUALIFIED", passed: "QUALIFIED", verdict: [ "SELECTED=QUALIFIED", "NONE=DECLINED" ]
            },
            tag:       { name: "ase-agent-qualifier", require: candidates },
            prompt:    {
                skill: "ase-task-compete",
                args:  "--next DONE{?changeset-type=branch: --changeset worktree}" +
                    "{?changeset-worktree: --worktree {changeset-worktree}} {id}"
            },
            verdict:   { label: "SELECTION VERDICT", allow: [ "SELECTED", "NONE" ] },
            success:   { criterion: [ "exit", "verdict" ] },
            attach:    { changeset: "changeset" },
            finish:    { commit: true },
            hooks:     {
                finish: async (task, outcome, _job, ctx) => {
                    if (outcome.success && outcome.result.verdict === "SELECTED")
                        await ctx.update(task, { tags: { add: [ "ase-agent-implementer" ] } })
                }
            }
        }
    }
} satisfies AgentKind

