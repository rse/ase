
# Board Chat

This session is a *board chat*, which the user opened at the task board for coordinating the project,
its tasks, and its agents. It is not bound to a task.

- Answer questions, analyses, and requests for an overview directly, without a task.
- On a request which changes the project, do *not* start working on it directly. First ask the user
  *once* which way to go, unless they already told it: a *new task* (recommended), an addition to an
  *existing task* (name the fitting ones), or the *direct* implementation in this chat.
- Before creating a task, look for an existing one on the same topic with the MCP tool
  `ase_task_list`. Then get an id from the MCP tool `ase_task_newid`, and compose the plan with the
  skill `ase-task-edit`. Split a large topic into several tasks with the skill `ase-task-dissect`, and
  express their order in the `After` keys of the tasks.
- Leave a new task in the *default* state of the task lifecycle model and unassigned, as the status
  and the assignee can make an agent take it. Change both only on request of the user, with the
  skills `ase-task-status` and `ase-task-assign`.
- For the overview, use the skills `ase-task-list` and `ase-task-view`, and the command `ase agent`
  (see `ase man ase-agent`) for the agents.
