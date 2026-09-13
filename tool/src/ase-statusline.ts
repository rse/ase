/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import fs                                           from "node:fs"
import os                                           from "node:os"
import path                                         from "node:path"
import { execFileSync }                             from "node:child_process"

import { Command, InvalidArgumentError }            from "commander"
import { execaSync }                                from "execa"
import { Chalk }                                    from "chalk"
import type { ForegroundColorName }                 from "chalk"

import type Log                                     from "./ase-lib-log.js"
import { Config, sessionState }                     from "./ase-config-core.js"
import { configSchema }                             from "./ase-config-schema.js"
import { parseScope, userStateDir, projectIdOf }    from "./ase-config-scope.js"
import { readStdin, writeStdout }                   from "./ase-lib-stdio.js"
import { parseTool, type Tool }                     from "./ase-setup-common.js"
import { monthCostForRender, refreshMonthCostCache, refreshPricesCache } from "./ase-statusline-cost.js"
import pkg                                          from "../package.json" with { type: "json" }

/*  forced-color chalk instance: stdout is a pipe under Anthropic Claude Code CLI,
    so chalk auto-detection would yield level 0; force level 1 to keep
    emitting ANSI sequences  */
const c = new Chalk({ level: 1 })

/*  set of valid <color>...</color> markup names (chalk basic foreground colors plus "default")  */
const COLORS: ReadonlySet<string> = new Set<ForegroundColorName | "default">([
    "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white", "default"
])

/*  shape of the JSON payload Anthropic Claude Code CLI / Copilot CLI passes on stdin
    (Copilot CLI's payload is mostly a subset of Anthropic Claude Code CLI's, with the
    extra top-level "cwd" field and without "effort", "thinking",
    "output_style", and "rate_limits"; the "context_window.current_usage"
    sub-object is shared, and "model.display_name" plus the cost,
    workspace, session and version fields are also shared. Copilot CLI has
    no "effort" field at all and instead embeds the reasoning effort as a
    " · "-separated segment of "model.display_name", so the effort has
    to be split off there again -- see splitCopilotModel below)  */
interface StatuslineInput {
    cwd?: string
    workspace?: {
        current_dir?: string
    }
    model?: {
        display_name?: string
    }
    context_window?: {
        /*  shared by both harnesses (Copilot's "total_*" are cumulative
            session sums, Claude's reflect the live window since v2.1.132)  */
        used_percentage?:      number | null
        total_input_tokens?:   number
        total_output_tokens?:  number
        context_window_size?:  number
        /*  GitHub Copilot CLI only: live-context view  */
        current_context_tokens?:          number
        displayed_context_limit?:         number
        current_context_used_percentage?: number
        last_call_input_tokens?:          number
        current_usage?: {
            input_tokens?:                number
            output_tokens?:               number
            cache_creation_input_tokens?: number
            cache_read_input_tokens?:     number
        } | null
    }
    effort?: {
        level?: string
    }
    thinking?: {
        enabled?: boolean
    }
    session_id?:      string
    session_name?:    string
    transcript_path?: string
    version?:         string
    output_style?: {
        name?: string
    }
    cost?: {
        total_cost_usd?:        number
        total_duration_ms?:     number
        total_api_duration_ms?: number
        total_lines_added?:     number
        total_lines_removed?:   number
    }
    rate_limits?: {
        five_hour?: {
            used_percentage?: number
            resets_at?:       string | number
        }
        seven_day?: {
            used_percentage?: number
            resets_at?:       string | number
        }
    }
}

/*  internal command options type  */
interface StatuslineOpts {
    tool:             string
    width:            number
    margin:           number
    padding:          number
    icons:            boolean
    labels:           boolean
    monthCostTtl:     number
    refreshMonthCost: boolean
    refreshPrices:    boolean
}

/*  custom argument parser for Commander: non-negative integer  */
const parseInteger = (name: string) => (value: string): number => {
    if (!/^\d+$/.test(value))
        throw new InvalidArgumentError(`${name} must be a non-negative integer`)
    return Number.parseInt(value, 10)
}

