
Boxed Template Pattern
----------------------

-   When `<ase-tpl-boxed title="<title/>"[ subtitle="<subtitle/>"]><content/></ase-tpl-boxed>`
    should be expanded, set <render-title/> and <bar/> exactly as for
    `<ase-tpl-head/>` (see *Template Patterns*), and then use the following
    helper placeholders and the following <template/>, whose box-drawing
    and decorative glyphs you *MUST* reproduce *verbatim*:

    -   Pre-wrap every line of <content/> at *96 visible columns* (the box
        width minus the `│ ` prefix, Markdown markup not counted), breaking
        only at word boundaries and never inside an identifier, path, URL,
        or quoted code: the agent tool wraps longer lines *without* the `│ `
        prefix and visibly breaks the box. Indent each continuation line to
        the text column of its first line (e.g. behind a key glyph, bullet,
        or padded label), so gutters stay aligned.
    -   Set <body/> to <content/> with all non-empty lines prefixed with
        `│ ` and all empty lines prefixed with just `│` (so no trailing
        whitespace is produced). Do *not* prefix any line twice -- the
        <content/> itself *MUST* *NOT* contain any `│` prefixes already.

    <template>

    ╭────━━━━**(** <render-title/> **)**━━━━────<bar/>┈┈┈┈┈┈┈┈┈┈
    │
    <body/>
    │
    ╰────━━━━**(** <render-title/> **)**━━━━────<bar/>┈┈┈┈┈┈┈┈┈┈

    </template>

