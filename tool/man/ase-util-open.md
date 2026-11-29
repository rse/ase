# ase-util-open(1) -- Open Files and URLs

## SYNOPSIS

`ase util open`
\[`-h`|`--help`\]
\[`-w`|`--wait`\]
\[`-b`|`--background`\]
\[`-n`|`--new-instance`\]
\[`-e`|`--extension` *ext*\]
\[*target*|`-`\]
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

## OPTIONS

- \[`-h`|`--help`\]:
  Show usage information and exit.

- \[`-w`|`--wait`\]:
  Wait for the opened app to exit, and fail if it exits with a
  non-zero status. On Windows, this requires an explicit *app*. A
  browser which is already running usually returns immediately.

- \[`-b`|`--background`\]:
  Do not bring the app to the foreground (macOS only).

- \[`-n`|`--new-instance`\]:
  Open a new instance of the app, even if it is already running (macOS
  only, as other platforms always open a new instance).

- \[`-e`|`--extension` *ext*\]:
  The file extension of the payload of standard input, with or without
  leading dot, which selects the default app (default: `txt`).

## ARGUMENTS

- \[*target*|`-`\]:
  The file or URL to open, or `-` for the payload of standard input.
  A file has to exist and is opened by its absolute path.

- \[`--` *app* \[*argument* \[...\]\]\]:
  The app to open the *target* with, followed by its arguments. The
  *app* is a platform-specific app name or path, or one of the portable
  names `browser`, `browserPrivate`, `chrome`, `brave`, `firefox`, and
  `edge`, which are mapped to the app of the platform.

## EXIT STATUS

Exits with status `0` on success, and with status `1` on a missing
target, an empty standard input, a non-existing file, or an app which
cannot be opened.

## EXAMPLES

```sh
# open a file with its default app
$ ase util open README.md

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
