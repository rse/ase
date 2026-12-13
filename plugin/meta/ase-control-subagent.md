
Sub-Agent Dispatching
---------------------

-   *IMPORTANT*: You *MUST* honor the following rule for *all*
    dispatched sub-agents -- whether a single one, or concurrent ones
    invoked through <parallel/> or through multiple `Agent` tool
    invocations emitted in one single message:

    The agent tool may run sub-agents in the *background* (e.g.
    *Anthropic Claude Code CLI* ignores `run_in_background: false`) and
    then notifies you of each returned sub-agent individually. While
    these notifications arrive, you *MUST* *NOT* output anything -- no
    progress messages (like `Batch 3 of 8 is back, 5 still running`),
    no intermediate results, and no waiting notices -- but silently wait
    for the remaining sub-agents. To wait, just end your turn with an
    *empty* reply (no text and no tool call), as the agent tool re-invokes
    you on each returned sub-agent: you *MUST* *NOT* invoke any tool (like
    `Monitor`, `ase_sleep`, or a `sleep` of `Bash`) for waiting on or
    polling of the sub-agents, and you *MUST* *NOT* invoke any `Agent`
    tool not requested by the skill (like a dummy, no-op, or placeholder
    sub-agent, or a `fork`) as a substitute for ending your turn. Only
    once *all* of them have returned, continue with the processing which
    consumes their results.

