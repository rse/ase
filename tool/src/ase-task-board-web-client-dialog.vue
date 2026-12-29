<!--
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
-->

<!--  the task dialog: the rendered task plan and its attachments, or the task plan editor  -->
<template>
    <div v-show="task !== null" id="scrim" @click.self="leaveEdit(true)">
        <div v-if="task !== null" id="dlg" :class="{ full: watched !== null, wide: beside, sketching }">
            <!--  the header: task group (if any, and not for an epic), task id (behind "≡", and of an epic also behind "♛"),
                  and title on the left, right after it lane group and lane, and the buttons on the right  -->
            <div class="dhd">
                <h1 :class="`tone-${task.tone}`"><TaskTitle :id="task.id" :epic="task.epic" :title="task.title" /></h1>
                <span v-if="editing?.id !== ''" class="where"><span class="val">{{ task.group }}</span> ▷ <span class="val">{{ task.status }}</span></span>
                <span class="dgap"></span>
                <button v-if="chatTask !== task.id" class="dbtn" title="show chat (x)" @mousedown.prevent @click="toggleChat(task.id)">❯</button>
                <button v-if="editing === null && !chatFocused" class="dbtn" title="upload files (u)" @mousedown.prevent @click="pickFiles()">⇪</button>
                <button v-if="editing === null && !chatFocused && task.sketchable" class="dbtn" :title="sketching ? 'hide sketch (s)' : 'show sketch (s)'" @mousedown.prevent @click="toggleSketch(task.id)">▢</button>
                <button v-if="watched === null" class="dbtn" title="close (ESC)" @mousedown.prevent @click="leaveEdit(true)">✕</button>
            </div>

            <!--  the dependencies: predecessors on the left, successors on the right  -->
            <div class="drefs">
                <span>
                    <span class="mute">predecessors:</span>
                    <span v-if="task.pred.length === 0" class="mute">—</span>
                    <span v-for="r in task.pred" :key="r.id" class="ref" :class="`tone-${r.tone}`" @click="openTask(r.id)">≡ {{ r.id }}</span>
                </span>
                <span>
                    <span class="mute">successors:</span>
                    <span v-if="task.succ.length === 0" class="mute">—</span>
                    <span v-for="r in task.succ" :key="r.id" class="ref" :class="`tone-${r.tone}`" @click="openTask(r.id)">≡ {{ r.id }}</span>
                </span>
            </div>

            <!--  the content: the task with its tabs, notices, and rendered task plan or attachment of the
                  selected tab, or the task plan editor, and below resp. beside it the chat about the task
                  (if shown, with its own bar of buttons), behind a bar resizing both  -->
            <div class="dbody" :class="{ beside }">
                <div class="dmain" :style="chatTask === task.id ? { flex: `0 0 ${share * 100}%` } : {}">
                    <!--  the tabs: the task plan, followed by its attachments, with a scroll arrow on each
                          side where further tabs are hidden, and on the right the button editing the
                          task plan resp. showing the sketch on their tabs (and leaving them again)  -->
                    <div class="dtabs">
                        <div class="tscroll">
                            <button class="tarr" :style="{ visibility: tabScroll.less ? 'visible' : 'hidden' }" @mousedown.prevent @click="selectTab(tab - 1)">◁</button>
                            <div ref="tabsEl" class="tlist" @scroll="updateTabScroll">
                                <button v-for="(label, i) in task.tabs" :key="i" class="tab" :class="{ sel: i === tab }" @mousedown.prevent @click="selectTab(i)">{{ label }}</button>
                            </div>
                            <button class="tarr" :style="{ visibility: tabScroll.more ? 'visible' : 'hidden' }" @mousedown.prevent @click="selectTab(tab + 1)">▷</button>
                        </div>
                        <button class="dbtn" :disabled="tabEdit.disabled" :title="tabEdit.title" @mousedown.prevent @click="tabEditClick">{{ tabEdit.icon }}</button>
                    </div>

                    <!--  the notice of the task plan editor: a restorable draft, a confirmation
                          to discard the changes, a save conflict, or a save error  -->
                    <div v-if="notice !== null" class="dnote">
                        <template v-if="notice.kind === 'draft'">
                            an unsaved draft of this task exists
                            <button @click="restoreDraft">restore</button>
                            <button @click="dropDraft">discard</button>
                        </template>
                        <template v-else-if="notice.kind === 'discard'">
                            discard the unsaved changes?
                            <button @click="discardEdit(notice.close)">discard</button>
                            <button @click="notice = null">keep editing</button>
                        </template>
                        <template v-else-if="notice.kind === 'conflict'">
                            {{ notice.message }} (draft kept)
                            <button v-if="notice.base !== null" @click="saveEdit(notice.base)">overwrite</button>
                            <button @click="dropDraft(); stopEdit()">discard</button>
                        </template>
                        <template v-else>{{ notice.message }}</template>
                    </div>

                    <!--  the notices and errors of the task actions, as the status line is behind the backdrop
                          (resp. absent in the task viewer), like in the footer of the terminal board  -->
                    <div v-if="(actionNote !== null && !actionFoot) || actionError !== null" class="dnote">{{ actionError !== null ? `⚠ ${actionError}` : actionNote }}</div>

                    <!--  the document of the selected tab, below a layer taking the fingers on an embedded image (on touch
                          devices only), as Safari calls no listeners within a frame without scripts  -->
                    <div v-show="editing === null && !sketching && !filesTabbed" class="dplan">
                        <iframe id="plan" ref="planEl" title="task plan"
                            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads"
                            :srcdoc="planDoc" @load="restorePlanScroll"></iframe>
                        <div v-if="imageLoad > 0" :key="imageLoad" ref="fingersEl" class="dfingers"></div>
                    </div>
                    <div v-show="editing !== null" id="editor" ref="editorEl"></div>

                    <!--  the files of the task on their tab, with their actions (instead of the
                          document of the tab, as the actions need scripts), and the hidden file
                          picker of their uploads  -->
                    <Files v-if="editing === null && !sketching && filesTabbed" :id="task.id" :files="task.files" />
                    <input ref="fileInput" type="file" hidden @change="pickedFiles" />

                    <!--  the place of the shown sketch, which its frame (outside of the task dialog) covers  -->
                    <div v-if="sketching" id="sketchslot" ref="sketchSlot"></div>

                    <!--  the position within the document of the selected tab  -->
                    <div v-if="editing === null && !sketching && !filesTabbed && planPos !== null" class="dpos">[ {{ planPos }} ]</div>
                </div>
                <div v-if="chatTask === task.id" class="dsplit" title="resize chat" @pointerdown="splitDown"></div>
                <Chat v-if="chatTask === task.id" :key="task.id" :target="taskChat(task.id)" />
            </div>

            <!--  the footer: the key hints (those of the task dialog itself toggled by "?"), which are buttons on touch
                  devices (and then always shown), while the hint how to show the hidden ones again is for the keyboard only,
                  covered by a notice of the dictation of the chat (until it times out or is clicked)  -->
            <div class="dfeet">
                <div v-if="keysOff && chatFocused" class="dfoot keyoff"><kbd>Alt</kbd>+<kbd>Y</kbd>, then <kbd>?</kbd><span class="action">shows key hints</span></div>
                <div v-else-if="keysOff" class="dfoot keyoff"><kbd>?</kbd><span class="action">shows key hints</span></div>
                <div v-hint-breaks class="dfoot" :class="{ off: keysOff, empty: hints.every((hint) => hint.finger === true) }" @mousedown="onHintDown" @click="onHintClick">
                    <template v-for="(line, k) in hintLines" :key="k">
                        <br v-if="k > 0">
                        <template v-for="(hint, i) in line" :key="i">
                            <span v-if="i > 0" class="sep">·</span><span class="hint" :class="{ finger: hint.finger }" :style="{ order: hintOrder(pressOf(hint)) }" :data-press="pressOf(hint)"><span class="caps"><template v-for="(key, j) in hint.keys" :key="j"><kbd v-if="j % 2 === 0">{{ key }}</kbd><template v-else>{{ key }}</template></template></span><span class="action">{{ hint.action }}</span></span>
                        </template>
                    </template>
                    <span v-for="order in dividers" :key="order" class="hdiv" :style="{ order }"></span>
                </div>
                <div v-if="actionNote !== null && actionFoot" class="dfoot dsay" @mousedown.prevent @click="notifyClear()"><span>{{ actionNote }}</span></div>
            </div>
        </div>
    </div>

    <!--  the sketch of the task: covering the place of the content of the (then widened) task dialog
          (once the service answered the URL of its editor), but not within it, so its frame stays
          mounted, hidden by "visibility" (as it must go on running), while the task dialog goes
          away or the tab changes, where its frame, a foreign application (through the sketch proxy below the
          origin of the service, see "ase-task-sketch-proxy"), is confined by the sandbox and the
          permissions to what the editor needs: "allow-scripts" and "allow-same-origin" for its
          scripts and for its origin (its session cookie, storage, and WebSocket),
          "allow-downloads" for its exports (images and PDFs), "allow-popups" and
          "allow-popups-to-escape-sandbox" for the hyperlinks of its elements (as tabs outside of
          the sandbox), "clipboard-read" and "clipboard-write" for its clipboard (copy and paste),
          and "allow-modals" for its confirmations (window.confirm, window.alert)  -->
    <div v-if="sketch !== null" id="sketch" :class="{ off: !sketching }" :style="slotBox">
        <iframe title="sketch" :src="sketch.url" allow="clipboard-read; clipboard-write"
            sandbox="allow-scripts allow-same-origin allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox"></iframe>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from "vue"
