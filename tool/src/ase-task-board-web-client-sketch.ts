/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the sketch of a task in the browser client of the web board  */
import { ref, watch }                      from "vue"

import { api, task, editing, actionError } from "./ase-task-board-web-client-model"
import { chatFocused }                     from "./ase-task-board-web-client-chat"

/*  the time in milliseconds a hidden sketch stays mounted, as its editor saves a drawn page only
    after an inactivity of 1 second, plus the time to render and upload it (and never once its
    frame is gone)  */
const SKETCH_KEEP_MS = 5000

/*  the sketch above the task dialog, with the task it belongs to, the URL of its editor (known
    once the service answered it), and whether it is shown: once another task (or none) is shown,
    it is hidden, but stays mounted for a while (see "hideSketch"), where a pending answer of the
    service is dropped  */
export const sketch = ref<{ id: string, url: string, shown: boolean } | null>(null)
let sketchSeq = 0
let hideSeq   = 0
let leaving   = Promise.resolve()

/*  attach the pages of the sketch of a task to it in the background, reporting a failure (except
    for a task deleted meanwhile)  */
const attachSketch = async (id: string): Promise<void> => {
    const res = await api<{ ok: true }>(`/task-board/api/task/${encodeURIComponent(id)}/sketch/attach`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}"
    }, true)
    if (res.error !== undefined && res.error !== `no task "${id}"`)
        actionError.value = `attaching sketch of task "${id}" failed: ${res.error}`
}

/*  hide the sketch (giving the keys back to the board page), and unmount it once its editor had
    the time to save, unless it was shown again meanwhile, and attach its pages to its task, where
    "leaving" resolves right after unmounting, as a request may hang  */
const hideSketch = (): void => {
    const hidden = sketch.value
    if (hidden === null)
        return
    hidden.shown = false
    if (document.activeElement instanceof HTMLIFrameElement)
        document.activeElement.blur()
    const seq = ++hideSeq
    leaving = new Promise((resolve) => setTimeout(() => {
        if (seq === hideSeq && !hidden.shown) {
            sketch.value = null
            attachSketch(hidden.id)
        }
        resolve()
    }, SKETCH_KEEP_MS))
}
watch(() => task.value?.id, (shown) => {
    sketchSeq++
    if (sketch.value?.shown === true && shown !== sketch.value.id)
        hideSketch()
})

/*  show the sketch of a task, resp. hide it again (where a later toggle, another task shown (or
    none), the task plan editor editing, and the chat having the focus win over a pending answer
    of the service, and the hidden sketch of another task is awaited, as it may still save)  */
export const toggleSketch = async (id: string): Promise<void> => {
    const seq = ++sketchSeq
    if (sketch.value?.id === id) {
        if (sketch.value.shown)
            hideSketch()
        else if (editing.value === null && !chatFocused.value)
            sketch.value.shown = true
        return
    }
    const [ res ] = await Promise.all([ api<{ url: string }>(`/task-board/api/task/${encodeURIComponent(id)}/sketch`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}"
    }), leaving ])
    if (seq !== sketchSeq || editing.value !== null || chatFocused.value)
        return
    if (res.error !== undefined)
        actionError.value = `opening sketch of task "${id}" failed: ${res.error}`
    else
        sketch.value = { id, url: res.url, shown: true }
}

