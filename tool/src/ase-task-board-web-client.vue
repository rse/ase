<!--
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
-->

<template>
    <!--  the task viewer shows only the task dialog (resp. why it cannot show it), without the board  -->
    <div v-if="watchError !== null" id="watch-note">{{ watchError }}</div>
    <header v-if="watched === null">
        <span>
            ⧉ ASE: <span class="emph">Task Board</span>
            <span class="sep">·</span>project: <span class="emph">{{ board?.project }}</span>
            <span class="sep">·</span>mode: <span class="emph">{{ board?.mode }}</span>
            <span class="sep">·</span>tasks: <span class="emph">{{ taskCount }}</span>
            <span class="sep">·</span>view: <span class="viewmenu" @mouseenter="viewMenu = true" @mouseleave="viewMenu = false">
                <span class="val pulldown view" @click="viewMenu = true"><span v-for="(label, v) in viewLabels" :key="v" :class="{ off: v !== view }">{{ label }}</span></span>
                <span v-show="viewMenu" class="menu"><span class="items">
                    <button v-for="v in viewOrder(agents !== null, fleetExists, chatsEnabled)" :key="v" class="item" :class="{ sel: v === view }" @mousedown.prevent @click="selectView(v)">{{ viewLabels[v] }}</button>
                </span></span>
            </span>
            <span class="sep">·</span><span class="filter" :class="{ off: unfiltered }">filter:
                <span class="field">
                    <input ref="filterEl" v-model="filter" class="val" type="text" autocomplete="off" spellcheck="false" :disabled="unfiltered || carrying"
                        placeholder="keywords…" title="space ANDs, comma ORs fuzzy matched keywords or effort:<size> (/)" @keydown.esc="clearFilter" @keydown.enter="filterEl?.blur()" @focus="typing = true" @blur="typing = false">
                    <button v-show="filter !== '' && !unfiltered && !carrying" class="clear" title="clear filter (ESC)" @click="clearFilter">✕</button>
                </span>
            </span>
        </span>

        <!--  the tool buttons of the color theme and the login URL (the key hints "L" and "U" on touch devices)  -->
        <span class="tools">
            <button class="tool" type="button" :title="`color theme: ${colorTheme} (click for ${nextTheme})`" @mousedown.prevent @click="cycleTheme">◐ {{ colorTheme }}</button>
            <button class="tool" type="button" title="copy a login URL for another browser" @mousedown.prevent @click="copyLoginURL">⎘ login URL</button>
        </span>
    </header>
    <div v-if="watched === null" id="view">
        <BoardLanes />
        <BoardGraph />
        <BoardAgents />
        <BoardFlow />
        <BoardStats />
        <BoardChats />
    </div>
    <!--  the horizontal scroll bar of the lanes view, resp. the info line
          of the graph view with the selected task and its status, of the agents
          view with the selected agent, of the agent graph view with the selected agent card
          and its states, and of the stats view with its number of tasks, followed by the
          hint how to show the hidden key hints again  -->
    <div v-if="watched === null" id="hscroll">
        <button :style="{ visibility: view === 'lanes' && !scroll.all && !grown ? 'visible' : 'hidden' }" @mousedown.prevent @click="scrollBy(-240)">◀</button>
        <span v-if="grown">lane <b>{{ board?.groups[sel.g]?.lanes[sel.l]?.status }}</b> of group <b>{{ board?.groups[sel.g]?.title }}</b> grown<span class="sep">·</span>g shrinks</span>
        <span v-else-if="view === 'lanes' && scroll.info !== ''">{{ scroll.info }}<span class="sep">·</span>{{ scroll.all ? "all visible" : "scroll or ◀/▶" }}</span>
        <span v-else-if="view === 'graph' && selStatus !== null">task: <b>{{ sel.id }}</b><span class="sep">·</span>status: <b>{{ selStatus }}</b></span>
        <span v-else-if="view === 'stats' && stats !== null">statistics of <b>{{ statsCount }}</b> {{ filter !== "" ? "filtered " : "" }}tasks<template v-if="stats.range !== 'total'">{{ " " }}<b>{{ statsRanges.find((r) => r.range === stats?.range)?.label }}</b></template></span>
        <span v-else-if="view === 'agents' && agentCard !== null">agent: <b>{{ agentLabel(agentCard) }}</b><template v-if="(agentOp?.title ?? '') !== ''"><span class="sep">·</span>operation: <b>{{ agentOp?.title }}</b></template></span>
        <span v-else-if="view === 'flow' && flowStateInfo !== null">state: <b>{{ flowStateInfo.state }}</b><span class="sep">·</span>observed by: <b>{{ flowStateInfo.input }}</b><span class="sep">·</span>written by: <b>{{ flowStateInfo.output }}</b><template v-if="flowStateInfo.gate !== ''"><span class="sep">·</span>gate of: <b>{{ flowStateInfo.gate }}</b></template></span>
        <span v-else-if="view === 'flow' && flowInfo !== null">agent: <b>{{ flowInfo.label }}</b><template v-if="flowInfo.states === undefined"><span class="sep">·</span>requests: <b>{{ flowInfo.request }}</b></template><template v-else><span class="sep">·</span>input: <b>{{ flowInfo.states.input.join(", ") || "none" }}</b><template v-if="flowInfo.states.activity !== undefined"><span class="sep">·</span>activity: <b>{{ flowInfo.states.activity }}</b></template><span class="sep">·</span>output: <b>{{ flowInfo.states.output.join(", ") || "none" }}</b><template v-if="flowInfo.states.gate !== undefined"><span class="sep">·</span>gate: <b>{{ flowInfo.states.gate }}</b></template></template></span>
        <span v-if="!surface.keys" class="keys"><span class="sep">·</span><kbd>?</kbd> show key hints</span>
        <button :style="{ visibility: view === 'lanes' && !scroll.all && !grown ? 'visible' : 'hidden' }" @mousedown.prevent @click="scrollBy(240)">▶</button>
    </div>
    <footer v-if="watched === null">
        <!--  the key hints, which are buttons on touch devices (and then always shown)  -->
        <div v-hint-breaks class="hintbox" @mousedown="onHintDown" @click="onHintClick">
            <div v-for="(line, k) in hints" :key="k" class="hints" :class="{ off: !surface.keys }">
                <template v-for="(hint, i) in line" :key="hint.key">
                    <span v-if="i > 0" class="sep">·</span><span class="hint" :class="{ finger: hint.finger }" :style="{ order: hintOrder(pressOf(hint)) }" :data-press="pressOf(hint)"><span class="caps"><template v-for="(key, j) in (hint.key === '/' ? [ '/' ] : hint.key!.split('/'))" :key="j"><template v-if="j > 0">/</template><kbd>{{ key }}</kbd></template></span><span class="action">{{ hint.action }}</span></span>
                </template>
            </div>
            <span v-for="order in dividers" :key="order" class="hdiv" :style="{ order }"></span>
        </div>
        <div v-if="warning !== ''" class="status">{{ warning }}</div>
        <div v-else class="status idle"><template v-if="board !== null">⧉ ASE: <b>Task Board</b><span class="sep">·</span>service: <span :class="{ off: !online }">{{ online ? "●" : "○" }}</span><template v-if="store !== null"><span class="sep">·</span>store: <b>{{ store.kind }}</b> <span :class="{ off: !online || !store.connected }">{{ online && store.connected ? "●" : "○" }}</span></template><template v-if="agents !== null"><span class="sep">·</span>agents: <b>{{ agents.agents.length }}</b> <span :class="{ off: !online || !agents.connected }">{{ online && agents.connected ? "●" : "○" }}</span></template><span class="sep">·</span>version: <b>ASE {{ board.version }}</b></template></div>
    </footer>
    <TaskDialog />
    <BoardPopup />
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from "vue"
import BoardLanes                               from "./ase-task-board-web-client-lanes.vue"
import BoardGraph                               from "./ase-task-board-web-client-graph.vue"
import BoardAgents                              from "./ase-task-board-web-client-agents.vue"
import BoardFlow                                from "./ase-task-board-web-client-flow.vue"
import BoardStats                               from "./ase-task-board-web-client-stats.vue"
import BoardChats                               from "./ase-task-board-web-client-chats.vue"
import TaskDialog                               from "./ase-task-board-web-client-dialog.vue"
import BoardPopup                               from "./ase-task-board-web-client-popup.vue"
import {
    board, actionError, actionNote, view, sel, drag, scroll, filter, filterEl, agents, agentCard, agentOp, agentDef, fleet,
    fleetExists, fleetValid, chatsEnabled, online, store, stats, statsRanges,
    surface, titles, grown, agentLabel, setView, viewOrder, clearFilter, scrollBy, updateScroll, updateTabScroll,
    rowLanes, reload, login, startService, stopService, flowSel, flowAgents, viewLabels, viewCycleHint, watched, watchError, type AgentFlow, type View
} from "./ase-task-board-web-client-model"
import { stopEdit }                  from "./ase-task-board-web-client-editor"
import { chatSel, chatFocused }      from "./ase-task-board-web-client-chat"
import {
    controlStart, controlStop, vHintBreaks, onHintDown, onHintClick, hintOrder, hintDividers, pressOf, colorTheme, nextTheme,
    cycleTheme, copyLoginURL, type Hint
} from "./ase-task-board-web-client-control"