/*  detect terminal column width via /dev/tty (stdout is a pipe under Anthropic Claude Code CLI)  */
const detectTermWidth = (): number => {
    let width = 0
    let tty: number | null = null
    try {
        tty = fs.openSync("/dev/tty", "r")
        const out = execFileSync("tput", [ "cols" ], { stdio: [ tty, "pipe", "ignore" ] })
        width = Number.parseInt(out.toString("utf8").trim(), 10) || 0
    }
    catch {
        /*  no controlling terminal  */
    }
    finally {
        if (tty !== null) {
            try {
                fs.closeSync(tty)
            }
            catch {
                /*  best-effort  */
            }
        }
    }
    return width
}

/*  format a count as a compact human-readable string with the given scaling base  */
const formatScaled = (n: number, base: number): string => {
    if (!Number.isFinite(n) || n < 0)
        return "0"
    if (n >= base ** 3)
        return `${(n / base ** 3).toFixed(1)}G`
    if (n >= base ** 2)
        return `${(n / base ** 2).toFixed(1)}M`
    if (n >= base)
        return `${(n / base).toFixed(1)}k`
    return `${n}`
}

/*  format a token count as a compact human-readable string (e.g. 334k, 104.9M)  */
const formatTokens = (n: number): string => formatScaled(n, 1000)

/*  the roundest number of the interval (<lo>, <hi>], i.e., the one with the fewest significant
    digits (among several, the one nearest to <mid>), else <mid> itself  */
const roundest = (lo: number, hi: number, mid: number): number => {
    const top = hi * (1 + 1e-9)
    for (let digits = 1; digits <= 3; digits++) {
        const step  = 10 ** (Math.floor(Math.log10(top)) - digits + 1)
        const first = Math.floor(lo / step) + 1
        const last  = Math.floor(top / step)
        if (first <= last)
            return Math.min(last, Math.max(first, Math.round(mid / step))) * step
    }
    return Math.round(mid)
}

/*  format a byte count as a compact human-readable string (e.g. 33.2G, 512M)  */
const formatBytes = (n: number): string => formatScaled(n, 1024)

/*  format a millisecond duration as a compact human-readable string (e.g. 6d 12hr 7m, 4hr 27m, 12m 30s)  */
const formatDurationMs = (ms: number): string => {
    if (!Number.isFinite(ms) || ms < 0)
        return "0s"
    const totalSec = Math.floor(ms / 1000)
    const days     = Math.floor(totalSec / 86400)
    const hours    = Math.floor((totalSec % 86400) / 3600)
    const mins     = Math.floor((totalSec % 3600)  / 60)
    const secs     = totalSec % 60
    if (days > 0)
        return `${days}d ${hours}hr ${mins}m`
    if (hours > 0)
        return `${hours}hr ${mins}m`
    if (mins > 0)
        return `${mins}m ${secs}s`
    return `${secs}s`
}

/*  format a wall-clock duration as elapsed hours+minutes (e.g. 92hr 40m), without day rollover  */
const formatHoursMinutes = (ms: number): string => {
    if (!Number.isFinite(ms) || ms < 0)
        return "0hr 0m"
    const totalMin = Math.floor(ms / 60000)
    const hours    = Math.floor(totalMin / 60)
    const mins     = totalMin % 60
    return `${hours}hr ${mins}m`
}

/*  format an ISO timestamp or numeric Unix timestamp as a remaining-time relative to now (e.g. 4hr 27m, 6d 12hr 7m)  */
const formatTimeUntil = (when: string | number | undefined): string => {
    let target: number
    if (typeof when === "number") {
        if (!Number.isFinite(when))
            return ""
        /*  values below 1e12 are Unix seconds, otherwise milliseconds  */
        target = when < 1e12 ? when * 1000 : when
    }
    else if (typeof when === "string")
        target = Date.parse(when)
    else
        return ""
    if (!Number.isFinite(target))
        return ""
    const delta = target - Date.now()
    if (delta <= 0)
        return "0m"
    return formatDurationMs(delta)
}

/*  format a USD cost as a dollar string with 2 decimals (e.g. $54.44)  */
const formatCostUsd = (n: number): string => {
    if (!Number.isFinite(n) || n < 0)
        return "$0.00"
    return `$${n.toFixed(2)}`
}

