/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the files of a task in the browser client of the web board: uploading (from the file picker or
    by drag and drop, asking before replacing an existing file), downloading, replacing, and
    deleting (after its confirmation) the files attached to the task of the task dialog  */
import { ref } from "vue"
import { api, apiBlob, task, actionError, confirmFile, notify, openTask, selectTab } from "./ase-task-board-web-client-model"
import { shrinkImage } from "./ase-task-board-web-client-image"

/*  the name of a file (see "ase-task-file"), and the name an uploaded file is stored under:
    its local name with every run of other characters replaced by "-", without a leading "." or
    "-", and cut to 100 characters  */
const FILE_NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/
const fileName = (name: string): string =>
    name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "").slice(0, 100)

/*  the maximum size of a file (see "ase-task-file"), and an image exceeding it shrunk to half of it, leaving
    room for others within the budget of all files of a task, unless the browser cannot  */
const FILE_MAX = 4 * 1024 * 1024
const fitting = async (file: File): Promise<File> => {
    if (file.size <= FILE_MAX || !file.type.startsWith("image/"))
        return file
    notify(`shrinking image "${file.name}"`, true)
    const image = await shrinkImage(file, FILE_MAX / 2)
    return image !== null ? new File([ image ], `${file.name.replace(/\.[^.]*$/, "")}.jpg`, { type: image.type }) : file
}

/*  the hidden file picker of the task dialog, and the file the next picked file replaces (if any)  */
export const fileInput = ref<HTMLInputElement | null>(null)
let replacing: string | null = null

/*  the picked or dropped files still to be uploaded, as an upload stops at a file which asks
    for replacing an existing one, and continues once this is answered  */
let queue: File[] = []

/*  upload a file to a task (adding it, resp. replacing an existing one), showing the files tab
    of the task afterwards  */
const upload = async (id: string, name: string, file: File, replace: boolean): Promise<boolean> => {
    const query = file.type !== "" ? `?${new URLSearchParams({ type: file.type }).toString()}` : ""
    const res   = await api<{ ok: boolean }>(`/task-board/api/task/${encodeURIComponent(id)}/file/${encodeURIComponent(name)}${query}`, {
        method:  replace ? "PUT" : "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body:    file
    })
    if (res.error !== undefined) {
        actionError.value = `uploading file "${name}" to task "${id}" failed: ${res.error}`
        return false
    }
    notify(`file "${name}" ${replace ? "replaced" : "added"}` + (name !== file.name ? ` (from "${file.name}")` : ""))
    if (task.value?.id === id) {
        await openTask(id, true)
        if (task.value !== null && task.value.filesTab > 0)
            await selectTab(task.value.filesTab)
    }
    return true
}

/*  upload the queued files to the task of the task dialog, one after another, stopping at
    a file which exists already, whose replacing is asked first  */
const uploadQueue = async (): Promise<void> => {
    while (queue.length > 0 && confirmFile.value === null) {
        const t = task.value
        if (t === null) {
            queue = []
            return
        }
        const file = queue.shift()!
        const name = fileName(file.name)
        if (!FILE_NAME_RE.test(name)) {
            actionError.value = `uploading file "${file.name}" refused: no usable file name`
            continue
        }
        if (t.files.some((f) => f.name === name)) {
            confirmFile.value = { id: t.id, name, file }
            return
        }
        if (!await upload(t.id, name, file, false))
            queue = []
    }
}

/*  upload files (picked or dropped) to the task of the task dialog  */
export const uploadFiles = async (files: Iterable<File>): Promise<void> => {
    const id     = task.value?.id
    const fitted = [] as File[]
    for (const file of Array.from(files))
        fitted.push(await fitting(file))
    if (task.value?.id !== id)
        return
    queue.push(...fitted)
    await uploadQueue()
}

/*  open the file picker for uploading files to the task of the task dialog, resp. (with a name)
    for replacing a file of it  */
export const pickFiles = (name: string | null = null) => {
    replacing = name
    const input = fileInput.value
    if (input === null)
        return
    input.multiple = name === null
    input.value    = ""
    input.click()
}

/*  take over the files picked with the file picker  */
export const pickedFiles = async (ev: Event) => {
    const files = Array.from((ev.target as HTMLInputElement).files ?? [])
    const name  = replacing
    replacing   = null
    if (files.length === 0 || task.value === null)
        return
    if (name !== null)
        await upload(task.value.id, name, /\.jpe?g$/i.test(name) ? await fitting(files[0]) : files[0], true)
    else
        await uploadFiles(files)
}

/*  answer the confirmation of replacing (resp. deleting) a file, continuing with the queued uploads  */
export const confirmFileYes = ref(false)
export const answerFile = async (yes: boolean) => {
    const c = confirmFile.value
    if (c === null)
        return
    confirmFile.value = null
    if (c.file !== null) {
        if (yes)
            await upload(c.id, c.name, c.file, true)
        else
            notify(`replacing file "${c.name}" cancelled`)
        await uploadQueue()
    }
    else if (yes) {
        const res = await api<{ ok: boolean }>(`/task-board/api/task/${encodeURIComponent(c.id)}/file/${encodeURIComponent(c.name)}`,
            { method: "DELETE" })
        if (res.error !== undefined)
            actionError.value = `deleting file "${c.name}" of task "${c.id}" failed: ${res.error}`
        else
            notify(`file "${c.name}" deleted`)
    }
    else
        notify(`deleting file "${c.name}" cancelled`)
}

/*  ask for deleting a file of the task of the task dialog (with its cancel button selected)  */
export const confirmDeleteFile = (id: string, name: string) => {
    confirmFileYes.value = false
    confirmFile.value    = { id, name, file: null }
}

/*  download a file of a task, saved by the browser under its name  */
export const downloadFile = async (id: string, name: string) => {
    const res = await apiBlob(`/task-board/api/task/${encodeURIComponent(id)}/file/${encodeURIComponent(name)}`)
    if (res.error !== undefined) {
        actionError.value = `downloading file "${name}" of task "${id}" failed: ${res.error}`
        return
    }
    const url  = URL.createObjectURL(res.blob)
    const link = document.createElement("a")
    link.href     = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => {
        URL.revokeObjectURL(url)
    }, 60 * 1000)
}

/*  the size of a file for humans  */
export const sizeText = (size: number): string =>
    size < 1024 ? `${size} B` : size < 1024 * 1024 ? `${(size / 1024).toFixed(1)} KiB` : `${(size / 1024 / 1024).toFixed(1)} MiB`

