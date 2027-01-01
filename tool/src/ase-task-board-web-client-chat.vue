<!--
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
-->

<!--  a chat (about a task, resp. a board chat): the bar of the buttons of its target sending
      keystrokes (in the style of the tabs of the task, with a thin space widening the gap after
      their glyph, and those not fitting hidden for an ellipsis), with the buttons dictating (if it
      takes dictation, a pulsing dot while it starts and records, dimmed while text in the prompt
      keeps it from starting), placing (if its target is placed) and closing the chat flush right,
      above the terminal emulator attached to the chat kept running by the ASE service, which takes
      all keys while it has the focus, with a note on its start, end, or failure (a box over the
      emulator, as it is empty until the agent tool draws), where the buttons never take the focus
      from the emulator  -->
<template>
    <div id="chat" ref="chatEl">
        <div class="dtabs cbar">
            <span ref="btnsEl" class="cbtns">
                <button v-for="(button, i) in target.buttons" :key="button.id" class="tab"
                    :class="{ chide: i >= shown }" :title="`send ${JSON.stringify(button.keys)}`"
                    @mousedown.prevent @click="press(button)">{{ button.label.replace(" ", " " + THIN_SPACE) }}</button>
                <span ref="moreEl" class="cmore" :class="{ chide: shown >= target.buttons.length }">…</span>
            </span>
            <button v-if="chatDictation !== 'none'" class="dbtn cmic" :class="[ chatDictation, { refused } ]"
                :aria-disabled="refused" :title="refused ? 'dictation requires an empty prompt' :
                    `${chatDictation !== 'on' ? 'dictate' : chatHolding ? 'stop dictation' : 'send dictation'} ` +
                    `in ${chatVoice} (${chatHolding ? 'hold ' : ''}${chatVoiceName})`"
                @mousedown.prevent @click="dictate()">
                <span v-if="chatDictation === 'starting' || chatDictation === 'on'" class="cpulse"></span>
                <svg v-else viewBox="0 0 16 16">
                    <rect x="5.5" y="1" width="5" height="8.5" rx="2.5" />
                    <path d="M3 7.5a5 5 0 0 0 10 0M8 12.5V15M5.5 15h5" />
                </svg>
            </button>
            <button v-if="target.place" class="dbtn" :title="surface.beside ? 'place chat below (X)' : 'place chat beside (X)'"
                @mousedown.prevent @click="chatPlace()">{{ surface.beside ? "⬓" : "◧" }}</button>
            <button class="dbtn" title="close chat (x, Alt+X)" @click="target.toggle()">✕</button>
        </div>
        <div class="cbox" @focusin="focusIn" @focusout="focusOut">
            <div ref="rootEl" class="cterm" @pointerdown.capture="swipe" @pointermove.capture="swipe"
                @pointerup.capture="swipe" @pointercancel.capture="swipe" @touchend="tapEnd"></div>
            <div v-if="note !== null" class="cnote">{{ note }}</div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from "vue"
import {
    chatAttach, chatFocused, chatEnded, chatDictation, chatHolding, chatVoice, chatVoiceName, chatPrompted, chatTap, focusChat
} from "./ase-task-board-web-client-chat"
import type { ChatAttached, ChatTarget } from "./ase-task-board-web-client-chat"
import { surface } from "./ase-task-board-web-client-model"
import { chatPlace } from "./ase-task-board-web-client-control"
import type { ChatButton } from "./ase-chat-buttons"

const props = defineProps<{ target: ChatTarget }>()

/*  the thin space (U+2009) widening the gap after the glyph of a button label  */
const THIN_SPACE = String.fromCharCode(0x2009)

/*  the element of the terminal emulator, the note, the attached emulator (none until attached),
    and whether the chat is hidden (resp. hidden before the emulator was attached)  */
const rootEl   = ref<HTMLElement | null>(null)
const btnsEl   = ref<HTMLElement | null>(null)
const moreEl   = ref<HTMLElement | null>(null)
const note     = ref<string | null>("starting agent tool…")
let   attached = { detach: () => {}, press: () => {}, dictate: () => {} } as ChatAttached
let   hidden   = false
const press    = (button: ChatButton) => {
    attached.press(button)
}
const dictate  = () => {
    attached.dictate()
}

/*  whether text in the prompt keeps the dictation from starting (without disabling its button, as a
    click on a disabled one can take the focus from the emulator)  */
const refused = computed(() => chatDictation.value === "off" && chatPrompted.value)

/*  the number of the shown buttons: all, if all fit into the bar, else those fitting with the
    ellipsis behind them (the hidden ones stay measurable, as they are only taken out of the flow)  */
