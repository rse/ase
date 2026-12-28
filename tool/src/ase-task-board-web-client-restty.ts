/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the terminal emulator of the task chat, with the session of its core, as a single module, so it
    is bundled into the single lazily loaded chunk served by the ASE service  */
export { Restty, parseGhosttyTheme, createWebSocketPtyTransport } from "restty"
export { getDefaultResttyRuntimeSession }                         from "restty/internal/runtime"

