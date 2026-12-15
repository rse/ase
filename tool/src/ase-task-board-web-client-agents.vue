<!--
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
-->

<!--  the agents view: the master list "agents" of the agents as cards (name and state, kind and
      mode of operation, and the ids of the tasks it is busy with, else "none (waiting)"), below the
      status line of the fleet, including the agents of the fleet configuration not running, and on
      the right the pane of the operation of the selected agent (its name inversely with the agent
      icon, its title in bold, and its description), below it the pane of its section in the fleet
      configuration (its options, parameters, and prompts, the latter with the argument hints of
      their skills), and two equally wide panes of the selected agent: its process (host, process
      id, user name and id, and working directory, cut at its start) and its accounting (uptime, age
      of its heartbeat, and total and last usage of the agent tool), and below them the detail view
      "Recent Log Entries" with the recent processing log of the selected agent (with the task ids
      inverse), with its lines broken and following its bottom unless scrolled up, which toggles
      with its "Definition" (both parts of its title being clickable): the read-only sources of the
      definition of the selected agent (its section in the fleet configuration, its agent kind, and
      the skill of its prompt) as small tabs, with the text of the selected one below, where the
      button of the status line of the fleet starts resp. restarts the fleet  -->
<template>
    <div v-show="view === 'agents'" id="agents">
        <section class="amaster">
            <div class="atitle">Agents</div>
            <div v-if="fleet !== null" class="astatus">
                <span>fleet: <b>{{ fleet.restarting ? "restarting" : fleet.running ? "running" : "not running" }}</b></span>
                <template v-if="fleet.error === null">
                    <span class="sep">·</span>
                    <span><b>{{ fleetActive }}</b> of <b>{{ fleetConfigured }}</b> agents active</span>
                </template>
                <template v-if="fleet.changed">
                    <span class="sep">·</span><span>fleet.yaml modified since start</span>
                </template>
                <span class="spacer"></span>
                <button v-if="fleet.exists" class="dbtn" :class="{ off: fleet.error !== null || fleet.restarting }"
                    :title="`${fleet.running ? 'restart' : 'start'} the fleet (F)`" @mousedown.prevent
                    @click="confirmFleetStart()">{{ fleet.running ? "restart" : "start" }} fleet</button>
                <div v-if="fleet.error !== null" class="aerr">{{ fleet.error }}</div>
                <div v-if="fleet.failure !== null" class="aerr">{{ fleet.failure }}</div>
            </div>
            <div class="alist">
                <div v-if="agentCards.length === 0" class="aempty" :class="{ off: agents !== null && !agents.connected }">{{ agentsEmpty }}</div>
                <div v-for="c in agentCards" :key="c.id" class="acard" :class="{ sel: c.id === agentCard?.id, busy: c.agent?.state === 'busy', off: c.state === 'inactive' }"
                    @click="selectAgent(c.id)">
                    <div class="aname">
                        <span class="abadge"><span class="aicon">⚉</span> {{ c.name }}</span>
                        <span v-if="fleetExists" class="astate" :class="c.state" :title="agentStates[c.state]">{{ c.state }}</span>
                        <button v-if="c.entry !== null && fleetValid" class="dbtn aactive"
                            title="activate or deactivate the agent (a)" @mousedown.prevent
                            @click="setAgentActive(c.name, c.entry.section !== 'active')">{{ c.entry.section === "active" ? "deactivate" : "activate" }}</button>
                    </div>
                    <span v-if="c.agent !== null" class="abeat">{{ beatOf(c.agent.id) ? "♥" : "♡" }}</span>
                    <div class="afields">
                        <span>kind:</span><b class="aval">{{ c.kind }}</b>
                        <span>mode:</span><b class="aval">{{ cardMode(c) }}</b>
                        <span>task:</span><span class="aval atasks"><b v-if="(c.agent?.tasks.length ?? 0) === 0">{{ c.agent !== null ? "none (waiting)" : "none" }}</b><span v-for="id in c.agent?.tasks ?? []" :key="id" class="atask">≡ {{ id }}</span></span>
                    </div>
                </div>
            </div>
        </section>
        <div class="aright">
            <section class="aop">
                <div class="atitle">Operation</div>
                <div v-if="agentCard === null" class="aempty" :class="{ off: agents !== null && !agents.connected }">{{ agentsEmpty }}</div>
                <div v-else class="aoptext">
                    <div class="aophead"><span class="abadge"><span class="aicon">⚉</span> {{ agentCard.name }}</span><b v-if="(agentOp?.title ?? '') !== ''">{{ agentOp?.title }}</b><span v-else-if="(agentOp?.description ?? '') === ''" class="aempty">(no operation title and description)</span></div>
                    <div v-if="(agentOp?.description ?? '') !== ''" class="aopdesc">{{ agentOp?.description }}</div>
                </div>
            </section>
            <div class="ainfos">
                <section class="ainfo afleet">
                    <div class="atitle">Fleet Section</div>
                    <div v-if="agentCard === null" class="aempty" :class="{ off: agents !== null && !agents.connected }">{{ agentsEmpty }}</div>
                    <div v-else class="afields">
                        <template v-for="(f, n) in sectionFields" :key="n">
                            <span>{{ f.name }}</span>
                            <b class="aval" :class="{ awrap: f.wrap, aerr: f.bad }" :title="f.title"><span dir="ltr">{{ f.text }}</span><span v-if="f.hint !== undefined" class="ahint" :class="{ aerr: f.hint.bad }">{{ f.hint.text }}</span></b>
                        </template>
                    </div>
                </section>
                <section v-for="p in panes" :key="p.title" class="ainfo">
                    <div class="atitle">{{ p.title }}</div>
                    <div v-if="agentSel === null" class="aempty" :class="{ off: agents !== null && !agents.connected }">{{ paneEmpty }}</div>
                    <div v-else class="afields">
                        <template v-for="f in p.fields" :key="f.name"><span>{{ f.name }}</span><b class="aval" :class="{ astart: f.start }" :title="f.value"><span dir="ltr">{{ f.value }}</span></b></template>
                    </div>
                </section>
            </div>
            <section class="adetail">
                <div class="atitle">
                    <button class="atoggle" :class="{ sel: !agentDef }" title="show the agent log (d)"
                        @mousedown.prevent @click="agentDef = false">Recent Log Entries</button>
                    <span class="asplit">|</span>
                    <button class="atoggle" :class="{ sel: agentDef }" title="show the agent definition (d)"
                        @mousedown.prevent @click="agentDef = true">Definition</button>
                </div>
                <div v-show="!agentDef" ref="logEl" class="alog" @scroll="onLogScroll">
                    <AgentLog />
                </div>
                <div v-if="!agentDef && logPos !== ''" class="apos">{{ logPos }}</div>
                <template v-if="agentDef">
                    <div v-if="defSources !== null && defSources.sources.length > 0" class="adtabs">
                        <button v-for="(src, i) in defSources.sources" :key="src.label" class="tab"
                            :class="{ sel: src === defSource }" title="select the source (Tab)"
                            @mousedown.prevent @click="agentSource = i">{{ src.label }}</button>
                        <span class="adro">read-only</span>
                    </div>
                    <pre v-if="defSource !== null" ref="defEl" class="adef">{{ defSource.text }}</pre>
                    <div v-else class="aempty" :class="{ off: agents !== null && !agents.connected }">{{ defEmpty }}</div>
                </template>
            </section>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, watch, onMounted, onBeforeUnmount, defineComponent, h } from "vue"
