/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import type { AgentKind } from "../ase-agent-definition-loader.js"

/*  agent "ase agent linter", processing a plan only on explicit request,
    i.e., once a human assigned the task to the linter (by its name)  */
export default {
    kind: "linter",
    description:
        "Lint the plans of tasks in the \"Planning\" phase of the \"enterprise\" task lifecycle " +
        "model on explicit request: claim every \"DRAFTED\" task explicitly assigned to the " +
        "linter (by its name) into \"PLANNING\", " +
        "lint its plan for its internal consistency and coherence with automatically applied " +
        "corrections via the headless agent tool and the \"ase-task-lint\" skill, and put it back " +
        "into \"DRAFTED\" and unassign it (or put it back into \"DRAFTED\" with its previous " +
        "assignee on interrupt), logging to stdout and to the \"agent\" attachment of the task",
    modeDesc: "",
    mode: "lint",
    modes: {
        /*  lint the plan of a task, applying all but the best-guess corrections and marking the
            undecidable findings as open questions for a later grilling, where the skill leaves
            the task in "PLANNING", so the agent puts it back into "DRAFTED", and where the task
            is untagged and unassigned afterwards, so it is guarded by its assignment only and
            hence linted again once a human assigns it to the linter again, and where the
            processing succeeds as for the condenser, and where the task waits for no
            predecessors (see the rebooter)  */
        lint: {
            title:     "Lint the plans of assigned tasks",
            description:
                "Claims every DRAFTED task explicitly assigned to the linter into PLANNING. Lints its plan " +
                "for its internal consistency and coherence with automatically applied corrections via the " +
                "ase-task-lint skill, puts it back into DRAFTED, and unassigns it, so assigning it to the " +
                "linter again requests another linting.",
            type:      "phase",
            lifecycle: "enterprise",
            workdir:   "project",
            state:     { incoming: "DRAFTED", activity: "PLANNING", success: "DRAFTED", failure: "DRAFTED" },
            tag:       { success: "none", failure: "none" },
            assign:    { required: true },
            prompt:    { skill: "ase-task-lint", args: "--auto --next DONE {id}" },
            success:   { criterion: [ "exit", "clean" ] }
        }
    }
} satisfies AgentKind

