/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import fs                    from "node:fs"
import os                    from "node:os"
import path                  from "node:path"
import crypto                from "node:crypto"
import readline              from "node:readline"

import { execa }             from "execa"
import which                 from "which"
import lockfile              from "proper-lockfile"
import writeFileAtomic       from "write-file-atomic"
import YAML                  from "yaml"
import * as v                from "valibot"

import { userStateDir }      from "./ase-config-scope.js"
import { Task }              from "./ase-task.js"
import { toolSpecs }         from "./ase-setup-common.js"
import type { Tool }         from "./ase-setup-common.js"

/*  the options of a chat: the agent tool, the name of the session ("" for a new, unnamed one),
    the forced start of a new session under the name, the task id ("" for none), and the
    additional arguments of the agent tool  */
export type ChatOptions = {
    tool:    Tool
    session: string
    fresh:   boolean
    task:    string
    args:    string[]
}

/*  validate the name of a session given by the user (where the names of the sessions of
    the task chats are "task:<task-id>", which hence never clash with them)  */
export const validateSessionName = (name: string): void => {
    if (!/^[A-Za-z0-9#][A-Za-z0-9#_-]*$/.test(name))
        throw new Error(`chat: invalid session name "${name}" (expected [A-Za-z0-9#][A-Za-z0-9#_-]*)`)
}

/*  the JSON-RPC messages of the app server of Codex, and the result of its "thread/start"  */
const rpcSchema    = v.object({
    id:     v.optional(v.number()),
    method: v.optional(v.string()),
    result: v.optional(v.unknown()),
    error:  v.optional(v.unknown())
})
const threadSchema = v.object({ thread: v.object({ id: v.pipe(v.string(), v.regex(/^[A-Za-z0-9-]+$/)) }) })

/*  create a new, empty thread of Codex in the directory <cwd> through its app server (JSON-RPC
    over stdio, as of Codex 0.172), as Codex does not let the caller choose the id of a new
    session, and return its id, under which "codex resume" then resumes it like any session  */
const codexThread = async (cli: string, cwd: string, env: Record<string, string>): Promise<string> => {
    const proc = execa(cli, [ "app-server" ], {
        cwd, env, extendEnv: false, stdin: "pipe", stdout: "pipe", stderr: "ignore",
        buffer: false, reject: false, timeout: 60 * 1000
    })
    const send = (msg: Record<string, unknown>) => { proc.stdin.write(JSON.stringify(msg) + "\n") }
    try {
        const client = { name: "ase", title: null, version: "0.0.0" }
        send({ id: 1, method: "initialize", params: { clientInfo: client, capabilities: null } })
        for await (const line of readline.createInterface({ input: proc.stdout })) {
            let json: unknown
            try {
                json = JSON.parse(line)
            }
            catch {
                /*  skip any non-JSON output line of the app server  */
                continue
            }

            /*  skip the notifications and requests of the app server, and take only its responses  */
            const msg = v.safeParse(rpcSchema, json)
            if (!msg.success || msg.output.id === undefined || msg.output.method !== undefined)
                continue
            if (msg.output.error !== undefined)
                throw new Error(`chat: Codex app server failed: ${JSON.stringify(msg.output.error)}`)
            if (msg.output.id === 1) {
                send({ method: "initialized" })
                send({ id: 2, method: "thread/start", params: { cwd } })
            }
            else if (msg.output.id === 2) {
                const result = v.safeParse(threadSchema, msg.output.result)
                if (!result.success)
                    throw new Error("chat: Codex app server returned no valid thread")
                return result.output.thread.id
            }
        }
        throw new Error("chat: Codex app server ended without creating a thread")
    }
    finally {
        proc.kill()
        await proc
    }
}

/*  the per-tool id of a new named session in the directory <cwd>: chosen by the chat itself,
    resp. for Codex, the id of a new, empty thread created upfront (see "codexThread")  */
const chatCreate: Record<Tool, (cli: string, cwd: string, env: Record<string, string>) => Promise<string>> = {
    "claude":  async () => crypto.randomUUID(),
    "copilot": async () => crypto.randomUUID(),
    "codex":   codexThread
}

/*  the per-tool interactive invocation of the agent tool in a new, unnamed session (for an
    empty <session>), resp. in the session <session>, which is created under this id resp.
    (with <resume>) resumed, where the "--session-id" of Copilot both resumes and creates, and
    Codex always resumes, as its session already exists, and runs without its shared app
    server daemon, whose environment lacks the one of the chat  */
const chatArgs: Record<Tool, (session: string, resume: boolean) => string[]> = {
    "claude":  (session, resume)  => session === "" ? [] : [ resume ? "--resume" : "--session-id", session ],
    "copilot": (session, _resume) => session === "" ? [] : [ "--session-id", session ],
    "codex":   (session, _resume) => session === "" ? [ "--no-daemon" ] : [ "resume", "--no-daemon", session ]
}

/*  the per-tool options of the agent tool, which are not accepted as additional arguments of a
    chat, as they would select or create a different session than the one of the chat  */
const chatArgsDenied: Record<Tool, string[]> = {
    "claude":  [ "-r", "--resume", "-c", "--continue", "--session-id", "--fork-session", "--from-pr", "--teleport" ],
    "copilot": [ "-r", "--resume", "--continue", "--session-id", "--connect" ],
    "codex":   [ "--last", "--all", "--remote" ]
}

/*  the sessions of the chats of the current project (key "<tool>:<session-name>" to session
    id), persisted in "chat/<project-id>.yaml" of the per-user state directory  */
const sessionsSchema = v.record(v.string(), v.pipe(v.string(), v.regex(/^[A-Za-z0-9-]+$/)))
type Sessions = v.InferOutput<typeof sessionsSchema>

/*  update the sessions under a cross-process lock (as several chats can start and end at
    once), failing on a corrupt state file instead of dropping all sessions  */
const updateSessions = async (fn: (known: Sessions) => void): Promise<Sessions> => {
    const file = path.join(userStateDir(), "chat", `${Task.projectIdOf(Task.projectRoot())}.yaml`)
    fs.mkdirSync(path.dirname(file), { recursive: true })

    /*  ensure the lockable file exists without truncating a concurrently written one  */
    fs.appendFileSync(file, "", "utf8")
    const release = await lockfile.lock(file, {
        retries: { retries: 50, minTimeout: 20, maxTimeout: 200 }
    })
    try {
        const before = fs.readFileSync(file, "utf8")
        let   known: Sessions
        try {
            known = v.parse(sessionsSchema, YAML.parse(before) ?? {})
        }
        catch (err: unknown) {
            throw new Error(`chat: invalid state file "${file}" (remove it to start new sessions for all chats)`,
                { cause: err })
        }
        fn(known)
        const after = YAML.stringify(known)
        if (after !== before)
            writeFileAtomic.sync(file, after, { encoding: "utf8" })
        return known
    }
    finally {
        await release()
    }
}

/*  whether Claude Code saved the transcript of the session <session> (below the directory of any
    project of its configuration directory), as it does only with the first prompt, so a session
    without one cannot be resumed, but only created again under its id  */
const claudeSaved = (session: string): boolean => {
    const home = process.env.CLAUDE_CONFIG_DIR ?? ""
    const dir  = path.join(home !== "" ? home : path.join(os.homedir(), ".claude"), "projects")
    try {
        return fs.readdirSync(dir).some((project) => fs.existsSync(path.join(dir, project, `${session}.jsonl`)))
    }
    catch {
        return false
    }
}

/*  the variables of the environment not passed to the agent tool of a chat, as they belong to an
    agent tool session the chat was started from (e.g. through its shell, or through the ASE
    service started by its "ase mcp"): the keys of "writeEnvFile" of "ase hook session-start"
    (keep both in sync), the "ASE_SERVICE_*" ones of the ASE service, and the session markers
    Claude (as of 2.1.332), Copilot (as of 1.0.97), and Codex (as of 0.172) set for their child
    processes and MCP servers, with which a chat would run as a child of, resp. reuse, the
    starting session  */
const ENV_DROP = [
    "ASE_VERSION", "ASE_PLUGIN_ROOT", "ASE_USER_ID", "ASE_PROJECT_ID", "ASE_PROJECT_BOXING",
    "ASE_PROJECT_TASK_LIFECYCLE", "ASE_PROJECT_TASK_DEFAULT_SOURCE", "ASE_PROJECT_TASK_DEFAULT_CHANGESET",
    "ASE_PROJECT_TASK_DEFAULT_TARGET", "ASE_SPEC_BASEDIR", "ASE_SPEC_SCHEMA", "ASE_TASK_ID",
    "ASE_SESSION_ID", "ASE_HEADLESS", "ASE_AGENT_TOOL",
    "CLAUDECODE", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_CHILD_SESSION", "CLAUDE_CODE_SESSION_ATTENDED",
    "CLAUDE_CODE_CHILD_NOTES_DIR", "CLAUDE_CODE_STARTER_MAY_HOLD_CONNECTOR_FILE",
    "CLAUDE_CODE_LAUNCHED_BY_SESSION_IDS", "CLAUDE_CODE_CHROME_MCP_ORG_DENIED", "CLAUDE_CODE_ENTRYPOINT",
    "CLAUDE_CODE_SSE_PORT", "CLAUDE_CODE_MESSAGING_SOCKET", "CLAUDE_CODE_MESSAGING_TOKEN",
    "CLAUDE_PID", "CLAUDE_EFFORT", "CLAUDE_PROJECT_DIR", "CLAUDE_JOB_DIR",
    "CLAUDE_ENV_FILE", "CLAUDE_PLUGIN_ROOT", "CLAUDE_PLUGIN_DATA", "AI_AGENT", "TRACEPARENT",
    "COPILOT_AGENT_SESSION_ID", "COPILOT_PLUGIN_ROOT", "COPILOT_LOADER_PID", "COPILOT_SUPERVISED",
    "COPILOT_DETACHED_SESSION", "COPILOT_DETACHED_PARENT_SESSION_ID", "COPILOT_DETACHED_PARENT_ENGAGEMENT_ID",
    "CODEX_THREAD_ID", "CODEX_SESSION_ID"
]

/*  the environment of the agent tool of a chat: the own one without the variables above, with
    the task <task> (if not empty) as the active task of its session (see "ase hook session-start")  */
const chatEnv = (task: string): Record<string, string> => {
    const env: Record<string, string> = {}
    for (const [ key, value ] of Object.entries(process.env))
        if (value !== undefined && !ENV_DROP.includes(key) && !key.startsWith("ASE_SERVICE_"))
            env[key] = value
    return task !== "" ? { ...env, ASE_TASK_ID: task } : env
}

/*  chat with the agent tool in the foreground, in a new, unnamed session, resp. in the named
    session, which is resumed, else (or when forced) created, and return the exit code of the
    agent tool, where the named session is kept even on a failure of the agent tool (as a
    failure can also stem from its additional arguments), so only a forced new session
    replaces a session which cannot be resumed anymore  */
export const runChat = async (opts: ChatOptions): Promise<number> => {
    if (!process.stdin.isTTY || !process.stdout.isTTY)
        throw new Error("chat: requires a terminal on standard input and output")
    for (const arg of opts.args)
        if (chatArgsDenied[opts.tool].some((opt) => arg === opt || arg.startsWith(`${opt}=`)))
            throw new Error(`chat: option "${arg}" of the agent tool conflicts with the session of the chat`)
    const cli = toolSpecs[opts.tool].cli
    await which(cli).catch(() => {
        throw new Error(`chat: requires "${cli}", which was not found in $PATH`)
    })

    /*  run the agent tool in the project root, as it keeps its sessions per directory  */
    const cwd = Task.projectRoot()
    const env = chatEnv(opts.task)

    /*  determine the named session, else create one outside of the lock (as for Codex this
        takes seconds), where a session concurrently created by another chat wins, unless forced  */
    let session = ""
    let resume  = false
    if (opts.session !== "") {
        const key = `${opts.tool}:${opts.session}`
        session   = opts.fresh ? "" : ((await updateSessions(() => {}))[key] ?? "")
        resume    = session !== ""
        if (session === "") {
            const created = await chatCreate[opts.tool](cli, cwd, env)
            session = (await updateSessions((known) => {
                if (opts.fresh || known[key] === undefined)
                    known[key] = created
            }))[key]
            resume = session !== created
        }
        if (resume && opts.tool === "claude" && !claudeSaved(session))
            resume = false
    }
    const result = await execa(cli, [ ...chatArgs[opts.tool](session, resume), ...opts.args ],
        { cwd, env, extendEnv: false, stdio: "inherit", reject: false })
    return result.exitCode ?? 1
}
