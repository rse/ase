/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  Claude Code function hooks module ("mod", EARLY ACCESS):
    Skill check, parsing the options of a typed skill command ahead of the
    skill, with the same MCP tool "ase_getopt" and the same options
    specification the skill itself uses, so invalid options and "--help" are
    answered immediately, without any model turn. Everything else, including
    any failure of the check itself, is left to the skill.  */

import type { McpToolResult } from "claude-code"
import type { Engine }        from "./ase-mods-common"

/*  the command of a skill  */
export const SKILL = /^(?:ase:)?(ase-[a-z0-9]+(?:-[a-z0-9]+)?)$/

/*  an option inside the arguments (as in "meta/ase-getopt.md"), and the option
    parsing of a skill: its name, options specification, and task id splitting mode  */
const OPTION = /(?:^|\s)-/
const GETOPT = /<expand name="getopt"\s+arg1="([^"]*)"(?:\s+arg2="([^"]*)")?(?:\s+arg3="([^"]*)")?\s*>/

/*  the engine services, bound by the hooking infrastructure for this module  */
type Checker = Pick<Engine, "read"> & {
    getopt:   (args: Record<string, unknown>) => Promise<McpToolResult>,
    guidance: () => Promise<string | undefined>
}

/*  the answer given in place of a skill, with the exit code of a headless run  */
type Answer = { text: string, exitCode: number }

/*  check the arguments of a skill command and determine the answer to give in
    place of the skill (none, if the skill has to run)  */
export const checkSkill = async (command: string, args: string, engine: Checker): Promise<Answer | undefined> => {
    const skill = SKILL.exec(command)?.[1]
    if (skill === undefined || !OPTION.test(args))
        return undefined
    const getopt = GETOPT.exec(await engine.read(`skills/${skill}/SKILL.md`))
    if (getopt?.[1] !== skill)
        return undefined
    const result = await engine.getopt({ name: skill, spec: getopt[2] ?? "", args, taskPrefix: getopt[3] ?? "" })
    const block  = result.content.find((c) => c.type === "text")
    const text   = block !== undefined && "text" in block ? String(block.text) : ""
    if (text.startsWith("ERROR:")) {
        const error = `⧉ **ASE**: ✪ skill: **${skill}**, ▶ ERROR: option parsing failed: ` +
            `**${text.replace(/^(?:error:\s*)+/i, "")}**`

        /*  give the corrective hint of "meta/ase-getopt.md" on verbose guidance only  */
        const guidance = await engine.guidance().catch(() => undefined)
        const hint     = guidance === "verbose" ? "\n\n⧉ **ASE**: ▷ hint [verbose]: " +
            `**Run \`/${skill} --help\` for the accepted options and arguments of this skill.**` : ""
        return { text: error + hint, exitCode: 1 }
    }
    if (result.isError)
        return undefined
    const { opts, help } = JSON.parse(text) as { opts: Record<string, unknown>, help?: string }
    return opts.help === true && help ? { text: help, exitCode: 0 } : undefined
}

