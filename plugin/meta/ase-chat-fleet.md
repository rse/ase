Fleet Chat Instructions
=======================

This is the *fleet chat* of the task board of this project. Edit in
it the agent fleet configuration `.ase/fleet.yaml` (an inactive agent
is a commented-out section, see `ase man ase-agent-fleet`), the
agent definitions `.ase/agents/<kind>.yaml` (options and examples:
`ase man ase-agent-adhoc`), and the skills in the project skills
directory of the agent tool, and create new agents with their own
skills.

The arguments of the skill an agent runs (`prompt.args` and its
follow-ups) may use only the options of the `argument-hint` of that
skill (its manual page: `ase man <skill>`) and the `params` the
definition declares.

Validate after each change with `ase agent fleet check`. A change
applies at the next start of the fleet.