/*  the number of open and of all tasks, for the header  */
const taskCount = computed(() => {
    const cards = board.value?.groups.flatMap((g) => g.lanes).flatMap((l) => l.cards)
    return cards === undefined ? "" : `${cards.filter((c) => c.tone !== "done").length}/${cards.length}`
})

/*  the number of tasks of the statistics, for the info line of the stats view  */
const statsCount = computed(() => stats.value?.states.reduce((n, s) => n + s.count, 0) ?? 0)

/*  whether the shown view is not filtered (and hence the filter field is disabled)  */
const unfiltered = computed(() => view.value === "agents" || view.value === "flow" || view.value === "chats")

/*  whether a task is carried by the keyboard (disabling the filter field, like in the terminal board),
    and whether the filter field is focused (typed into)  */
const carrying   = computed(() => drag.value?.key === true)
const typing     = ref(false)

/*  the pulldown menu of the view value of the header, open while hovered, for selecting a view directly  */
const viewMenu   = ref(false)
const selectView = (v: View) => {
    viewMenu.value = false
    setView(v)
}

/*  the selected agent card (its first agent with the number of its merged agents, the
    states it operates on, and the name of its requests), for the info line of the agent graph view  */
const flowInfo = computed(() => {
    const list = flowAgents(flowSel.value)
    if (list.length === 0)
        return null
    return {
        label:   agentLabel(list[0]) + (list.length > 1 ? ` ×${list.length}` : ""),
        states:  list[0].states,
        request: list[0].request ?? "none"
    }
})