const shown = ref(props.target.buttons.length)
const fit = () => {
    const el = btnsEl.value
    if (el === null)
        return
    const gap    = parseFloat(getComputedStyle(el).columnGap) || 0
    const widths = Array.from(el.querySelectorAll<HTMLElement>(".tab")).map((tab) => tab.offsetWidth)
    const more   = moreEl.value?.offsetWidth ?? 0
    const total  = (k: number) => widths.slice(0, k).reduce((n, w) => n + w + gap, 0)
    let k = widths.length
    if (total(k) - gap > el.clientWidth)
        while (k > 0 && total(k) + more > el.clientWidth)
            k--
    shown.value = k
}
const observer = new ResizeObserver(() => { fit() })

/*  the chat takes the keys on a click into it, unless its agent tool ended (like in the terminal board)  */
const focusIn = (ev: FocusEvent) => {
    if (chatEnded.value && ev.target instanceof HTMLElement)
        ev.target.blur()
    else
        chatFocused.value = true
}

/*  the chat gives the keys back once the focus leaves it, but not while the focus only moves within it
    (from its canvas to its text input on a tap), as the task dialog switches its footer on that  */
const focusOut = (ev: FocusEvent) => {
    if (!(ev.relatedTarget instanceof Node && (ev.currentTarget as HTMLElement).contains(ev.relatedTarget)))
        chatFocused.value = false
}

/*  a finger scrolls the chat by wheel events (its scrollback, resp. the agent tool taking the mouse),
    instead of the emulator, which takes a finger as a mouse button of the agent tool  */
let finger: { id: number, y: number, x0: number, y0: number } | null = null
let swiped = false

/*  a finger held still becomes the mouse pointer of the agent tool, hovering (also while moving on) until it is
    lifted, where what is revealed stays until the next tap (reaching the agent tool as a click) or swipe  */
const HOLD_MS  = 450
let   holding  = null as ReturnType<typeof setTimeout> | null
let   hovering = false
let   hovered  = false
const release  = () => {
    if (holding !== null)
        clearTimeout(holding)
    holding  = null
    hovering = false
}

/*  pass a mouse event at a position on to the emulator, resp. let the mouse leave to the corner of the chat  */
const mouse = (canvas: HTMLCanvasElement, type: string, at: { clientX: number, clientY: number }, shiftKey = false) =>
    canvas.dispatchEvent(new PointerEvent(type, {
        pointerType: "mouse", shiftKey, clientX: at.clientX, clientY: at.clientY, cancelable: true
    }))
const unhover = (canvas: HTMLCanvasElement) => {
    const { left, top } = canvas.getBoundingClientRect()
    mouse(canvas, "pointermove", { clientX: left + 1, clientY: top + 1 })
    hovered = false
}

/*  tell whether there is a link at a position, resp. <open> it in the browser and tell whether that was done,
    by the emulator, which only does so for the pointer with the Shift key once the agent tool takes the mouse,
    shows a link under the pointer by its cursor, and opens links of the web only (e.g. none to a file)  */
const onLink = (canvas: HTMLCanvasElement, at: { clientX: number, clientY: number }, open: boolean): boolean => {
    const point = (type: string) => mouse(canvas, type, at, true)
    point("pointermove")
    let link = canvas.style.cursor === "pointer"
    if (link && open) {
        const original = window.open
        link = false
        window.open = (...args) => {
            link = true
            return original.apply(window, args)
        }
        try {
            point("pointerdown")
            point("pointerup")
        }
        finally {
            window.open = original
        }
    }
    point("pointerleave")
    return link
}

/*  a click on a link opens it in the browser instead of reaching the agent tool, which would open it on the
    machine it runs on, where its press is held back until its end, resp. until it becomes a drag (and passed
    on then, as for a link the browser does not open), and forgotten once the button is found released  */