import {
    type Agent, type AgentLine, type AgentUsage, type AgentCard,
    view, agents, agentsKnown, agentLogs, agentCards, agentCard, agentSel, agentOp, agentStates, fleet, fleetExists, fleetValid,
    logEl, logStick, agentNow, agentDef, agentSources, agentSource, defEl, agentDuration, selectAgent, beatOf
} from "./ase-task-board-web-client-model"
import { setAgentActive, confirmFleetStart } from "./ase-task-board-web-client-control"

/*  the text shown without any agents, and the one shown instead of the details of an agent not
    running  */
const agentsEmpty = computed(() => agents.value !== null && !agents.value.connected ?
    "agent relay unreachable — reconnecting …" : agentsKnown.value ? "no agents" : "loading agents …")
const paneEmpty   = computed(() => agentCard.value !== null ? "not running" : agentsEmpty.value)

/*  the sources of the definition of the selected agent (once fetched for it), the selected one
    of them, and the text shown instead of them (while loading, or without any)  */
const defSources = computed(() => agentSources.value?.name === agentCard.value?.name ? agentSources.value : null)
const defSource  = computed(() =>
    defSources.value?.sources[Math.min(agentSource.value, defSources.value.sources.length - 1)] ?? null)
const defEmpty   = computed(() => agentCard.value === null ? agentsEmpty.value :
    defSources.value === null ? "loading definition …" : defSources.value.error ?? "(no definition available)")

