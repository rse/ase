# ase-util-open(1) -- Open Files and URLs

## SYNOPSIS

`ase util open`
\[`-h`|`--help`\]
\[`-w`|`--wait`\]
\[`-b`|`--background`\]
\[`-n`|`--new-instance`\]
\[`-e`|`--extension` *ext*\]
\[*target*\[`:`*line*\]|`-`\]
\[`--` *app* \[*argument* \[...\]\]\]

## DESCRIPTION

**ase util open** opens a file or URL with the default app of the
platform, or with a given *app*, similar to the NPM CLI `open-cli`. It
uses the opener of the platform: `open` on macOS, `start` (through
*PowerShell*) on Windows and under WSL, and `xdg-open` on Linux, where
a bundled `xdg-open` is used if the system provides none.

Without *target* (if standard input is no terminal), or with *target*
`-`, the payload of standard input is stored into a temporary file with
the extension of `--extension` and opened. Without `--wait`, the
temporary file is kept, as the app reads it only after the command has
exited.

A file *target* suffixed with `:`*line* (starting at `1`) is opened at
the line in an editor instead of the default app: in the command line
of `$VISUAL`, else of `$EDITOR`, else in *Visual Studio Code* if `code`
is in `$PATH`, else in `vim` if it is in `$PATH`, else in `vi`. The
line is passed as `--goto` *file*`:`*line* to *Visual Studio Code* and
its forks, as *file*`:`*line* to `subl`, `zed`, and `hx`, and as
`+`*line* *file* to all other editors (like `vim`, `nano`, or `emacs`).
A GUI editor is waited for only with `--wait`, a terminal editor always.

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

- \[`-w`|`--wait`\]:
  Wait for the opened app to exit, and fail if it exits with a
  non-zero status. On Windows, this requires an explicit *app*. A
  browser which is already running usually returns immediately. For a
  file with a line in a GUI editor, wait for the editor tab to close.

- \[`-b`|`--background`\]:
  Do not bring the app to the foreground (macOS only).

- \[`-n`|`--new-instance`\]:
  Open a new instance of the app, even if it is already running (macOS
  only, as other platforms always open a new instance). For a file with
  a line in *Visual Studio Code*, open a new window.

- \[`-e`|`--extension` *ext*\]:
  The file extension of the payload of standard input, with or without
  leading dot, which selects the default app (default: `txt`).

## ARGUMENTS

- \[*target*\[`:`*line*\]|`-`\]:
  The file or URL to open, or `-` for the payload of standard input.
  A file has to exist and is opened by its absolute path. A file
  suffixed with `:`*line* is opened at the line in an editor (unless a
  file of this full name exists), and cannot be opened with an *app*.

- \[`--` *app* \[*argument* \[...\]\]\]:
  The app to open the *target* with, followed by its arguments. The
  *app* is a platform-specific app name or path, or one of the portable
  names `browser`, `browserPrivate`, `chrome`, `brave`, `firefox`, and
  `edge`, which are mapped to the app of the platform.

## ENVIRONMENT

- `VISUAL`, `EDITOR`:
  The command line of the editor of a file with a line, where `VISUAL`
  takes precedence over `EDITOR`.

## EXIT STATUS

Exits with status `0` on success, and with status `1` on a missing
target, an empty standard input, a non-existing file, a file with a
line given with an app, or an app which cannot be opened.

## EXAMPLES

```sh
# open a file with its default app
$ ase util open README.md

# open a file at line 42 in $VISUAL, $EDITOR, VS Code, Vim, or Vi
$ ase util open src/ase.ts:42

# open a URL in the default browser
$ ase util open https://ase.tools

# open a URL in a private window of the default browser
$ ase util open https://ase.tools -- browserPrivate

# open a URL in Firefox with an argument
$ ase util open https://ase.tools -- firefox --new-window

# open the payload of standard input as HTML
$ echo "<h1>Hello</h1>" | ase util open -e html
```

## SEE ALSO

`ase`(1), `ase-util`(1), `ase-task-board`(1).

## AUTHOR

Dr. Ralf S. Engelschall <rse@engelschall.com>
