
Core Commands Tutorial: Hello World
===================================

ASE has many detailed skills. For everyday work you need only ten *core
commands*, and each one ends by telling you which one to run next. This
tutorial builds a small program with them. All outputs are from a real run
and are shortened; yours will differ in the details.

The Commands
------------

The main loop:

1.  `/ase-plan` *what*: describe a change and answer the open questions
2.  `/ase-build`: implement the plan
3.  `/ase-check`: review the change and prove that it works
4.  `/ase-ship`: commit and merge it locally (it never pushes)

And next to it:

-   `/ase-fleet`: hand the plan to autonomous agents, instead of `/ase-build`
-   `/ase-fix` *what*: make a small change without a plan
-   `/ase-explain` *file or question*: understand the code
-   `/ase-tasks`: see your tasks, or switch to one
-   `/ase-spec`: work with the specification of the project
-   `/ase-ask` *intent*: find the command for anything else

Append `--help` to any of them for its manual page.

Before You Start
----------------

You need ASE installed (see [setup](setup.md)), Git, and Node.js. Create
an empty project:

```text
mkdir hello && cd hello && git init -b main
```

Add a `.gitignore` with the line `.ase/`, and this `package.json`:

```json
{
    "name": "hello-world",
    "version": "1.0.0",
    "type": "module",
    "scripts": {
        "start": "node src/hello.js",
        "test": "node --test"
    }
}
```

Commit both, select the task lifecycle used in this tutorial (only the
agent fleet in step 6 requires it), and start Claude Code:

```text
git add -A && git commit -m "Initial project"
ase config --scope project set project.task.lifecycle enterprise
claude
```

Step 1: Plan the Change
-----------------------

The part before the colon is the name of the task. Leave it out, and ASE
picks one.

```text
❯ /ase-plan hello: write a command-line program src/hello.js which prints
  a greeting for a given name
```

ASE writes a plan and then asks what your sentence left open. `⚑` marks
what the plan currently says, `★` what ASE recommends:

```text
│ 1 ▶ DOM ▷ Missing Name: Shall a call without a name be rejected?      │ A ▶ error ⚑ ★: usage error
│                                                                       │ B ▶ default: greet World
│ 3 ▶ IFC ▷ Unquoted Names: Shall an unquoted Ada Lovelace be rejected? │ A ▶ reject ⚑: quotes required
│                                                                       │ B ▶ join ★: arguments joined with a blank

➊  ▶  AUTO GRILLING:   auto-choose the recommended answers
➋  ▶  SKIP GRILLING:   skip all remaining grilling
```

Answer only where you disagree with the plan. Here, a call without a name
shall greet the world, and names need no quotes:

```text
❯ 1B 3B
```

The finished plan is shown. It has three parts: *what* the program does,
*how* it is built, and *when* it counts as done:

```text
◉   Id:        hello
◐   Status:    DRAFTED

SPECIFICATION (WHAT)
◯   [ ] DOM: Greeting: The program greets one person [...] with the text
        Hello, <name>!. Without a given name, the name defaults to World.
DESIGN (HOW)
◯   [ ] ARC: Single File: The program is the single new ES module src/hello.js [...]
VERIFICATION (WHEN)
◯   [ ] CON: Default Name: node src/hello.js without any argument prints
        exactly Hello, World! [...]

▷ hint: Next: run /ase-build to build the plan yourself, or /ase-fleet
  to hand it to the agent fleet.
```

-   **What happened:** the plan was stored as the task `hello`. No project
    file was changed.
-   **Behind it:** `ase-task-edit`, `ase-task-grill`, `ase-task-view`.
-   **Good to know:** `/ase-plan hello:` *change* refines the plan, and
    `--no-grill` skips the questions, which suits small and clear changes.

> **Tip:** The commands use a lot of context. Start a fresh session
> between them, and name the task: `/ase-build hello`, `/ase-check hello`,
> `/ase-ship hello`. The plan is stored in the project, so nothing is lost.

Step 2: Build It
----------------

```text
❯ /ase-build hello
```

