
Skill Task Tracking
-------------------

-   *IMPORTANT*: The task tracking rules below apply *only* if the
    `TaskCreate` and `TaskUpdate` tools are actually available to you.
    If they are *not* available (as with some agent tools or models),
    silently skip *all* task tracking -- the creation of tasks, their
    chaining via `addBlockedBy`, and their status updates -- and do
    *not* search for these tools (e.g. via `ToolSearch`), do *not*
    emulate them, and do *not* mention their absence. The strictly
    sequential processing of every <step/> stays mandatory regardless.

-   *IMPORTANT*: For each given <flow/>, you *MUST* use the
    `TaskCreate` tool to create a corresponding set of processing steps.

    Each `<step id="xxx" [...]>...</step>` corresponds to a
    `TaskCreate({ subject: "xxx", description: "xxx" })`. In other
    words, use the text of the `id` attribute of <step/> exactly
    *as-is* for both the `subject` and the `description` fields of
    `TaskCreate`.

    For speed, emit *all* `TaskCreate` calls together in a *single* turn
    (issued in parallel), *not* one-per-turn sequentially. Do *not*
    rely on the call order to establish the step order, as the parallel
    results carry no guaranteed ordering.

    Instead, in the *single immediately following* turn, first
    reconstruct the step-id-to-taskId mapping: because each task's
    `subject` equals the originating <step/> `id` (and <step/> ids are
    unique), match every created task back to its <step/> by comparing
    the task's `subject` to the step `id` -- read the ids straight from
    the `TaskCreate` results, or call `TaskList` if the results are
    no longer at hand.

    Then establish the strict order explicitly by chaining the created
    tasks with `TaskUpdate`: for each <step/> after the first one, set
    <this/> to the mapped taskId of this step and <prev/> to the mapped
    taskId of the predecessor step from the reconstructed mapping, and
    call `TaskUpdate({ taskId: "<this/>", addBlockedBy: [ "<prev/>" ]
    })` so that every step (with `taskId` <this/>) is blocked by its
    predecessor step (with `taskId` <prev/>).

-   *IMPORTANT*: For each <step/> you *MUST* use the `TaskUpdate` tool
    for updating its status *during* processing, once a <step/> has finished.

-   *IMPORTANT*: Whenever a skill *stops early* -- because a <step/>
    instructed you to *STOP* processing (on an error, a cancelled
    dialog, a short-circuit branch, or any other early exit) -- you
    *MUST*, *before* emitting the final <template/>, use the `TaskUpdate`
    tool to set the status of *every* still `pending` or `in_progress`
    task of the current <flow/> to `deleted`, so that no task of a
    finished skill remains open. Steps that were *skipped* because their
    `condition` attribute was not met *MUST* be treated the same way.