/*  the selected state (with the agent cards observing, writing, and gating on it),
    for the info line of the agent graph view  */
const flowStateInfo = computed(() => {
    if (!flowSel.value.startsWith("state:"))
        return null
    const state = flowSel.value.slice("state:".length)
    const cards = [ ...new Set((agents.value?.agents ?? []).map((a) => `agent:${a.kind}:${a.mode ?? ""}`)) ].map(flowAgents)
    const names = (test: (s: AgentFlow) => boolean) => cards
        .filter((list) => list[0]?.states !== undefined && test(list[0].states))
        .map((list) => agentLabel(list[0]) + (list.length > 1 ? ` ×${list.length}` : "")).join(", ")
    return {
        state,
        input:  names((s) => s.input.includes(state)) || "none",
        output: names((s) => s.output.includes(state)) || "none",
        gate:   names((s) => s.gate === state && !s.input.includes(state))
    }
})

/*  the status of the selected task, for the info line of the graph view  */
const selStatus = computed(() => {
    const lane = board.value?.groups.flatMap((g) => g.lanes).find((l) => l.cards.some((c) => c.id === sel.value.id))
    return lane?.status ?? null
})

/*  the action of the key hint cycling the views forward and backward from a view  */
const cycleHint = (v: View) => viewCycleHint(v, agents.value !== null, fleetExists.value, chatsEnabled.value)

