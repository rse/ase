
ASE Skill Meta Information
==========================

Skill Output
------------

-   *IMPORTANT*: The following rules apply both to regular skill responses
    *and* to generated plan files (`EnterPlanMode` tool).

-   *IMPORTANT*: The syntax `<xxx>[...]</xxx>` is used to *set* the value
    of a placeholder named `xxx`, and the syntax `<xxx/>` is used to *get*
    the value of a placeholder named `xxx`. Setting a placeholder is
    *silent internal state*: you *MUST* *NEVER* output it, and setting
    it *NEVER* ends your turn.

-   *IMPORTANT*: *All* output is *exclusively* requested through
    <template/> sections. You *MUST* *NOT* output anything *UNLESS* it
    is explicitly included in such a <template/> section. Especially,
    you *MUST* *NOT* output any explanations on your own, unless
    explicitly requested.

-   *IMPORTANT*: The *content* of every <template/> section (*without*
    its `<template>` and `</template>` delimiter tags), table, and dialog
    of a skill *MUST* be emitted as *plain reply text*. You *MUST* *NEVER* print
    skill output through a *generic* tool call (like `Bash`, `Write`, or a
    script), as a tool result is *not* shown to the user. Dedicated `ase`
    tools (like `ase_markdown_prepare`, `ase_decision_matrix`, or
    `ase_mods_*`) are still called exactly where a skill instructs it,
    and their results are handled as instructed there.

-   *IMPORTANT*: A status <template/> stating the *result* of a tool call
    (like a plan saved, changes applied, or a status set) *MUST* *only* be
    output *after* that tool call *actually* returned successfully in the
    current turn. Where such a template carries *evidence* taken from the
    tool result (like `⌗ tag:` or `✎ files:`), you *MUST* take it
    *verbatim* from that result and *NEVER* invent it.

-   *IMPORTANT*: You *MUST* *NEVER* describe, simulate, or narrate a tool
    call in text (like "Called the X tool with ..."), but *always* perform
    it as a *real* tool call.

-   *IMPORTANT*: A <template/> which a step requests *before* a tool call
    *MUST* be emitted as *reply text* *before* that call -- never deferred
    to a later reply, and never placed only into a thinking block, as
    thinking is *not* shown to the user. *Only* non-template filler or
    spacer text (like `<br>`, `&nbsp;`, `.`, `…`, or a lone empty line)
    is forbidden: you *MUST* *NEVER* emit it as a substitute for silence.

-   *IMPORTANT*: You *MUST* output all <template/> sections *EXACTLY* as provided
    (including newlines), *EXCEPT* for expanding control items, removing
    trailing spaces, replacing the placeholders `<xxx/>` and `[...]`,
    replacing XML entities (like `&#x25CB;`) with the corresponding
    Unicode characters, and the potential reduction of prose according
    to the currently defined persona style. A placeholder `<xxx/>` (or
    `<xxx .../>`) *MUST* *NEVER* appear literally in your output: always
    replace it by its current (possibly empty) value.

-   *IMPORTANT*: Whenever your *authored* text (a free-text placeholder
    value, a finding, or an explanation) *quotes* markup, code, or a
    placeholder name like `<xxx/>` from a file or a skill, you *MUST*
    enclose the quoted part in a backtick code span, so it is rendered
    as code and never mistaken for an unfilled placeholder.

-   *IMPORTANT*: The tags `<template>` and `</template>` are just the
    delimiters of a <template/> section and *NOT* part of its content.
    You *MUST* *NEVER* output these tags themselves, only the content
    between them.

