/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { Command }                          from "commander"

import type Log                             from "./ase-lib-log.js"
import { parseTool }                        from "./ase-setup-common.js"
import { runChat, validateSessionName }     from "./ase-chat-core.js"

/*  CLI command "ase chat"  */
export default class ChatCommand {
    constructor (private log: Log) {}

    /*  register CLI command "ase chat"  */
    register (program: Command): void {
        /*  default for --tool derived from ASE_TOOL environment variable
            (validated lazily by "parseTool" in the action, so an invalid
            value cannot break unrelated "ase" commands at startup)  */
        const envTool  = process.env.ASE_TOOL ?? ""
        const toolDflt = envTool !== "" ? envTool : "claude"

        program
            .command("chat")
            .description("Chat with the agent tool in a new, unnamed session, resp. in a named session, " +
                "which is resumed, else created")
            .option("-t, --tool <tool>",
                "agent tool to chat with (\"claude\", \"copilot\", or \"codex\")", toolDflt)
            .option("-s, --session <name>", "name of the session to resume, else to create", "")
            .option("-n, --new", "create the named session anew, even if it exists", false)
            .argument("[<tool-args>...]", "additional arguments of the agent tool (after \"--\")")
            .action(async (args: string[], opts: { tool: string, session: string, new: boolean }) => {
                const tool = parseTool(opts.tool)
                if (opts.session !== "")
                    validateSessionName(opts.session)
                else if (opts.new)
                    throw new Error("chat: option --new requires option --session")
                const code = await runChat({ tool, session: opts.session, fresh: opts.new, task: "", args })
                if (code !== 0) {
                    this.log.write("warning", `chat: agent tool ended with exit code ${code}`)
                    process.exitCode = code
                }
            })
    }
}
