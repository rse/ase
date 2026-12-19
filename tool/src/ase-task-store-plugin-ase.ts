/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import path                   from "node:path"
import fs                     from "node:fs"
import { createHash }         from "node:crypto"
import { StringDecoder }      from "node:string_decoder"
import type { FileHandle }    from "node:fs/promises"

import { parse as parseYAML } from "yaml"
import writeFileAtomic        from "write-file-atomic"
import lockfile               from "proper-lockfile"
import { watch }              from "chokidar"
import type { FSWatcher }     from "chokidar"

import type * as API          from "./ase-task-store-plugin-api.js"
import * as TaskFormat        from "./ase-task-format.js"

/*  the options of the built-in storage plugin: the base directory, the
    "solo" mode (a single project stored flat in the base directory, any
    project id accepted), and the default lifecycle model and task id
    scheme of a project  */
export type TaskStoragePluginOptions = {
    basedir?:   string
    solo?:      boolean
    lifecycle?: string
    idscheme?:  string
}

/*  the task file pattern and the per-project registry file  */
const TASK_FILE_RE = /^TASK-([A-Za-z0-9#][A-Za-z0-9#_-]*)\.md$/
const PROJECT_FILE = "PROJECT.yaml"

/*  the chunk size of reading the head of a task plan file for its listing entry  */
const HEAD_CHUNK = 64 * 1024

/*  the externalized attachment data: the UTF-8 size a text "Data" has to exceed for being
    moved out of its task plan file, the length of the content hash prefix of a blob name,
    a blob reference ("TASK-<id>/<hash>-<label>", relative to the project directory),
    and the blob directory "TASK-<id>" of a task  */
const BLOB_TEXT_MIN = 256 * 1024
const BLOB_HASH_LEN = 16
const BLOB_REF_RE   = /^TASK-([A-Za-z0-9#][A-Za-z0-9#_-]*)\/([0-9a-f]{16}-[A-Za-z0-9._-]+)$/
const BLOB_DIR_RE   = /^TASK-[A-Za-z0-9#][A-Za-z0-9#_-]*$/

/*  the maximum duration of waiting for the cross-process lock of a project  */
const LOCK_WAIT_MS = 30 * 1000

/*  check for the existence of a filesystem path (without blocking the event loop)  */
const exists = (p: string): Promise<boolean> =>
    fs.promises.access(p).then(() => true, () => false)

/*  a parameter of an attachment type (else empty), where a quoted value is unescaped
    (like "typeParam" of "ase-task-request.ts", which the storage layer does not depend on)  */
const typeParam = (type: string, name: string): string => {
    const key = name.toLowerCase()
    for (const m of type.matchAll(/;\s*([^=;\s]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;\s]+))/g))
        if (m[1].toLowerCase() === key)
            return m[2] !== undefined ? m[2].replace(/\\(.)/g, "$1") : m[3]
    return ""
}

/*  the canonical base64 encoding of a binary content: lines of 76 characters,
    each ending with a newline (as written by "fileWrite" of "ase-task-file.ts")  */
const base64Of = (content: Buffer): string =>
    (content.toString("base64").match(/.{1,76}/g) ?? []).map((line) => `${line}\n`).join("")

/*  the raw content of an attachment to be externalized (else null): a non-text "Data" only in
    canonical base64 encoding, and a text one only beyond BLOB_TEXT_MIN bytes and surviving the
    UTF-8 encoding, so loading reproduces the "Data" byte-for-byte  */
const blobContent = (att: API.TaskAttachment): Buffer | null => {
    const data = att.Data
    if (data === undefined || data === "" || TaskFormat.isElided(data))
        return null
    if (typeParam(att.Type ?? "", "encoding") === "base64") {
        const content = Buffer.from(data, "base64")
        return base64Of(content) === data ? content : null
    }
    const content = Buffer.from(data, "utf8")
    return content.length > BLOB_TEXT_MIN && content.toString("utf8") === data ? content : null
}

/*  the blob name of a content: its content hash prefix and a label derived from the attachment
    type (the name of a file, else its kind plus page, else "data"), sanitized like a file name  */
const blobName = (type: string, content: Buffer): string => {
    const kind  = typeParam(type, "kind")
    const page  = typeParam(type, "page")
    const label = (kind === "file" ? typeParam(type, "name") : kind + (kind !== "" && page !== "" ? `-${page}` : ""))
        .replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "").slice(0, 100)
    const hash  = createHash("sha256").update(content).digest("hex").slice(0, BLOB_HASH_LEN)
    return `${hash}-${label !== "" ? label : "data"}`
}

/*  the built-in storage plugin: task plans persisted as "TASK-<id>.md"
    files in the textual task format (see "ase-format-task.md"), either
    flat in the base directory ("solo" mode, accepting any project id)
    or below "<basedir>/<prjId>/", with the "PROJECT.yaml" file of the
    directory serving as the project registry entry and carrying the
    lifecycle model name, the task id scheme, and the sequence number
    high-water mark, and with the non-text and large text attachment
    data stored as immutable blobs in the "TASK-<id>/" directory  */
class FileTaskStoragePlugin implements API.TaskStoragePlugin {
    readonly name     = "ase"
    readonly verbatim = true
    private basedir:   string
    private solo:      boolean
    private lifecycle: string
    private idscheme:  string

    /*  the change detection state: the listener, the directory watcher, the
        observed projects (onto their directories), the stamps of the task plan
        files per directory, and the debounced, non-overlapping rescanning  */
    private listener: ((prjId: string, change: API.TaskChange) => void) | null = null
    private watcher:  FSWatcher | null = null
    private tracked   = new Map<string, string>()
    private stamps    = new Map<string, Map<string, string>>()
    private timer:    ReturnType<typeof setTimeout> | null = null
    private watching  = false
    private scanning  = false
    private pending   = false

    /*  the listing entries of the task plan files per directory,
        each with the stamp (lifecycle model, inode, modification time, and size) it was read at  */
    private listing   = new Map<string, Map<string, { stamp: string, entry: API.TaskEntry }>>()

    constructor (private ctx: API.TaskStorageContext) {
        const options = ctx.options as TaskStoragePluginOptions
        if (typeof options.basedir !== "string" || options.basedir === "")
            throw new Error("task store: plugin \"ase\" requires the \"basedir\" option")
        this.basedir   = path.resolve(options.basedir)
        this.solo      = options.solo === true
        this.lifecycle = typeof options.lifecycle === "string" && options.lifecycle !== "" ? options.lifecycle : "solo"
        this.idscheme  = typeof options.idscheme  === "string" && options.idscheme  !== "" ? options.idscheme  : "slug"
        if (!Object.hasOwn(TaskFormat.taskLifecycles, this.lifecycle))
            throw new Error(`task store: plugin "ase" received unknown lifecycle model "${this.lifecycle}"`)
        if (TaskFormat.checkIdScheme(this.idscheme) !== "")
            throw new Error(`task store: plugin "ase" received invalid task id scheme "${this.idscheme}"`)
    }

    /*  the storage lifecycle (the base directory is not created upfront,
        but on demand once the first file is stored into it), watching
        the base directory for changes while opened and observed  */
    async open (): Promise<void> {
        if (this.listener !== null) {
            this.watching = true
            this.arm()
        }
        this.ctx.log("debug", `opened base directory "${this.basedir}" ` +
            `(storage: ${this.solo ? "single" : "multi"}, lifecycle: ${this.lifecycle})`)
    }
    async close (): Promise<void> {
        this.watching = false
        if (this.timer !== null)
            clearTimeout(this.timer)
        this.timer = null
        const watcher = this.watcher
        this.watcher = null
        await watcher?.close()
        this.tracked.clear()
        this.stamps.clear()
        this.listing.clear()
    }

    /*  the directory of a project  */
    private dir (prjId: string): string {
        return this.solo ? this.basedir : path.join(this.basedir, prjId)
    }

    /*  the cross-process lock of a project, taken beside its directory
        (as "<dir>.lock"), as the directory itself is created on demand only, and
        awaited with backing off retries up to LOCK_WAIT_MS (failing with "ELOCKED");
        parent directories created for the lock are removed again afterwards,
        unless the operation stored something into them  */
    async lock<T> (prjId: string, op: () => Promise<T>): Promise<T> {
        const dir    = this.dir(prjId)
        const parent = path.resolve(path.dirname(dir))
        let topmost: string | undefined
        const release = await lockfile.lock(dir, {
            realpath: false,
            retries:  { retries: 1000, minTimeout: 20, maxTimeout: 250, randomize: true, maxRetryTime: LOCK_WAIT_MS },
            onCompromised: (err) => this.ctx.log("error", `lock of project "${prjId}" compromised: ${err.message}`),
            fs: {
                ...fs,
                mkdir: (p: string, cb: (err: NodeJS.ErrnoException | null) => void) => {
                    const attempt = (tries: number): void => {
                        fs.mkdir(path.dirname(p), { recursive: true }, (err, made) => {
                            if (err !== null)
                                return cb(err)
                            if (made !== undefined && (topmost === undefined || made.length < topmost.length))
                                topmost = made
                            fs.mkdir(p, (error) => {
                                /*  retry if a concurrent cleanup removed the parent directory meanwhile  */
                                if (error?.code === "ENOENT" && tries > 0)
                                    return attempt(tries - 1)
                                cb(error)
                            })
                        })
                    }
                    attempt(3)
                }
            }
        })
        try {
            return await op()
        }
        finally {
            await release().catch((err: Error) => this.ctx.log("warning", `unlock of project "${prjId}" failed: ${err.message}`))
            if (topmost !== undefined)
                for (let d = parent; d.length >= topmost.length; d = path.dirname(d))
                    try {
                        await fs.promises.rmdir(d)
                    }
                    catch {
                        break
                    }
        }
    }

    /*  read the registry entry of a project directory: its lifecycle model
        name, its task id scheme, the high-water mark of its sequence numbers,
        and (in "solo" mode only) the id it was first registered under (a
        malformed file falls back to the defaults and is flagged as broken)  */
    private async projectOf (dir: string): Promise<{ id?: string, lifecycle: string, idscheme: string, seqmark: number, broken?: true }> {
        const file = path.join(dir, PROJECT_FILE)
        if (!await exists(file))
            return { lifecycle: this.lifecycle, idscheme: this.idscheme, seqmark: 0 }
        const text = await fs.promises.readFile(file, "utf8")
        let doc: { id?: unknown, lifecycle?: unknown, idscheme?: unknown, seqmark?: unknown } | null
        try {
            doc = parseYAML(text) as typeof doc
        }
        catch (err) {
            this.ctx.log("warning", `malformed project file "${file}" ignored: ${err instanceof Error ? err.message : String(err)}`)
            return { lifecycle: this.lifecycle, idscheme: this.idscheme, seqmark: 0, broken: true }
        }
        return {
            ...(typeof doc?.id === "string" && TaskFormat.ID_RE.test(doc.id) ? { id: doc.id } : {}),
            lifecycle: typeof doc?.lifecycle === "string" && doc.lifecycle !== "" ? doc.lifecycle : this.lifecycle,
            idscheme:  typeof doc?.idscheme  === "string" && doc.idscheme  !== "" ? doc.idscheme  : this.idscheme,
            seqmark:   typeof doc?.seqmark  === "number" && Number.isSafeInteger(doc.seqmark) && doc.seqmark > 0 ? doc.seqmark : 0
        }
    }

    /*  write the registry entry of a project directory, where in "solo" mode the id
        of the first registration is kept, as any project id is accepted and a
        differing one must not cause a rewrite of the file (all strings are
        quoted, as e.g. the task id scheme can contain "#" and ":")  */
    private async projectWrite (dir: string, id: string, lifecycle: string, idscheme: string, seqmark: number): Promise<void> {
        await fs.promises.mkdir(dir, { recursive: true })
        await writeFileAtomic(path.join(dir, PROJECT_FILE),
            (this.solo ? `id: ${JSON.stringify(id)}\n` : "") + `lifecycle: ${JSON.stringify(lifecycle)}\n` +
            `idscheme: ${JSON.stringify(idscheme)}\n` +
            (seqmark > 0 ? `seqmark: ${seqmark}\n` : ""), { encoding: "utf8" })
    }

    /*  the project registry  */
    async projectList (): Promise<API.ProjectEntry[]> {
        const out: API.ProjectEntry[] = []
        if (this.solo) {
            if (await exists(path.join(this.basedir, PROJECT_FILE))) {
                const { id, lifecycle, idscheme, seqmark } = await this.projectOf(this.basedir)
                out.push({ id: id ?? path.basename(this.basedir), lifecycle, idscheme, seqmark })
            }
        }
        else if (await exists(this.basedir))
            for (const entry of await fs.promises.readdir(this.basedir, { withFileTypes: true }))
                if (entry.isDirectory() && TaskFormat.ID_RE.test(entry.name) && await exists(path.join(this.basedir, entry.name, PROJECT_FILE))) {
                    const { lifecycle, idscheme, seqmark } = await this.projectOf(path.join(this.basedir, entry.name))
                    out.push({ id: entry.name, lifecycle, idscheme, seqmark })
                }
        return out
    }
    async projectGet (prjId: string): Promise<API.ProjectEntry | null> {
        const dir = this.dir(prjId)
        if (!await exists(path.join(dir, PROJECT_FILE)))
            return null
        const { lifecycle, idscheme, seqmark } = await this.projectOf(dir)
        await this.track(prjId)
        return { id: prjId, lifecycle, idscheme, seqmark }
    }
    async projectSet (prjId: string, lifecycle: string, idscheme: string): Promise<API.WriteResult> {
        const dir    = this.dir(prjId)
        const result = await exists(path.join(dir, PROJECT_FILE)) ? "updated" : "created"
        const prev   = await this.projectOf(dir)
        if (result === "created" || prev.broken || prev.lifecycle !== lifecycle || prev.idscheme !== idscheme)
            await this.projectWrite(dir, prev.id ?? prjId, lifecycle, idscheme, prev.seqmark)
        await this.track(prjId)
        return result
    }
    async projectMark (prjId: string, seqmark: number): Promise<void> {
        const dir  = this.dir(prjId)
        const prev = await this.projectOf(dir)
        if (seqmark !== prev.seqmark)
            await this.projectWrite(dir, prev.id ?? prjId, prev.lifecycle, prev.idscheme, seqmark)
    }
    async projectDelete (prjId: string): Promise<boolean> {
        const dir  = this.dir(prjId)
        const file = path.join(dir, PROJECT_FILE)
        if (!await exists(file))
            return false
        this.untrack(prjId)

        /*  unregister the project, but keep its directory as long as it still carries any files  */
        await fs.promises.rm(file, { force: true })
        if ((await fs.promises.readdir(dir)).length === 0)
            await fs.promises.rmdir(dir)
        return true
    }

    /*  the task plan file of a project  */
    private file (prjId: string, taskId: string): string {
        return path.join(this.dir(prjId), `TASK-${taskId}.md`)
    }

    /*  the blob directory of a task  */
    private blobDir (prjId: string, taskId: string): string {
        return path.join(this.dir(prjId), `TASK-${taskId}`)
    }

    /*  externalize the qualifying attachment data of a task plan into the immutable
        blobs of its blob directory (writing only the missing ones), and return the
        plan referencing them instead (a dangling blob reference passes unchanged)  */
    private async externalize (prjId: string, taskId: string, plan: API.TaskPlan): Promise<API.TaskPlan> {
        const dir = this.blobDir(prjId, taskId)
        const attachment: API.TaskAttachment[] = []
        for (const att of plan.attachment) {
            const content = blobContent(att)
            if (content === null)
                attachment.push(att)
            else {
                const blob = blobName(att.Type ?? "", content)
                const file = path.join(dir, blob)
                if (!await exists(file)) {
                    await fs.promises.mkdir(dir, { recursive: true })
                    await writeFileAtomic(file, content)
                }
                const ref: API.TaskAttachment = { ...att, File: `TASK-${taskId}/${blob}` }
                delete ref.Data
                attachment.push(ref)
            }
        }
        return { ...plan, attachment }
    }

    /*  internalize the blobs referenced by a task plan into the data of their attachments
        (the raw content re-encoded as canonical base64 for a non-text attachment), where a
        blob missing at its referenced place is looked up in the blob directory of the task
        (as left by a crash during a rename), and a still missing one keeps its reference  */
    private async internalize (prjId: string, taskId: string, plan: API.TaskPlan): Promise<API.TaskPlan> {
        const attachment: API.TaskAttachment[] = []
        for (const att of plan.attachment) {
            const m = BLOB_REF_RE.exec(att.File ?? "")
            const content = m === null ? null : await fs.promises.readFile(path.join(this.dir(prjId), m[0]))
                .catch(() => fs.promises.readFile(path.join(this.blobDir(prjId, taskId), m[2])))
                .catch(() => null)
            if (content === null)
                attachment.push(att)
            else {
                const data = typeParam(att.Type ?? "", "encoding") === "base64" ? base64Of(content) : content.toString("utf8")
                const inline: API.TaskAttachment = { ...att, Data: data }
                delete inline.File
                attachment.push(inline)
            }
        }
        return { ...plan, attachment }
    }

    /*  the lifecycle model the legacy content of the task plans of a project is normalized against  */
    private async model (prjId: string): Promise<TaskFormat.TaskLifecycle> {
        const name = (await this.projectOf(this.dir(prjId))).lifecycle
        return Object.hasOwn(TaskFormat.taskLifecycles, name) ? TaskFormat.taskLifecycles[name] : TaskFormat.taskLifecycles[this.lifecycle]
    }

    /*  read the head of an opened task plan file (see TaskFormat.taskHeadLength)
        in chunks, i.e., all of it only if it carries no attachment  */
    private async head (fh: FileHandle): Promise<string> {
        const decoder = new StringDecoder("utf8")
        const chunk   = Buffer.alloc(HEAD_CHUNK)
        let text = ""
        let pos  = 0
        for (;;) {
            const { bytesRead } = await fh.read(chunk, 0, chunk.length, pos)
            if (bytesRead === 0)
                return text + decoder.end()
            pos  += bytesRead
            text += decoder.write(chunk.subarray(0, bytesRead))
            const length = TaskFormat.taskHeadLength(text)
            if (length !== null)
                return text.slice(0, length)
        }
    }

    /*  the listing entry of a task plan file of a directory (null if missing or empty),
        parsed from its head only (sparing its attachments) and cached by its stamp  */
    private async entry (dir: string, taskId: string, lifecycle: TaskFormat.TaskLifecycle): Promise<API.TaskEntry | null> {
        const file = path.join(dir, `TASK-${taskId}.md`)
        const fh   = await fs.promises.open(file, "r").catch(() => null)
        if (fh === null)
            return null
        try {
            const st = await fh.stat()
            if (!st.isFile() || st.size === 0)
                return null
            const stamp = `${lifecycle.name}:${st.ino}:${st.mtimeMs}:${st.size}`
            let cached  = this.listing.get(dir)?.get(taskId)
            if (cached?.stamp !== stamp) {
                const text = await this.head(fh)
                if (text === "")
                    return null
                const plan = TaskFormat.parseTaskText(taskId, text, lifecycle)
                cached = { stamp, entry: { id: taskId, title: TaskFormat.taskTitle(plan.body), header: plan.header, mtime: st.mtime } }
                let cache = this.listing.get(dir)
                if (cache === undefined) {
                    cache = new Map()
                    this.listing.set(dir, cache)
                }
                cache.set(taskId, cached)
            }
            return { ...cached.entry, header: { ...cached.entry.header } }
        }
        finally {
            await fh.close()
        }
    }

    /*  the task plans  */
    async taskList (prjId: string): Promise<API.TaskEntry[]> {
        const dir = this.dir(prjId)
        if (!await exists(dir))
            return []
        const lifecycle = await this.model(prjId)
        const out: API.TaskEntry[] = []
        const seen = new Set<string>()
        for (const entry of await fs.promises.readdir(dir)) {
            const m = TASK_FILE_RE.exec(entry)
            if (m === null)
                continue
            seen.add(m[1])
            const task = await this.entry(dir, m[1], lifecycle)
            if (task !== null)
                out.push(task)
        }

        /*  drop the cached listing entries of the task plan files gone meanwhile  */
        const cache = this.listing.get(dir)
        if (cache !== undefined)
            for (const taskId of cache.keys())
                if (!seen.has(taskId))
                    cache.delete(taskId)
        return out
    }
    async taskLoad (prjId: string, taskId: string): Promise<API.TaskPlan | null> {
        const file = this.file(prjId, taskId)
        for (let retry = true; ; retry = false) {
            /*  a missing or empty task file reads as no task (as before the task store)  */
            const text = await fs.promises.readFile(file, "utf8").catch((err: NodeJS.ErrnoException) => {
                if (err.code === "ENOENT")
                    return ""
                throw err
            })
            if (text === "")
                return null
            const plan = await this.internalize(prjId, taskId, TaskFormat.parseTaskText(taskId, text, await this.model(prjId)))

            /*  read once more on a missing blob, as a concurrent save may have just replaced it  */
            const missing = plan.attachment.filter((att) => BLOB_REF_RE.test(att.File ?? ""))
            if (missing.length > 0 && retry)
                continue
            for (const att of missing)
                this.ctx.log("warning", `task "${taskId}" of project "${prjId}": missing blob "${att.File}"`)
            return plan
        }
    }
    async taskSave (prjId: string, taskId: string, plan: API.TaskPlan): Promise<API.WriteResult> {
        const file   = this.file(prjId, taskId)
        const result = await exists(file) ? "updated" : "created"
        await fs.promises.mkdir(path.dirname(file), { recursive: true })

        /*  write the missing blobs first, then the plan, and finally remove the blobs no longer
            referenced, so a crash leaves at worst an orphan blob, but never a dangling reference  */
        const stored = await this.externalize(prjId, taskId, plan)
        await writeFileAtomic(file, TaskFormat.formatTaskText(stored), { encoding: "utf8" })
        await this.written(prjId, taskId)
        const dir  = this.blobDir(prjId, taskId)
        const keep = new Set<string>()
        for (const att of stored.attachment) {
            const m = BLOB_REF_RE.exec(att.File ?? "")
            if (m !== null && m[1] === taskId)
                keep.add(m[2])
        }
        for (const blob of await fs.promises.readdir(dir).catch(() => [] as string[]))
            if (!keep.has(blob))
                await fs.promises.rm(path.join(dir, blob), { recursive: true, force: true })
        if (keep.size === 0)
            await fs.promises.rmdir(dir).catch(() => undefined)
        return result
    }
    async taskDelete (prjId: string, taskId: string): Promise<boolean> {
        const file = this.file(prjId, taskId)
        if (!await exists(file))
            return false
        await fs.promises.rm(file, { force: true })
        await fs.promises.rm(this.blobDir(prjId, taskId), { recursive: true, force: true })
        await this.written(prjId, taskId)
        return true
    }
    async taskRename (prjId: string, oldId: string, newId: string): Promise<boolean> {
        const oldFile = this.file(prjId, oldId)
        const newFile = this.file(prjId, newId)
        if (!await exists(oldFile))
            return false

        /*  move atomically first, then the blob directory (replacing an orphan one of the new
            id), and rewrite the header and the blob references afterwards, as a crash in between
            is harmless: parsing takes the "Id" from the filename, and loading looks up a blob
            missing at its referenced place in the blob directory of the task  */
        await fs.promises.rename(oldFile, newFile)
        const oldDir = this.blobDir(prjId, oldId)
        const newDir = this.blobDir(prjId, newId)
        if (await exists(oldDir)) {
            await fs.promises.rm(newDir, { recursive: true, force: true })
            await fs.promises.rename(oldDir, newDir)
        }
        const plan = TaskFormat.parseTaskText(newId, await fs.promises.readFile(newFile, "utf8"), await this.model(prjId))
        for (const att of plan.attachment) {
            const m = BLOB_REF_RE.exec(att.File ?? "")
            if (m !== null && m[1] === oldId)
                att.File = `TASK-${newId}/${m[2]}`
        }
        await writeFileAtomic(newFile, TaskFormat.formatTaskText(plan), { encoding: "utf8" })
        await this.written(prjId, oldId, newId)
        return true
    }

    /*  the referenced attachment files, confined to the project directory  */
    async fileRead (prjId: string, file: string): Promise<Buffer | null> {
        const dir  = await fs.promises.realpath(this.dir(prjId)).catch(() => null)
        const full = dir !== null ? await fs.promises.realpath(path.resolve(dir, file)).catch(() => null) : null
        if (dir === null || full === null || !full.startsWith(dir + path.sep))
            return null
        const st = await fs.promises.stat(full).catch(() => null)
        if (st === null || !st.isFile())
            return null
        return fs.promises.readFile(full)
    }

    /*  ==== change detection ====  */

    /*  observe the changes of the task plan files made outside of this plugin instance  */
    watch (listener: (prjId: string, change: API.TaskChange) => void): void {
        this.listener = listener
    }

    /*  watch the base directory, or, as long as it does not exist yet, its
        nearest existing ancestor for the creation of the next path step
        towards it, re-arming once it appears (chokidar alone misses this)  */
    private arm (): void {
        if (!this.watching)
            return
        const dir = this.basedir
        let w: FSWatcher
        if (fs.existsSync(dir)) {
            w = watch(dir, {
                ignoreInitial: true,
                depth:         this.solo ? 0 : 1,
                ignored:       (file, stats) => (file !== dir && file.endsWith(".lock"))
                    || (stats?.isFile() === true && !TASK_FILE_RE.test(path.basename(file)))
                    || (stats?.isDirectory() === true && BLOB_DIR_RE.test(path.basename(file))
                        && (this.solo || path.dirname(file) !== dir))
            })
            w.on("all", () => this.schedule())
        }
        else {
            let base = path.dirname(dir)
            while (!fs.existsSync(base) && path.dirname(base) !== base)
                base = path.dirname(base)
            const next = path.join(base, path.relative(base, dir).split(path.sep)[0])
            w = watch(base, {
                ignoreInitial: true,
                depth:         0,
                ignored:       (file) => file !== base && file !== next
            })
            const rearm = (): void => {
                if (this.watcher !== w)
                    return
                this.watcher = null
                w.close().catch(() => {
                    /*  re-arm even if the outdated watcher fails to close  */
                }).finally(() => {
                    this.arm()
                    this.schedule()
                })
            }
            w.on("addDir", (file) => {
                if (file === next)
                    rearm()
            })
            w.on("ready", () => {
                if (fs.existsSync(next))
                    rearm()
            })
        }
        w.on("error", (err: unknown) => {
            this.ctx.log("warning", `watcher: ${err instanceof Error ? err.message : String(err)}`)
        })
        this.watcher = w
    }

    /*  the stamp (modification time and size) of a non-empty task plan file (null if missing or empty)  */
    private async stamp (file: string): Promise<string | null> {
        const st = await fs.promises.stat(file).catch(() => null)
        return st !== null && st.isFile() && st.size > 0 ? `${st.mtimeMs}:${st.size}` : null
    }

    /*  the stamps of the task plan files of a directory  */
    private async scan (dir: string): Promise<Map<string, string>> {
        const stamps  = new Map<string, string>()
        const entries = await fs.promises.readdir(dir).catch((err: NodeJS.ErrnoException) => {
            if (err.code === "ENOENT")
                return [] as string[]
            throw err
        })
        for (const entry of entries) {
            const m = TASK_FILE_RE.exec(entry)
            if (m === null)
                continue
            const stamp = await this.stamp(path.join(dir, entry))
            if (stamp !== null)
                stamps.set(m[1], stamp)
        }
        return stamps
    }

    /*  start resp. stop observing a project, taking the initial stamps of its directory  */
    private async track (prjId: string): Promise<void> {
        if (!this.watching || this.tracked.has(prjId))
            return
        const dir = this.dir(prjId)
        this.tracked.set(prjId, dir)
        if (!this.stamps.has(dir))
            this.stamps.set(dir, await this.scan(dir))
    }
    private untrack (prjId: string): void {
        const dir = this.tracked.get(prjId)
        this.tracked.delete(prjId)
        if (dir !== undefined && ![ ...this.tracked.values() ].includes(dir))
            this.stamps.delete(dir)
    }

    /*  record the stamps of the task plan files written by this plugin instance,
        so the change detection does not report them as external changes  */
    private async written (prjId: string, ...taskIds: string[]): Promise<void> {
        const stamps = this.stamps.get(this.dir(prjId))
        if (stamps === undefined)
            return
        for (const taskId of taskIds) {
            const stamp = await this.stamp(this.file(prjId, taskId))
            if (stamp === null)
                stamps.delete(taskId)
            else
                stamps.set(taskId, stamp)
        }
    }

    /*  schedule a rescan of the observed projects, debounced  */
    private schedule (): void {
        if (!this.watching)
            return
        if (this.timer !== null)
            clearTimeout(this.timer)
        this.timer = setTimeout(() => {
            this.timer = null
            this.rescan().catch(() => {
                /*  failures are already logged per directory  */
            })
        }, 100)
        this.timer.unref()
    }

    /*  rescan the directories of the observed projects, never overlapping itself,
        and report the task plan files whose stamps changed: as added if unknown
        before, as deleted if gone, else as updated (to all projects of a directory)  */
    private async rescan (): Promise<void> {
        if (this.scanning) {
            this.pending = true
            return
        }
        this.scanning = true
        try {
            const dirs = new Map<string, string[]>()
            for (const [ prjId, dir ] of this.tracked)
                dirs.set(dir, [ ...(dirs.get(dir) ?? []), prjId ])
            for (const [ dir, prjIds ] of dirs) {
                try {
                    const before = this.stamps.get(dir)
                    if (before === undefined)
                        continue
                    const known     = new Map(before)
                    const after     = await this.scan(dir)
                    const lifecycle = await this.model(prjIds[0])
                    const change    = { added: [] as API.TaskEntry[], updated: [] as API.TaskEntry[], deleted: [] as string[] }
                    for (const [ taskId, stamp ] of after) {
                        if (known.get(taskId) === stamp)
                            continue
                        const entry = await this.entry(dir, taskId, lifecycle)
                        if (entry !== null)
                            (known.has(taskId) ? change.updated : change.added).push(entry)
                    }
                    for (const taskId of known.keys())
                        if (!after.has(taskId))
                            change.deleted.push(taskId)

                    /*  skip the task plans written by this plugin instance during the scan  */
                    if (!this.watching || this.stamps.get(dir) !== before)
                        continue
                    const own = (taskId: string): boolean => before.get(taskId) !== known.get(taskId)
                    change.added   = change.added.filter((entry) => !own(entry.id))
                    change.updated = change.updated.filter((entry) => !own(entry.id))
                    change.deleted = change.deleted.filter((taskId) => !own(taskId))

                    /*  update the stamps in place (and only of the reported task plans),
                        as the own writes meanwhile already recorded theirs  */
                    for (const entry of [ ...change.added, ...change.updated ])
                        before.set(entry.id, after.get(entry.id)!)
                    for (const taskId of change.deleted)
                        before.delete(taskId)
                    if (this.listener !== null && (change.added.length > 0 || change.updated.length > 0 || change.deleted.length > 0))
                        for (const prjId of prjIds)
                            this.listener(prjId, change)
                }
                catch (err: unknown) {
                    this.ctx.log("warning", `scanning directory "${dir}" failed: ${err instanceof Error ? err.message : String(err)}`)
                }
            }
        }
        finally {
            this.scanning = false
            if (this.pending) {
                this.pending = false
                this.schedule()
            }
        }
    }
}

/*  the plugin factory  */
const factory: API.TaskStoragePluginFactory = (ctx) => new FileTaskStoragePlugin(ctx)
export default factory

