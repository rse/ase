
ase-task-edit: Interactive Band Steps
=====================================

<define name="band-check">
The band of `--interactive` is drawn by the function hooks module
of the plugin, which provides the `mcp__ase__ase_task_band` tool
in an interactive terminal only. If <ase-headless/> is `true`, or
this tool is listed neither among your tools nor among your
deferred tools (then do *not* search for it via `ToolSearch`),
this tool does not exist. Otherwise, load the schema of this tool
(if deferred, via `ToolSearch` with the query
`select:mcp__ase__ase_task_band`). If this tool does not exist,
only output the following <template/> and then immediately *STOP*
processing the entire current skill:

<template>
⧉ **ASE**: ☻ skill: **ase-task-edit**, ▶ ERROR: `--interactive` requires the active ASE function hooks in an interactive terminal
</template>
</define>

<define name="band-await">
<if condition="<band-open/> is `false`">
Call the `mcp__ase__ase_task_band(id: "<ase-task-id/>")` tool --
if <getopt-option-focus/> is not equal `all`, additionally with
the argument `sections: "<sections/>"` -- to show the plan in the
band above the prompt, which from now on follows every change of
the plan on its own, and set <band-open>true</band-open>. If its
`text` output field starts with `ERROR: <info/>`, only output the
following <template/> and then immediately *STOP* processing the
entire current skill:

<template>
⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ ERROR: **<info/>**
</template>
</if>

Do *not* show any dialog. Only output the following <template/>,
end the current turn, wait for the user input, and store the
user input in <result/>:

<template>
⧉ **ASE**: ◉ task: **<ase-task-id/>**, ▶ status: **awaiting instruction**
</template>

If <result/>, with any leading and trailing whitespace stripped,
case-insensitively equals `DONE`, `GRILL`, `DRAFT`, `IMPLEMENT`,
or `CANCEL` -- exactly the inputs on which the band closes on its
own -- set <result/> to this upper-case token. Otherwise, set
<result>OTHER: <result/></result>, also for an input which merely
indicates that the user does not want to proceed, as the band
stays open on it.
</define>
