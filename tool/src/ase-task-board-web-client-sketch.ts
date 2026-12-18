/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the sketch of a task in the browser client of the web board  */
import { ref, watch }                      from "vue"

import { api, task, tab, editing, actionError, openTask, selectTab } from "./ase-task-board-web-client-model"
import { chatFocused }                     from "./ase-task-board-web-client-chat"

/*  the time in milliseconds a hidden sketch stays mounted at most, until its editor saved a drawn
    page on request (see "flushSketch"), as it saves on its own only after an inactivity of
    1 second, plus the time to render and upload it (and never once its frame is gone)  */
const SKETCH_KEEP_MS = 5000

/*  the sketch in the content of the task dialog: its task, the URL of its editor through the sketch
    proxy of the service (once answered), the tab of its pages, and whether it is shown: once another
    task (or none) or another tab is shown, it is hidden, but stays mounted for a while (see
    "hideSketch"), dropping a pending answer  */
export const sketch = ref<{ id: string, url: string, tab: number, shown: boolean } | null>(null)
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

/*  ask the editor of the mounted sketch to save its pending page right away (by the request "flush"
    of an embedded SketchBook), resolving with its failure (or null) once it replied, resp. with
    null after SKETCH_KEEP_MS (as an editor without this request never replies)  */
let flushSeq = 0
const flushSketch = (): Promise<string | null> => new Promise((resolve) => {
    const win = document.querySelector<HTMLIFrameElement>("#sketch iframe")?.contentWindow ?? null
    if (win === null) {
        resolve(null)
        return
    }
    const id = `flush-${++flushSeq}`
    const done = (failure: string | null) => {
        window.removeEventListener("message", onMessage)
        clearTimeout(timer)
        resolve(failure)
    }
    const onMessage = (ev: MessageEvent) => {
        const msg = ev.data as { sketchbook?: unknown, type?: unknown, id?: unknown, ok?: unknown, message?: unknown } | null
        if (ev.source === win && msg?.sketchbook === 1 && msg.type === "flushed" && msg.id === id)
            done(msg.ok === true ? null : String(msg.message ?? "unknown failure"))
    }
    const timer = setTimeout(() => { done(null) }, SKETCH_KEEP_MS)
    window.addEventListener("message", onMessage)
    win.postMessage({ sketchbook: 1, type: "flush", id }, window.location.origin)
})

/*  hide the sketch (giving the keys back to the board page), and unmount it once its editor saved
    (reporting a failure), unless it was shown again meanwhile, and attach its pages to its task,
    where "leaving" resolves right after unmounting, as a request may hang  */
const hideSketch = (): void => {
    const hidden = sketch.value
    if (hidden === null)
        return
    hidden.shown = false
    if (document.activeElement instanceof HTMLIFrameElement)
        document.activeElement.blur()
    const seq = ++hideSeq
    leaving = flushSketch().then((failure) => {
        if (failure !== null)
            actionError.value = `saving sketch of task "${hidden.id}" failed: ${failure}`
        if (seq === hideSeq && sketch.value === hidden && !hidden.shown) {
            sketch.value = null
            attachSketch(hidden.id)
        }
    })
}
watch(() => task.value?.id, (shown) => {
    sketchSeq++
    if (sketch.value?.shown === true && shown !== sketch.value.id)
        hideSketch()
})
watch(tab, (shown) => {
    if (sketch.value?.shown === true && shown !== sketch.value.tab)
        hideSketch()
})

/*  the frame URL of a sketch with the color theme of the page (by the query parameter "theme"
    before its page fragment), unless the page follows the browser (as the sketch does then, too)  */
const themedFrame = (frame: string): string => {
    const theme = document.documentElement.dataset.theme
    if (theme !== "light" && theme !== "dark")
        return frame
    const k = frame.indexOf("#")
    return k < 0 ? `${frame}&theme=${theme}` : `${frame.slice(0, k)}&theme=${theme}${frame.slice(k)}`
}

/*  show the sketch of a task in place of the content of the tab of its pages (on its last page,
    else on a new empty page, selecting this tab), resp. hide it again, where a hidden sketch is
    shown again, and where a later toggle, another task shown (or none), the task plan editor
    editing, and the chat having the focus win over a pending answer of the service, and the
    hidden sketch is awaited, as it may still save  */
export const toggleSketch = async (id: string): Promise<void> => {
    const seq = ++sketchSeq
    const cur = sketch.value
    if (cur?.id === id && cur.shown) {
        hideSketch()
        return
    }
    if (cur?.id === id) {
        if (editing.value === null && !chatFocused.value) {
            await selectTab(cur.tab)
            cur.shown = true
        }
        return
    }
    const [ res ] = await Promise.all([ api<{ frame: string, tab: number }>(`/task-board/api/task/${encodeURIComponent(id)}/sketch`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}"
    }), leaving ])
    if (seq !== sketchSeq || editing.value !== null || chatFocused.value)
        return
    if (res.error !== undefined) {
        actionError.value = `opening sketch of task "${id}" failed: ${res.error}`
        return
    }
    sketch.value = { id, url: themedFrame(res.frame), tab: res.tab > 0 ? res.tab : tab.value, shown: true }
    if (res.tab > 0 && res.tab !== tab.value) {
        await openTask(id, true)
        await selectTab(res.tab)
    }
}

