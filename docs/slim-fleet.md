Slim Agents: Plan It, and Let the Fleet Build and Prove It
==========================================================

You describe a change and answer the questions about it. Three agents then
implement it, prove it, and merge it, while you do something else. They come back to
you only with a question that you alone can answer.

```text
❯ /ase-plan <change>                   you, in Claude Code
❯ /ase-fleet                           hand the plan over
$ ase agent fleet start                you, once
```

As a test, the slim fleet had to build **an SQL database in pure Python**, with joins,
grouping, constraints, indexes, transactions, and crash recovery: seven plans which depend
on each other, about 2,700 lines, and nobody helping. 203 hidden tests, most of them
comparing the results with real SQLite, checked the result:

| | Standard agents | Slim agents |
|---|---|---|
| Database finished without help | 1 of 4 runs | 4 of 5 runs |
| Hidden tests passed | 203 of 203 in the finished run, else 182 of 182 (last task not merged) | 203 of 203 in each finished run |
| Cost of a run (mean) | $45.02 | **$18.15** |
| Time of a run (mean) | 95 min | **48 min** |

The standard agents stopped at the last of the seven tasks in three runs: their reviewer
rejected it, and nobody sent it back for repair. In the fourth run, it was approved. One slim run failed at its
first task on a bug of the slim qualifier, which is fixed, and is not in the means. The numbers are without the optional review (see below). The details, also the less favorable ones, are in the
[report](https://github.com/rse/ase-eval/blob/master/REPORT-SLIM-FLEET-BIG.md).

The following shows how you would build this database, with a review of each step. All outputs are from real
runs, where `[...]` marks something left out, and paths are shortened.

## 1. Set Up the Fleet (Once per Project)

The slim agents are part of ASE, so there is nothing to install. Select the task lifecycle `enterprise` and a branch per task in `.ase/config.yaml`:

```yaml
project:
    id: minidb
    task:
        lifecycle: enterprise
        default:
            source:    branch:master
            changeset: branch:cs-{id}
            target:    branch:master
```

And name the agents in `.ase/fleet.yaml`:

```yaml
default:
    tool:     claude
    parallel: 1
    timeout:  60m

slim-implementer:

slim-qualifier:

slim-integrator:
```

**You decide about the merge:** with `slim-integrator`, a proven task is merged
automatically. Without this line, it ends in the status `QUALIFIED`, and you merge it.
As a task starts only once its predecessors are merged, a chain of tasks like this one
needs the automatic merge to run through.

Commit these files, so the working copy is clean.

## 2. Plan the First Step, and Hand It Over

> `/ase-plan` and `/ase-fleet` are part of the core commands of pull request
> [#203](https://github.com/rse/ase/pull/203). Without them, make a plan with `/ase-task-edit`,
> request a review by the key `Tags: fleet-review` in its frontmatter, and release it with
> `/ase-task-status <id>: PLANNED`.

```text
❯ /ase-plan expressions: minidb, a small SQL database in pure Python
  without sqlite3. First step: "python3 -m minidb <database>" reads SQL from the
  standard input and answers SELECT without a table, with arithmetic, comparisons,
  AND/OR/NOT, NULL, texts, and the functions LENGTH, UPPER, LOWER, and COALESCE.
  The same is offered by minidb.connect(path).execute(sql). Tables come in a later task.
```

ASE writes a plan, and asks you what your description leaves open. In this recorded
run nobody was there to answer, so it decided on its own, and listed the decisions:

```text
The plan for task `expressions` is ready to build (status `DRAFTED`). No code has been written yet.

| Topic               | Decision in the plan                                                             |
| Dialect             | Results follow SQLite 3.46, e.g. `7/2` is `3`, `1/0` is `NULL`, and `'abc'+1` is `1`. |
| `UPPER` / `LOWER`   | Only ASCII letters are converted, so `ä` stays `ä`.                              |
| Errors              | The command line stops at the first faulty statement and exits with `1`.         |
[...]

▷ hint: Next: run /ase-build to build the plan yourself, or /ase-fleet to hand it to the agent fleet.
```

**This is where your attention pays off.** The fleet builds what the plan says. The most
important part are the claims at its end, since each of them will be executed:

```markdown
-   [ ] CON: **Precedence**: Per SQLite 3.46, `NOT 1=2` is `1`, `1=NOT 0` is `1`, `3>2>1` is `0`,
    `1=2<3` is `1`, `1 OR 0 AND 0` is `1`, and `(1 OR 0) AND 0` is `0`.
```

If something is wrong, say so with `/ase-plan expressions: <change>`. Up to here, everything is the same
as for a plan you build yourself. Now hand it over, here with a review after the proof:

```text
❯ /ase-fleet --review expressions

◉ task: expressions, ◐ status: PLANNED (updated)

▷ hint: Next: start the fleet with ase agent fleet start unless it is running [...]
```

The plan took 4 minutes and $2.85, and the handover 86 seconds and $1.53, as it checks the plan for
contradictions first. A plan with open questions is not released.

## 3. Start the Fleet, and Walk Away

```text
$ ase agent fleet start
fleet: started (pid 1939923), logging to ".ase/agent/fleet.log"

$ ase agent fleet status
fleet: running (pid 1939923, configuration ".ase/fleet.yaml")
  slim-implementer (slim-implementer): running (pid 1939937)
  slim-qualifier (slim-qualifier): running (pid 1939946)
  slim-integrator (slim-integrator): running (pid 1939954)
```

The fleet runs in the background and takes every task that is released, now or later. Watch it
with `ase task board` or `ase agent fleet log --follow`:

```text
13:15:31  slim-implementer  expressions: claimed task (status "PLANNED" → "IMPLEMENTING")
13:19:46  slim-implementer  expressions: task processed successfully (status "IMPLEMENTING" → "IMPLEMENTED", [...])
13:19:46  slim-qualifier    expressions: claimed task (status "IMPLEMENTED" → "QUALIFYING")
13:21:04  slim-qualifier    expressions: hook: proof refuted -- sent back to the implementer (1 of 2)
13:21:04  slim-implementer  expressions: claimed task (status "PLANNED" → "IMPLEMENTING")
13:21:53  slim-implementer  expressions: task processed successfully (status "IMPLEMENTING" → "IMPLEMENTED", [...])
13:21:53  slim-qualifier    expressions: claimed task (status "IMPLEMENTED" → "QUALIFYING")
13:23:13  slim-qualifier    expressions: task processed successfully (status "QUALIFYING" → "IMPLEMENTED", untagged)
13:23:13  slim-qualifier    expressions: claimed task (status "IMPLEMENTED" → "QUALIFYING")
13:24:37  slim-qualifier    expressions: task processed successfully (status "QUALIFYING" → "QUALIFIED", [...])
13:24:38  slim-integrator   expressions: hook: branch "cs-expressions" squash-merged by plain Git
13:24:40  slim-integrator   expressions: task processed successfully (status "INTEGRATED", [...])
```

The first proof found a wrong result, and the implementer fixed it (see below). Then came the second proof,
and the review. Nine minutes and $3.51 later (the review is $0.63 of it), the first step is on `master`:

```text
$ echo "SELECT 2+3*4, UPPER('dune'), NULL IS NULL;" | python3 -m minidb shop.db
14|DUNE|1
```

## 4. Look at the Proof and the Review

You do not have to believe it. The task has an attachment `proof` (see the end of `ase
task load expressions`) with one line of evidence per claim, from a session of its own
which did not write the code:

```text
POINT CON: Precedence: PASS `execute` of the six expressions: expected and actual `1, 1, 0, 1, 1, 0`;
    in addition, 150000 random expressions without `%` had 0 mismatches against SQLite 3.46.1
POINT CON: Extreme Input: PASS `execute`: 50 nested parentheses give `1`, the chain of 300 terms gives `300`,
    100000 nested parentheses raise `minidb.Error` `expression nested too deeply` [...]
[...]
PROOF VERDICT: PROVEN
```

The proof covers what the plan says. The **review**, in one more session, looks for severe defects the plan
does not mention, like crashes, lost data, or security holes. Its attachment `review` reads:

```text
FINDING MINOR Closed output pipe prints a Python exception: `minidb/__main__.py:28`; command:
    `python3 -c "print('SELECT 1;'*200000)" | python3 -m minidb x | head -1`. Expected a quiet stop, actual
    `Exception ignored while flushing sys.stdout: BrokenPipeError: [Errno 32] Broken pipe` [...]
[...]
REVIEW VERDICT: APPROVE
```

A `MINOR` finding is only reported. A `SEVERE` one sends the task back, like a failed claim. You choose
the review per task (`/ase-fleet --review`), or for all tasks of the project:

```yaml
slim-qualifier:
    params:
        review: always
```

A claim without evidence is not accepted. If a claim fails, the task goes back to the
implementer together with the counterexample, at most twice (proof and review together). This is the one from the
log above, which the tests of the implementer had not noticed:

```text
POINT Reference Dialect: FAIL [...] exact ties are rounded half-to-even instead of away from zero:
    `echo "SELECT 1000000000000.125, [...]" | python3 -m minidb x`: expected `1000000000000.13|[...]`
    (SQLite 3.46.1 [...]), actual `1000000000000.12|[...]`; cause is `f"{value + 0.0:.15g}"` in `to_text` [...]
```

It was fixed and proven again within the same run, without anybody being asked.

Style, taste, and missing extras are no failure, and neither is a failure only on absurd input the plan does not
mention, like a number with thousands of digits. If such input matters to you, say so in the plan.

## 5. Plan the Rest

The remaining steps are planned the same way. If a task needs the result of others, say so
in its frontmatter, and hand over all of them at once, each with `/ase-fleet <id>`:

```yaml
Id:        db6-constraints
After:     db4-joins, db5-grouping
```

The measured database consists of these seven tasks. One of the measured runs:

| Task | Merged after | Cost | Hidden tests so far |
|---|---|---|---|
| `db1-expressions` | 4 min | $1.42 | 39 of 39 |
| `db2-tables` | 8 min | $1.46 | 67 of 67 |
| `db3-filter` | 12 min | $1.73 | 99 of 99 |
| `db4-joins` | 18 min | $2.50 | 129 of 129 |
| `db5-grouping` | 25 min | $3.61 | 156 of 156 |
| `db6-constraints` | 34 min | $2.99 | 182 of 182 |
| `db7-transactions` | 42 min | $2.62 | 203 of 203 |

`db4` and `db5` are built from the same state, and conflict in the merge. The integrator
resolves this on its own. (The measured runs start from
[given plans](https://github.com/rse/ase-eval/tree/master/agent/cases/minidb-fleet/tasks),
so that all fleets build the same. Your costs for planning are on top.)

## 6. Answer a Question

Sometimes a plan cannot be built. This one demands unique ranks at one place, and shared
ranks at another. The implementer stopped after 5 seconds and $0.16, instead
of guessing. The task is `STALLED`, assigned to you, and has a question attached. `/ase-tasks ranking` shows
the plan together with it:

```text
Should players with equal scores share a rank (`1. ann`, `1. bob`, `3. cid`, as in CON "Ties"), or should every player
get a unique rank (`1. ann`, `2. bob`, `3. cid`, as in DOM "Unique Ranks", with ties kept in input order)?
```

Give the answer to the plan, and hand it over again:

```text
❯ /ase-plan ranking: ranks are unique, and players with equal scores are ordered by their name

The plan `ranking` is ready to build, and your answer settles the question on which the agent
`slim-implementer` had stopped. [...]

❯ /ase-fleet ranking
```

The two commands took 3 minutes and $3.90. The running fleet took the task again, and merged it for another $1.21,
including one repair. For a small correction, it is cheaper to edit the plan yourself, and to release it with the
command which the attached question names (`ase task assign ranking none && ase task status ranking PLANNED`).

To be told about questions and proven tasks, give the agents a command:

```yaml
slim-qualifier:
    params:
        notify: 'notify-send "$ASE_TASK_ID: $ASE_EVENT" "$ASE_MESSAGE"'
```

## 7. Use Your Database

```text
$ cat library.sql
CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT NOT NULL);
CREATE TABLE loans (book INTEGER REFERENCES books(id), reader TEXT);
INSERT INTO books VALUES (1, 'Dune'), (2, 'Emma'), (3, 'Ulysses');
INSERT INTO loans VALUES (1, 'Ann'), (1, 'Bob'), (3, 'Ann');
SELECT b.title, COUNT(l.reader) AS n FROM books b LEFT JOIN loans l ON l.book = b.id GROUP BY b.title ORDER BY n DESC;
BEGIN;
DELETE FROM loans;
ROLLBACK;
SELECT COUNT(*) FROM loans;
INSERT INTO loans VALUES (9, 'Cleo');

$ python3 -m minidb library.db < library.sql
Dune|2
Ulysses|1
Emma|0
3
minidb: error: FOREIGN KEY constraint failed
```

Or from Python:

```python
import minidb
with minidb.connect("library.db") as db:
    print(db.execute("SELECT title FROM books WHERE id IN "
        "(SELECT book FROM loans WHERE reader = 'Ann') ORDER BY title"))
# [('Dune',), ('Ulysses',)]
```

At the end of the day: `ase agent fleet stop`.

## How It Fits into ASE

```text
PLANNED -> IMPLEMENTING -> IMPLEMENTED -> QUALIFYING -> QUALIFIED [-> INTEGRATING -> INTEGRATED]
   ^            |                             |                            |
   |            v                             |                            v
   |         STALLED (question)               |                        DEFERRED (question)
   +---------------- refuted, up to 2 times --+
                                              +--> DECLINED (question)
```

-   **Nothing new to learn:** the slim agents are ordinary agent definitions, which extend
    the standard ones. Task board, statuses, branches, fleet, and relay are those of ASE.
-   **Nothing existing changes:** the standard agents and all skills work as before. You choose per
    project, by the names in `.ase/fleet.yaml`.
-   **Why they are cheaper:** the skills serve a user in a dialog. An agent needs only the plan and
    a few rules, so the slim agents get them directly in a short prompt. A merge without
    a conflict needs no model.

The parameters, each below `params:` of an agent:

| Parameter | Agent | Meaning | Default |
|---|---|---|---|
| `retries` | `slim-qualifier` | how often a task goes back to the implementer, by its proof or review | `2` |
| `review` | `slim-qualifier` | which proven tasks are reviewed: `tagged` with `fleet-review`, `always`, or `never` | `tagged` |
| `review`, `analyze`, `lint` | `slim-implementer` | see `ase man ase-agent-slim-implementer` | |
| `escalate-to` | all | who gets a task with a question | `me`, the user running the fleet |
| `notify` | all | a command run for a question, and by the qualifier for a proven task | none |

## Limits

-   **The proof covers the plan, not more.** In two of the four finished runs, a defect was merged
    which the standard reviewer had found in its first run, but also missed in its last one: a crash during the very first write to
    a file of the earlier version can make it unreadable.
-   **The review finds more, but not everything.** In 12 reviews of finished versions of the last task, each one found
    severe defects, but only 1 of 6 found the one just named. Built anew with the review, the task was repaired
    twice, and then had none of the known defects, for $10.15 instead of $2.61. So use it where a defect is expensive.
-   **A plan is taken literally.** The more precise its claims, the better the result.
-   **After a merge, the combination of two tasks is not proven again.**
-   **Measured with one model on new Python projects,** four to five runs per fleet, not on a large existing
    code base.
-   **Best-of-n** (the mode `compete` of the implementer and `select` of the qualifier) and the mode `draft` are only
    offered by the standard agents, and the slim integrator always squashes.
-   Supported are the lifecycle `enterprise` and `branch:` changesets. A `worktree` changeset
    works only with `parallel: 1` and without automatic retries, and is not tested.
