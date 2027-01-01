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

import type Log              from "./ase-lib-log.js"
import { userStateDir }      from "./ase-config-scope.js"
import { Config }            from "./ase-config-core.js"
import { configSchema, chatIdleMax } from "./ase-config-schema.js"
import { Task }              from "./ase-task.js"
import { TaskStoreConnect }  from "./ase-task-store-connect.js"
import { toolSpecs }         from "./ase-setup-common.js"
import type { Tool }         from "./ase-setup-common.js"
import { ptyTermEnv }        from "./ase-pty-process.js"
import type { PtySpec }      from "./ase-pty-process.js"
import type { PtyClient }    from "./ase-pty-client.js"
import type { ChatButton, ChatVoiceKey } from "./ase-chat-buttons.js"
import type { ChatVoiceMode } from "./ase-chat-dictation.js"

/*  the options of a chat: the agent tool, the name of the session ("" for a new, unnamed one),
    the forced start of a new session under the name, the task id ("" for none), the additional
    arguments of the agent tool, whether the chat is detachable (see "runChat"), the minutes
    without a terminal after which a detachable chat ends (0 for never, default: "agent.chat.idle"),
    and the buttons of the bar on the top row of the terminal of a detachable chat (none by
    default, see "ase-pty-client")  */
export type ChatOptions = {
    tool:       Tool
    session:    string
    fresh:      boolean
    task:       string
    args:       string[]
    detachable: boolean
    idle?:      number
    buttons?:   ChatButton[]
}

/*  parse the minutes without a terminal after which a detachable chat ends (0 for never)  */
export const parseIdle = (value: string): number => {
    if (!/^\d+$/.test(value) || Number(value) > chatIdleMax)
        throw new Error(`chat: invalid idle time "${value}" (expected a number of minutes, 0 for never, at most ${chatIdleMax})`)
    return Number(value)
}

/*  validate the name of a session given by the user (where the names of the sessions of the
    task resp. board chats are "task:<task-id>" resp. "board:<name>", which never clash with them)  */