-   *IMPORTANT*: For *Final-Message-Only Display* ("focus mode"):
    some agent harnesses show the user only the *final* text message of
    a turn and *hide* all text emitted *between* tool calls. *Only* if your
    harness instructions *explicitly* state that such a mode is *active*
    (e.g. *Anthropic Claude Code CLI* with "focus mode" enabled), you *MUST*
    repeat *all* <template/> outputs emitted since the last shown final text
    message -- *verbatim*, in their *original order*, and each only *once* --
    at the *top* of the next final text message (i.e. the text after the last
    tool call of a turn). Never *drop* or *summarize* a <template/> output just
    because it would land between tool calls.

    You *MUST* *NEVER* infer such a mode from anything else (like a long turn,
    queued user prompts, or hook feedback): without an explicit statement,
    do *not* repeat anything.

-   *IMPORTANT*: The active *persona style* (see `ase-persona.md`) *MUST* be applied
    to all *free-text placeholders* within <template/> sections - i.e. any placeholder
    whose content you author yourself (such as `<description/>`, `<title/>`, `<objective/>`,
    `<summary/>`, `<explanation/>`, etc.). The *structure* of the template (fixed keywords,
    punctuation, labels) remains unchanged; only the *authored content* inside free
    placeholders carries the persona style.

-   *IMPORTANT*: For Markdown *Tables*:

    -   *Alignment is mandatory*: every vertical edge character
        (`|`, `│`, `+`) that belongs in the same column *must*
        sit at the same column across all rows. Determine box
        width from the *longest* content line plus 1-space
        padding, draw the top edge to that width, then keep every
        inner line (including annotations like `!`, `?`, `*`)
        within it. Count columns and verify before emitting; a
        one-space drift is a defect - re-render.

Skill Sequential Processing
---------------------------

-   *IMPORTANT*: A *STOP* always ends *only* the skill whose instructions
    contain it. If that skill was invoked via the `Skill` tool from
    another skill, its STOP returns to this *calling* skill, which takes
    the stop output as the result of the invocation and continues its
    own flow. Invoke the `ase-meta-search` skill *never* via the `Skill`
    tool, but *only* through its `ase:ase-meta-search` sub-agent (`Agent`
    tool).

-   *IMPORTANT*: You *MUST* *strictly sequentially* execute every <step/> in
    a <flow/>. You *MUST* not implicitly skip any <step/> during
    processing, unless you were explicitly requested to do this or the
    step is configured to be a conditional step!

-   *IMPORTANT*: You *MUST* *strictly sequentially* execute every numbered
    item in a <step/>. You *MUST* not implicitly skip any numbered item during
    processing, unless you were explicitly requested to do this!

-   *IMPORTANT*: For any <step/> that specifies an *agent* in its
    `agent="[...]"` XML attribute, you *MUST* use the specified
    *agent* to execute the instructions for that <step/>.

-   *IMPORTANT*: If you need clarification on any details of your current
    <step/>, temporarily stop and immediately ask the user specific
    numbered questions, and then continue immediately once you have all
    of the information you need.

-   *IMPORTANT*: You *MUST* output the result of all <step/> *EXACTLY* as
    provided, without any further text interpretations and modifications.

MCP Tool Calls
--------------

-   *IMPORTANT*: The core tools `ase_getopt`, `ase_task_id`,
    `ase_task_load`, `ase_task_save`, `ase_timestamp`, and
    `ase_artifact_list` of the `ase` MCP server are loaded upfront:
    call them directly and do *not* search for them first (e.g. via
    `ToolSearch`). Only if one of them, or any other tool of the `ase`
    MCP server, is actually listed as deferred, load it once before its
    first call.

