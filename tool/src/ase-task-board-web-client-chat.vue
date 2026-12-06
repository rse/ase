<!--
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
-->

<!--  a chat (about a task, resp. a board chat): the bar of the buttons of its target sending
      keystrokes (in the style of the tabs of the task), with the buttons placing (if its target is
      placed) and closing the chat flush right, above the terminal emulator attached to the chat
      kept running by the ASE service, which takes all keys while it has the focus, with a note on
      its start, end, or failure (a box over the emulator, as it is empty until the agent tool
      draws), where the buttons never take the focus from the emulator  -->
<template>
    <div id="chat">
        <div class="dtabs cbar">
            <button v-for="button in target.buttons" :key="button.label" class="tab"
                :title="button.keys === null ? 'suspend chat (x, Alt+X)' : `send ${JSON.stringify(button.keys)}`"
                @mousedown.prevent @click="press(button)">{{ button.label }}</button>
            <span class="cgap"></span>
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

/*  the element of the terminal emulator, the note, the attached emulator (none until attached),
    and whether the chat is hidden (resp. hidden before the emulator was attached)  */
const rootEl   = ref<HTMLElement | null>(null)
const note     = ref<string | null>("starting agent tool…")
let   attached = { detach: () => {}, press: () => {} } as ChatAttached
let   hidden   = false
const press    = (button: ChatButton) => {
    if (button.keys === null)
        props.target.toggle()
    else
        attached.press(button)
}

/*  the chat takes the keys on a click into it, unless its agent tool ended (like in the terminal board)  */
const focusIn = (ev: FocusEvent) => {
    if (chatEnded.value && ev.target instanceof HTMLElement)
        ev.target.blur()
    else
        chatFocused.value = true
}

onMounted(async () => {
    attached = await chatAttach(props.target, rootEl.value!, (text) => { note.value = text },
        () => hidden)
        .catch((err: unknown) => {
            note.value = `starting the chat failed: ${err instanceof Error ? err.message : String(err)}`
            return attached
        })
})
onBeforeUnmount(() => {
    hidden = true
    chatFocused.value = false
    attached.detach()
})
</script>

