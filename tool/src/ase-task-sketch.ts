/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the sketch of a task, a drawing board of the tool "sketchbook" of SketchBook (free of any
    transport, as the boards reach it through the service)  */

import * as fs          from "node:fs"
import * as path        from "node:path"

import { execa }        from "execa"
import which            from "which"

import type Log         from "./ase-lib-log.js"
import { Task }         from "./ase-task.js"

/*  the timeout of "sketchbook" (which starts its local service on demand) and the
    length limit of the names of its books  */
const SKETCH_MS = 30 * 1000
const BOOK_MAX  = 64

/*  open the sketch of a task (its book "task-<id>" on the shelf of the project, which "sketchbook"
    keeps below ".sketchbook/" of the project root), resolving the URL of its editor  */
export const sketchOpen = async (log: Log, id: string): Promise<string> => {
    await which("sketchbook").catch(() => {
        throw new Error("sketch: requires \"sketchbook\", which was not found in $PATH " +
            "(install it with \"npm install -g @rse/sketchbook\")")
    })

    /*  outside of a Git working copy, a running "sketchbook" service falls back to its own project  */
    if (!fs.existsSync(path.join(Task.projectRoot(), ".git")))
        throw new Error("sketch: requires a Git working copy")

    /*  fold the task id into a book name, which allows lower-case letters, digits, "_", and "-" only,
        so task ids differing only in case resp. in characters outside [a-z0-9_-] share a sketch  */
    const book = `task-${id.toLowerCase().replace(/[^a-z0-9_-]/g, "-")}`
    if (book.length > BOOK_MAX)
        throw new Error(`sketch: task id "${id}" cannot name a sketch`)
    try {
        const { stdout } = await execa("sketchbook", [ "open", "--no-open", `sk://project/${book}` ],
            { cwd: Task.projectRoot(), env: { FORCE_COLOR: "0" }, timeout: SKETCH_MS })
        const url = /^SketchBook: URL ▶ (https?:\/\/\S+) /m.exec(stdout)?.[1]
        if (url === undefined)
            throw new Error("no editor URL reported")
        log.write("debug", `sketch: opened sketch of task "${id}" at ${url}`)
        return url
    }
    catch (err: unknown) {
        const stderr = (err as { stderr?: unknown }).stderr
        const reason = typeof stderr === "string" && stderr.trim() !== "" ?
            stderr.trim().split("\n").pop()! : err instanceof Error ? err.message : String(err)
        throw new Error(`sketch: "sketchbook" failed: ${reason}`, { cause: err })
    }
}