/*  probe local git status for the given working directory  */
const probeGit = (cwd: string): { branch: string, untracked: number, added: number, removed: number } => {
    const gitCmd = (...args: string[]): string =>
        execFileSync("git", [ "-C", cwd, ...args ],
            { stdio: [ "ignore", "pipe", "ignore" ], timeout: 1000 }).toString("utf8")
    try {
        const branch    = gitCmd("rev-parse", "--abbrev-ref", "HEAD").trim()
        const porc      = gitCmd("status", "--porcelain")
        const lines     = porc.split("\n").filter((l) => l.length > 0)
        const untracked = lines.filter((l) => l.startsWith("??")).length
        let added   = 0
        let removed = 0
        try {
            const shortstat = gitCmd("diff", "--shortstat", "HEAD")
            const mAdd = shortstat.match(/(\d+)\s+insertion/)
            const mDel = shortstat.match(/(\d+)\s+deletion/)
            if (mAdd !== null) added   = Number.parseInt(mAdd[1]!, 10)
            if (mDel !== null) removed = Number.parseInt(mDel[1]!, 10)
        }
        catch {
            /*  no HEAD yet or git failure; leave counts at 0  */
        }
        return { branch, untracked, added, removed }
    }
    catch {
        return { branch: "", untracked: 0, added: 0, removed: 0 }
    }
}

/*  probe local memory usage in bytes (used/total) using OS-portable helpers  */
const probeMemory = (): { used: number, total: number } => {
    try {
        const total = os.totalmem()
        const free  = os.freemem()
        return { used: total - free, total }
    }
    catch {
        return { used: 0, total: 0 }
    }
}

/*  set of reasoning effort levels GitHub Copilot CLI offers in its effort picker  */
const EFFORTS: ReadonlySet<string> = new Set<string>([
    "low", "medium", "high", "xhigh", "max"
])

/*  split a GitHub Copilot CLI "model.display_name" into its plain model name and its
    reasoning effort: Copilot CLI renders the display name as the model label, followed
    by the optional request multiplier, the optional reasoning effort and the optional
    context tier, all separated by " · " (e.g. "gpt-5.4 (2x) · high · 1M context"), so
    only a segment matching a known effort level is taken as the effort  */
const splitCopilotModel = (display: string): { name: string, effort: string } => {
    const parts  = display.split(" · ")
    const effort = parts.filter((part) =>  EFFORTS.has(part.toLowerCase()))
    const name   = parts.filter((part) => !EFFORTS.has(part.toLowerCase()))
    if (effort.length === 0)
        return { name: display, effort: "" }
    return { name: name.join(" · "), effort: effort[0].toLowerCase() }
}

/*  memoize a zero-argument function, computing its value at most once on first use  */
const memoize = <T>(fn: () => T): (() => T) => {
    let cache: { value: T } | null = null
    return (): T => (cache ??= { value: fn() }).value
}

/*  type of the rate-limit windows information  */
type RateLimits = NonNullable<StatuslineInput["rate_limits"]>

/*  the ChatGPT backend endpoint providing the OpenAI Codex subscription usage  */
const CODEX_USAGE = "https://chatgpt.com/backend-api/wham/usage"

/*  time-to-live (in milliseconds) of the cached OpenAI Codex subscription usage  */
const CODEX_USAGE_TTL = 60 * 1000

/*  type of a single rate-limit window in the OpenAI Codex usage response  */
type CodexUsageWindow = {
    used_percent?:         number
    limit_window_seconds?: number
    reset_at?:             number
}

/*  type of the (relevant subset of the) OpenAI Codex usage response  */
type CodexUsageResponse = {
    rate_limit?: {
        primary_window?:   CodexUsageWindow | null
        secondary_window?: CodexUsageWindow | null
    } | null
}

/*  fetch the rate-limit windows directly from the ChatGPT backend with the credential
    stored by the OpenAI Codex CLI; the result (even a failed one) is cached for a short
    time, as the statusline is rendered frequently, and no failure is ever raised  */