import TaskTitle from "./ase-task-board-web-client-title.vue"
import Chat from "./ase-task-board-web-client-chat.vue"
import Files from "./ase-task-board-web-client-files.vue"
import {
    task, editing, notice, tab, tabDocs, taskDiff, tabScroll, tabScrolls, planEl, tabsEl, actionError, actionNote, actionFoot, notifyClear, watched,
    surface, setSplit, SHARE_MIN, SHARE_MAX, openTask, selectTab, updateTabScroll, themed
} from "./ase-task-board-web-client-model"
import {
    editorEl, startEdit, saveEdit, stopEdit, leaveEdit, discardEdit, restoreDraft, dropDraft, revealEdit
} from "./ase-task-board-web-client-editor"
import { chatTask, chatFocused, toggleChat, taskChat } from "./ase-task-board-web-client-chat"
import { sketch, toggleSketch } from "./ase-task-board-web-client-sketch"
import { fileInput, pickFiles, pickedFiles } from "./ase-task-board-web-client-files"
import { vHintBreaks, onHintDown, onHintClick, hintOrder, hintDividers, pressOf, type Hint } from "./ase-task-board-web-client-control"

/*  the document of the selected tab, themed only when it changes, as a theme
    change adjusts the root element of the shown one and must not reload it  */
