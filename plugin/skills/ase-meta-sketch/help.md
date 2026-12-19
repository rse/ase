
##  NAME

`ase-meta-sketch` - Sketch Concepts in a SketchBook

##  SYNOPSIS

`ase-meta-sketch`
    [`--help`|`-h`]
    [`open`]
    [*uri*]

`ase-meta-sketch`
    `export`
    *uri*
    [*file*]

`ase-meta-sketch`
    `import`
    *uri*
    *file*

`ase-meta-sketch`
    [`--loop`|`-l`]
    `convert`
    *uri*
    [*file*]

##  DESCRIPTION

The `ase-meta-sketch` skill lets you *sketch* concepts together with
the assistant in a book of *SketchBook*, a collection of Excalidraw pages
edited in the browser. You draw in the rich client, and the assistant
*sees* the renderings of all pages of the book, keeps them up-to-date in
its context for the remainder of the session, and never draws into the
pages itself.

A book and its pages are addressed by a *sketchbook URI*
`sk:[//`*shelf*`][/`*book*`][#`*page*`|#`*alias*`]`, where the *shelf*
is `temp` (the default: non-persistent, private to the session),
`project` (persistent, shared by all sessions of the project), `user`
(persistent, shared by all projects), or an explicit shelf id, an omitted
*book* is the book `default`, and the *page* is a page number or a page
alias. An `@` after the page (like `sk://user/foo#3@`) addresses the
optional *attachment* of the page, a PNG or SVG image whose preview is
then the sole content of the page.

The following *operations* exist:

-   `open` [*uri*]: Open a book (creating it if missing), show its URI
    and the URL of its rich client, and keep the renderings of all its
    pages in the context. Added, updated, and removed pages are reported
    whenever the book changes or you refer to it. This is the default
    operation, also when the skill is given just a *uri* or no arguments
    at all, which opens the book `sk://temp/default`.

-   `export` *uri* [*file*]: Export a page as its SVG or PNG rendering,
    a page or (without a page) a whole book as PDF, or the attachment of
    a page into a file, whose extension selects the format.

-   `import` *uri* *file*: Import an SVG or PNG file into a page,
    *irreversibly* replacing its content, or into the attachment of a
    page.

-   `convert` *uri* [*file*]: Convert the hand-drawn sketch of a page
    into a fresh, high-fidelity SVG file with clean geometry, drawn by
    the assistant from scratch and visually checked against the sketch,
    and with `--loop` again on every change of the page.

The skill requires the MCP server of *SketchBook*, installed via `npm
install -g @rse/sketchbook` and hooked into the agent tool via
`sketchbook setup install`. Without it, the skill immediately stops with
an error and this installation hint.

##  OPTIONS

-   `--loop`|`-l`:
    For the operation `convert` only: watch the page after the
    conversion and re-convert it on every change, until the page is
    removed or you ask to stop. This requires a shell and local access
    to the book.

##  ARGUMENTS

-   *uri*:
    The sketchbook URI of the book or page, or one of its short forms
    *book*, *shelf*`/`*book*, `//`*shelf*, or `#`*page*. A missing shelf
    defaults to `temp`, a missing book to `default`, and a missing page
    to `1`, except for `import`, which asks for the page to replace.

-   *file*:
    The file to export into, import from, or convert into. Its extension
    selects the format: `svg`, `png`, or `pdf` for `export`, `svg` or
    `png` for `import`, and `svg` for `convert`. It defaults to
    *book*`-`*page*`.svg` for `export` and `convert`.

##  SCENARIOS

-   You want to sketch a concept by hand and discuss it with the assistant
-   You want to export a page or a whole book as SVG, PNG, or PDF
-   You want to place an existing image onto a page for further sketching
-   You want a hand-drawn sketch turned into a clean SVG diagram

##  EXAMPLES

Open the default book of the session for sketching:

```text
❯ /ase-meta-sketch
```

Open the book `arch` of the project:

```text
❯ /ase-meta-sketch open sk://project/arch
```

Export page 2 of the book `arch` of the project as PNG:

```text
❯ /ase-meta-sketch export sk://project/arch#2 overview.png
```

Export the whole book `arch` of the project as PDF:

```text
❯ /ase-meta-sketch export sk://project/arch arch.pdf
```

Import a diagram into page 3 of the book `arch` of the project:

```text
❯ /ase-meta-sketch import sk://project/arch#3 diagram.svg
```

Convert page 1 of the book `arch` of the project into a clean SVG file,
again on every change of the page:

```text
❯ /ase-meta-sketch --loop convert sk://project/arch#1 arch.svg
```

##  SEE ALSO

[`ase-meta-brainstorm`](../ase-meta-brainstorm/help.md), [`ase-meta-workflow`](../ase-meta-workflow/help.md).