/*  the numbers of the agents active and of all agents configured in the fleet configuration  */
const fleetActive     = computed(() => fleet.value?.agents.filter((e) => e.section === "active").length ?? 0)
const fleetConfigured = computed(() => fleet.value?.agents.filter((e) => e.section !== "none").length ?? 0)

/*  the mode of an agent card (as announced by its running agent, else as resolved from its
    configuration, "in code" for a definition in code, which the board does not resolve)  */
const cardMode = (card: AgentCard) => {
    const mode = card.agent?.mode ?? card.entry?.mode ?? ""
    return mode !== "" ? mode : card.entry?.code === true ? "in code" : "none"
}

/*  the fields of the section of the selected agent in the fleet configuration: its kind, mode,
    section (with the note of its state), parallelism, and model, its parameters (with their
    description, default, and allowed values as their title), its prompt and its follow-up prompts
    (each with its skill and arguments, and with the argument hint of the skill beneath, resp. that
    it is not found), and the error of its definition, where a definition in code (not resolved by
    the board) is noted instead  */
type SectionField = {
    name: string, text: string, title?: string, wrap?: boolean, bad?: boolean, hint?: { text: string, bad: boolean }
}
const sectionFields = computed<SectionField[]>(() => {
    const card = agentCard.value
    if (card === null)
        return []
    const entry = card.entry
    const note  = agentStates[card.state] !== "" ? ` (${agentStates[card.state]})` : ""
    const plain = (name: string, text: string, title?: string): SectionField => ({ name, text, title })
    const fields: SectionField[] = [
        plain("kind:", card.kind),
        plain("mode:", cardMode(card)),
        plain("section:", entry === null || entry.section === "none" ? "not configured" : entry.section + note)
    ]
    if (entry === null)
        return fields
    fields.push(plain("parallel:", entry.parallel !== "" ? entry.parallel : "default"))
    if (entry.code) {
        fields.push({ name: "definition:", text: "in code, checked at the fleet start", wrap: true })
        if (entry.error !== null)
            fields.push({ name: "error:", text: entry.error, wrap: true, bad: true })
        return fields
    }
    fields.push(plain("model:", entry.model !== "" ? entry.model : "default"))
    for (const p of entry.params) {
        const allowed = p.allow.length > 0 ? p.allow.join(", ") : "any"
        fields.push(plain(`${p.name}:`, p.value, `${p.desc}\ndefault: ${p.default}\nallowed: ${allowed}`))
    }
    for (const p of entry.prompts) {
        const hint = p.hint === null ? { text: "skill not found", bad: true } :
            p.hint !== "" ? { text: p.hint, bad: false } : undefined
        fields.push({ name: `${p.name}:`, text: `${p.skill !== "" ? `${p.skill} ` : ""}${p.args}`, wrap: true, hint })
    }
    if (entry.error !== null)
        fields.push({ name: "error:", text: entry.error, wrap: true, bad: true })
    return fields
})

/*  the uptime of an agent (the duration since its start, measured up to its latest heartbeat)  */
const agentUptime = (agent: Agent) =>
    agentDuration(agent.beat - (agent.started ?? agent.since))

/*  the user of an agent: its user id with its user name, resp. "n/a" for an older agent  */
const agentUser = (agent: Agent) =>
    agent.user === undefined ? "n/a" :
        `${agent.uid !== undefined && agent.uid >= 0 ? agent.uid : "n/a"} (${agent.user !== "" ? agent.user : "unknown"})`

/*  the panes of the selected agent: its process (incl. its location) and its accounting (incl.
    its usage), where a field may be cut at its start (instead of at its end)  */
const panes = computed(() => {
    const a = agentSel.value
    const pane = (title: string, fields: (agent: Agent) => { name: string, value: string, start?: boolean }[]) =>
        ({ title, fields: a === null ? [] : fields(a) })
    return [
        pane("Process", (agent) => [
            { name: "host:",             value: agent.host },
            { name: "pid:",              value: String(agent.pid) },
            { name: "uid:",              value: agentUser(agent) },
            { name: "cwd:",              value: agent.cwd ?? "n/a", start: true } ]),
        pane("Accounting", (agent) => [
            { name: "uptime:",           value: agentUptime(agent) },
            { name: "heartbeat:",        value: `${agentDuration(agentNow.value - agent.beat)} ago` },
            { name: "usage (total):",    value: agentUsage(agent.usage?.total) },
            { name: "usage (last job):", value: agentUsage(agent.usage?.last) } ])
    ]
})