const planDoc = computed(() => themed(tab.value === 0 ? (taskDiff.value ?? task.value?.doc ?? "") : (tabDocs.value[tab.value] ?? "")))

/*  whether the chat is shown beside the task plan (in a wide task dialog)  */
const beside = computed(() => chatTask.value === task.value?.id && surface.value.beside)

/*  whether the sketch of the task is shown (in the content of the widened task dialog), and the box
    of its place there, which the frame of the sketch follows (on its resizes and the window ones)  */
const sketching  = computed(() => sketch.value?.shown === true && sketch.value.id === task.value?.id)
const sketchSlot = ref<HTMLElement | null>(null)
const slotBox    = ref<Record<string, string>>({})
const placeSketch = () => {
    const r = sketchSlot.value?.getBoundingClientRect()
    if (r !== undefined)
        slotBox.value = { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }
}
const slotObserver = new ResizeObserver(placeSketch)

/*  whether the files tab is selected (showing the files instead of the document of the tab)  */
const filesTabbed = computed(() => task.value !== null && task.value.filesTab > 0 && tab.value === task.value.filesTab)

/*  the button of the tab bar: on the task plan tab editing the plan, on the tab of the pages of the
    sketch showing the sketch (if editable), and while one of them is active leaving it again (the
    plan editor resp. the sketch, back to the page previews), else disabled  */
const sketchTabbed = computed(() => task.value?.sketchable === true && /^\d+ ▶ sketch(?: |$)/.test(task.value.tabs[tab.value] ?? ""))
const tabEdit = computed(() =>
    editing.value !== null ? { icon: "✕", title: "leave editor (ESC)", disabled: false } :
        sketching.value ? { icon: "✕", title: "hide sketch (s)", disabled: false } :
            tab.value === 0 ? { icon: "✎", title: "edit (e)", disabled: false } :
                sketchTabbed.value ? { icon: "✎", title: "show sketch (s)", disabled: false } :
                    { icon: "✎", title: "", disabled: true })