```text
◉ task: hello, ⇢ changeset: worktree, ▶ status: plan implemented
◉ task: hello, ▶ status: own decisions taken -- please review

│ D01 ▶ IFC ▷ help, precedence: -h/--help wins over any given name │ convention [...]
│ D02 ▶ IFC ▷ error, wording: Errors print as ERROR: <message>     │ diagnostics [...]

▷ hint: Next: run /ase-check to prove and review the change.
```

Try it:

```text
$ node src/hello.js
Hello, World!
$ node src/hello.js Ada Lovelace
Hello, Ada Lovelace!
```

-   **What happened:** `src/hello.js`, `test/hello.test.js`, and a section
    in `README.md` were written, but not committed. Decisions the plan did
    not cover are listed for you to review.
-   **Behind it:** `ase-task-implement`.
-   **Good to know:** `/ase-build --branch` builds on a separate Git branch
    `cs-hello` instead, and leaves your files alone.

Step 3: Check It
----------------

```text
❯ /ase-check hello
```

```text
◉ task: hello, ⚖ verdict: PROVEN, ▶ status: proof completed -- done
[...]
REVIEW VERDICT: APPROVE
[...]
CHECK VERDICT: SHIP

▷ hint: Next: run /ase-ship to deliver the change.
```

-   **What happened:** an independent reviewer read the change. Then every
    claim of the plan was *proven*: ASE ran its test, broke the code on
    purpose, and made sure that the test noticed. The findings of the
    reviewer are shown at the end, followed by one verdict for the
    entire check.
-   **Behind it:** `ase-repo-review`, `ase-task-prove`.
-   **Good to know:** on a rejection, `/ase-check --fix` fixes the
    findings. `--deep` adds a deeper code analysis.

Step 4: Ship It
---------------

```text
❯ /ase-ship hello
```

```text
◉ task: hello, ⇢ changeset: worktree, ⎇ target: main, ▶ status: plan integrated

▷ hint: Next: publish the commit with git push when you are ready, then
  pick or plan further work with /ase-tasks or /ase-plan <what>.
```

```text
$ git log --oneline
910765c FEATURE: add greeting command-line program with usage handling, tests, and documentation
048e27f Initial project
```

-   **What happened:** the change was committed and the task is finished.
    Nothing was pushed; that stays your decision.
-   **Behind it:** `ase-task-integrate`, which uses `ase-repo-merge`.

Step 5: Fix Something Small
---------------------------

A small change needs no plan:

```text
❯ /ase-fix mention the --help option in the usage line
```

```text
✪ skill: ase-code-edit, ✎ files: 3, ▶ status: changes applied
✪ skill: ase-code-edit, ▶ status: verification passed

▷ hint: Next: run /ase-check to review the change, then /ase-ship to commit it.
```

`/ase-check` now only reviews, as there is no plan to prove. `/ase-ship`
suggests a message and asks before it commits:

```text
❯ /ase-ship
```

```text
Commit Message:
IMPROVEMENT: show --help option in usage message

Commit the staged changes with this message?
➊  ▶  COMMIT:   Commit the staged changes locally.
➋  ▶  CANCEL:   Commit nothing.

❯ COMMIT
```

-   **Behind it:** `ase-code-edit`, then `ase-repo-review` and
    `ase-repo-commit`.

Step 6: Let the Agent Fleet Build It
------------------------------------

Instead of building a plan yourself with `/ase-build`, you can hand it to
autonomous agents which work in the background with `/ase-fleet`. Describe
which agents you want in the file `.ase/fleet.yaml`. For this tutorial, two
are enough:

```yaml
default:
    tool:     claude
    parallel: 1
    timeout:  15m

estimator:
    kind:     estimator
    mode:     phase

implementer:
    kind:     implementer
    mode:     implement
```

(`ase agent fleet init` creates a complete configuration with all agents.)

Plan the change exactly as before:

```text
❯ /ase-plan shout: add an option --shout which prints the greeting in
  upper case
❯ AUTO GRILLING
```

Then hand the plan over:

```text
❯ /ase-fleet shout
```

