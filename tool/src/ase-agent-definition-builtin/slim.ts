/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the slim agents, which drive a task from "PLANNED" to "QUALIFIED" (and optionally
    "INTEGRATED") without the user, and at lower costs than the agents they are based on  */

import type { AgentKind } from "../ase-agent-definition-loader.js"
import implementer        from "./slim-implementer.js"
import qualifier          from "./slim-qualifier.js"
import integrator         from "./slim-integrator.js"

export default [ implementer, qualifier, integrator ] satisfies AgentKind[] as AgentKind[]
