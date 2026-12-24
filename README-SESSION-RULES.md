# Trial: Load the Shared ASE Rules Once per Session

This branch (`session-rules`, based on upstream 2.2.2) tests a way to get rid of
the `Read .../meta/ase-*.md` lines in Claude Code without `/focus`. Five of the
upstream skills are converted: `ase-task-list`, `ase-task-id`, `ase-task-view`,
`ase-meta-mint`, and `ase-code-lint`.

**Result:** it works in Claude Code. Three commands in a row showed 12 `Read`
lines before and none after, with the same results. The price is about 18,700
additional tokens at the start of every session, even if ASE is not used in it.

## 1. The Problem

Every ASE skill imports shared rule files with lines like this one:

```text
@${CLAUDE_SKILL_DIR}/../../meta/ase-control.md
```

Claude Code loads each file and prints a line for it:

```text
❯ /ase:ase-task-view
  ⎿  Read ../plugin/meta/ase-control.md (97 lines)
  ⎿  Read ../plugin/meta/ase-skill.md (315 lines)
  ⎿  Read ../plugin/meta/ase-skill-hint.md (62 lines)
  ⎿  Read ../plugin/meta/ase-skill-boxing.md (50 lines)
  ⎿  Read ../plugin/meta/ase-getopt.md (179 lines)
```

The lines tell the user nothing, and a skill which calls other skills prints
dozens of them. I found no Claude Code setting which hides only these lines, and
the ASE module (`plugin/mods/`) cannot hide them either.

### With and Without `/focus`

`/focus` is a view of Claude Code. It hides the lines, but the files are still
loaded.

|                                  | Today                  | Today with `/focus`                | This branch           |
| -------------------------------- | ---------------------- | ---------------------------------- | --------------------- |
| `Read` lines of the shared rules | shown                  | hidden                             | do not exist          |
| Other tool calls                 | shown                  | hidden, also outside of ASE        | shown                 |
| Earlier parts of an answer       | shown                  | hidden, only the final answer      | shown                 |
| Who has to do something          | -                      | every user has to know and type it | nobody                |
| Applies to                       | -                      | all work, also in later sessions   | ASE only              |

### Advantages of Solving It in ASE

- Every ASE user gets the clean screen without knowing about `/focus`.
- Tool calls stay visible in other work, where they are useful.
- Later commands of a session get cheaper. Today, Claude Code loaded the three
  largest rule files again with *every* command in my test.

### Measured

Claude Code 2.1.358, Opus 5.6, small throwaway project, list prices:

| Test                                             | Upstream 2.2.2  | This branch     |
| ------------------------------------------------ | --------------- | --------------- |
| `Read` lines, three commands in a terminal       | 12              | 0               |
| Session without ASE ("reply OK"), one run        | $0.15           | $0.30           |
| 1st command, `ase-task-list`, two runs           | $0.20 / $0.20   | $0.43 / $0.35   |
| 2nd command, `ase-task-id`, two runs             | $0.15 / $0.15   | $0.05 / $0.05   |
| 3rd command, `ase-task-view`, two runs           | $0.19 / $0.19   | $0.08 / $0.08   |
| All three commands, two runs                     | $0.54 / $0.54   | $0.56 / $0.47   |
| `ase-code-lint`, then `ase-meta-mint`, one run   | $0.93           | $0.80           |

It pays off from about the third ASE command of a session. A session with no or
one ASE command gets more expensive.

## 2. The Code Changes

### Done in This Branch

1. **New hook command `ase hook session-rules <part>`** (`tool/src/ase-hook.ts`,
   about 70 lines). It outputs ten shared rule files, 48,000 characters in
   total. Claude Code cuts a hook output beyond 10,000 characters to a short
   preview, so the files are packed into six parts below 9,500 characters.

2. **Six new entries in `plugin/hooks/hooks.json`**, one per part. They run at the
   start of a session, after `/clear`, and after `/compact`. They do not run on a
   resume, as the rules are still in the conversation then.

