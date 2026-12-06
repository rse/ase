/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { Command }                          from "commander"

import type Log                             from "./ase-lib-log.js"
import { parseTool }                        from "./ase-setup-common.js"
import { runChat, killChat, parseIdle, resolveSessionName } from "./ase-chat-core.js"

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
            .option("-d, --detachable", "run the chat in the ASE service, detachable with Alt+X", false)
            .option("-i, --idle <minutes>",
                "minutes without a terminal after which a detachable chat ends (0 for never, default: agent.chat.idle)")
            .option("-k, --kill", "end the detachable chat in the named session", false)
            .argument("[<tool-args>...]", "additional arguments of the agent tool (after \"--\")")
            .action(async (args: string[], opts: { tool: string, session: string, new: boolean, detachable: boolean, idle?: string, kill: boolean }) => {
                const tool = parseTool(opts.tool)
                let   task = ""
                if (opts.session !== "")
                    task = resolveSessionName(opts.session, tool)
                else if (opts.new)
                    throw new Error("chat: option --new requires option --session")
                else if (opts.detachable)
                    throw new Error("chat: option --detachable requires option --session")
                else if (opts.kill)
                    throw new Error("chat: option --kill requires option --session")
                const idle = opts.idle !== undefined ? parseIdle(opts.idle) : undefined
                if (idle !== undefined && !opts.detachable)
                    throw new Error("chat: option --idle requires option --detachable")
                if (opts.kill) {
                    if (opts.new || idle !== undefined || args.length > 0)
                        throw new Error("chat: option --kill accepts neither --new, --idle, nor additional arguments")
                    if (await killChat(this.log, tool, opts.session))
                        this.log.write("info", `chat: ended the chat in session "${opts.session}" (it stays resumable)`)
                    else {
                        this.log.write("warning", `chat: no detachable chat runs in session "${opts.session}"`)
                        process.exitCode = 1
                    }
                    return
                }
                const code = await runChat(this.log,
                    { tool, session: opts.session, fresh: opts.new, task, args, detachable: opts.detachable, idle })
                if (code === null)
                    this.log.write("info", `chat: detached from the chat in session "${opts.session}" (it keeps running)`)
                else if (code !== 0) {
                    this.log.write("warning", `chat: agent tool ended with exit code ${code}`)
                    process.exitCode = code
                }
            })
    }
}