const tabEditClick = () => {
    if (task.value === null)
        return
    if (editing.value !== null)
        leaveEdit(false)
    else if (sketching.value || sketchTabbed.value)
        toggleSketch(task.value.id)
    else if (tab.value === 0)
        startEdit(false)
}
watch(sketchSlot, (el) => {
    slotObserver.disconnect()
    if (el !== null) {
        slotObserver.observe(el)
        placeSketch()
    }
})

/*  the key hints of the footer, as lines of key caps (alternating with their separators) and actions (see the
    key hints of the board), and whether the hint how to show the hidden ones again is shown instead of them  */
const keysOff   = computed(() => !surface.value.keys && (chatFocused.value || editing.value === null))
const hintLines = computed<Hint[][]>(() => {
    const focus: Hint[] = chatTask.value === task.value?.id ? [ { keys: [ "Alt", "+", "Y" ], action: "switches focus", finger: true } ] : []
    return chatFocused.value ? [ [
        { keys: [ "Alt", "+", "Y" ],           action: "switches focus", finger: true },
        { keys: [ "Alt", "+", "X" ],           action: "suspends chat", finger: true },
        { keys: [ "Alt", "+", "+", "/", "-" ], action: "resizes chat", finger: true }
    ] ] : editing.value?.keymap === "vim" ? [ [
        { keys: [ ":w" ],                      action: "saves", press: "⌘+S" },
        { keys: [ ":q" ],                      action: "cancels", finger: true },
        { keys: [ ":q!" ],                     action: "discards", finger: true },
        ...focus
    ] ] : editing.value?.keymap === "emacs" ? [ [
        { keys: [ "C-x C-s" ],                 action: "saves", press: "⌘+S" },
        { keys: [ "C-x C-c" ],                 action: "cancels", finger: true },
        ...focus
    ] ] : editing.value !== null ? [ [
        { keys: [ "Ctrl", "/", "⌘", "+", "S" ], action: "saves", press: "⌘+S" },
        { keys: [ "ESC" ],                     action: "cancels" },
        ...focus
    ] ] : [ [
        ...(tab.value === 0 && taskDiff.value !== null ? [ { keys: [ "#" ], action: "clears diff" } ] : []),
        { keys: [ "←", "/", "→", "/", "⇤", "/", "⇥" ], action: "switches tab", finger: true },
        { keys: [ "↑", "/", "↓", "/", "⇈", "/", "⇊" ], action: "scrolls", finger: true },
        { keys: [ "e" ],                       action: "edits", finger: true },
        { keys: [ "E" ],                       action: "edits by prompt" },
        { keys: [ "R" ],                       action: "requests by prompt" }
    ], [
        { keys: [ "x" ],                       action: "chats", finger: true },
        ...(task.value?.sketchable === true ? [ { keys: [ "s" ], action: "sketches", finger: true } ] : []),
        { keys: [ "u" ],                       action: "uploads files", finger: true },
        ...(chatTask.value === task.value?.id ? [
            { keys: [ "X" ],                   action: "places chat", finger: true },
            { keys: [ "+", "/", "-", "/", "0" ], action: "resizes plan", finger: true },
            ...focus
        ] : []),
        { keys: [ "T" ],                       action: "transitions" },
        { keys: [ "A" ],                       action: "assigns" },
        { keys: [ "D" ],                       action: "deletes" },
        { keys: [ "L" ],                       action: "cycles theme" },
        { keys: [ "?" ],                       action: "hides key hints", finger: true },
        ...(watched === null ? [ { keys: [ "⏎", "/", "ESC" ], action: "closes", finger: true } ] : [])
    ] ]
})
const hints     = computed(() => hintLines.value.flat())

/*  the orders of the dividers between the groups of the key hints shown on touch devices  */
const dividers  = computed(() => hintDividers(hints.value.filter((hint) => hint.finger !== true).map(pressOf)))

/*  the share of the task plan in the place of the chat (shown while dragging the bar, and
    remembered once dropped), where the bar captures the pointer, as the task plan and the chat
    (an iframe and a canvas) would take it  */
