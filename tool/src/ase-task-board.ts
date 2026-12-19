/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import { Command }                          from "commander"
import { ofetch }                           from "ofetch"
import open                                 from "open"

import type Log                             from "./ase-lib-log.js"
import { serviceEnsure, SERVICE_HOST, serviceAuth } from "./ase-service.js"
import { writeStdout }                      from "./ase-lib-stdio.js"

/*  internal command options type  */
interface BoardOpts {
    web?:  boolean
    open?: boolean
    task?: string
}

/*  CLI sub-command "ase task board"  */
export default class TaskBoardCommand {
    constructor (private log: Log) {}

    /*  ensure the ASE service of the project runs and serves the board, and return the URL
        of the board (resp. of the task viewer of a task) to print and, if requested, to open,
        each carrying its own one-time login nonce in its fragment, the one to open with a short
        lifetime (a service running other ASE code is never restarted, as this would break the
        MCP connections of all agent sessions using it)  */
    private async serviceURLs (opening: boolean, task?: string): Promise<string[]> {
        const { port, token } = await serviceEnsure(this.log, "board")
        const base = `http://${SERVICE_HOST}:${port}/task-board`
        const res  = await ofetch.raw<{ build?: string }>(`${base}/api/ping`,
            { headers: serviceAuth(token), ignoreResponseError: true, timeout: 5 * 1000 }).catch((err: unknown) => {
            throw new Error(`board: ASE service not reachable on port ${port}`, { cause: err })
        })
        if (res.status === 404)
            throw new Error("board: ASE service runs older ASE code without web board " +
                "(restart it with \"ase service stop\" once no agent session uses it)")
        if (res.status === 401)
            throw new Error(`board: ASE service on port ${port} rejects the token`)
        const data = res._data
        const { BOARD_BUILD, NONCE_OPEN_MS } = await import("./ase-task-board-web-server.js")
        if (data?.build !== BOARD_BUILD)
            this.log.write("warning", "board: ASE service runs other ASE code " +
                "(restart it with \"ase service stop\" once no agent session uses it)")

        /*  obtain the one-time login nonces (except from a service without authentication
            or of older ASE code, which both persist no token and authenticate nothing)  */
        const url  = base + (task !== undefined ? `?task=${encodeURIComponent(task)}` : "")
        const ttls = opening ? [ undefined, NONCE_OPEN_MS ] : [ undefined ]
        if (token === null)
            return ttls.map(() => url)
        return Promise.all(ttls.map(async (ttl) => {
            const login = await ofetch<{ nonce: string }>(`${base}/api/nonce`,
                { method: "POST", headers: serviceAuth(token), body: { ttl }, timeout: 5 * 1000 })
            return `${url}#nonce=${login.nonce}`
        }))
    }

    /*  open a URL in the default browser of the platform (including WSL),
        without waiting for the browser itself to exit  */
    private async openBrowser (url: string): Promise<void> {
        await open(url).catch(() => {
            this.log.write("warning", `board: cannot open browser, please visit ${url}`)
        })
    }

    /*  register CLI sub-command "ase task board"  */
    register (task: Command): void {
        task
            .command("board")
            .description("Show the task board: the lanes of the configured task lifecycle " +
                "model and the dependency graph of the tasks, following all changes live")
            .option("-w, --web", "serve the web board through the ASE service of the project, " +
                "print its URL (for another browser), and open it in the default browser")
            .option("--no-open", "with --web: only print the URL of the web board, " +
                "without opening it in the default browser")
            .option("-T, --task <id>", "show only the task dialog of the given task as a task viewer, " +
                "following all its changes live")
            .action(async (opts: BoardOpts) => {
                /*  serve and open the web board (resp. the task viewer of a task, refused on an unknown task)  */
                if (opts.web === true) {
                    if (opts.task !== undefined) {
                        const { BoardClient } = await import("./ase-task-board-client.js")
                        const client = await BoardClient.connect(this.log)
                        if (await client.source(opts.task) === null)
                            throw new Error(`board: no task "${opts.task}"`)
                    }

                    /*  print and open URLs with separate one-time login nonces, as the
                        default browser consumes its nonce before the printed URL is used  */
                    const [ printed, opened ] = await this.serviceURLs(opts.open !== false, opts.task)
                    await writeStdout(`${printed}\n`)
                    if (opened !== undefined)
                        await this.openBrowser(opened)
                    return
                }

                /*  refuse the terminal board without an interactive terminal  */
                if (!process.stdout.isTTY || !process.stdin.isTTY)
                    throw new Error("board: the terminal board requires an interactive terminal " +
                        "(use \"--web\" for the web board)")

                /*  run the interactive terminal board, with the production build of React
                    (its development build records a never cleared performance measure per render)  */
                process.env.NODE_ENV ??= "production"
                const { runTUI } = await import("./ase-task-board-tui.js")
                await runTUI(this.log, opts.task)
            })
    }
}