const fetchCodexLimits = async (): Promise<RateLimits | undefined> => {
    /*  reuse the cached result while it is still fresh  */
    const cacheFile = path.join(userStateDir(), "statusline-codex-usage.json")
    let cache: { time?: number, limits?: RateLimits } = {}
    try {
        cache = (JSON.parse(fs.readFileSync(cacheFile, "utf8")) ?? {}) as typeof cache
    }
    catch {
        /*  no (valid) cache yet  */
    }
    if (typeof cache.time === "number" && Math.abs(Date.now() - cache.time) < CODEX_USAGE_TTL)
        return cache.limits

    /*  query the usage endpoint (keeping the stale result on any failure)  */
    let limits = cache.limits
    try {
        const dir   = process.env.CODEX_HOME ?? ""
        const home  = dir !== "" ? dir : path.join(os.homedir(), ".codex")
        const auth  = JSON.parse(fs.readFileSync(path.join(home, "auth.json"), "utf8")) as
            { tokens?: { access_token?: string, account_id?: string } } | null
        const token = auth?.tokens?.access_token
        if (typeof token === "string" && token !== "") {
            const res = await fetch(CODEX_USAGE, {
                headers: {
                    "Authorization":      `Bearer ${token}`,
                    "ChatGPT-Account-ID": auth?.tokens?.account_id ?? "",
                    "User-Agent":         `ase/${pkg.version}`
                },
                signal: AbortSignal.timeout(3 * 1000)
            })
            if (res.ok) {
                /*  classify windows by their length, as plans without a 5h limit
                    report the 7d window in the primary slot  */
                const usage = await res.json() as CodexUsageResponse | null
                const wins  = [ usage?.rate_limit?.primary_window, usage?.rate_limit?.secondary_window ]
                    .filter((w): w is CodexUsageWindow => w !== undefined && w !== null)
                const win5h = wins.find((w) => (w.limit_window_seconds ?? 5 * 3600) <  24 * 3600)
                const win7d = wins.find((w) => (w.limit_window_seconds ?? 0)        >= 24 * 3600)
                limits = {}
                if (win5h !== undefined)
                    limits.five_hour = { used_percentage: win5h.used_percent, resets_at: win5h.reset_at }
                if (win7d !== undefined)
                    limits.seven_day = { used_percentage: win7d.used_percent, resets_at: win7d.reset_at }
            }
        }
    }
    catch {
        /*  credential unreadable or endpoint unreachable  */
    }

    /*  update the cache  */
    try {
        fs.mkdirSync(path.dirname(cacheFile), { recursive: true })
        fs.writeFileSync(cacheFile, JSON.stringify({ time: Date.now(), limits }) + "\n", "utf8")
    }
    catch {
        /*  best-effort  */
    }
    return limits
}

/*  type of the configuration values shown in the statusline  */
type StatuslineCfg = { taskId: string, persona: string, guidance: string, boxing: string, lifecycle: string }

/*  probe the configuration values shown in the statusline from the configuration
    and the state of a session, falling back to the environment variables  */
const probeConfig = (log: Log, session: string): StatuslineCfg => {
    let taskId    = process.env.ASE_TASK_ID                ?? "default"
    let persona   = process.env.ASE_PERSONA_STYLE          ?? ""
    let guidance  = process.env.ASE_GUIDANCE_LEVEL         ?? ""
    let boxing    = process.env.ASE_PROJECT_BOXING         ?? ""
    let lifecycle = process.env.ASE_PROJECT_TASK_LIFECYCLE ?? ""
    try {
        const cfg = new Config("config", configSchema, log, parseScope(`session:${session}`))
        cfg.read("lenient")
        const get = (key: string, fallback: string): string =>
            String(cfg.get(key) ?? "").trim() || fallback
        persona   = get("agent.persona",          persona)
        guidance  = get("agent.guidance",         guidance)
        boxing    = get("project.boxing",         boxing)
        lifecycle = get("project.task.lifecycle", lifecycle)
    }
    catch {
        /*  cascade unavailable; keep env-var fallbacks  */
    }
    try {
        const state = sessionState(log, session)
        state.read("lenient")
        taskId = String(state.get("task") ?? "").trim() || taskId
    }
    catch {
        /*  session state unavailable; keep env-var fallback  */
    }
    return { taskId, persona, guidance, boxing, lifecycle }
}

/*  type of the context of the placeholder renderers: the input data, the target tool,
    the rate-limit windows, the output helpers, and the lazy memoized probes  */
type RenderCtx = {
    data:         StatuslineInput
    tool:         Tool
    limits:       RateLimits | undefined
    emit:         (chunk: string) => void
    prefix:       (icon: string, label: string) => string
    getSession:   () => string
    getCfg:       () => StatuslineCfg
    getModel:     () => { name: string, effort: string }
    getGit:     () => ReturnType<typeof probeGit>
    getMem:     () => ReturnType<typeof probeMemory>
    monthCostTtl: number
}

/*  create the identifier to renderer map: each callback fetches its own information
    directly from data (or via the lazy probes for shared values)  */
