/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import fs                            from "node:fs"
import os                            from "node:os"
import path                          from "node:path"

import { Command }                   from "commander"
import open, { apps }                from "open"
import type { AppName, Options }     from "open"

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
                "(default: \"-\" if standard input is no terminal)")
            .argument("[app...]", "app to open the target with (a platform-specific name or path, " +
                "or one of \"browser\", \"browserPrivate\", \"chrome\", \"brave\", \"firefox\", " +
                "and \"edge\"), followed by its arguments, all after \"--\"")
            .action(async (target: string | undefined, app: string[], opts: OpenOpts) => {
                /*  determine the target  */
                if (target === undefined && process.stdin.isTTY)
                    throw new Error("open: no target given")
                let temp = ""
                if (target === undefined || target === "-") {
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
                try {
                    await open(target, options)
                }
                catch (err: unknown) {
                    const message = err instanceof Error ? err.message : String(err)
                    throw new Error(`open: cannot open "${target}": ${message}`, { cause: err })
                }
                finally {
                    /*  remove the temporary file once the app is known to have exited  */
                    if (temp !== "" && opts.wait === true)
                        await fs.promises.rm(temp, { recursive: true, force: true })
                }
            })
    }
}

