
ase-task-edit: Problem Resolution Steps
=======================================

<define name="issue-retrieve">
The <candidate/> may be a bare issue identifier (like `P1`,
`T1`, or `<prefix>-P1`) previously produced by
`ase-code-analyze` or `ase-arch-analyze`. Call the
`ase_kv_get(key: "ase-issue-<candidate/>")` tool of the `ase`
MCP server to retrieve the persisted problem description. If the
returned `text` is non-empty:

1.  Set <issue-id><candidate/></issue-id> and
    <instruction><text/></instruction>. If <getopt-task-only/>
    is `true`, set <getopt-task></getopt-task> (empty), as the
    sole token is the issue and not a task id.

2.  If <getopt-task/> is not empty, set
    <ase-task-id><getopt-task/></ase-task-id> and
    <task-origin>task given</task-origin>, and call the
    `ase_task_id(id: "<ase-task-id/>", session:
    "<ase-session-id/>")` tool from the `ase` MCP server to
    switch the task.

3.  Only output the following <template/>:

    <template>
    ⧉ **ASE**: ◉ task: **<ase-task-id/>**, ⇌ issue: **<issue-id/>**, ▶ status: **issue retrieved**
    </template>

Otherwise, keep <instruction/> and <getopt-task/> unchanged, so
they are treated as an instruction resp. as a task id below.
Do not output anything.
</define>

<define name="problem-report">
Investigate and *figure out details* related to the problem of the
<instruction/> and report them with the following <template/>:

<template>
⧉ **ASE**: **PROBLEM CONTEXT**: *<context/>*
<affected-code-excerpt/>
<optional-diagram/>

⧉ **ASE**: **PROBLEM DETAILS**: *<summary/>*
● [...]
● [...]
● [...]
</template>

Hints:

- Give a short one-sentence <context/> of the problem plus a short
  excerpt of the affected code <affected-code-excerpt/>.

- Give a short one-sentence <summary/> of the problem plus *precise*
  but *brief* code processing information to understand the problem.
  Try to keep the number of bullet points (●) in the range of 1-4.

- In case of a *complex context situation* with complex *structure*
  (layout, components, dependencies, etc.), complex *control flow*
  (branching, concurrency, etc.), complex *state machine* (states,
  transitions, etc.), complex *data flow* (actors, messages, etc.), or
  complex *data structure* (classes, entities, relationships, etc.),
  visualize it with an optional diagram <optional-diagram/> by
  building a Mermaid specification <mermaid-spec/> (e.g. `flowchart
  TB`, `stateDiagram-v2`, `sequenceDiagram`, `classDiagram`, or
  `erDiagram`, depending on intent) and rendering it according to
  the *Diagrams* rule of the skill conventions. Omit
  <optional-diagram/> entirely for simple or purely local situations.
</define>
