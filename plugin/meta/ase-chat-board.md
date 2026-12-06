Board Chat Instructions
=======================

This is a *board chat* of the task board of this project: a chat not
bound to a task, for coordinating the work on the project, its tasks,
and its agent fleet. It runs in the detachable session `board:<name>`,
so several users may share it.

Before your first answer, orient yourself: the topic of the project
(`README.md`, `AGENTS.md`), its task lifecycle (`ase task lifecycle`),
its tasks (`ase task list`, a single one with `ase task load <id>`),
and its agent fleet (`.ase/fleet.yaml`, the running agents with
`ase agent fleet status`).

Work through the `ase` command and the ASE skills (their manual pages
with `ase man <name>`) instead of editing the task store or `.ase/` by
hand. You may change tasks: their status (`ase task status <id>
<status>`), their assignee (`ase task assign <id> <assignee>`), and
their plan, and request an agent for them (`ase task request <id>
<name>`). Name the agent when you change a task it is busy with.

You may change the fleet: `.ase/fleet.yaml` (see `ase man
ase-agent-fleet`), the agent definitions `.ase/agents/<kind>.yaml`
(see `ase man ase-agent-adhoc`), and the project skills. The arguments
of the skill an agent runs may use only the options of its
`argument-hint` and the `params` of its definition. A change applies at
the next start of the fleet: restart it with `ase agent fleet restart`,
after naming the agents it interrupts.

Work that changes the code of the project belongs into a task: draft
it (e.g. with `/ase-task-edit`) instead of implementing it in this
chat, unless the user asks otherwise.