/*  the status line and the key hints of the footer (where the finger ones are those of the actions done by a finger
    resp. by a button of their own, which are not shown as buttons on touch devices)  */
const warning   = computed(() => {
    if (actionError.value !== null)
        return `⚠ ${actionError.value}`
    else if (actionNote.value !== null)
        return actionNote.value
    else if (drag.value?.key === true)
        return `moving task "${drag.value.id}" from ${drag.value.from}: select a highlighted lane, SPACE drops, ESC cancels`
    else if (typing.value)
        return "filtering tasks by fuzzy matched keywords or effort:<size> (SPACE: and, COMMA: or): ⏎ keeps, ESC clears"
    return (board.value?.warnings.length ?? 0) > 0 ? `⚠ ${board.value!.warnings.join(" · ")}` : ""
})
const hints     = computed<Hint[][]>(() => {
    const group  = board.value?.groups[sel.value.g]
    const minned = surface.value.minimized.includes(group?.lanes[sel.value.l]?.status ?? "")
    const folded = surface.value.collapsed.includes(group?.title ?? "")
    const entry  = fleetValid.value ? agentCard.value?.entry ?? undefined : undefined
    const rowMin = board.value !== null && rowLanes(board.value, surface.value, sel.value.l).every((s) => surface.value.minimized.includes(s))
    return grown.value ? [ [
        { key: "↑/↓/←/→",       action: "select task", finger: true },
        { key: "⇈/⇊/⇱/⇲",       action: "page/first/last task", finger: true },
        { key: "⏎",             action: "view task", finger: true },
        { key: "e",             action: "edit task" },
        { key: "SPACE",         action: "start transition task", finger: true },
        { key: "T",             action: "transition task" }
    ], [
        { key: "D",             action: "delete task" },
        { key: "A",             action: "assign task" },
        { key: "E",             action: "edit by prompt" },
        { key: "R",             action: "request by prompt" },
        { key: "x",             action: "chat" },
        { key: "N",             action: "new task" },
        { key: "g/ESC",         action: "shrink lane" }
    ], [
        { key: "t",             action: `${titles.value ? "collapse" : "expand"} titles` },
        { key: "/",             action: "filter tasks", finger: true },
        { key: "v/V",           action: cycleHint("lanes"), finger: true }
    ], [
        { key: "Left-Click",    action: "select task", finger: true },
        { key: "Double-Click",  action: "view task / shrink lane", finger: true },
        { key: "U",             action: "copy login URL", finger: true },
        { key: "L",             action: "cycle theme", finger: true },
        { key: "?",             action: "hide key hints", finger: true }
    ] ] : view.value === "lanes" && carrying.value ? [ [
        /*  (while moving a task, only the keys working then, like in the terminal board)  */
        { key: "↑/↓/←/→/⇈/⇊/⇤/⇥", action: "select target lane", finger: true },
        { key: "SPACE",         action: "drop task", finger: true },
        { key: "ESC",           action: "cancel move", finger: true }
    ], [
        { key: "m",             action: `${minned ? "maximize/expand" : "minimize/collapse"} lane`, finger: true },
        { key: "c",             action: `${folded ? "expand" : "collapse"} phase`, finger: true },
        { key: "C",             action: `${rowMin ? "expand" : "collapse"} lane row` }
    ], [
        { key: "t",             action: `${titles.value ? "collapse" : "expand"} titles` },
        { key: "v/V",           action: `${cycleHint("lanes")} (cancels move)`, finger: true }
    ], [
        { key: "Left-Click",    action: "select target lane", finger: true },
        { key: "U",             action: "copy login URL", finger: true },
        { key: "L",             action: "cycle theme", finger: true },
        { key: "?",             action: "hide key hints", finger: true }
    ] ] : view.value === "lanes" ? [ [
        { key: "↑/↓/←/→",       action: "select task", finger: true },
        { key: "⇱/⇲",           action: "first/last task", finger: true },
        { key: "⇈/⇊/⇤/⇥",       action: "select lane", finger: true },
        { key: "⏎",             action: "view task", finger: true },
        { key: "e",             action: "edit task" },
        { key: "SPACE",         action: "start/stop transition task", finger: true },
        { key: "T",             action: "transition task", finger: true }
    ], [
        { key: "D",             action: "delete task" },
        { key: "A",             action: "assign task" },
        { key: "E",             action: "edit by prompt" },
        { key: "R",             action: "request by prompt" },
        { key: "x",             action: "chat" },
        { key: "N",             action: "new task" },
        { key: "m",             action: `${minned ? "maximize/expand" : "minimize/collapse"} lane`, finger: true },
        { key: "g",             action: "grow lane" }
    ], [
        { key: "c",             action: `${folded ? "expand" : "collapse"} phase`, finger: true },
        { key: "C",             action: `${rowMin ? "expand" : "collapse"} lane row` },
        { key: "+/-/0",         action: "resize/reset lane", finger: true },
        { key: "t",             action: `${titles.value ? "collapse" : "expand"} titles` },
        { key: "/",             action: "filter tasks", finger: true },
        { key: "v/V",           action: cycleHint("lanes"), finger: true }
    ], [
        { key: "Left-Click",    action: "select task/lane/phase", finger: true },
        { key: "Double-Click",  action: "view task, collapse/expand lane/phase", finger: true },
        { key: "Drag & Drop",   action: "directly transition task", finger: true },
        { key: "Grip-Drag",     action: "resize lane", finger: true },
        { key: "U",             action: "copy login URL", finger: true },
        { key: "L",             action: "cycle theme", finger: true },
        { key: "?",             action: "hide key hints", finger: true }
    ] ] : view.value === "agents" ? [ [
        { key: "↑/↓/Left-Click", action: "select agent", finger: true },
        ...(entry === undefined ? [] :
            [ { key: "a",       action: `${entry.section === "active" ? "deactivate" : "activate"} agent` } ]),
        ...(!fleetExists.value ? [] :
            [ { key: "F",       action: `${fleet.value?.running === true ? "restart" : "start"} fleet` } ]),
        { key: "d",             action: agentDef.value ? "show log" : "show definition" },
        ...(!agentDef.value ? [] :
            [ { key: "⇥",       action: "next source" } ]),
        { key: "⇈/⇊/⇱/⇲",       action: agentDef.value ? "page/top/bottom definition" : "page/top/bottom agent log", finger: true },
        { key: "⇧↑/⇧↓/Wheel",   action: agentDef.value ? "scroll definition" : "scroll agent log", finger: true }
    ], [
        { key: "v/V",           action: cycleHint("agents"), finger: true },
        { key: "U",             action: "copy login URL", finger: true },
        { key: "L",             action: "cycle theme", finger: true },
        { key: "?",             action: "hide key hints", finger: true }
    ] ] : view.value === "flow" ? [ [
        { key: "↑/↓/←/→/Left-Click", action: "select agent/state", finger: true },
        { key: "⏎/Double-Click", action: "view agent", finger: true },
        { key: "+/-/0/Wheel",   action: "zoom in/out/reset", finger: true },
        { key: "Left-Drag",     action: "scroll canvas", finger: true }
    ], [
        { key: "v/V",           action: cycleHint("flow"), finger: true },
        { key: "U",             action: "copy login URL", finger: true },
        { key: "L",             action: "cycle theme", finger: true },
        { key: "?",             action: "hide key hints", finger: true }
    ] ] : view.value === "chats" && chatFocused.value ? [ [
        { key: "Alt+Y",         action: "switch focus", finger: true }
    ], [
        { key: "Alt+X",         action: "suspend chat", finger: true }
    ] ] : view.value === "chats" ? [ [
        { key: "←/→",           action: "select chat", finger: true },
        { key: "n",             action: "new chat", finger: true },
        ...(chatSel.value !== "" ? [ { key: "Alt+Y", action: "focus chat", finger: true } ] : [])
    ], [
        { key: "v/V",           action: cycleHint("chats"), finger: true },
        { key: "U",             action: "copy login URL", finger: true },
        { key: "L",             action: "cycle theme", finger: true },
        { key: "?",             action: "hide key hints", finger: true }
    ] ] : view.value === "stats" ? [ [
        { key: "←/→",           action: "select time range", finger: true },
        { key: "/",             action: "filter tasks", finger: true },
        { key: "v/V",           action: cycleHint("stats"), finger: true }
    ], [
        { key: "U",             action: "copy login URL", finger: true },
        { key: "L",             action: "cycle theme", finger: true },
        { key: "?",             action: "hide key hints", finger: true }
    ] ] : [ [
        { key: "↑/↓/←/→/Left-Click", action: "select task", finger: true },
        { key: "⏎/Double-Click", action: "view task", finger: true },
        { key: "e",             action: "edit task" },
        { key: "T",             action: "transition task" }
    ], [
        { key: "D",             action: "delete task" },
        { key: "A",             action: "assign task" },
        { key: "E",             action: "edit by prompt" },
        { key: "R",             action: "request by prompt" },
        { key: "x",             action: "chat" },
        { key: "N",             action: "new task" },
        { key: "t",             action: `${titles.value ? "collapse" : "expand"} titles` },
        { key: "s",             action: `${surface.value.standalone ? "hide" : "show"} standalone tasks` }
    ], [
        { key: "/",             action: "filter tasks", finger: true },
        { key: "v/V",           action: cycleHint("graph"), finger: true },
        { key: "+/-/0/Wheel",   action: "zoom in/out/reset", finger: true },
        { key: "Left-Drag",     action: "scroll canvas", finger: true },
        { key: "U",             action: "copy login URL", finger: true },
        { key: "L",             action: "cycle theme", finger: true },
        { key: "?",             action: "hide key hints", finger: true }
    ] ]
})

/*  the orders of the dividers between the groups of the key hints shown on touch devices  */
const dividers  = computed(() => hintDividers(hints.value.flat().filter((hint) => hint.finger !== true).map(pressOf)))

/*  keep the scroll states of the lanes view and the tab bar on resizing
    (the agents view keeps the position within its agent log itself)  */
const onResize = () => {
    updateScroll()
    updateTabScroll()
}

/*  keep the pulses of all task boxes in sync, by pinning every newly started
    pulse animation onto the common origin of the document timeline  */
const onAnimationStart = (ev: AnimationEvent) => {
    if (ev.animationName !== "pulse")
        return
    for (const anim of document.getAnimations())
        if (anim instanceof CSSAnimation && anim.animationName === "pulse" && anim.startTime !== 0)
            anim.startTime = 0
}
onMounted(async () => {
    await login()
    startService()
    controlStart()
    window.addEventListener("resize", onResize)
    document.addEventListener("animationstart", onAnimationStart)
    reload()
})
onBeforeUnmount(() => {
    document.removeEventListener("animationstart", onAnimationStart)
    window.removeEventListener("resize", onResize)
    stopEdit()
    controlStop()
    stopService()
})
</script>

<style lang="stylus" src="./ase-task-board-web-client.styl"></style>

