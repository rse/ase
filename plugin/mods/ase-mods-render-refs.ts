/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  Claude Code function hooks module ("mod", EARLY ACCESS):
    Reference rendering, turning the URLs and the references of existing local
    files (bare, with a line, a line and a column, or a line range, of which the
    column resp. the range end is dropped) in the replies (also inside code
    spans, but not inside code blocks) and in the outputs of the tool "Bash"
    into links, where a press on any link of them (a plain click in the
    fullscreen terminal) runs the external command of the ASE configuration
    "agent.open.url", "agent.open.file", resp. "agent.open.line" (with "%s"
    the URL resp. file and "%d" the line), while elsewhere the terminal opens
    the links itself. With "agent.open.file" set to "native", the file
    references are left to Claude Code, whose own viewer shows a pressed file
    path beside the chat.  */

import type { Elements, Frozen, MatchedEvent, RenderElement } from "claude-code"

/*  the engine services, bound by the hooking infrastructure for this module:
    the ASE configuration of the session, the running of a command, a toast,
    the working directory and the project root of the session, the home directory
    of the user, and whether a path is an existing file  */
export type Opener = {
    config: () => Promise<Record<string, string>>,
    run:    (argv: string[]) => Promise<{ exitCode: number, stderr: string }>,
    toast:  (text: string) => void,
    cwd:    () => Promise<string>,
    root:   () => Promise<string>,
    home:   () => Promise<string | undefined>,
    file:   (path: string) => Promise<boolean>
}

/*  the drawn reply resp. tool result (terminal only)  */
export type ReplyRender  = Frozen<MatchedEvent<"ui.render", { component: "AssistantMessage", surface: "terminal" }>>
export type ResultRender = Frozen<MatchedEvent<"ui.render", { component: "ToolResult", surface: "terminal" }>>

/*  the address of the drawn Markdown, the bullet gutter of a reply, the size
    limit of a reply, the lines of a collapsed tool output, and the time an
    existence check of a file stays valid  */
const KEY    = "ase-mods-render-refs"
const GUTTER = 2
const LIMIT  = 90000
const LINES  = 3
const TTL    = 10 * 1000

/*  the default commands (from the ASE configuration "agent.open.*")  */
const DEFAULTS = {
    url:  "ase util open \"%s\"",
    file: "ase util open \"%s\"",
    line: "ase util open \"%s:%d\""
} as const

/*  the configured commands, where the file command "native" leaves the file references to the engine  */
type Commands = { url: string, file: string, line: string }

/*  parse the configured commands, keeping the default of an absent or invalid one  */
const configure = (cfg: Record<string, string>): Commands => {
    const command = (value: string | undefined, dflt: string, line: boolean) =>
        value !== undefined && value.includes("%s") && (!line || value.includes("%d")) ? value : dflt
    return {
        url:  command(cfg["agent.open.url"],  DEFAULTS.url,  false),
        file: cfg["agent.open.file"] === "native" ? "native" : command(cfg["agent.open.file"], DEFAULTS.file, false),
        line: command(cfg["agent.open.line"], DEFAULTS.line, true)
    }
}

/*  split a command line into its words, like a POSIX shell does: honoring
    single quotes, double quotes (with backslash escapes), and backslash
    escapes, but without any expansion  */