const createRenderers = (ctx: RenderCtx): Record<string, () => void> => {
    const { data, tool, limits, emit, prefix, getSession, getCfg, getModel, getGit, getMem, monthCostTtl } = ctx

    /*  the context figures: the used percentage and the current tokens (probing the live-context
        fields first and falling back to the cumulative ones, as GitHub Copilot CLI reports the
        live window separately, whereas Anthropic Claude Code CLI folds it into "total_input_tokens"),
        the full context window (else estimated from both), and, for Anthropic Claude Code CLI
        only, the auto-compact window (zero if unknown or not below the full one), estimated as
        the roundest number within the rounding of the used percentage, which it reports against
        this window since 2.1.336, but only as an integer  */
    const context = () => {
        const cw  = data.context_window
        const pct = cw?.current_context_used_percentage ?? cw?.used_percentage ?? 0
        const cur = cw?.current_context_tokens ?? cw?.last_call_input_tokens ?? cw?.total_input_tokens ?? 0
        let full  = cw?.displayed_context_limit ?? cw?.context_window_size ?? 0
        let est   = 0
        if (pct > 0 && cur > 0) {
            const [ up, down ] = Number.isInteger(pct) ? [ 1, 0.5 ] : [ 0.01, 0.01 ]
            est = roundest(cur * 100 / (pct + up), cur * 100 / Math.max(pct - down, 0.01), cur * 100 / pct)
        }
        let auto = tool === "claude" ? est : 0
        if (full === 0) {
            full = est
            auto = 0
        }
        else if (auto >= full * 0.98)
            auto = 0
        return { pct, cur, full, auto }
    }

    /*  render a configuration value (if non-empty) with its icon and label  */
    const cfgValue = (key: keyof StatuslineCfg, icon: string, label: string) => () => {
        const value = getCfg()[key]
        if (value !== "")
            emit(`${prefix(icon, label)}${c.bold(value)}`)
    }
    return {
        /*  ==== SCOPE ====  */
        u: () => {
            const user = process.env.USER ?? process.env.LOGNAME ?? "unknown"
            emit(`${prefix("※", "user")}${c.bold(user)}`)
        },
        p: () => {
            const id = projectIdOf(data.workspace?.current_dir ?? "")
            emit(`${prefix("⚑", "project")}${c.bold(id)}`)
        },
        T: cfgValue("taskId", "◉", "task"),
        s: () => emit(`${prefix("⏻", "session")}${c.bold(getSession())}`),

        /*  ==== MODEL ====  */
        m: () => {
            const { name } = getModel()
            emit(`${prefix("⚙", "model")}${c.bold(name)}`)
        },
        e: () => {
            const { effort } = getModel()
            emit(`${prefix("⚒", "effort")}${c.bold(effort !== "" ? effort : "unknown")}`)
        },
        t: () => {
            const thinking = data.thinking?.enabled === true ? "yes" : "no"
            emit(`${prefix("⚛", "thinking")}${c.bold(thinking)}`)
        },

        /*  ==== OUTPUT ====  */
        O: () => {
            const styleName = data.output_style?.name ?? ""
            if (styleName !== "")
                emit(`${prefix("≡", "style")}${c.bold(styleName)}`)
        },
        P: cfgValue("persona",   "☯", "persona"),
        h: cfgValue("guidance",  "▶", "guidance"),
        B: cfgValue("boxing",    "▢", "boxing"),
        L: cfgValue("lifecycle", "⟳", "lifecycle"),

        /*  ==== CONTEXT ====  */
        c: () => {
            /*  render the bar over the full context window, with the current tokens dark, the rest
                of the auto-compact window light, and the rest of the full window light and dimmed, resp.,
                without a known auto-compact window, as the used percentage (dark) and the rest (light)  */
            const { pct, cur, full, auto } = context()
            const percent = Math.min(100, Math.max(0, Math.floor(pct)))
            const barSize = 20
            const cells   = (n: number) => Math.min(barSize, Math.max(0, Math.round(n / full * barSize)))
            const used    = auto > 0 ? cells(cur) : Math.round(percent / 100 * barSize)
            const until   = auto > 0 ? Math.max(used, cells(auto)) : used
            const rest    = "░".repeat(barSize - until)
            const bar     = "█".repeat(used) + "░".repeat(until - used) + (auto > 0 ? c.dim(rest) : rest)
            emit(`${prefix("◔", "context")}${bar} ${percent}% (${formatTokens(cur)})`)
        },
        C: () => {
            const { cur, full, auto } = context()
            if (full > 0)
                emit(`${prefix("◆", "tokens")}${c.bold(formatTokens(cur) + "/" +
                    (tool === "claude" ? formatTokens(auto > 0 ? auto : full) + "/" : "") + formatTokens(full))}`)
        },

        /*  ==== RATE LIMITS ====  */
        S: () => {
            const pct5h = limits?.five_hour?.used_percentage
            const s     = pct5h !== undefined ? `${pct5h.toFixed(1)}%` : "-"
            emit(`${prefix("⏲", "5h-usage")}${c.bold(s)}`)
        },
        D: () => {
            const until5h = limits?.five_hour?.resets_at
            const s       = formatTimeUntil(until5h)
            emit(`${prefix("⏱", "5h-resets")}${c.bold(s !== "" ? s : "-")}`)
        },
        W: () => {
            const pctWk = limits?.seven_day?.used_percentage
            const s     = pctWk !== undefined ? `${pctWk.toFixed(1)}%` : "-"
            emit(`${prefix("⏲", "7d-usage")}${c.bold(s)}`)
        },
        Q: () => {
            const untilWk = limits?.seven_day?.resets_at
            const s       = formatTimeUntil(untilWk)
            emit(`${prefix("⏱", "7d-resets")}${c.bold(s !== "" ? s : "-")}`)
        },

        /*  ==== COSTS ====  */
        H: () => {
            const sessDurMs = data.cost?.total_duration_ms ?? 0
            if (sessDurMs > 0)
                emit(`${prefix("⏱", "elapsed")}${c.bold(formatHoursMinutes(sessDurMs))}`)
        },
        X: () => {
            const sessCost = data.cost?.total_cost_usd
            if (sessCost !== undefined)
                emit(`${prefix("$", "cost")}${c.bold(formatCostUsd(sessCost))}`)
        },
        Y: () => {
            const monthCost = monthCostForRender(new Date(), monthCostTtl)
            if (monthCost !== null)
                emit(`${prefix("∑", "month")}${c.bold(formatCostUsd(monthCost))}`)
        },

        /*  ==== VERSION CONTROL ====  */
        a: () => {
            const linesAdded = data.cost?.total_lines_added ?? 0
            emit(`${prefix("⊕", "added")}${c.bold(String(linesAdded))}`)
        },
        r: () => {
            const linesRemoved = data.cost?.total_lines_removed ?? 0
            emit(`${prefix("⊖", "removed")}${c.bold(String(linesRemoved))}`)
        },
        b: () => {
            const g     = getGit()
            const label = g.branch !== "" ? g.branch : "no git"
            emit(`${prefix("⎇", "branch")}${c.bold(label)}`)
        },
        g: () => {
            const g = getGit()
            if (g.branch !== "")
                emit(`${prefix("±", "changed")}${c.bold(`+${g.added}/-${g.removed}`)}`)
        },
        G: () => {
            const g = getGit()
            if (g.branch !== "")
                emit(`${prefix("⁈", "untracked")}${c.bold(String(g.untracked))}`)
        },
        d: () => {
            const cwd = data.workspace?.current_dir ?? ""
            if (cwd !== "")
                emit(`${prefix("▶", "cwd")}${c.bold(cwd)}`)
        },

        /*  ==== RESOURCES ====  */
        M: () => {
            const m = getMem()
            if (m.total > 0)
                emit(`${prefix("⛁", "mem")}${c.bold(`${formatBytes(m.used)}/${formatBytes(m.total)}`)}`)
        },

        /*  ==== VERSIONS ====  */
        V: () => {
            const toolVersion = data.version ?? ""
            const aseVersion  = pkg.version  ?? ""
            let version = ""
            if (toolVersion !== "")
                version += `${tool}/${toolVersion}`
            if (aseVersion !== "")
                version += `${version !== "" ? " " : ""}ase/${aseVersion}`
            emit(`${prefix("⎈", "version")}${c.bold(version)}`)
        }
    }
}