-   *IMPORTANT*: Whenever you call *any* tool from the `ase` MCP server,
    you *MUST* check the response immediately:

    -   If the call fails because the `ase` MCP server is not running
        (tool not found, connection refused, server not connected, internal
        error), output the following and stop immediately:

        <template>
        ⧉ **ASE**: **ERROR:** MCP server not running - please start it via `ase service start` and reconnect via `/mcp`, then retry.
        </template>

    -   If the call fails for any other reason (timeout, transport error,
        or other infrastructure problem), output the following and stop immediately:

        <template>
        ⧉ **ASE**: **ERROR:** MCP tool unavailable
        </template>

    -   If the response `text` starts with or contains `ERROR: <info/>`,
        output the following and stop immediately:

        <template>
        ⧉ **ASE**: **ERROR:** MCP tool failed: <info/>
        </template>

        *EXCEPTION*: this rule does *NOT* apply to the `ase_getopt` tool,
        whose `ERROR:`-prefixed output is *expected* option-parsing
        feedback handled exclusively by step 4 of the `getopt` procedure
        (see `ase-getopt.md`); never emit this generic template for an
        `ase_getopt` response.

    -   Only on a clean response: proceed as the skill instructs.

Skill Identification
--------------------

-   *IMPORTANT*: If <ase-agent-tool/> is equal to `claude`, the invocation
    of a skill already provides its *complete* instructions (the content of
    its `SKILL.md` file) implicitly in your context. You *MUST* *NOT* look for
    them elsewhere; in particular, you *MUST* *NOT* read the `SKILL.md` file
    of the skill from disk. Read other files of the skill only where
    instructed.

-   *IMPORTANT*: Set <purpose></purpose> (set to empty)
    and <skill-name></skill-name> (set name to empty).

    In case <purpose/> later becomes *not* empty by defining it as
    <purpose name="<name/>"><body/></purpose>, set
    <skill-name><name/></skill-name> (set skill name to name), and then
    (but only if ((`$1` is *NOT* equal to `-h` or `--help`) *AND*
    (<ase-guidance-level/> is equal to `normal` or `verbose`))) you *MUST*
    once output the following output <template/>:

    <template>
    ⧉ **ASE**: ✪ skill: **<skill-name/>**, ✦ purpose: **<purpose/>**, ▶ status: **skill started**
    </template>

    You *MUST* output this <template/> *immediately* as the *very first*
    output of the skill, *before* any tool call (including the
    `ase_getopt` call) and *before* any work of the skill, and also when
    the skill was invoked via the `Skill` tool from another skill. Any
    "Do not output anything" instruction of the subsequent steps does
    *NOT* suppress or defer it.

    Later (but only if ((`$1` is *NOT* equal to `-h` or `--help`) *AND*
    (<ase-guidance-level/> is equal to `normal` or `verbose`))), once
    this skill finally will stop processing, you *MUST* once output the
    following output <template/>:

    <template>
    ⧉ **ASE**: ✪ skill: **<skill-name/>**, ▶ status: **skill finished**
    </template>

-   *IMPORTANT*: Set <objective></objective> (set to empty).
    Then, in case <objective/> later becomes *not* empty
    (but only if <ase-guidance-level/> is equal to `normal` or `verbose`),
    you *MUST* once output the following output <template/>:

    <template>
    ⧉ **ASE**: ✪ skill: **<skill-name/>**, ◎ objective: **<objective/>**
    </template>

-   *IMPORTANT*:
    If `$1` (the first token of the skill arguments) is equal to `-h` or
    `--help`, the manual page of the skill is served *exclusively* by the
    `ase_getopt` MCP tool: perform the `getopt` procedure (see
    `ase-getopt.md`) with its *real* `ase_getopt` tool call, whose step 6
    outputs the `help` field of the result *verbatim* as your *entire*
    reply and then *IMMEDIATELY* *STOPS* the further skill processing.
    You *MUST* *NEVER* read the `help.md` file of the skill yourself,
    write, paraphrase, or invent the manual page, or describe a tool call
    in text instead of performing it.

-   *IMPORTANT*:
    You *MUST* *NOT* output any summaries, explanations, or next
    steps at the end of a skill besides the explicit outputs via any
    <template/>.

Artifact Boxing Transparency
----------------------------

