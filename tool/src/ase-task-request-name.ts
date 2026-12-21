/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the validation of the names of requests (free of any dependencies, as it is shared
    by the request codec, the terminal board, and the web board client)  */

/*  the valid names of requests: lower-case words, not ending in a state suffix of a request kind  */
export const REQUEST_NAME_RE = /^(?!.*-(?:running|failed)$)[a-z][a-z0-9-]*$/

/*  the kinds of the built-in agents, whose tags "ase-agent-<kind>" no request may take  */
export const REQUEST_NAME_RESERVED = [
    "rebooter", "condenser", "griller", "linter", "implementer", "qualifier", "integrator", "editor", "estimator",
    "researcher"
]

/*  why a request name is invalid, else null  */
export const requestNameInvalid = (name: string): string | null => {
    if (!REQUEST_NAME_RE.test(name))
        return `invalid request name "${name}" ` +
            "(expected a lower-case word of letters, digits, and dashes, not ending in \"-running\" or \"-failed\")"
    if (REQUEST_NAME_RESERVED.includes(name))
        return `invalid request name "${name}" (its tag "ase-agent-${name}" is the one of a built-in agent)`
    return null
}

