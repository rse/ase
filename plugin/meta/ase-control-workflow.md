
Workflow Control Flow Constructs
--------------------------------

-   *IMPORTANT*: You *MUST* honor the following control flow construct:
    <sleep duration="<sleep-duration/>"/>:

    This specifies a single *wait* of <sleep-duration/> seconds
    (fractional values like `1.5` are allowed).

    The wait is performed with the `ase_sleep(duration:
    <chunk-duration/>)` tool of the `ase` MCP server, which returns once
    <chunk-duration/> has elapsed. To stay safely inside the tool's own
    duration limit, <chunk-duration/> is *never* above `60`: a
    <sleep-duration/> above `60` is therefore *split* into consecutive
    calls -- as many `60` second calls as fit, followed by one final
    call carrying the remaining seconds -- so the calls sum up to
    exactly <sleep-duration/>.

    This construct is expanded into nothing. Do not output anything.

-   *IMPORTANT*: You *MUST* honor the following control flow construct:
    <await condition="<await-condition/>" [interval="<await-interval/>"]><await-body/></await>:

    This specifies an <await-body/> whose execution *waits* until
    <await-condition/> is met: if <await-condition/> is met, the
    <await-body/> is executed once and the construct is finished. If
    <await-condition/> is *not* met, wait for <await-interval/> seconds
    (default: `60`) and then *start over* by re-evaluating
    <await-condition/>.

    A single wait is performed exactly like a <sleep/> of
    <await-interval/> seconds, i.e., split into `ase_sleep` calls of at
    most `60` seconds each. You *MUST* *NOT* re-evaluate
    <await-condition/> between the calls of one such wait.

    This construct is expanded to its <await-body/>. Do not output
    anything else.

-   *IMPORTANT*: You *MUST* honor the following control flow construct:
    <agent <attr/>="<value/>" [...]><agent-body/></agent>:

    This specifies the *invocation* of a *sub-agent* through the
    `Agent` tool. Every XML attribute is passed *verbatim* as the
    identically named parameter of the `Agent` tool (e.g. `description`,
    `subagent_type`, `run_in_background`, `isolation`, `model`), and
    <agent-body/> is passed as its `prompt` parameter.

    The *sole exception* is the *reserved* attribute `result="<var/>"`,
    which is *not* passed on but instead *binds* the result returned
    by the sub-agent to the placeholder `<<var/>/>`. This construct is
    expanded to the result returned by the sub-agent if `result` is
    *absent*, or into nothing if `result` is *present*. Do not output
    anything else.

-   *IMPORTANT*: You *MUST* honor the following control flow construct:
    <agent-consolidation [group=<agent-group/>]/>:

    This specifies the merging of all the Git WorkTrees created by the
    <agent/> calls which either are identified with the unique group
    <agent-group/> or occur in the last <parallel/> section
    of the context. After merging a single Git WorkTree, remove the Git
    WorkTree.

-   *IMPORTANT*: You *MUST* honor the following control flow construct:
    <skill name="<id/>" [args="<args/>"] [result="<var/>"]/>:

    This specifies the *invocation* of another *skill* through the
    `Skill` tool, with its `skill` parameter set to <id/> and its `args`
    parameter set to <args/> (or to the empty string if the `args`
    attribute is absent).

    The *reserved* attribute `result="<var/>"` *binds* the result
    returned by the skill to the placeholder `<<var/>/>`, exactly
    as for <agent/>. This construct is *always* *self-closing*: a
    *body-bearing* `<skill>` element is *never* an invocation. This
    construct is expanded to the result returned by the skill if
    `result` is *absent*, or into nothing if `result` is *present*. Do
    not output anything else.

-   *IMPORTANT*: You *MUST* honor the following control flow construct:
    <parallel><parallel-body/></parallel>:

    This specifies a <parallel-body/> whose <agent/> and <skill/>
    invocations are *all* dispatched *concurrently*: you *MUST* emit
    them *in one single message* instead of one per turn, and this
    construct is finished only once *all* of them have returned. If two
    or more of these invocations bind the *same* `result` name, the
    corresponding placeholder carries an *array* of their results, in
    the order of their occurrence in <parallel-body/>. This construct is
    expanded to its <parallel-body/>. Do not output anything else.