3. **Five skills converted.** The `@` lines are replaced by a short note: the
   rules were loaded at the session start, and only if one is missing, read it
   from `meta/` first. This note is the safety net for all cases in which the
   hook did not run.

### Still Needed for All Skills

1. **Convert the other skills** the same way (75 upstream, plus the core
   commands). A script can do this.

2. **Decide about the rarer files.** About 30 more files are imported with `@`,
   each by only some of the skills. `ase-code-lint` still imports one,
   `ase-skill-findings.md`, and therefore still prints one line. The build could
   copy these files into the skills. An earlier test of copying *all* files
   worked, but cost up to three times as much in long sessions.

3. **Add a build check** which fails if the rules no longer fit into six parts.
   Today this is only written to the log.

4. **Add the entries for Codex CLI and Copilot CLI** (see below), the manual page
   of the new command, and the rule in `AGENTS.md` that new skills use the note.

## 3. Risks

### Claude Code

| Risk                                                | Tested | Result or assessment                                            |
| --------------------------------------------------- | ------ | --------------------------------------------------------------- |
| Rules are cut off by the size limit                 | yes    | all ten files arrive completely                                 |
| Rules are lost after `/compact`                     | yes    | loaded again, the next command works                            |
| Rules are lost or doubled after a resume            | yes    | neither, the next command works                                 |
| A sub-agent calls a skill, but never got the rules  | yes    | it read the files itself, as the note says; correct result      |
| The hook does not run at all                        | yes    | Claude read the files itself; correct result, but slower, the `Read` calls are back, and the opening status lines were missing |
| Skills behave differently                           | partly | four skills gave the same result; `ase-code-lint` reported no visible problem in both, but upstream also counted one hidden `LOW` problem. One or two runs each, no benchmark |
| Every session gets more expensive                   | yes    | about 18,700 tokens more, 9% of a 200,000 token context window  |
| The rules influence work outside of ASE             | no     | possible, as they are always present; they are written for skills only |
| Rule files grow beyond six parts                    | no     | the last rules would be missing; hence the build check          |
| ASE is updated and an old session is resumed        | no     | old rules meet new skills; a version number in the note would solve it |

### Codex CLI and Copilot CLI

**Not tested, as neither is installed. This is a guess based on their public
documentation.** The five converted skills are shared by all tools, but the new
hook entries exist only for Claude Code. So in this branch, the other tools
depend completely on the note.

- **Overall guess:** the skills keep working, because the model reads the files
  as told. The main risk is a model which believes the first sentence of the note
  ("already loaded") and skips the rules. The skill would then run with wrong or
  missing formatting and option handling. **Do not release this branch for the
  other tools without adding their hooks and testing them.**

- **`${CLAUDE_SKILL_DIR}`:** the note needs this path, just like the `@` lines
  today. If a tool does not replace it, finding the files is as hard as before.

- **Codex CLI:** probably solvable.
  - It has the same session events, including the one after compaction.
  - Hook output is limited to about 2,500 tokens by default, so each of the six
    entries should set a higher `additionalContextLimit`.
  - New hooks have to be reviewed and trusted by the user before they run. Until
    then, only the note helps.

- **Copilot CLI:** riskier.
  - The size is no problem, its limit is 10 MiB.
  - `sessionStart` is documented for new and resumed sessions only, not for
    compaction. After a compaction, the rules could be gone, and only the note
    would help.
  - Resuming would load the rules a second time, unless the hook command
    prevents it.

- **Alternative without this risk:** keep the `@` lines in the sources and convert
  the skills only in the build for Claude Code. The other tools would then not
  change at all, but there would be two variants of each skill.

## Recommendation

Technically it is ready to be proposed upstream as an idea, not as a finished
change. Before that:

1. Decide whether 18,700 tokens in every session are acceptable. This is the
   main argument against it. Loading only `ase-control.md`, `ase-skill.md`, and
   `ase-getopt.md`, which nearly every skill needs, would save about 40% of it,
   but some `Read` lines would remain.
2. Prefer the build variant for Claude Code only, unless somebody can test Codex
   CLI and Copilot CLI.
3. Convert all skills and run the benchmark before and after.