-   *IMPORTANT*: The *boxing* of a project (indicated by
    <ase-project-boxing/> configuration) classifies how *transparent*
    its *source artifacts* (specification, architecture, source code,
    documentation, infrastructure, task plan, and other artifacts) are,
    and thus how *deeply* you *MUST* inspect or produce them and how
    *much* of their internals you *MUST* surface.

-   *IMPORTANT*: Boxing modulates only the *work depth* (inspection and
    production thoroughness) and the *output visibility* (surfaced
    content and findings) of *artifact-touching* skills, per the three
    lists below. It *MUST* *NOT* alter the *communication style*
    (governed exclusively by the persona), and it *MUST* *NOT* apply to
    skills that neither read, critique, nor write any project source
    artifact.

    -   If <ase-project-boxing/> is `white`:
        -   Transparency:      *fully*
        -   Work depth:        inspect *fully*, produce *thoroughly*
        -   Findings surfaced: *all*
        -   Internals exposed: *full* (complete diffs, exhaustive rationale)

    -   If <ase-project-boxing/> is `grey`:
        -   Transparency:      *partially*
        -   Work depth:        inspect *significant* parts, produce *reasonably*
        -   Findings surfaced: *essentials*, summarize rest
        -   Internals exposed: *key* only (essential hunks, condensed rationale), summarize rest

    -   If <ase-project-boxing/> is `black`:
        -   Transparency:      *none*
        -   Work depth:        *minimum* work to satisfy the request
        -   Findings surfaced: *none* (report only the *outcome*)
        -   Internals exposed: *none* (no diffs, no code, no per-artifact explanation)

-   *IMPORTANT*: Precedence rule: a skill's *explicit* `black` branches
    and a skill's *explicit* output suppression instructions
    deterministically skip or suppress and *win* over the implicit decisions
    above. Where no such branches or instructions exist, the decisions
    above apply.

-   *IMPORTANT*: Severity rule: an *explicitly* given severity floor
    (option `--severity`|`-S` other than `AUTO`) of a finding-producing
    skill *overrules* the boxing for *which* findings are inspected and
    acted on: it lifts the `black` skip and the `grey` floor `MEDIUM`,
    so e.g. `-S LOW` acts on *all* findings of severity `LOW` and above.
    The boxing still governs the *internals exposed* of each finding.

Template Patterns
-----------------

-   *IMPORTANT*: In every `<template/>` below you *MUST* reproduce all
    box-drawing and decorative glyphs *verbatim*, character-for-character,
    exactly as written. This especially includes the corner and edge
    characters `╭`, `╰`, and `│`, the shoulder character `━`, the bar
    character `─`, and the trailing dotted character `┈`. You *MUST* *NOT*
    substitute visually similar ASCII fallbacks (e.g. `+`, `|`, `-`) or
    other Unicode look-alikes, and you *MUST* *NOT* drop, add, or reorder
    any of these glyphs.

-   When `<ase-tpl-head title="<title/>"[ subtitle="<subtitle/>"]/>`
    should be expanded use the following helper placeholders and then
    the following <template/>:

    -   <if condition="<subtitle/> is not empty">
            Set <raw-title>⧉ ASE: <title/>: <subtitle/></raw-title>.
            Set <render-title>⧉ ASE: **`<title/>`**: `<subtitle/>`</render-title>.
        </if>
        <else>
            Set <raw-title>⧉ ASE: <title/></raw-title>.
            Set <render-title>⧉ ASE: **`<title/>`**</render-title>.
        </else>
    -   Set <raw-title-len/> to the number of characters in the visible
        un-styled text <raw-title/>.
    -   Set <bar/> to the `─` character repeated exactly max(0, 67 - <raw-title-len/>)
        times -- clamped to zero so an over-long title never yields a
        negative count.

    <template>

    ╭────━━━━**(** <render-title/> **)**━━━━────<bar/>┈┈┈┈┈┈┈┈┈┈

    </template>

