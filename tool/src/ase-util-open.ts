/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import fs                            from "node:fs"
import os                            from "node:os"
import path                          from "node:path"

import { Command }                   from "commander"
import { execa }                     from "execa"
import open, { apps }                from "open"
import type { AppName, Options }     from "open"
import which                         from "which"

import { readStdinBuffer }           from "./ase-lib-stdio.js"

/*  internal command options type  */
interface OpenOpts {
    wait?:        boolean
    background?:  boolean
    newInstance?: boolean
    extension?:   string
}

/*  CLI command "ase util open"  */
export default class OpenCommand {
    /*  register commands  */
    register (program: Command): void {
        program
            .command("open")
            .description("Open a file or URL with the default (or a given) app of the platform")
            .option("-w, --wait", "wait for the opened app to exit")
            .option("-b, --background", "do not bring the app to the foreground (macOS only)")
            .option("-n, --new-instance", "open a new instance of the app, even if already running (macOS only)")
            .option("-e, --extension <ext>", "file extension of the payload of standard input (default: \"txt\")")
            .argument("[target]", "file or URL to open, or \"-\" for the payload of standard input " +
                "(default: \"-\" if standard input is no terminal), where a file suffixed with " +
                "\":<line>\" is opened at the line in $VISUAL, $EDITOR, \"code\", \"vim\", or \"vi\"")
            .argument("[app...]", "app to open the target with (a platform-specific name or path, " +
                "or one of \"browser\", \"browserPrivate\", \"chrome\", \"brave\", \"firefox\", " +
                "and \"edge\"), followed by its arguments, all after \"--\"")
            .action(async (target: string | undefined, app: string[], opts: OpenOpts) => {
                /*  determine the target  */
                if (target === undefined && process.stdin.isTTY)
                    throw new Error("open: no target given")
                let temp = ""
                let line = ""
                const m = target?.match(/^(.+):([1-9]\d*)$/)
                if (target !== undefined && m !== null && m !== undefined
                    && !fs.existsSync(target) && fs.existsSync(m[1])) {
                    /*  resolve a file suffixed with a line (before a URL, as "foo.md:" looks like a scheme)  */
                    if (app.length > 0)
                        throw new Error("open: a file with a line cannot be opened with an app")
                    target = path.resolve(m[1])
                    line   = m[2]
                }
                else if (target === undefined || target === "-") {
                    /*  store the payload of standard input into a temporary file  */
                    const data = await readStdinBuffer()
                    if (data.byteLength === 0)
                        throw new Error("open: no payload on standard input")
                    const ext = (opts.extension ?? "txt").replace(/^\./, "")
                    temp   = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ase-open-"))
                    target = path.join(temp, `stdin.${ext}`)
                    await fs.promises.writeFile(target, data)
                }
                else if (!/^[a-z][a-z0-9+.-]+:/i.test(target)) {
                    /*  resolve a file (but no URL, where a Windows drive letter is no scheme)  */
                    if (!fs.existsSync(target))
                        throw new Error(`open: no such file or URL: "${target}"`)
                    target = path.resolve(target)
                }

                /*  open the target, with the portable app names mapped to the binaries of the platform  */
                const options: Options = {
                    wait:        opts.wait,
                    background:  opts.background,
                    newInstance: opts.newInstance,
                    app:         app.length > 0 ? {
                        name:      Object.hasOwn(apps, app[0]) ? apps[app[0] as AppName] : app[0],
                        arguments: app.slice(1)
                    } : undefined
                }
                let waited = opts.wait === true
                try {
                    if (line !== "") {
                        /*  determine the editor: $VISUAL, $EDITOR (both command lines), or else
                            VS Code, Vim, or Vi (all quoted, as they are taken as command lines, too)  */
                        const quote = (arg: string) => process.platform === "win32" ?
                            `"${arg}"` : `'${arg.replace(/'/g, "'\\''")}'`
                        let editor = process.env.VISUAL ?? ""
                        if (editor === "")
                            editor = process.env.EDITOR ?? ""
                        let program = editor.trim().split(/\s+/)[0].replace(/["']/g, "")
                        if (editor === "") {
                            const code = await which("code").catch(() => "")
                            const vim  = code === "" ? await which("vim").catch(() => "") : ""
                            program = code !== "" ? code : vim !== "" ? vim : "vi"
                            editor  = quote(program)
                        }

                        /*  determine the line syntax of the editor, by the basename of its program  */
                        const name = path.basename(program)
                            .replace(/\.(?:exe|cmd|bat)$/i, "").toLowerCase()
                        const gotoStyle  = [ "code", "code-insiders", "codium", "cursor", "windsurf" ].includes(name)
                        const colonStyle = [ "subl", "zed", "hx", "helix" ].includes(name)
                        const gui        = gotoStyle || [ "subl", "zed" ].includes(name)
                        const args = gotoStyle ? [ "--goto", `${target}:${line}` ] :
                            colonStyle ? [ `${target}:${line}` ] :
                                [ `+${line}`, target ]
                        if (gui && opts.wait === true)
                            args.push("--wait")
                        if (gotoStyle && opts.newInstance === true)
                            args.push("--new-window")

                        /*  run the editor, where a terminal editor is always waited for and attached
                            to the terminal, if standard input carried the payload  */
                        let stdin: "inherit" | "ignore" | { file: string } = "inherit"
                        if (gui)
                            stdin = "ignore"
                        else {
                            waited = true
                            if (!process.stdin.isTTY && process.platform !== "win32") {
                                try {
                                    fs.closeSync(fs.openSync("/dev/tty", "r"))
                                    stdin = { file: "/dev/tty" }
                                }
                                catch (_err: unknown) {
                                    /*  no controlling terminal, so keep standard input  */
                                }
                            }
                        }
                        await execa(`${editor} ${args.map(quote).join(" ")}`,
                            { shell: true, stdio: [ stdin, "inherit", "inherit" ] })
                    }
                    else
                        await open(target, options)
                }
                catch (err: unknown) {
                    const message = err instanceof Error ? err.message : String(err)
                    throw new Error(`open: cannot open "${target}": ${message}`, { cause: err })
                }
                finally {
                    /*  remove the temporary file once the app is known to have exited  */
                    if (temp !== "" && waited)
                        await fs.promises.rm(temp, { recursive: true, force: true })
                }
            })
    }
}

