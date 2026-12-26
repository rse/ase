---
name: optimizer
argument-hint: "[--id|-i <id>] <context>"
description: >
    Resolve problems.
user-invocable: true
disable-model-invocation: false
allowed-tools:
    - "Bash(ase util meta *)"
---

!`ase util meta control control-workflow control-subagent control-worktree`
!`ase util meta skill skill-tracking`
!`ase util meta getopt`

<purpose name="optimizer">
Analyze and Resolve Source Code Problems
</purpose>

<expand name="getopt"
    arg1="optimizer"
    arg2="--id|-i=optimizer">
    $ARGUMENTS
</expand>

Set <id><getopt-option-id/></id>.

<flow>

1.  <step id="STEP 1: Analyze Code">

    <agent description="Analyze Code"
        subagent_type="general-purpose"
        run_in_background=false>

        Run <skill name="ase:ase-code-analyze" args="--prefix <id/> <getopt-arguments/>"/>

    </agent>

    </step>

2.  <step id="STEP 2: Resolve Code Problems">

    <parallel>

    For each `P<n/>` in the result set, in ascending order:

    1.  Call the Agent:

        <agent description="Resolve P<n/>"
            subagent_type="general-purpose"
            isolation="worktree"
            run_in_background=true>

            1.  Run <skill name="ase:ase-task-edit" args="--next DONE <id/>-P<n/>: <id/>-P<n/>"/>

            2.  Run <skill name="ase:ase-task-implement" args="<id/>-P<n/>"/>

            3.  Run <skill name="ase:ase-task-delete" args="<id/>-P<n/>"/>

        </agent>

    </parallel>

    </step>

3.  <step id="STEP 3: Result Consolidation">

    <agent-consolidation/>

    </step>

</flow>