/*  a compact usage of the agent tool: its wall time, its output tokens (with
    a metric suffix), and its costs (in USD), where an unavailable field is "n/a"
    and no usage at all (before the first finished job) is "none"  */
const agentUsage = (usage: AgentUsage | undefined) => {
    if (usage === undefined)
        return "none"
    const tok = usage.costToken
    const tokens = tok === null ? "n/a" :
        tok < 1000 ? `${tok}` : tok < 1000 * 1000 ? `${(tok / 1000).toFixed(1)}k` : `${(tok / (1000 * 1000)).toFixed(1)}M`
    const cost = usage.costUSD === null ? "$n/a" : `$${usage.costUSD.toFixed(2)}`
    return `${agentDuration(usage.walltimeSec * 1000)}, ${tokens} tok, ${cost}`
}

/*  the full local timestamp of an agent log line as "YYYY-MM-DD HH:MM:SS.mmm"  */
const pad         = (n: number, k = 2) => String(n).padStart(k, "0")
const logTime     = (time: number) => {
    const d = new Date(time)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
        `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}

/*  the level of an agent log line as a "[...]: " prefix  */
const logLevel    = (level: AgentLine["level"]) =>
    `[${level.toUpperCase()}]: `

/*  the agent log of the detail view: the recent processing log lines of the selected agent
    (with the task ids inverse), as a component of its own, so that only it re-renders on the
    frequent changes of these lines, keyed by their time and their position among the lines of
    the same time (so the lines stay keyed alike when the oldest lines are dropped)  */
const AgentLog = defineComponent({
    name: "AgentLog",
    setup () {
        return () => {
            const agent = agentSel.value
            if (agent === null)
                return h("div", { class: [ "aempty", { off: agents.value !== null && !agents.value.connected } ] },
                    paneEmpty.value)
            const lines = agentLogs.value.get(agent.id) ?? []
            if (lines.length === 0)
                return h("div", { class: "aempty" }, "(no processing log lines yet)")
            const seen = new Map<number, number>()
            return lines.map((l) => {
                const n = seen.get(l.time) ?? 0
                seen.set(l.time, n + 1)
                return h("div", { key: `${l.time}:${n}`, class: [ "aline", l.level ] }, [
                    h("span", { class: "atime" }, `${logTime(l.time)}:`), " ",
                    ...(l.task !== "" ? [ h("span", { class: "atask" }, `≡ ${l.task}`), " " ] : []),
                    `${logLevel(l.level)}${l.msg}`
                ])
            })
        }
    }
})

/*  the position within the agent log, shown on the bottom border of its detail view (like
    in the terminal board): the number of lines if all fit, else the range of the (at least
    partially) visible lines, and whether the log is followed or scrolled  */
const logPos = ref("")
const updateLogPos = () => {
    const el    = logEl.value
    const lines = el !== null ? Array.from(el.querySelectorAll<HTMLElement>(".aline")) : []
    if (el === null || lines.length === 0)
        logPos.value = ""
    else if (el.scrollHeight <= el.clientHeight + 1)
        logPos.value = `${lines.length} lines`
    else {
        const { top, bottom } = el.getBoundingClientRect()
        let first = -1
        let last  = -1
        lines.forEach((line, i) => {
            const r = line.getBoundingClientRect()
            if (r.bottom > top + 1 && r.top < bottom - 1) {
                if (first < 0)
                    first = i
                last = i
            }
        })
        logPos.value = first < 0 ? `${lines.length} lines` :
            `lines ${first + 1}–${last + 1} of ${lines.length} · ${logStick.value ? "following" : "scrolled"}`
    }
}

/*  follow the bottom of the agent log only while it is scrolled to the bottom  */
const onLogScroll = () => {
    const el = logEl.value
    if (el !== null)
        logStick.value = el.scrollTop + el.clientHeight >= el.scrollHeight - 4
    updateLogPos()
}

/*  keep the agent log scrolled to its bottom on every change while following it  */
watch(() => [ agentSel.value?.id, agentLogs.value.get(agentSel.value?.id ?? ""), view.value, agentDef.value ], async () => {
    await nextTick()
    const el = logEl.value
    if (el !== null && logStick.value)
        el.scrollTop = el.scrollHeight
    updateLogPos()
})

/*  keep the position within the agent log on resizing  */
onMounted(() => {
    window.addEventListener("resize", updateLogPos)
})
onBeforeUnmount(() => {
    window.removeEventListener("resize", updateLogPos)
})
</script>