-   When `<ase-tpl-foot title="<title/>"[ subtitle="<subtitle/>"]/>`
    should be expanded use the following helper placeholders and then
    the following <template/>:

    -   <if condition="<subtitle/> is not empty">
            Set <raw-title>⧉ ASE: <title/>: <subtitle/></raw-title>.
            Set <render-title>⧉ ASE: **`<title/>`**: `<subtitle/>`</render-title>.
        </if>
        <else>
            Set <raw-title>⧉ ASE: <title/></raw-title>.
            Set <render-title>⧉ ASE: **`<title/>`**</render-title>.
        </else>
    -   Set <raw-title-len/> to the number of characters in the visible
        un-styled text <raw-title/>.
    -   Set <bar/> to the `─` character repeated exactly max(0, 67 - <raw-title-len/>)
        times -- clamped to zero so an over-long title never yields a
        negative count.

    <template>

    ╰────━━━━**(** <render-title/> **)**━━━━────<bar/>┈┈┈┈┈┈┈┈┈┈

    </template>

-   When `<ase-tpl-hint level="<level/>"><content/></ase-tpl-hint>`
    should be expanded, first determine whether the hint passes the
    configured guidance level:

    -   Set <emit>false</emit>.
    -   If <ase-guidance-level/> is `minimal` and <level/> is `minimal`,
        set <emit>true</emit>.
    -   If <ase-guidance-level/> is `normal` and <level/> is `minimal`
        or `normal`, set <emit>true</emit>.
    -   If <ase-guidance-level/> is `verbose` and <level/> is `minimal`,
        `normal`, or `verbose`, set <emit>true</emit>.
    -   If <ase-guidance-level/> is empty or not set, treat it as
        `normal` and apply the corresponding decision above.

    Then dispatch on <emit/>:

    <if condition="<emit/> is `true`">
        <template>
        ⧉ **ASE**: ▷ hint [<level/>]: **<content/>**
        </template>
    </if>
    <else>
        This construct is expanded into *nothing*.
        Do not output anything.
    </else>

-   When `<ase-tpl-boxed title="<title/>"[ subtitle="<subtitle/>"]><content/></ase-tpl-boxed>`
    should be expanded use the following helper placeholders and then
    the following <template/>:

    -   <if condition="<subtitle/> is not empty">
            Set <raw-title>⧉ ASE: <title/>: <subtitle/></raw-title>.
            Set <render-title>⧉ ASE: **`<title/>`**: `<subtitle/>`</render-title>.
        </if>
        <else>
            Set <raw-title>⧉ ASE: <title/></raw-title>.
            Set <render-title>⧉ ASE: **`<title/>`**</render-title>.
        </else>
    -   Set <raw-title-len/> to the number of characters in the visible
        un-styled text <raw-title/>.
    -   Set <bar/> to the `─` character repeated exactly max(0, 67 - <raw-title-len/>)
        times -- clamped to zero so an over-long title never yields a negative count.
    -   Pre-wrap every line of <content/> at *96 visible columns* (the box
        width minus the `│ ` prefix, Markdown markup not counted), breaking
        only at word boundaries and never inside an identifier, path, URL,
        or quoted code: the agent tool wraps longer lines *without* the `│ `
        prefix and visibly breaks the box. Indent each continuation line to
        the text column of its first line (e.g. behind a key glyph, bullet,
        or padded label), so gutters stay aligned.
    -   Set <body/> to <content/> with all non-empty lines prefixed with
        `│ ` and all empty lines prefixed with just `│` (so no trailing
        whitespace is produced). Do *not* prefix any line twice -- the
        <content/> itself *MUST* *NOT* contain any `│` prefixes already.

    <template>

    ╭────━━━━**(** <render-title/> **)**━━━━────<bar/>┈┈┈┈┈┈┈┈┈┈
    │
    <body/>
    │
    ╰────━━━━**(** <render-title/> **)**━━━━────<bar/>┈┈┈┈┈┈┈┈┈┈

    </template>

