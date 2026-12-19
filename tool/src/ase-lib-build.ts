/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import path                 from "node:path"
import fs                   from "node:fs"
import crypto               from "node:crypto"
import { fileURLToPath }    from "node:url"

/*  the error of a request to a service running outdated ASE code (read by the agent tool, where
    only the user restarts the service, as this breaks the connections of all sessions using it)  */
export const OUTDATED_MSG = "ASE service runs outdated ASE code (ask the user to run \"ase service restart\")"

/*  the build stamp of the ASE code installed next to this module: the SHA-1 over the names and
    contents of its code and web board files, in contrast to "BOARD_BUILD" (which only lets the
    boards warn of outdated board modules) covering all code, where the content and not the mtime
    decides, as rebuilds rewrite unchanged modules, e.g. under "build-watch", and the file stats
    only tell whether the hash is to be computed again, so a check takes milliseconds  */
let stamped = { key: "", stamp: "" }
export const buildStamp = (): string => {
    const dir   = path.dirname(fileURLToPath(import.meta.url))
    const files = fs.readdirSync(dir).filter((name) => /\.(?:js|html|css)$/.test(name)).sort()
    const key   = files.map((name) => {
        const stat = fs.statSync(path.join(dir, name))
        return `${name}:${stat.size}:${stat.mtimeMs}`
    }).join("\n")
    if (key !== stamped.key) {
        const hash = crypto.createHash("sha1")
        for (const name of files)
            hash.update(name).update(fs.readFileSync(path.join(dir, name)))
        stamped = { key, stamp: hash.digest("hex") }
    }
    return stamped.stamp
}

/*  whether the installed ASE code is no longer the one of the build stamp <built> taken by a running
    service, where an unreadable installation (e.g. while it is rebuilt) counts as stale for now  */
export const buildStale = (built: string): boolean => {
    try {
        return buildStamp() !== built
    }
    catch (_err: unknown) {
        return true
    }
}