const dragging  = ref<number | null>(null)
const share     = computed(() => dragging.value ?? surface.value.split[beside.value ? "beside" : "below"])
const splitDown = (ev: PointerEvent) => {
    const bar  = ev.currentTarget as HTMLElement
    const body = bar.parentElement!.getBoundingClientRect()
    const move = (e: PointerEvent) => {
        const at = beside.value ? (e.clientX - body.left) / body.width : (e.clientY - body.top) / body.height
        dragging.value = Math.min(SHARE_MAX, Math.max(SHARE_MIN, at))
    }
    const up = () => {
        bar.removeEventListener("pointermove",   move)
        bar.removeEventListener("pointerup",     up)
        bar.removeEventListener("pointercancel", up)
        if (dragging.value !== null)
            setSplit(beside.value ? "beside" : "below", dragging.value)
        dragging.value = null
    }
    bar.setPointerCapture(ev.pointerId)
    bar.addEventListener("pointermove",   move)
    bar.addEventListener("pointerup",     up)
    bar.addEventListener("pointercancel", up)
}

/*  while a text field (like the task plan editor or the chat) is focused, let the task dialog follow the visual
    viewport, whose height the on-screen keyboard reduces (and whose top Safari moves while typing) without changing
    the layout viewport, and keep the cursor of the task plan editor in view (all but while both viewports are the same),
    where a removed text field (like the one of a closed task plan editor) loses its focus without a "focusout"  */
const isTextField = (el: EventTarget | null) =>
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable)
const followViewport = () => {
    const vv   = window.visualViewport!
    const root = document.documentElement.style
    if (!isTextField(document.activeElement))
        stopViewport()
    else if (vv.height < window.innerHeight || vv.offsetTop > 0) {
        root.setProperty("--dlg-top",    `${vv.offsetTop + vv.height * 0.015}px`)
        root.setProperty("--dlg-height", `${vv.height * 0.97}px`)
        requestAnimationFrame(revealEdit)
    }
    else {
        root.removeProperty("--dlg-top")
        root.removeProperty("--dlg-height")
    }
}
const onFocusIn = (ev: FocusEvent) => {
    if (!isTextField(ev.target) || window.visualViewport === null)
        return
    window.visualViewport.addEventListener("resize", followViewport)
    window.visualViewport.addEventListener("scroll", followViewport)
    followViewport()
}
const stopViewport = () => {
    window.visualViewport?.removeEventListener("resize", followViewport)
    window.visualViewport?.removeEventListener("scroll", followViewport)
    document.documentElement.style.removeProperty("--dlg-top")
    document.documentElement.style.removeProperty("--dlg-height")
}
const onFocusOut = (ev: FocusEvent) => {
    if (!isTextField(ev.relatedTarget))
        stopViewport()
}
watch(task, (t) => {
    if (t === null)
        stopViewport()
})
onMounted(() => {
    document.addEventListener("focusin",  onFocusIn)
    document.addEventListener("focusout", onFocusOut)
    window.addEventListener("resize", placeSketch)
})
onBeforeUnmount(() => {
    document.removeEventListener("focusin",  onFocusIn)
    document.removeEventListener("focusout", onFocusOut)
    window.removeEventListener("resize", placeSketch)
    slotObserver.disconnect()
    stopViewport()
})

/*  restore the scroll position of the document of the selected tab once it is loaded  */
const restorePlanScroll = () => {
    planEl.value?.contentWindow?.scrollTo(0, tabScrolls.get(tab.value) ?? 0)
    bindKeys()
    bindImageZoom()
    bindPosition()
}

/*  the shown part of the document of the selected tab, in percent of its height (like the
    shown lines of the task plan in the terminal board), following its scrolling and resizing  */
const planPos      = ref<string | null>(null)
const bindPosition = () => {
    const win = planEl.value?.contentWindow ?? null
    if (win === null) {
        planPos.value = null
        return
    }
    const update = () => {
        const height = win.document.scrollingElement?.scrollHeight ?? 0
        if (height <= 0) {
            planPos.value = null
            return
        }
        const from = Math.round(100 * win.scrollY / height)
        const to   = Math.min(100, Math.round(100 * (win.scrollY + win.innerHeight) / height))
        planPos.value = `${from}–${to}%`
    }
    win.addEventListener("scroll", update, { passive: true })
    win.addEventListener("resize", update)
    update()
}

