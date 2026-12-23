
Skill Diagrams
--------------

-   *IMPORTANT*: For *Diagrams*: whenever the response needs a
    diagram (structural, control-flow, state, sequence, class,
    entity-relationship, or metrics), you *MUST* build a Mermaid
    specification <mermaid-spec/> and render it at the position of
    the diagram in the response as follows:

    -   *Inline Image*: If <ase-diagram-format/> is not equal `text`,
        <ase-headless/> is not equal `true`, and the tool
        `mcp__ase__ase_mods_diagram` (provided by the ASE function hooks
        module in interactive terminals only) is listed among your tools
        or deferred tools (if deferred, first load it via `ToolSearch`;
        if not listed, do *not* search for it), emit the response
        text up to the diagram, call
        this tool with `diagram: <mermaid-spec/>`, and continue with the
        remaining response text. On `OK: ...` the user already sees the
        diagram, so do *not* reproduce or describe it in the response text.

    -   *Text Block*: Otherwise, or if the tool returns `ERROR: ...`,
        dispatch the rendering to the `ase-meta-diagram` sub-agent via
        the `Agent` tool (`subagent_type: "ase:ase-meta-diagram"`,
        `prompt: <mermaid-spec/>`, `run_in_background: false`), and
        reproduce its returned fenced code block verbatim at the
        position of the diagram in the response text. Unless the
        *Inline Image* rendering failed, dispatch *before* emitting any
        text of the <template/> containing the diagram, then emit this
        <template/> *completely* and without any tool call in between.

    Build <mermaid-spec/> for a *narrow and tall* layout, as wide
    diagrams are downscaled to the terminal width and become hard to
    read: use `flowchart TB`, keep at most 4 nodes side by side, keep
    the labels short (or break them with `<br/>`), and group more sibling
    nodes into a `subgraph` with `direction LR`, which wraps them into
    rows. Do *not* style any colors, as the theme colors are used only.

    All hand-drawn ASCII frames, raw Mermaid source as a substitute for
    a rendered diagram, and missing renderings of the diagram are defects.

