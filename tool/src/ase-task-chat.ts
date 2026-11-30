/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { Command }      from "commander"

import type Log         from "./ase-lib-log.js"
import { parseTool }    from "./ase-setup-common.js"
import { Task }         from "./ase-task.js"
import { runChat, killChat, parseIdle } from "./ase-chat-core.js"

/*  CLI sub-command "ase task chat"  */
export default class TaskChatCommand {
    constructor (private log: Log) {}

    /*  register CLI sub-command "ase task chat"  */
    register (task: Command): void {
        /*  default for --tool derived from ASE_TOOL environment variable
            (validated lazily by "parseTool" in the action, so an invalid
            value cannot break unrelated "ase" commands at startup)  */
        const envTool  = process.env.ASE_TOOL ?? ""
        const toolDflt = envTool !== "" ? envTool : "claude"

        task
            .command("chat")
            .description("Chat with the agent tool about a task, in the session of the task " +
                "(the chat of \"ase chat\" in the session \"task:<id>\", with the task as the active task)")
            .option("-t, --tool <tool>",
                "agent tool to chat with (\"claude\", \"copilot\", or \"codex\")", toolDflt)
            .option("-n, --new", "create the session of the task anew, even if it exists", false)
            .option("-d, --detachable", "run the chat in the ASE service, detachable with Alt+X", false)
            .option("-i, --idle <minutes>",
                "minutes without a terminal after which a detachable chat ends (0 for never, default: agent.chat.idle)")
            .option("-k, --kill", "end the detachable chat about the task", false)
            .argument("<id>", "task identifier")
            .argument("[<tool-args>...]", "additional arguments of the agent tool (after \"--\")")
            .action(async (id: string, args: string[], opts: { tool: string, new: boolean, detachable: boolean, idle?: string, kill: boolean }) => {
                const tool = parseTool(opts.tool)
                Task.validateId(id)
                const idle = opts.idle !== undefined ? parseIdle(opts.idle) : undefined
                if (idle !== undefined && !opts.detachable)
                    throw new Error("chat: option --idle requires option --detachable")
                if (opts.kill) {
                    if (opts.new || idle !== undefined || args.length > 0)
                        throw new Error("chat: option --kill accepts neither --new, --idle, nor additional arguments")
                    if (await killChat(this.log, tool, `task:${id}`))
                        this.log.write("info", `chat: ended the chat about task "${id}" (it stays resumable)`)
                    else {
                        this.log.write("warning", `chat: no detachable chat runs about task "${id}"`)
                        process.exitCode = 1
                    }
                    return
                }
                const code = await runChat(this.log,
                    { tool, session: `task:${id}`, fresh: opts.new, task: id, args, detachable: opts.detachable, idle })
                if (code === null)
                    this.log.write("info", `chat: detached from the chat about task "${id}" (it keeps running)`)
                else if (code !== 0) {
                    this.log.write("warning", `chat: agent tool ended with exit code ${code}`)
                    process.exitCode = code
                }
            })
    }
}

