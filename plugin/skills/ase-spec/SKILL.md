---
name: ase-spec
argument-hint: "[--help|-h] [--grill|-g] [init | check [<ref>] | sync [<hint>] | export | <change> | <question>]"
description: >
    Core command: work with the SpecBook-based specification (SPEC) of the
    project: initialize, change, query, check, and export it, and bring the
    code in line with it. Use for the common specification use cases.
user-invocable: true
disable-model-invocation: false
effort: high
allowed-tools:
    - "Skill"
    - "Bash(ase spec init *)"
---

@${CLAUDE_SKILL_DIR}/../../meta/ase-control.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-control-workflow.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-hint.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-dialog.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-getopt.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-core.md

<purpose name="ase-spec">
Work with the Specification
</purpose>

<expand name="getopt"
    arg1="ase-spec"
    arg2="--grill|-g">
    $ARGUMENTS
</expand>

<objective>
*Maintain* the specification of the project, and keep the code in line
with it.
</objective>

Procedure
---------

1.  **Determine Operation:**

    Set <what><getopt-arguments/></what> and <op/> by the *first*
    matching case:

    -   the first word of <what/> is exactly `init`, `check`, `sync`, or
        `export`: set <op/> to this word and remove it from <what/>
    -   <what/> is empty: `check`
    -   <what/> is a question: `question`
    -   otherwise: `change`

    Set <spec-files/> to the files of the `ase_artifact_list(kind: [
    "spec" ])` tool of the `ase` MCP server.

    <if condition="<spec-files/> is empty and <op/> is not `init`">
    Only output the following <template/> and continue with item 3:

    <template>
    ⧉ **ASE**: ☻ skill: **ase-spec**, ▶ ERROR: the project has no specification yet
    </template>
    </if>

2.  **Perform Operation:**

    Set <grill-args></grill-args> (empty), and set it to `--grill ` if
    <getopt-option-grill/> is `true` and <ase-headless/> is not `true`.

    -   If <op/> is `init`:

        1.  Run `ase spec init` and output its result line.

        2.  <if condition="the files of `ase_artifact_list(kind: [ "code" ])` contain source code and <ase-headless/> is not `true`">
            <expand name="custom-dialog">
                Specification: Derive the initial specification from the existing code?
                DERIVE: Fill the specification from the code and documentation.
                EMPTY: Keep the specification empty.
            </expand>

            If <result/> is `DERIVE`, invoke:

            <skill name="ase:ase-sync-reconcile" args="<grill-args/>--source CODE,DOCS --target SPEC"/>
            </if>

    -   If <op/> is `check`:
        <skill name="ase:ase-spec-lint" args="<what/>"/>

    -   If <op/> is `sync`:
        <skill name="ase:ase-sync-reconcile" args="<grill-args/>--source SPEC --target CODE <what/>"/>

    -   If <op/> is `export`:
        <skill name="ase:ase-sync-export"/>

    -   If <op/> is `question`:
        <skill name="ase:ase-spec-activate" args="<what/>"/>

    -   If <op/> is `change`:
        <skill name="ase:ase-spec-edit" args="<grill-args/><what/>"/>

3.  **Next Command:**

    Pick the *first* matching case:

    -   There is no specification yet:
        <expand name="core-next">Next: run `/ase-spec init` to create the specification.</expand>

    -   <op/> is `init`:
        <expand name="core-next">Next: run `/ase-spec <change>` to describe what the software shall do.</expand>

    -   <op/> is `change`:
        <expand name="core-next">Next: run `/ase-spec check` to check the specification, then `/ase-spec sync` to bring the code in line with it.</expand>

    -   <op/> is `check` and findings remain:
        <expand name="core-next">Next: run `/ase-spec <change>` to correct the findings, then `/ase-spec check` again.</expand>

    -   <op/> is `check`:
        <expand name="core-next">Next: run `/ase-spec sync` to bring the code in line, or `/ase-plan <what>` to plan a larger change step by step.</expand>

    -   <op/> is `sync`:
        <expand name="core-next">Next: run `/ase-check` to review the code changes, then `/ase-ship` to commit them.</expand>

    -   Otherwise:
        <expand name="core-next">Next: run `/ase-spec <change>` to change the specification, or `/ase-plan <what>` to plan a change of the code.</expand>