let held = null as PointerEvent | null
const click = (ev: PointerEvent) => {
    if (!ev.isTrusted || !(ev.target instanceof HTMLCanvasElement))
        return
    if (ev.type === "pointerdown") {
        const plain = ev.button === 0 && !ev.shiftKey && !ev.altKey && !ev.ctrlKey && !ev.metaKey
        held = plain && onLink(ev.target, ev, false) ? ev : null
    }
    else if (ev.type === "pointermove" && (ev.buttons & 1) === 0)
        held = null
    if (held === null)
        return
    if (ev.type === "pointermove" && Math.hypot(ev.clientX - held.clientX, ev.clientY - held.clientY) > 3) {
        ev.target.dispatchEvent(new PointerEvent("pointerdown", held))
        held = null
        return
    }
    if (ev.type === "pointerup" && !onLink(ev.target, held, true))
        ev.target.dispatchEvent(new PointerEvent("pointerdown", held))
    else {
        ev.stopPropagation()
        ev.preventDefault()
    }
    if (ev.type === "pointerup" || ev.type === "pointercancel")
        held = null
}
const swipe = (ev: PointerEvent) => {
    if (ev.pointerType !== "touch" || !(ev.target instanceof HTMLCanvasElement)) {
        click(ev)
        return
    }
    ev.stopPropagation()
    const canvas = ev.target
    if (ev.type === "pointerdown") {
        finger = { id: ev.pointerId, y: ev.clientY, x0: ev.clientX, y0: ev.clientY }
        swiped = !ev.isPrimary
        release()
        if (ev.isPrimary)
            holding = setTimeout(() => {
                hovering = hovered = swiped = true
                mouse(canvas, "pointermove", ev)
            }, HOLD_MS)
    }
    else if (ev.type === "pointermove" && finger?.id === ev.pointerId && hovering)
        mouse(canvas, "pointermove", ev)
    else if (ev.type === "pointermove" && finger?.id === ev.pointerId) {
        ev.target.dispatchEvent(new WheelEvent("wheel", {
            deltaY: finger.y - ev.clientY, clientX: ev.clientX, clientY: ev.clientY, cancelable: true
        }))
        finger.y = ev.clientY
        swiped ||= Math.hypot(ev.clientX - finger.x0, ev.clientY - finger.y0) > 10
        if (swiped)
            release()
        if (swiped && hovered)
            unhover(canvas)
    }
    else if (finger?.id === ev.pointerId) {
        finger = null
        release()
    }
}

/*  a tap (not a swipe) opens a link, resp. clicks while hovering or where the agent tool takes clicks, and
    gives the chat the keys where it takes them (see "chatTap"), at its end, as only a focus moved within a
    touch shows the on-screen keyboard, without the mouse events emulated after it, as they would move the
    focus to the canvas of the emulator, which the keyboard does not survive. A mere click hovers for a
    moment before, as the agent tool draws some of its buttons only then, and leaves the focus as it was  */
const CLICK_MS = 150
const tapEnd = (ev: TouchEvent) => {
    if (!ev.cancelable || !(ev.target instanceof HTMLCanvasElement))
        return
    ev.preventDefault()
    if (swiped)
        return
    const canvas = ev.target
    const before = document.activeElement
    const at     = ev.changedTouches[0]
    const link   = onLink(canvas, at, true)
    const box    = canvas.getBoundingClientRect()
    const tap    = link || hovered ? { click: !link, keys: false } : chatTap((at.clientY - box.top) / box.height)
    const finish = () => {
        if (tap.click)
            for (const type of [ "pointerdown", "pointerup" ])
                mouse(canvas, type, at)
        if (tap.keys || (tap.click && chatEl.value?.contains(before)))
            focusChat()
        else if (document.activeElement !== before && document.activeElement instanceof HTMLElement)
            document.activeElement.blur()
        if (tap.click)
            unhover(canvas)
    }
    if (tap.click)
        mouse(canvas, "pointermove", at)
    if (tap.click && !tap.keys)
        setTimeout(finish, CLICK_MS)
    else
        finish()
}

/*  a finger outside the chat takes the keys from it (except into another text input), like a mouse,
    which a touch device does not do by itself, keeping its on-screen keyboard  */
const chatEl = ref<HTMLElement | null>(null)
const away   = (ev: PointerEvent) => {
    const active = document.activeElement
    if (ev.pointerType === "touch" && ev.target instanceof Element && !chatEl.value?.contains(ev.target)
        && ev.target.closest("input, textarea, select, [contenteditable]") === null
        && active instanceof HTMLElement && rootEl.value?.contains(active))
        active.blur()
}

onMounted(async () => {
    observer.observe(btnsEl.value!)
    document.addEventListener("pointerdown", away, true)
    document.fonts.ready.then(() => { fit() }).catch(() => {})
    attached = await chatAttach(props.target, rootEl.value!, (text) => { note.value = text },
        () => hidden)
        .catch((err: unknown) => {
            note.value = `starting the chat failed: ${err instanceof Error ? err.message : String(err)}`
            return attached
        })
})
onBeforeUnmount(() => {
    release()
    observer.disconnect()
    document.removeEventListener("pointerdown", away, true)
    hidden = true
    chatFocused.value = false
    attached.detach()
})
</script>

