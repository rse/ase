<!--
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
-->

<!--  the chats view (web board only): the row of the tabs of the running board chats, in the style of
      the tabs of the task dialog (the selected one in signal color), followed by the tab-like button
      starting a new chat, above the selected chat over the full remaining area, resp. (without any
      chat shown) a muted note how to start one  -->
<template>
    <div v-show="view === 'chats'" id="chats">
        <div class="dtabs">
            <div class="tlist">
                <button v-for="name in chatNames" :key="name" class="tab" :class="{ sel: name === chatSel }"
                    :title="`show chat ${name} (←/→)`" @click="chatSel = name">❯ {{ name }}</button>
                <button class="tab new" title="start a new chat (n)" @click="openNewChat">＋ new chat</button>
            </div>
        </div>
        <Chat v-if="view === 'chats' && chatSel !== ''" :key="chatSel" :target="boardChat(chatSel)" />
        <div v-else-if="chatNames.length === 0" class="cnone">no board chat running: ＋ new chat (n) starts one</div>
        <div v-else class="cnone">no board chat shown: select one of the tabs (←/→) or start a new one (n)</div>
    </div>
</template>

<script setup lang="ts">
import Chat from "./ase-task-board-web-client-chat.vue"
import { view, chatNames } from "./ase-task-board-web-client-model"
import { chatSel, boardChat, openNewChat } from "./ase-task-board-web-client-chat"
</script>

