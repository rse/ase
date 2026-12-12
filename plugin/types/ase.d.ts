/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  Claude Code function hooks module ("mod") contract of ASE (named by "types"
    of the plugin manifest, and read from this "types" folder by the type check
    of "claude plugin validate"): the task band kept with the conversation (the
    task and the plan sections under focus, null once closed), so a resume, a
    fork, a rewind, and a compaction bring it back  */
declare module "claude-code" {
    interface PluginState {
        ase: { taskBand: { id: string, sections: string } | null }
    }
}

