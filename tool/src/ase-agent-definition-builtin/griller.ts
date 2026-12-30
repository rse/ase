/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import type { AgentHookTask } from "../ase-agent-definition-api.js"
import type { AgentKind }     from "../ase-agent-definition-loader.js"

/*  whether the plan of a task is grilled, i.e., its points of severity "MUST" are clear,
    which all belong to the "SPECIFICATION" section  */
const grilled = (task: AgentHookTask): boolean =>
    task.tags.includes("grilled:specification")

/*  agent "ase agent griller", by default processing a plan only on explicit request,
    i.e., once a human assigned the task to the griller (by its name)  */
export default {
    kind: "griller",
    description:
        "Grill the plans of tasks in the \"Planning\" phase of the \"enterprise\" task lifecycle " +
        "model on explicit request: claim every \"DRAFTED\" task explicitly assigned to the " +
        "griller (by its name) into \"PLANNING\", " +
        "grill its plan with grounded and automatically chosen answers via the headless agent tool " +
        "and the \"ase-task-grill\" skill, and put it back into \"DRAFTED\" and unassign it (or put " +
        "it back into \"DRAFTED\" with its previous assignee on interrupt), or, with \"--mode auto\", " +
        "claim every not yet grilled \"PLANNED\" task unassigned or assigned to the griller and put " +
        "it back into \"PLANNED\", logging to stdout and to the \"agent\" attachment of the task",
    modeDesc:
        "\"grill\" to grill the \"DRAFTED\" tasks assigned to the griller, or \"auto\" to grill every " +
        "not yet grilled \"PLANNED\" task automatically",
    mode: "grill",
    modes: {
        /*  grill the plan of a task in up to three rounds (stopping early once all MUST points
            are clear), where the skill leaves the task in "PLANNING", so the agent puts it back
            into "DRAFTED", and where the task is untagged and unassigned afterwards, so it is
            guarded by its assignment only and hence grilled again (on its open points only) once
            a human assigns it to the griller again, and where the processing succeeds as for the
            condenser, and where the task waits for no predecessors (see the rebooter)  */
        grill: {
            title:     "Grill the plans of assigned tasks",
            description:
                "Claims every DRAFTED task explicitly assigned to the griller into PLANNING. Grills its plan " +
                "with grounded and automatically chosen answers via the ase-task-grill skill, puts it back " +
                "into DRAFTED, and unassigns it, so assigning it to the griller again requests another grilling.",
            type:      "phase",
            lifecycle: "enterprise",
            workdir:   "project",
            state:     { incoming: "DRAFTED", activity: "PLANNING", success: "DRAFTED", failure: "DRAFTED" },
            tag:       { success: "none", failure: "none" },
            assign:    { required: true },
            prompt:    { skill: "ase-task-grill", args: "--ground --auto --rounds 3 --until MUST --diff --next DONE {id}" },
            success:   { criterion: [ "exit", "clean" ] }
        },

        /*  grill the plan of every planned task not grilled yet, where a grilled task is left
            untagged, as its tag "grilled:specification" itself guards it, so it is grilled again
            once its plan was rebooted, while a task still not grilled afterwards is tagged, so it
            is not claimed again and again  */
        auto: {
            title:     "Grill the plans of not yet grilled planned tasks",
            description:
                "Claims every PLANNED task without the tag grilled:specification and with a non-empty plan, " +
                "unassigned or assigned to the griller, into PLANNING. Grills its plan with grounded and " +
                "automatically chosen answers via the ase-task-grill skill and puts it back into PLANNED.",
            type:      "phase",
            lifecycle: "enterprise",
            workdir:   "project",
            state:     { incoming: "PLANNED", activity: "PLANNING", success: "PLANNED", failure: "PLANNED" },
            tag:       { success: "none" },
            prompt:    { skill: "ase-task-grill", args: "--ground --auto --rounds 3 --until MUST --diff --next DONE {id}" },
            success:   { criterion: [ "exit", "clean" ] },
            hooks:     {
                ready: async (task, ctx) =>
                    !grilled(task) && ((await ctx.plan(task)) ?? "").trim() !== "",
                success: async (task, _result, ctx) => {
                    const current = await ctx.task(task.id)
                    return (current !== null && grilled(current)) || "plan still has open points"
                }
            }
        }
    }
} satisfies AgentKind