const words = (line: string): string[] => {
    const result: string[] = []
    let word: string | undefined
    for (let i = 0; i < line.length; i++) {
        const ch = line[i]!
        if (/\s/.test(ch)) {
            if (word !== undefined)
                result.push(word)
            word = undefined
        }
        else if (ch === "'") {
            const end = line.indexOf("'", i + 1)
            const stop = end < 0 ? line.length : end
            word = (word ?? "") + line.slice(i + 1, stop)
            i = stop
        }
        else if (ch === "\"") {
            word = word ?? ""
            for (i++; i < line.length && line[i] !== "\""; i++) {
                if (line[i] === "\\" && /["\\$`]/.test(line[i + 1] ?? ""))
                    i++
                word += line[i]
            }
        }
        else if (ch === "\\" && i + 1 < line.length)
            word = (word ?? "") + line[++i]
        else
            word = (word ?? "") + ch
    }
    if (word !== undefined)
        result.push(word)
    return result
}

/*  a reference: its span inside the text, and its URL resp. its path and line  */
type Ref = { start: number, end: number, url?: string, path?: string, line?: number }

/*  the references: a URL, resp. a path (relative, absolute, or below the home
    directory) with an optional line, an optional (dropped) column, and an
    optional (dropped) end of a line range  */
const REF = new RegExp("(?<![\\w@/.~:%+-])(?:(https?://[^\\s<>\"'`|\\\\]+)|" +
    "((?:~/|\\.{1,2}/|/)?(?:[\\w@%+-][\\w.@%+-]*/)*[\\w@%+-](?:[\\w.@%+-]*[\\w@%+-])?)" +
    "(?::([1-9]\\d*)(?::\\d+)?(?:-[1-9]\\d*)?)?)(?![\\w/])", "g")

/*  strip the trailing punctuation of a URL and its unmatched closing
    parentheses (as GitHub-Flavored Markdown does for its autolinks)  */
const trim = (url: string): string => {
    for (;;) {
        const before = url
        url = url.replace(/[?!.,:*_~;'"]+$/, "")
        if (url.endsWith(")") && (url.match(/\(/g)?.length ?? 0) < (url.match(/\)/g)?.length ?? 0))
            url = url.slice(0, -1)
        if (url === before)
            return url
    }
}

/*  find the references in a text, where a path needs a directory or an extension  */
const refs = (text: string): Ref[] => {
    const result: Ref[] = []
    for (const m of text.matchAll(REF)) {
        if (m[1] !== undefined) {
            const url = trim(m[1])
            result.push({ start: m.index, end: m.index + url.length, url })
        }
        else if (m[2] !== undefined && (m[2].includes("/") || /\.[A-Za-z][\w-]*$/.test(m[2])))
            result.push({ start: m.index, end: m.index + m[0].length, path: m[2],
                line: m[3] !== undefined ? Number(m[3]) : undefined })
    }
    return result
}

/*  determine the absolute path of a path, relative to the working directory or
    the home directory, with its "." and ".." segments folded  */
const absolute = (path: string, cwd: string, home: string | undefined): string | undefined => {
    const full = path.startsWith("/") ? path :
        path.startsWith("~/") ? (home !== undefined ? `${home}${path.slice(1)}` : undefined) :
            `${cwd}/${path}`
    if (full === undefined)
        return undefined
    const segments: string[] = []
    for (const segment of full.split("/")) {
        if (segment === "..")
            segments.pop()
        else if (segment !== "" && segment !== ".")
            segments.push(segment)
    }
    return `/${segments.join("/")}`
}

/*  the URL of a file at an optional line  */
const fileUrl = (path: string, line: number | undefined): string =>
    `file://${path.split("/").map((segment) => encodeURIComponent(segment)).join("/")}` +
    (line !== undefined ? `#${line}` : "")

/*  escape the Markdown syntax of plain text  */
const escape = (text: string): string =>
    text.replace(/[\\`*_{}[\]()#+\-.!|<>~&]/g, "\\$&")

/*  a Markdown link with a label and a target  */
const link = (label: string, href: string): string =>
    `[${label}](<${href}>)`

/*  the inline code spans, links (and images), and autolinks of Markdown  */
const INLINE = /(`+)(?!`)[^]*?[^`]\1(?!`)|!?\[[^\]]*\]\([^)]*\)|<[A-Za-z][\w+.-]*:[^\s<>]*>/g

/*  a link written by a reply itself (no image)  */
const WRITTEN = /^(?:\[[^\]]*\]\(\s*<?|<)(?:https?|file):/i

/*  the reference rendering: its state and its operations  */
export const modRenderRefs = () => {
    /*  the existence checks of the files, by their absolute paths, and the configured commands  */
    const checks = new Map<string, { at: number, exists: Promise<boolean> }>()
    let settings: { at: number, commands: Promise<Commands> } | undefined

    /*  load the configured commands (within the time they stay valid)  */
    const commands = (opener: Pick<Opener, "config">): Promise<Commands> => {
        const now = Date.now()
        if (settings === undefined || now - settings.at >= TTL)
            settings = { at: now, commands: opener.config().catch(() => ({})).then(configure) }
        return settings.commands
    }

    /*  check whether a file exists (within the time an existence check stays valid)  */
    const exists = (path: string, opener: Pick<Opener, "file">): Promise<boolean> => {
        const now   = Date.now()
        const check = checks.get(path)
        if (check !== undefined && now - check.at < TTL)
            return check.exists
        if (checks.size > 1000)
            checks.clear()
        const result = opener.file(path).catch(() => false)
        checks.set(path, { at: now, exists: result })
        return result
    }

    /*  determine the targets of the references: the URL of a URL, resp. the file
        URL of an existing file (else none, as for all files left to the engine),
        relative to the working directory, else to the project root (as a shell
        "cd" moves only the former)  */
    const targets = async (list: Ref[], opener: Pick<Opener, "config" | "cwd" | "root" | "home" | "file">):
        Promise<(string | undefined)[]> => {
        if (!list.some((ref) => ref.path !== undefined) || (await commands(opener)).file === "native")
            return list.map((ref) => ref.url)
        const bases = [ ...new Set([ await opener.cwd(), await opener.root() ]) ]
        const home  = await opener.home()
        return Promise.all(list.map(async (ref) => {
            if (ref.url !== undefined)
                return ref.url
            for (const base of bases) {
                const path = absolute(ref.path!, base, home)
                if (path !== undefined && await exists(path, opener))
                    return fileUrl(path, ref.line)
            }
            return undefined
        }))
    }

    /*  open the target of a pressed link through the configured command, and
        tell about a failed command by a toast  */
    const open = async (href: string, opener: Pick<Opener, "config" | "run" | "toast">) => {
        const configured = await commands(opener)
        const file       = /^file:\/\/(?:localhost)?(\/[^#?]*)(?:\?[^#]*)?(?:#L?([1-9]\d*))?/i.exec(href)
        let command: string
        let value:   string
        let line = ""
        if (file !== null) {
            value   = decodeURIComponent(file[1]!)
            line    = file[2] ?? ""
            command = line !== "" ? configured.line : configured.file === "native" ? DEFAULTS.file : configured.file
        }
        else if (/^https?:/i.test(href)) {
            value   = href
            command = configured.url
        }
        else
            return
        const argv = words(command).map((word) =>
            word.replace(/%([sd%])/g, (_, ch: string) => ch === "s" ? value : ch === "d" ? line : "%"))
        if (argv.length === 0)
            return
        const result = await opener.run(argv).catch((err: unknown) =>
            ({ exitCode: -1, stderr: err instanceof Error ? err.message : String(err) }))
        if (result.exitCode !== 0) {
            const reason = result.stderr.trim().split("\n")[0] || `exit code ${result.exitCode}`
            opener.toast(`⧉ ASE: failed to open "${value}": ${reason}`)
        }
    }

    /*  the Markdown of a text, whose links are opened through the configured commands  */
    const markdown = (ui: Elements["terminal"], text: string, opener: Opener): RenderElement =>
        ui.Markdown({ key: KEY, text, onLinkPress: (pressed) => {
            open(pressed.href, opener).catch((err: unknown) =>
                opener.toast(`⧉ ASE: failed to open link: ${err instanceof Error ? err.message : String(err)}`))
        } })

    /*  turn the references of a reply into links: outside of code blocks and
        link reference definitions, in its plain text, resp. its code spans
        consisting of a reference only (none for a reply without any link)  */
    const linkify = async (text: string, opener: Opener): Promise<string | undefined> => {
        /*  split the reply into its verbatim and its inline parts  */
        type Part = { text: string, kind: "raw" | "code" | "plain", refs: Ref[] }
        const parts: Part[] = []
        const inline = (block: string) => {
            let pos = 0
            for (const m of block.matchAll(INLINE)) {
                if (m.index > pos)
                    parts.push({ text: block.slice(pos, m.index), kind: "plain", refs: [] })
                parts.push({ text: m[0], kind: m[1] !== undefined ? "code" : "raw", refs: [] })
                pos = m.index + m[0].length
            }
            if (pos < block.length)
                parts.push({ text: block.slice(pos), kind: "plain", refs: [] })
        }
        let block: string[] = []
        let fence: string | undefined
        for (const line of text.split("\n")) {
            const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
            if (fence !== undefined || mark !== undefined || /^ {0,3}\[[^\]]+\]:\s/.test(line)) {
                if (fence !== undefined && mark !== undefined && mark.startsWith(fence))
                    fence = undefined
                else if (fence === undefined && mark !== undefined)
                    fence = mark
                if (block.length > 0)
                    inline(`${block.join("\n")}\n`)
                block = []
                parts.push({ text: `${line}\n`, kind: "raw", refs: [] })
            }
            else
                block.push(line)
        }
        if (block.length > 0)
            inline(`${block.join("\n")}\n`)

        /*  find the references of the plain parts and the code spans
            (whose content has to be a single reference)  */
        for (const part of parts) {
            if (part.kind === "plain")
                part.refs = refs(part.text)
            else if (part.kind === "code") {
                const content = part.text.replace(/^`+|`+$/g, "")
                const inner   = content.trim()
                const found   = refs(inner)
                if (found.length === 1 && found[0]!.start === 0 && found[0]!.end === inner.length)
                    part.refs = [ { ...found[0]!, start: 0, end: part.text.length } ]
            }
        }

        /*  determine the targets of all references at once  */
        const list = parts.flatMap((part) => part.refs)
        const hrefs = await targets(list, opener)
        const target = new Map(list.map((ref, i) => [ ref, hrefs[i] ]))

        /*  assemble the reply with its references as links  */
        let linked = parts.some((part) => part.kind === "raw" && WRITTEN.test(part.text))
        const result = parts.map((part) => {
            let out = ""
            let pos = 0
            for (const ref of part.refs) {
                const href = target.get(ref)
                if (href === undefined)
                    continue
                const label = part.text.slice(ref.start, ref.end)
                out += part.text.slice(pos, ref.start) + link(part.kind === "code" ? label : escape(label), href)
                pos = ref.end
                linked = true
            }
            return out + part.text.slice(pos)
        }).join("")
        return linked && result.length <= LIMIT ? result.replace(/\n$/, "") : undefined
    }

    /*  redraw a reply which contains links (terminal only), resp. draw nothing
        for any other reply  */
    const render = async (e: ReplyRender, ui: Elements["terminal"], opener: Opener):
        Promise<RenderElement | undefined> => {
        if (e.props.isSummary === true || e.props.text.length > LIMIT)
            return undefined
        const text = await linkify(e.props.text, opener)
        if (text === undefined)
            return undefined

        /*  mimic the reply row of the engine: blank row above and bullet gutter  */
        const { Box, Text } = ui
        return Box({ flexDirection: "row", marginTop: 1, width: "100%", children: [
            Box({ flexShrink: 0, minWidth: GUTTER, children: Text({ children: e.props.isFirstOfReply ? "⏺" : " " }) }),
            Box({ flexDirection: "column", flexGrow: 1, flexShrink: 1, children: markdown(ui, text, opener) })
        ] })
    }

    /*  redraw the output of a call of the tool "Bash" which contains references
        (terminal only): its lines as escaped Markdown with the references as links,
        collapsed to its first lines unless expanded, resp. draw nothing for any
        other tool result  */
    const result = async (e: ResultRender, ui: Elements["terminal"], opener: Opener):
        Promise<RenderElement | undefined> => {
        if (e.props.tool !== "Bash" || e.props.isErrored)
            return undefined
        const output = e.props.output as { stdout?: unknown, stderr?: unknown } | undefined
        const text   = [ output?.stdout, output?.stderr ]
            .filter((stream): stream is string => typeof stream === "string" && stream.trim() !== "")
            .join("\n")
            .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
            .replace(/\t/g, "    ")
            .replace(/[\p{Cc}]/gu, (ch) => ch === "\n" ? ch : "")
            .replace(/\s+$/, "")
        if (text === "" || text.length > LIMIT)
            return undefined
        const lines = text.split("\n")
        const shown = e.props.isExpanded === true ? lines : lines.slice(0, LINES)
        const found = shown.map((line) => refs(line))
        const hrefs = await targets(found.flat(), opener)
        if (!hrefs.some((href) => href !== undefined))
            return undefined

        /*  assemble the lines as escaped Markdown with hard line breaks, where
            the leading blanks are kept as non-breaking spaces  */
        let k = 0
        const body = shown.map((line, i) => {
            let out = ""
            let pos = 0
            for (const ref of found[i]!) {
                const href = hrefs[k++]
                if (href === undefined)
                    continue
                out += escape(line.slice(pos, ref.start)) + link(escape(line.slice(ref.start, ref.end)), href)
                pos = ref.end
            }
            out += escape(line.slice(pos))
            return out.replace(/^ +/, (blanks) => "\u00a0".repeat(blanks.length)) || "\u00a0"
        }).join("  \n")
        if (body.length > LIMIT)
            return undefined
        const more = lines.length - shown.length
        const { Box, Text } = ui
        return Box({ flexDirection: "column", children: [
            markdown(ui, body, opener),
            ...(more > 0 ? [ Text({ dimColor: true, children: `… +${more} lines (ctrl+o to expand)` }) ] : [])
        ] })
    }

    return { render, result }
}

