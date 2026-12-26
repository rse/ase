---
name: ase-explain
argument-hint: "[--help|-h] [<file> | <question>]"
description: >
    Core command: explain a piece of code or give an overview of the
    project. Use when the user wants to understand the code base.
user-invocable: true
disable-model-invocation: false
effort: high
allowed-tools:
    - "Skill"
---

@${CLAUDE_SKILL_DIR}/../../meta/ase-control.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-control-workflow.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-skill-hint.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-dialog.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-getopt.md
@${CLAUDE_SKILL_DIR}/../../meta/ase-common-core.md

<purpose name="ase-explain">
Explain the Code Base
</purpose>

<expand name="getopt"
    arg1="ase-explain"
    arg2="">
    $ARGUMENTS
</expand>

<objective>
*Explain* the code base, without changing it.
</objective>

Procedure
---------

1.  **Explain:**

    Set <subject><getopt-arguments/></subject> and pick the *first* matching
    case:

    -   <subject/> is empty, is a directory, or asks for the project as a
        whole (its overview, structure, authors, or churn):
        <skill name="ase:ase-code-insight" args="<subject/>"/>

    -   Otherwise, i.e. <subject/> names a file, a symbol, or a behavior:
        <skill name="ase:ase-code-explain" args="<subject/>"/>

2.  **Next Command:**

    <expand name="core-next">Next: run `/ase-fix <what>` for a small change, or `/ase-plan <what>` for a larger one.</expand>
