<!--
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
-->

<!--  a chat (about a task, resp. a board chat): the bar of the buttons of its target sending
      keystrokes (in the style of the tabs of the task, with a thin space widening the gap after
      their glyph, and those not fitting hidden for an ellipsis), with the buttons placing (if its
      target is placed) and closing the chat flush right, above the terminal emulator attached to
      the chat kept running by the ASE service, which takes all keys while it has the focus, with a
      note on its start, end, or failure (a box over the emulator, as it is empty until the agent
      tool draws), where the buttons never take the focus from the emulator  -->
<template>
    <div id="chat">
        <div class="dtabs cbar">
            <span ref="btnsEl" class="cbtns">
                <button v-for="(button, i) in target.buttons" :key="button.id" class="tab"
                    :class="{ chide: i >= shown }" :title="`send ${JSON.stringify(button.keys)}`"
                    @mousedown.prevent @click="press(button)">{{ button.label.replace(" ", " " + THIN_SPACE) }}</button>
                <span ref="moreEl" class="cmore" :class="{ chide: shown >= target.buttons.length }">…</span>
            </span>
            <button v-if="target.place" class="dbtn" :title="surface.beside ? 'place chat below (X)' : 'place chat beside (X)'"
                @mousedown.prevent @click="chatPlace()">{{ surface.beside ? "⬓" : "◧" }}</button>
            <button class="dbtn" title="close chat (x, Alt+X)" @click="target.toggle()">✕</button>
        </div>
        <div class="cbox" @focusin="focusIn" @focusout="chatFocused = false">
            <div ref="rootEl" class="cterm"></div>
            <div v-if="note !== null" class="cnote">{{ note }}</div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from "vue"
import { chatAttach, chatFocused, chatEnded } from "./ase-task-board-web-client-chat"
import type { ChatAttached, ChatTarget } from "./ase-task-board-web-client-chat"
import { surface } from "./ase-task-board-web-client-model"
import { chatPlace } from "./ase-task-board-web-client-control"
import type { ChatButton } from "./ase-task-chat-buttons"

const props = defineProps<{ target: ChatTarget }>()

/*  the thin space (U+2009) widening the gap after the glyph of a button label  */
const THIN_SPACE = String.fromCharCode(0x2009)

/*  the element of the terminal emulator, the note, the attached emulator (none until attached),
    and whether the chat is hidden (resp. hidden before the emulator was attached)  */
const rootEl   = ref<HTMLElement | null>(null)
const btnsEl   = ref<HTMLElement | null>(null)
const moreEl   = ref<HTMLElement | null>(null)
const note     = ref<string | null>("starting agent tool…")
let   attached = { detach: () => {}, press: () => {} } as ChatAttached
let   hidden   = false
const press    = (button: ChatButton) => {
    attached.press(button)
}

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

onMounted(async () => {
    observer.observe(btnsEl.value!)
    document.fonts.ready.then(() => { fit() }).catch(() => {})
    attached = await chatAttach(props.target, rootEl.value!, (text) => { note.value = text },
        () => hidden)
        .catch((err: unknown) => {
            note.value = `starting the chat failed: ${err instanceof Error ? err.message : String(err)}`
            return attached
        })
})
onBeforeUnmount(() => {
    observer.disconnect()
    hidden = true
    chatFocused.value = false
    attached.detach()
})
</script>

