<!--
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
-->

<!--  the files tab of the task dialog: the files attached to the task (with their name, size, MIME
      type, modification time, and description), each with buttons downloading, replacing, and
      deleting it, below a drop zone (also the whole tab while dragging) and button uploading files  -->
<template>
    <div id="files" :class="{ over: dragging > 0 }"
        @dragenter.prevent="dragging++" @dragleave="dragging = Math.max(0, dragging - 1)" @dragover.prevent @drop.prevent="drop">
        <table>
            <thead>
                <tr><th>name</th><th class="size">size</th><th>type</th><th>modified</th><th>description</th><th></th></tr>
            </thead>
            <tbody>
                <tr v-for="f in files" :key="f.name">
                    <td class="name">{{ f.name }}</td>
                    <td class="size">{{ sizeText(f.size) }}</td>
                    <td class="mute">{{ f.type }}</td>
                    <td class="mute">{{ f.modified }}</td>
                    <td>{{ f.desc }}</td>
                    <td class="ops">
                        <button class="dbtn" title="download" @mousedown.prevent @click="downloadFile(id, f.name)">⇩</button>
                        <button class="dbtn" title="replace" @mousedown.prevent @click="pickFiles(f.name)">⇪</button>
                        <button class="dbtn" title="delete" @mousedown.prevent @click="confirmDeleteFile(id, f.name)">✕</button>
                    </td>
                </tr>
            </tbody>
        </table>
        <div class="zone">drop files here, or <button class="dbtn" title="upload (u)" @mousedown.prevent @click="pickFiles()">upload</button></div>
    </div>
</template>

<script setup lang="ts">
import { ref } from "vue"
import type { FileInfo } from "./ase-task-board-web-client-model"
import { uploadFiles, pickFiles, downloadFile, confirmDeleteFile, sizeText } from "./ase-task-board-web-client-files"

defineProps<{ id: string, files: FileInfo[] }>()

/*  the depth of the drag over the tab (counted, as entering a child leaves the parent), and the
    upload of the dropped files  */
const dragging = ref(0)
const drop = (ev: DragEvent) => {
    dragging.value = 0
    uploadFiles(Array.from(ev.dataTransfer?.files ?? []))
}
</script>