export const validateSessionName = (name: string): void => {
    if (!/^[A-Za-z0-9#][A-Za-z0-9#_-]*$/.test(name))
        throw new Error(`chat: invalid session name "${name}" (expected [A-Za-z0-9#][A-Za-z0-9#_-]*)`)
}

/*  resolve the name of a session given to "ase chat" into the task id of its chat ("" for none),
    accepting also the sessions "task:<task-id>" resp. "board:<name>" of the task resp. board
    chats, so one can attach to them (where the board chats always run with Claude)  */
export const resolveSessionName = (name: string, tool: Tool): string => {
    const m = /^(task|board):(.*)$/.exec(name)
    if (m === null)
        validateSessionName(name)
    else if (m[1] === "task") {
        Task.validateId(m[2])
        return m[2]
    }
    else {
        validateSessionName(m[2])
        if (tool !== "claude")
            throw new Error(`chat: session "${name}" of a board chat requires the agent tool "claude"`)
    }
    return ""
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
    id), persisted in "chat/<project-basename>.yaml" of the per-user state directory  */
const sessionsSchema = v.record(v.string(), v.pipe(v.string(), v.regex(/^[A-Za-z0-9-]+$/)))
type Sessions = v.InferOutput<typeof sessionsSchema>

/*  update the sessions under a cross-process lock (as several chats can start and end at
    once), failing on a corrupt state file instead of dropping all sessions  */
const updateSessions = async (fn: (known: Sessions) => void): Promise<Sessions> => {
    const file = path.join(userStateDir(), "chat", `${Task.projectIdOf(TaskStoreConnect.projectRoot())}.yaml`)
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

/*  the configuration directory of Claude Code  */
const claudeHome = (): string => {
    const home = process.env.CLAUDE_CONFIG_DIR ?? ""
    return home !== "" ? home : path.join(os.homedir(), ".claude")
}

/*  whether Claude Code saved the transcript of the session <session> (below the directory of any
    project of its configuration directory), as it does only with the first prompt, so a session
    without one cannot be resumed, but only created again under its id  */
const claudeSaved = (session: string): boolean => {
    const dir = path.join(claudeHome(), "projects")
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
    (keep both in sync), the kind of the chat, the "ASE_SERVICE_*" ones of the ASE service, and the
    session markers Claude (as of 2.1.332), Copilot (as of 1.0.97), and Codex (as of 0.172) set for
    their child processes and MCP servers, with which a chat would run as a child of, resp. reuse,
    the starting session  */
const ENV_DROP = [
    "ASE_VERSION", "ASE_PLUGIN_ROOT", "ASE_USER_ID", "ASE_PROJECT_ID", "ASE_PROJECT_BOXING",
    "ASE_PROJECT_TASK_LIFECYCLE", "ASE_PROJECT_TASK_DEFAULT_SOURCE", "ASE_PROJECT_TASK_DEFAULT_CHANGESET",
    "ASE_PROJECT_TASK_DEFAULT_TARGET", "ASE_SPEC_BASEDIR", "ASE_SPEC_SCHEMA", "ASE_TASK_ID",
    "ASE_SESSION_ID", "ASE_HEADLESS", "ASE_AGENT_TOOL", "ASE_CHAT_KIND",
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
    the task <task> (if not empty) as the active task of its session, and the kind of a task resp.
    board chat, telling it its role (for both see "ase hook session-start")  */
const chatEnv = (task: string, session: string): Record<string, string> => {
    const env: Record<string, string> = {}
    for (const [ key, value ] of Object.entries(process.env))
        if (value !== undefined && !ENV_DROP.includes(key) && !key.startsWith("ASE_SERVICE_"))
            env[key] = value
    const kind = /^(task|board):/.exec(session)?.[1]
    return {
        ...env,
        ...(task !== ""        ? { ASE_TASK_ID:   task } : {}),
        ...(kind !== undefined ? { ASE_CHAT_KIND: kind } : {})
    }
}

/*  the invocation of the agent tool of a chat: its program, arguments, working directory,
    and environment  */
type ChatInvocation = {
    cli:  string
    args: string[]
    cwd:  string
    env:  Record<string, string>
}

/*  prepare the chat with the agent tool in a new, unnamed session, resp. in the named session,
    which is resumed, else (or when forced) created, where the named session is kept even on a
    failure of the agent tool (as a failure can also stem from its additional arguments), so
    only a forced new session replaces a session which cannot be resumed anymore  */
const chatPrepare = async (opts: ChatOptions): Promise<ChatInvocation> => {
    for (const arg of opts.args)
        if (chatArgsDenied[opts.tool].some((opt) => arg === opt || arg.startsWith(`${opt}=`)))
            throw new Error(`chat: option "${arg}" of the agent tool conflicts with the session of the chat`)
    const cli = toolSpecs[opts.tool].cli
    await which(cli).catch(() => {
        throw new Error(`chat: requires "${cli}", which was not found in $PATH`)
    })

    /*  run the agent tool in the project root (never in a temporary ASE worktree), as it
        keeps its sessions per directory, matching the persisted sessions of the project  */
    const cwd = TaskStoreConnect.projectRoot()
    const env = chatEnv(opts.task, opts.session)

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
    return { cli, args: [ ...chatArgs[opts.tool](session, resume), ...opts.args ], cwd, env }
}

/*  whether the agent tool of a chat is working on a turn, from the OSC 7501 status reports of
    Claude (state "working"), sent once the terminal answered its probe, else from the glyph of its
    window title (a spinner glyph while working, "✳" while waiting for input, none in a terminal
    answering the probe or with the title mark of Claude turned off, which keeps the state), scanned
    across the chunks of the output (the tail of the last one kept for a sequence split between two)  */
export type ChatBusy = { busy: boolean, tail: Buffer, status: boolean }
const chatStates = new Set([ "idle", "working", "blocked", "done", "error", "clear" ])
export const chatBusyScan = (state: ChatBusy, data: Buffer): void => {
    const all = Buffer.concat([ state.tail, data ])
    const end = (at: number, len: number): number | undefined =>
        [ all.indexOf(0x07, at + len), all.indexOf(0x1b, at + len) ].filter((i) => i >= 0).sort((a, b) => a - b)[0]

    /*  take the last complete status report (skipping the probe and invalid reports)  */
    let at = all.lastIndexOf("\x1b]7501;")
    while (at >= 0) {
        const stop  = end(at, 7)
        const value = stop === undefined ? undefined : all.subarray(at + 7, stop).toString("utf8")
            .split(":").map((pair) => pair.split("=")).find(([ key ]) => key === "state")?.[1]
        if (value !== undefined && chatStates.has(value)) {
            state.status = true
            state.busy   = value === "working"
            break
        }
        at = at > 0 ? all.lastIndexOf("\x1b]7501;", at - 1) : -1
    }

    /*  take the glyph of the last complete window title, unless status reports arrive  */
    if (!state.status) {
        const pos  = Math.max(all.lastIndexOf("\x1b]0;"), all.lastIndexOf("\x1b]2;"))
        const stop = pos >= 0 ? end(pos, 4) : undefined
        if (stop !== undefined) {
            const glyph = /^([^\p{L}\p{N}\s]) /u.exec(all.subarray(pos + 4, stop).toString("utf8"))
            if (glyph !== null)
                state.busy = glyph[1] !== "✳"
        }
    }
    state.tail = all.subarray(Math.max(0, all.length - 1024))
}

/*  the voice dictation of a chat with the agent tool (null for none): its language, its mode, and
    whether it has to be enabled: only Claude takes it, unless its settings (the most specific ones
    first) disable it, and only with sound on its machine (a sound device, which a container usually
    lacks, or WSLg under WSL), in the mode of its settings, or else the tap mode, as the hold mode
    depends on the timing of key repetitions, and enabled unless its settings fully configure it  */
type ClaudeSettings = { language?: string, voice?: { enabled?: boolean, mode?: string }, voiceEnabled?: boolean }
type ChatVoice      = { language: string, mode: ChatVoiceMode, enable: boolean }
const chatVoice = (tool: Tool): ChatVoice | null => {
    if (tool !== "claude" || (process.platform === "linux" && ![ "/dev/snd", "/mnt/wslg" ].some((dir) => fs.existsSync(dir))))
        return null
    const local = path.join(TaskStoreConnect.projectRoot(), ".claude")
    const known = [
        path.join(local, "settings.local.json"),
        path.join(local, "settings.json"),
        path.join(claudeHome(), "settings.json")
    ].map((file) => {
        try {
            return (JSON.parse(fs.readFileSync(file, "utf8")) ?? {}) as ClaudeSettings
        }
        catch {
            /*  skip missing or invalid settings  */
            return {} as ClaudeSettings
        }
    })

    /*  the deprecated "voiceEnabled" applies only without any "voice.enabled"  */
    const enabled =
        known.find((settings) => settings.voice?.enabled !== undefined)?.voice?.enabled ??
        known.find((settings) => settings.voiceEnabled   !== undefined)?.voiceEnabled
    const mode = known.find((settings) => settings.voice?.mode !== undefined)?.voice?.mode
    if (enabled === false)
        return null
    return {
        language: known.find((settings) => (settings.language ?? "") !== "")?.language ?? "english",
        mode:     mode === "hold" ? "hold" : "tap",
        enable:   enabled === undefined || mode === undefined
    }
}

/*  the voice dictation of the chats started by the ASE service (if any), by their keys  */
export const chatVoices = new Map<string, ChatVoice>()

/*  the names of the modifiers in the key bindings of Claude, by their bits in the Kitty Keyboard Protocol  */
const voiceModifiers: { bit: number, label: string, names: string[] }[] = [
    { bit: 4, label: "Ctrl",  names: [ "ctrl", "control" ] },
    { bit: 2, label: "Alt",   names: [ "alt", "opt", "option", "meta" ] },
    { bit: 1, label: "Shift", names: [ "shift" ] },
    { bit: 8, label: "Cmd",   names: [ "cmd", "command", "super", "win" ] }
]

/*  determine the key of the voice dictation of Claude from the key bindings of the user, which Claude
    follows even while it runs: the default Space, unless another key replaces it (as Claude uses a
    single one only), or null if there is none, or one which is no (modified) character  */
export const chatVoiceKey = (): ChatVoiceKey | null => {
    const bound = new Map<string, unknown>([ [ "space", "voice:pushToTalk" ] ])
    try {
        const file = path.join(claudeHome(), "keybindings.json")
        const cfg  = JSON.parse(fs.readFileSync(file, "utf8")) as { bindings: { context: string, bindings: object }[] }
        const user = cfg.bindings.filter((block) => block.context === "Chat").flatMap((block) => Object.entries(block.bindings))
        for (const [ key, action ] of user) {
            /*  a later binding takes precedence, so keep the order of the last ones  */
            bound.delete(key.toLowerCase())
            bound.set(key.toLowerCase(), action)
        }
    }
    catch {
        /*  use the default on missing or invalid key bindings  */
    }
    const keys  = [ ...bound ].filter(([ , action ]) => action === "voice:pushToTalk").map(([ key ]) => key)
    const parts = (keys.findLast((key) => key !== "space") ?? keys[0] ?? "").split("+")
    const name  = parts.pop() ?? ""
    const char  = name === "space" ? " " : name
    const mods  = parts.map((part) => voiceModifiers.find((modifier) => modifier.names.includes(part)))
    if (!/^[\x20-\x7e]$/.test(char) || mods.includes(undefined))
        return null
    const bits  = mods.reduce((sum, modifier) => sum | (modifier?.bit ?? 0), 0)
    const label = [
        ...voiceModifiers.filter((modifier) => (bits & modifier.bit) !== 0).map((modifier) => modifier.label),
        name === "space" ? "Space" : name.toUpperCase()
    ].join("+")

    /*  the traditional input where there is one, else the one of the Kitty Keyboard Protocol  */
    let input = `\x1b[${char.charCodeAt(0)};${bits + 1}u`
    if (bits === 0)
        input = char
    else if (bits === 2)
        input = `\x1b${char}`
    else if (bits === 4 && /^[a-z]$/.test(char))
        input = String.fromCharCode(char.charCodeAt(0) - 96)
    return { label, char, mods: bits, input }
}

/*  the key of the pseudo-terminal session of a detachable chat in the named session  */
export const chatKey = (tool: Tool, session: string): string =>
    `chat:${tool}:${session}`

/*  the start of a detachable chat (see <opts>) by the ASE service itself (for the web board, see
    "ase-task-board-web-server"), in a terminal with all colors (as all clients, terminals and
    browsers, are emulating xterm), in the fixed light color theme of Claude, as the web board shows
    the chat on a light background, with its voice dictation (see "chatVoice"), by default in the tap
    mode (where a Space in an empty prompt starts, and another one stops and sends it), and
    identified as Ghostty, which its emulator is built on (so the inline images of ASE use the Kitty
    Graphics Protocol, which the emulator renders), with the own image thumbnails of Claude off by
    default (as ASE shows the ones of the pasted images)  */
const chatServiceStart = async (log: Log, opts: ChatOptions, cols: number, rows: number): Promise<PtySpec> => {
    const { cli, args, cwd, env } = await chatPrepare(opts)

    /*  Claude in the task board terminals runs without the "CLAUDEX_FLAGS" of the user  */
    if (opts.tool === "claude")
        delete env.CLAUDEX_FLAGS
    const cfg = new Config("config", configSchema, log)
    cfg.read()
    const voice    = chatVoice(opts.tool)
    if (voice !== null)
        chatVoices.set(chatKey(opts.tool, opts.session), voice)
    else
        chatVoices.delete(chatKey(opts.tool, opts.session))
    const settings = { theme: "light", ...(voice?.enable ? { voice: { enabled: true, mode: voice.mode } } : {}) }
    return {
        file: cli,
        args: [ ...args, ...(opts.tool === "claude" ? [ "--settings", JSON.stringify(settings) ] : []) ],
        cwd,
        env:  { CLAUDE_CODE_IMAGE_THUMBNAILS: "0", ...ptyTermEnv(env), TERM_PROGRAM: "ghostty" },
        cols,
        rows,
        idle: parseIdle(String(cfg.get("agent.chat.idle")))
    }
}

/*  the start of the detachable chat about the task <id> by the ASE service itself (see
    "chatServiceStart"), in the same session as "ase task chat --detachable"  */
export const chatTaskStart = async (log: Log, id: string, tool: Tool, cols: number, rows: number): Promise<PtySpec> => {
    Task.validateId(id)
    const opts: ChatOptions = { tool, session: `task:${id}`, fresh: false, task: id, args: [], detachable: true }
    return chatServiceStart(log, opts, cols, rows)
}

/*  the start of the detachable board chat <name> by the ASE service itself (see "chatServiceStart"),
    not bound to a task, in the session "board:<name>", always with Claude  */
export const chatBoardChatStart = async (log: Log, name: string, cols: number, rows: number): Promise<PtySpec> => {
    validateSessionName(name)
    const opts: ChatOptions = { tool: "claude", session: `board:${name}`, fresh: false, task: "", args: [], detachable: true }
    return chatServiceStart(log, opts, cols, rows)
}

/*  chat with the agent tool (see "chatPrepare") in the foreground, resp. (if detachable) in a
    pseudo-terminal session of the ASE service (see "ase-pty-client"), which is started (unless
    it runs already) with the environment of this process and keeps running while detached,
    and return the exit code of the agent tool, resp. null if the user detached  */
export const runChat = async (log: Log, opts: ChatOptions): Promise<number | null> => {
    if (!process.stdin.isTTY || !process.stdout.isTTY)
        throw new Error("chat: requires a terminal on standard input and output")
    if (!opts.detachable) {
        /*  refuse to resume the named session while a detachable chat runs in it, asking an
            already running ASE service only (as an unusable one hosts no detachable chat)  */
        if (opts.session !== "") {
            const { PtyClient } = await import("./ase-pty-client.js")
            const client  = await PtyClient.connectExisting(log, "chat").catch(() => null)
            const running = client !== null && await client.running(chatKey(opts.tool, opts.session)).catch(() => false)
            if (running)
                throw new Error(`chat: a detachable chat runs in session "${opts.session}" ` +
                    "(attach to it with --detachable, resp. end it with --kill)")
        }
        const { cli, args, cwd, env } = await chatPrepare(opts)
        const result = await execa(cli, args, { cwd, env, extendEnv: false, stdio: "inherit", reject: false })
        return result.exitCode ?? 1
    }

    /*  attach to the session of the named session, after starting it, unless it runs already
        (where a running one is attached to only without a forced new session, without an idle
        time, and without additional arguments, which would be ignored otherwise)  */
    const { PtyClient } = await import("./ase-pty-client.js")
    const { client, key, running } = await chatOpen(log, opts, PtyClient.size())
    if (running && (opts.fresh || opts.args.length > 0 || opts.idle !== undefined))
        throw new Error(`chat: the chat in session "${opts.session}" runs already (attach to it without ` +
            "a new session, without an idle time, and without additional arguments of the agent tool)")
    return client.attach(key, opts.buttons)
}

/*  start the detachable chat in the named session (see "runChat") in a pseudo-terminal session
    of the ASE service at a terminal size, unless it runs already, and resolve the client of the
    service, the key of the session, and whether it ran already  */
type ChatOpened = { client: PtyClient, key: string, running: boolean }
const chatOpen = async (log: Log, opts: ChatOptions, size: { cols: number, rows: number }): Promise<ChatOpened> => {
    if (opts.session === "")
        throw new Error("chat: a detachable chat requires a named session")
    const { PtyClient } = await import("./ase-pty-client.js")
    if (!PtyClient.permitted(log))
        throw new Error("chat: a detachable chat requires the authentication of the ASE service " +
            "(\"project.service.auth\" other than \"none\")")
    const key     = chatKey(opts.tool, opts.session)
    const client  = await PtyClient.connect(log, "chat")
    let   running = await client.running(key)
    if (!running) {
        const { cli, args, cwd, env } = await chatPrepare(opts)
        let idle = opts.idle
        if (idle === undefined) {
            const cfg = new Config("config", configSchema, log)
            cfg.read()
            idle = parseIdle(String(cfg.get("agent.chat.idle")))
        }
        running = !await client.start(key, { file: cli, args, cwd, env, ...size, idle })
    }
    return { client, key, running }
}

/*  end the detachable chat in the named session (see "runChat"), resolving whether it ran,
    while the named session itself stays resumable  */
export const killChat = async (log: Log, tool: Tool, session: string): Promise<boolean> => {
    const { PtyClient } = await import("./ase-pty-client.js")
    const client = await PtyClient.connectExisting(log, "chat")
    if (client === null)
        return false
    return client.kill(chatKey(tool, session))
}