/*  command-line handling  */
export default class StatuslineCommand {
    constructor (private log: Log) {}

    /*  register commands  */
    register (program: Command): void {
        /*  default for --tool derived from ASE_TOOL environment variable
            (validated lazily by "parseTool" in the action, so an invalid
            value cannot break unrelated "ase" commands at startup)  */
        const envTool  = process.env.ASE_TOOL ?? ""
        const toolDflt = envTool !== "" ? envTool : "claude"

        program
            .command("statusline")
            .description("Render Anthropic Claude Code CLI or GitHub Copilot CLI statusline from stdin JSON")
            .option("-t, --tool <tool>",
                "target tool (\"claude\" or \"copilot\"; \"codex\" is unsupported)", toolDflt)
            .option("-w, --width <n>",
                "force terminal width to <n> characters (0 = auto-detect via /dev/tty)",
                parseInteger("--width"), 0)
            .option("-m, --margin <n>",
                "reduce maximum used terminal width by <n> characters on each side",
                parseInteger("--margin"), 2)
            .option("-p, --padding <n>",
                "pad each rendered line with <n> spaces on each side",
                parseInteger("--padding"), 0)
            .option("--no-icons",
                "disable icons in placeholder rendering")
            .option("--no-labels",
                "disable labels in front of bold values")
            .option("--month-cost-ttl <n>",
                "seconds to cache the %Y current-month total cost before a background refresh",
                parseInteger("--month-cost-ttl"), 300)
            .option("--refresh-month-cost",
                "(internal) recompute and cache the current-month total cost, then exit")
            .option("--refresh-prices",
                "(internal) download and cache the current token prices, then exit")
            .argument("[lines...]",
                "one or more template lines with %u %p %T %s %m %e %t %O %P %h %B %L %c %C %a %r " +
                "%S %D %W %Q %H %X %Y %b %g %G %d %M %V placeholders and <color>...</color> markup " +
                "(color: black, red, green, yellow, blue, magenta, cyan, white, default) " +
                "(default: single line \"%m %e %t\")")
            .action(async (lines: string[], opts: StatuslineOpts) => {
                /*  internal mode: recompute the current-month cost cache and
                    exit, as invoked by the detached background refresh that
                    %Y spawns during a normal render (no stdin, no rendering)  */
                if (opts.refreshMonthCost) {
                    refreshMonthCostCache(new Date())
                    return
                }

                /*  internal mode: refresh the downloaded token prices and exit,
                    as invoked by the detached background refresh at session start  */
                if (opts.refreshPrices) {
                    await refreshPricesCache(new Date())
                    return
                }

                /*  validate target tool  */
                const tool = parseTool(opts.tool)

                /*  OpenAI Codex CLI has no scriptable custom statusline
                    mechanism, so reject the request explicitly  */
                if (tool === "codex")
                    throw new Error("OpenAI Codex CLI does not support a custom statusline")

                /*  read all of stdin  */
                const input = await readStdin()

                /*  parse JSON data  */
                let data: StatuslineInput
                try {
                    data = JSON.parse(input) as StatuslineInput
                }
                catch (err: unknown) {
                    const message = err instanceof Error ? err.message : String(err)
                    throw new Error(`statusline: invalid JSON on stdin: ${message}`, { cause: err })
                }

                /*  normalize Copilot CLI's top-level "cwd" into the
                    "workspace.current_dir" structure shared with Anthropic Claude Code CLI  */
                if (tool === "copilot"
                    && (data.workspace?.current_dir === undefined || data.workspace.current_dir === "")
                    && typeof data.cwd === "string" && data.cwd !== "") {
                    data.workspace = { ...(data.workspace ?? {}), current_dir: data.cwd }
                }

                /*  determine effective terminal width and budget
                    (the padding spaces occupy terminal columns, too,
                    so they have to be subtracted from the budget)  */
                const width  = opts.width > 0 ? opts.width : detectTermWidth()
                const budget = width > 0 ? width - 2 * (opts.margin + opts.padding) : 0

                /*  shared output state and append helper with auto-wrap;
                    the helper itself strips ANSI CSI escape sequences to
                    measure the raw visible width of the chunk  */
                let out = ""
                let col = 0
                const appendOutput = (ansi: string): void => {
                    /*  eslint-disable-next-line no-control-regex  */
                    const raw = ansi.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "")
                    if (budget > 0 && col > 0 && col + raw.length > budget) {
                        out += "\n"
                        col  = 0
                    }
                    out += ansi
                    col += raw.length
                }

                /*  active <color> span state: when non-null, each emitted chunk is colored
                    individually and passed straight through appendOutput, so column
                    accounting and line-wrapping continue to work per-chunk inside the span
                    instead of treating the whole colored run as one atomic chunk  */
                let span: { color: string } | null = null
                const emit = (chunk: string): void => {
                    if (span !== null && span.color !== "default")
                        appendOutput((c[span.color as ForegroundColorName])(chunk))
                    else
                        appendOutput(chunk)
                }

                /*  helper to build the "<icon> <label>: " prefix subject to --no-icons / --no-labels  */
                const prefix = (icon: string, label: string): string => {
                    const i = opts.icons  ? `${icon} `   : ""
                    const l = opts.labels ? `${label}: ` : ""
                    return `${i}${l}`
                }

                /*  determine effective template lines  */
                const tmpl = lines.length > 0 ? lines : [ "%m %e %t" ]

                /*  lazy memoized probes for cross-renderer values: each is computed at most
                    once per run and only when first requested by a renderer (or by the
                    post-loop tmux publish for the Config cascade)  */
                const getSession = memoize((): string => data.session_id ?? "unknown")
                const getCfg = memoize((): StatuslineCfg => probeConfig(this.log, getSession()))
                const getModel = memoize((): { name: string, effort: string } => {
                    const display = data.model?.display_name ?? ""

                    /*  under GitHub Copilot CLI the reasoning effort is only available as
                        a segment of the display name, so split it off again and let the
                        regular "effort" field of Anthropic Claude Code CLI still win  */
                    const split = tool === "copilot" && display !== "" ?
                        splitCopilotModel(display) : { name: display, effort: "" }
                    return { name: split.name, effort: data.effort?.level ?? split.effort }
                })
                const getGit = memoize(() => probeGit(data.workspace?.current_dir ?? ""))
                const getMem = memoize(() => probeMemory())

                /*  determine the rate-limit windows: regularly supplied by the harness on stdin,
                    but for OpenAI GPT models fetched directly as a fallback (and only on demand)  */
                let limits = data.rate_limits
                if (limits?.five_hour === undefined && limits?.seven_day === undefined
                    && /^gpt-.+/i.test(getModel().name)
                    && tmpl.some((line) => /%[SDWQ]/.test(line)))
                    limits = await fetchCodexLimits()

                /*  identifier to renderer map (see "createRenderers")  */
                const renderers = createRenderers({ data, tool, limits, emit, prefix, getSession, getCfg, getModel, getGit, getMem, monthCostTtl: opts.monthCostTtl })

                /*  walk each template line and render  */
                const closeSpan = () => {
                    span = null
                }
                for (const line of tmpl) {
                    let i = 0
                    while (i < line.length) {
                        const ch   = line[i]!
                        const next = line[i + 1]
                        if (ch === "<") {
                            const m = line.slice(i).match(/^<(\/?)([a-z]+)>/)
                            if (m !== null && COLORS.has(m[2]!)) {
                                if (m[1] === "/")
                                    closeSpan()
                                else if (span === null)
                                    span = { color: m[2]! }
                                i += m[0].length
                                continue
                            }
                        }
                        if (ch === "%" && next !== undefined && renderers[next] !== undefined) {
                            renderers[next]!()
                            i += 2
                        }
                        else {
                            emit(ch)
                            i += 1
                        }
                    }
                    /*  flush any unterminated span at end of line  */
                    closeSpan()
                    out += "\n"
                    col  = 0
                }

                /*  optionally pad all non-empty lines with spaces on both sides
                    (the trailing empty chunk after the final line break and any
                    intentionally empty line are left untouched, so that no
                    whitespace-only line is produced)  */
                if (opts.padding > 0) {
                    const pad = " ".repeat(opts.padding)
                    out = out.split("\n").map((line) =>
                        line !== "" ? `${pad}${line}${pad}` : line).join("\n")

                    /*  for Copilot, prefix with a zero-width space
                        to prevent the first line from being unindented  */
                    if (tool === "copilot")
                        out = "\u200B" + out
                }

                /*  send output  */
                await writeStdout(out)

                /*  optionally publish task id to the calling tmux pane as a per-pane user
                    option, so something (like claudeX) can pick it up via #{@ase_task_id}  */
                if (process.env.TMUX !== undefined
                    && process.env.TMUX !== ""
                    && process.env.TMUX_PANE !== undefined
                    && process.env.TMUX_PANE !== "") {
                    const { taskId } = getCfg()
                    const tid = taskId !== "" ? taskId : "default"
                    execaSync("tmux", [ "set-option", "-p", "-t", process.env.TMUX_PANE,
                        "@ase_task_id", tid ], { stdio: "ignore", reject: false })
                }
            })
    }
}

