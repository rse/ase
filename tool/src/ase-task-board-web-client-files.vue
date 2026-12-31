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
                        <button class="dbtn" title="download" @mousedown.prevent @click="downloadFile(id, f.name)">
                            <svg viewBox="0 0 16 16"><path d="M8 2.5v8M4.5 7L8 10.5L11.5 7M3 13.5h10" /></svg>
                        </button>
                        <button class="dbtn" title="replace" @mousedown.prevent @click="pickFiles(f.name)">
                            <svg viewBox="0 0 16 16"><path d="M13.5 7.5A5.5 5.5 0 0 0 3.8 4.4L2.5 6M2.5 2.5V6H6M2.5 8.5A5.5 5.5 0 0 0 12.2 11.6L13.5 10M13.5 13.5V10H10" /></svg>
                        </button>
                        <button class="dbtn" title="delete" @mousedown.prevent @click="confirmDeleteFile(id, f.name)">
                            <svg viewBox="0 0 16 16"><path d="M2.5 4.5h11M6 4.5V2.5h4v2M4 4.5l.6 9h6.8l.6-9M6.8 7v4M9.2 7v4" /></svg>
                        </button>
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

