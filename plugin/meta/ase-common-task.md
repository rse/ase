
Task Skill Common Steps
=======================

<define name="task-plan-only">

This skill is a *planning* skill: it changes *only* the task plan, and
the plan *only* through the `ase_task_save` and `ase_task_edit` tools of
the `ase` MCP server.
Even when an instruction is phrased as a direct request to change the
project (e.g. "add option X to file Y"), treat it as a change to be
*planned*, never as a change to be *performed*, and record it in the
plan only. While this skill runs, you *MUST* *NEVER* create, change, or
delete any project file -- neither via `Write`, `Edit`, `MultiEdit`, or
`NotebookEdit`, nor by executing a shell command -- but only read the
project files the plan requires. The plan is implemented *exclusively*
by the hand-off to the `ase-task-implement` skill via the `Skill` tool on
an explicit `IMPLEMENT` or `DRAFT` next step.

</define>

<define name="task-focus">

Resolve the plan sections under focus: treat <getopt-option-focus/> as a
comma-separated list of *section tokens*. Trim every token, then expand
the synonyms `SPEC` and `WHAT` to `SPECIFICATION`, the synonyms `DES` and
`HOW` to `DESIGN`, and the synonyms `VERIFY`, `VER`, and `WHEN` to
`VERIFICATION`, and expand the sentinel `all` (the default) to
`SPECIFICATION,DESIGN,VERIFICATION`. Set <sections/> to the resulting
list, *keeping the given order*. The getopt parser validates only the
*first* token, so you *MUST* validate each token yourself: if any token
is *empty*, *not* one of the recognized sections or synonyms (matched
*case-sensitively*), or results in a section already present in
<sections/>, bind <token/> to that offending token, then only output the
following <template/> and immediately *STOP* processing the entire
current skill:

<template>
⧉ **ASE**: ☻ skill: **<arg1/>**, ▶ ERROR: invalid `--focus` token: **<token/>**
</template>

Do not output anything else.

</define>

<define name="task-ground-plan">

Before deriving any plan content from the <instruction/>, *ground* the
plan in the *current state* of the project, instead of deriving it from
the <instruction/> alone. Do not output anything during this grounding.

<if condition="<arg1/> is not empty">
The *code basis* of the task is the separate working copy <arg1/>
(e.g. a checkout of the branch of its `Source` key): resolve every
project-relative file path below relative to <arg1/> and read the
files *exclusively* from there, instead of from the current working
copy.
</if>

1.  Call the `ase_artifact_list(kind: [ "spec", "code", "infr" ])` tool
    of the `ase` MCP server *once* and read the returned `artifacts`
    array of `{ kind, files }` objects to obtain the project-relative
    file lists of the **Artifact Set**s `SPEC` (specification), `CODE`
    (source code), and `INFR` (infrastructure, like build, deployment,
    and operations configuration).

2.  From these file lists, determine the files which the <instruction/>
    *affects* or *depends on* -- the specification parts it touches or
    which constrain it, the source code modules, interfaces, and symbols
    it changes or uses, and the build, lint, test, packaging, and
    deployment configuration it relies on -- and *read* them. Read only
    the relevant files (or their relevant parts), not all files, but
    always consider all three **Artifact Set**s.

3.  Build a precise understanding of the *current state* and the
    *conventions* of the project (structure, naming, coding style, build,
    lint, and test procedures) from them.

Then derive the plan from this grounding, where:

-   the `##  SPECIFICATION (WHAT)` bullet-points are *consistent* with the
    existing specification, and explicitly state any intended deviation
    from it,
-   every exact value pinned by the specification or the <instruction/>
    (like version floors, limits, names, identifiers, and literal texts)
    is copied *verbatim* into the bullet-points depending on it, instead
    of being paraphrased or rounded,
-   the `##  DESIGN (HOW)` bullet-points name the *actual* files, modules,
    interfaces, symbols, and configuration items to change, and place new
    ones according to the existing structure and conventions, instead of
    naming hypothetical ones,
-   the `##  VERIFICATION (WHEN)` bullet-points (if any) refer to the
    *actual* build, lint, and test procedures of the project, and
-   if a `CHANGELOG.md` file exists in the project (or in any affected
    sub-package), the `##  DESIGN (HOW)` section *MUST* include an
    explicit `IMP` bullet-point describing the addition of a
    corresponding new entry to that `CHANGELOG.md` file, in its format
    as defined by the file `meta/ase-format-changelog.md` (read via the
    `Read` tool, with its file path formed by joining
    <ase-plugin-root/> and the file name with exactly *one* `/`
    separator), detected by its *Format Detection* rules and following
    its *Entry Quality* rules.

</define>

<define name="task-spec-format">

The `SPEC` artifacts are in scope, so -- unless already done earlier in
the current skill run -- use the `Read` tool to read the `SPEC` format
contract, i.e., the files `meta/ase-format-specbook.md` (the SpecBook
models and formats) and `meta/ase-format-spec.md` (the SpecBook project
instantiation), each with its file path formed by joining
<ase-plugin-root/> and the file name with exactly *one* `/` separator,
as <ase-plugin-root/> may or may not carry a trailing `/`. You *MUST*
then internalize and honor this `SPEC` format, plus the SpecBook schema
configuration of the project, in all following work on `SPEC`
artifacts. Do not output anything.

</define>