/*  pass the keys pressed within the document of the selected tab, which takes
    the keyboard focus on a click into it, on to the key dispatching of the page  */
const bindKeys = () => {
    planEl.value?.contentDocument?.addEventListener("keydown", (ev) => {
        if (!document.dispatchEvent(new KeyboardEvent("keydown", ev)))
            ev.preventDefault()
    })
}

/*  zoom the embedded image of an attachment tab with the mouse wheel (or two fingers), keeping
    the point under the pointer in place, and pan it by dragging, as in the graph (not for
    several images, like the pages of a sketch, as the wheel resp. a finger scrolls them)  */
const imageLoad     = ref(0)
const fingersEl     = ref<HTMLElement | null>(null)
let   imageLoads    = 0
const bindImageZoom = async () => {
    const doc  = planEl.value?.contentDocument
    const imgs = doc?.querySelectorAll<HTMLImageElement>(".embedding img")
    const img  = imgs?.length === 1 ? imgs[0] : undefined
    const view = doc?.scrollingElement
    imageLoad.value = img !== undefined ? ++imageLoads : 0
    if (img === undefined || view === null || view === undefined)
        return
    await nextTick()
    let scale = 1
    let base  = 0
    let pinch = 0
    let drag: { x: number, y: number, left: number, top: number } | null = null
    const pointers = new Map<number, { x: number, y: number }>()
    const zoomBy   = (factor: number, x: number, y: number) => {
        if (base === 0)
            base = img.getBoundingClientRect().width
        const old = img.getBoundingClientRect()
        const rx  = (x - old.left) / old.width
        const ry  = (y - old.top)  / old.height
        scale = Math.min(16, Math.max(0.1, scale * factor))
        img.style.maxWidth = "none"
        img.style.width    = `${base * scale}px`
        const now = img.getBoundingClientRect()
        view.scrollLeft += now.left + rx * now.width  - x
        view.scrollTop  += now.top  + ry * now.height - y
    }
    for (const el of [ img, fingersEl.value ]) {
        if (el === null)
            continue

        /*  the position within the document, whose origin is the one of the layer, too  */
        const at = (ev: MouseEvent) => {
            const origin = el === img ? { left: 0, top: 0 } : el.getBoundingClientRect()
            return { x: ev.clientX - origin.left, y: ev.clientY - origin.top }
        }
        el.addEventListener("wheel", (ev) => {
            ev.preventDefault()
            const delta = ev.deltaY * (ev.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : ev.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 400 : 1)
            const { x, y } = at(ev)
            zoomBy(Math.exp(-delta * 0.002), x, y)
        }, { passive: false })

        /*  keep Safari from zooming the page, too  */
        for (const type of [ "gesturestart", "gesturechange", "gestureend" ])
            el.addEventListener(type, (ev) => { ev.preventDefault() })
        el.addEventListener("pointerdown", (ev) => {
            if (ev.button !== 0)
                return
            ev.preventDefault()
            el.setPointerCapture(ev.pointerId)
            if (ev.isPrimary)
                pointers.clear()
            pointers.set(ev.pointerId, at(ev))
            pinch = 0
            drag  = pointers.size === 1 ? { ...at(ev), left: view.scrollLeft, top: view.scrollTop } : null
        })
        el.addEventListener("pointermove", (ev) => {
            const { x, y } = at(ev)
            if (pointers.has(ev.pointerId))
                pointers.set(ev.pointerId, { x, y })
            if (pointers.size === 2) {
                const [ a, b ] = [ ...pointers.values() ]
                const dist     = Math.hypot(a.x - b.x, a.y - b.y)
                if (pinch > 0 && dist > 0)
                    zoomBy(dist / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2)
                pinch = dist
            }
            else if (drag !== null) {
                view.scrollLeft = drag.left - (x - drag.x)
                view.scrollTop  = drag.top  - (y - drag.y)
            }
        })
        const end = (ev: PointerEvent) => {
            pointers.delete(ev.pointerId)
            drag  = null
            pinch = 0
        }
        el.addEventListener("pointerup",     end)
        el.addEventListener("pointercancel", end)
    }
}
</script>