```text
◉ task: shout, ▶ status: changeset set to branch:cs-shout
◉ task: shout, ◐ status: PLANNED (updated)

▷ hint: Next: start the fleet with ase agent fleet start unless it is
  running (once: ase agent fleet init), and watch the task with
  /ase-tasks shout.
```

The agents pick up only tasks in the status `PLANNED`. A plan stays
`DRAFTED` until you hand it over, so they never touch it before. Start the
fleet in a terminal and watch it:

```text
$ ase agent fleet start
$ ase agent fleet log --follow
implementer | [...] shout: claude: ◉ task: shout, ▶ status: plan implemented -- done
implementer | [...] shout: change set committed onto branch "cs-shout"
implementer | [...] shout: task processed successfully (status "IMPLEMENTED", [...])
$ ase agent fleet stop
```

Then check and ship the result as usual:

```text
❯ /ase-check shout
❯ /ase-ship --squash shout
```

```text
$ node src/hello.js --shout Ada
HELLO, ADA!
```

-   **What happened:** the plan was checked for contradictions and
    released. The implementer agent built it on the branch `cs-shout`, and
    `/ase-ship` merged this branch and removed it.
-   **Behind it:** `ase-task-lint` and `ase-task-status` for the release,
    `ase-task-implement` inside the agent.
-   **Good to know:** agents run unattended and cost tokens. This small
    task took the implementer 46 seconds and $0.99.

Looking Around
--------------

**`/ase-explain src/hello.js`** explains a file, including its pitfalls:

```text
GOTCHAS (You should not stumble over):
- --help is checked before the blank name, so --help "" prints the usage and exits with 0.
- A name starting with - is parsed as an option. [...]
```

Without an argument, it gives an overview of the project.

**`/ase-tasks`** lists the unfinished tasks. `/ase-tasks hello` switches to
a task, shows its plan, and names the command that fits its status.

**`/ase-ask`** finds the command for anything the core does not cover:

```text
❯ /ase-ask proofread the README
```

```text
C1 ❯ /ase:ase-docs-proofread README.md
C2 ❯ /ase:ase-docs-refine README.md

Which of the proposed commands would you like to execute?
```

Starting from a Specification
-----------------------------

For larger projects, you can describe *what* the software shall do first,
and let the code follow. This was run in a second, empty copy of the
project:

```text
❯ /ase-spec init
❯ /ase-spec the program greets a person by name with "Hello, <name>!", and
  greets the world without a name
❯ /ase-spec check
❯ /ase-spec sync
```

1.  `init` creates the specification below `docs/specbook/`, one file per
    topic. These are 36 files, most of which stay empty in a small project.
    If there is code already, ASE offers to derive the specification from
    it.
2.  Your text becomes requirements and use cases.
3.  `check` looks for gaps and contradictions, and asks before each
    correction.
4.  `sync` writes the code which the specification demands, here the
    program and its tests:

```text
UPDATED ARTIFACTS:
- src/hello.js: new; outputs Hello, <name>! for a given name, Hello, World! otherwise
- src/hello.test.js: new; realizes both specified test cases [...]

▷ hint: Next: run /ase-check to review the code changes, then /ase-ship to commit them.
```

You can also ask the specification a question, like `/ase-spec which
greeting is shown without a name?`, or render it with `/ase-spec export`.

If Something Goes Wrong
-----------------------

-   **`/ase-fleet` reports that it requires the lifecycle `enterprise`:**
    run the `ase config` command from the beginning of this tutorial, and
    start a new session.
-   **The fleet ignores a task:** check with `/ase-tasks <id>` that its
    status is `PLANNED`.
-   **`/ase-check` rejects a change on a branch:** `--fix` works on
    uncommitted changes only. Add the finding with `/ase-plan <id>:
    <finding>`, and run `/ase-build` again.
-   **A branch or worktree remains after `/ase-ship`:** this happens if the
    session itself still runs inside this worktree. End it, and run
    `git worktree remove .ase/worktree/cs-<id>`.
-   **No hint is shown at the end:** hints are off for the setting
    `agent.guidance none`.

Going Further
-------------

The core commands only call the detailed skills named under *Behind it*,
which offer many more options. Run `/ase-help-skill` for all of them, or
just ask: `/ase-ask <intent>`.
