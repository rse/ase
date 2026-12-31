/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  agent "ase agent slim-integrator" (optional, as a proven task else waits in "QUALIFIED" for
    the user): the agent "integrator", squash-merging a "branch:" changeset into a "branch:"
    target by plain Git, where the agent tool is needed for conflicts only (but still has to be
    invoked once by the engine, hence by a cheap model), while all other flows use the skill  */

import type { AgentDefinition } from "../ase-agent-definition-api.js"
import type { AgentKind }       from "../ase-agent-definition-loader.js"
import { paramsCommon, projectRoot, tagQuestion, run, branchDir, blockedBy, escalate, failedBy } from "./slim-common.js"

/*  the kind of the merge per task: by plain Git, with conflicts, or by the skill (none)  */
const merges = new Map<string, { kind: "done" | "conflict", dir: string, message: string }>()

const definition: AgentDefinition = {
    definition:  "builtin:integrator-squash",
    title:       "Integrate qualified tasks by a squash commit (slim)",
    description:
        "Claims every QUALIFIED task unassigned or assigned to the agent into INTEGRATING, one at a time, " +
        "and squash-merges its branch into its local target branch by plain Git, leaving only merge conflicts " +
        "to the agent tool. The task becomes INTEGRATED, else DEFERRED with a question to the user.",
    params: {
        ...paramsCommon,
        "confirm-model": {
            desc:    "model of the agent tool, if there is nothing to do for it",
            default: "haiku"
        }
    },
    serial:      true,
    workdir:     "target",
    success:     { criterion: [ "status" ], match: [] },
    hooks: {
        prepare: async (task, job, ctx) => {
            merges.delete(task.id)
            const changeset = ctx.flow(task, "Changeset")
            const target    = ctx.flow(task, "Target")
            const dir       = target?.type === "branch" ? await branchDir(ctx, job.dir, target.name) : ""
            if (changeset?.type !== "branch" || dir === "")
                return
            if ((await ctx.exec("git", [ "diff", "--cached", "--quiet" ], { cwd: dir })).code !== 0)
                throw new Error(`"${dir}" has staged changes, which would get into the merge`)
            const message = `${task.keys.Kind || "CRAFTING"}: ${task.title} (${task.id})`
            const merge   = await ctx.exec("git", [ "merge", "--squash", changeset.name ], { cwd: dir })
            if (merge.code !== 0) {
                const conflicts = (await run(ctx, "git", [ "diff", "--name-only", "--diff-filter=U" ], { cwd: dir })).trim()
                if (conflicts === "")
                    throw new Error(`merging "${changeset.name}" failed: ${(merge.stderr || merge.stdout).trim()}`)
                ctx.log("info", `merge conflicts in: ${conflicts.split("\n").join(", ")}`)
                merges.set(task.id, { kind: "conflict", dir, message })
                return
            }
            if ((await ctx.exec("git", [ "diff", "--cached", "--quiet" ], { cwd: dir })).code !== 0)
                await run(ctx, "git", [ "commit", "--quiet", "-m", message ], { cwd: dir })
            await run(ctx, "ase", [ "task", "status", task.id, "INTEGRATED" ], { cwd: projectRoot })
            merges.set(task.id, { kind: "done", dir, message })
            ctx.log("info", `branch "${changeset.name}" squash-merged by plain Git`)
        },
        prompt: (task, prompt) => {
            const merge = merges.get(task.id)
            if (merge?.kind === "done")
                return "Reply with the single word OK."
            return merge === undefined ? prompt : [
                `The squash merge of the task "${task.id}" (${task.title}) stopped with conflicts in ${merge.dir}. You run unattended.`,
                "",
                "-   Resolve all conflicts, so the intent of both sides is kept, and run the tests of the project.",
                `-   Then stage only the files of the merge, and commit them with the message: ${merge.message}`,
                `-   Then run: cd ${projectRoot} && ase task status ${task.id} INTEGRATED`,
                "-   If both sides cannot be kept, do not commit, and end your answer with the line \"BLOCKED: <one concrete question>\"."
            ].join("\n")
        },
        model: (task, _model, _job, ctx) =>
            merges.get(task.id)?.kind === "done" ? ctx.params["confirm-model"] : undefined,
        settle: async (task, outcome, ctx) => {
            if (outcome.success || ctx.signal.aborted)
                return undefined

            /*  a merge which is already recorded, but whose finishing failed (e.g. its push to the origin
                of "--repo"), must not be done again, and holds back the successors of the task by the
                tag "failed", as their source might lack it, until the user has completed it  */
            if (task.status === "INTEGRATED")
                return {
                    tag:      "failed",
                    assignee: await escalate(ctx, task,
                        `The change set is merged, but finishing the merge failed (${outcome.reasons.join(", ") || "unknown reason"}). ` +
                        "Is the merge complete, or is something left to do by hand, e.g. pushing it?",
                        "Do not merge it again. The attachment \"agent\" tells what happened, and where a merge which was not pushed is kept.\n" +
                        "The successors of the task wait until you complete the merge and remove the tags " +
                        `"${ctx.agent.tag}:failed" and "${tagQuestion}":\nase task edit ${task.id}`, "")
                }
            const question = blockedBy(outcome.result.output)
            return { tag: null, assignee: await escalate(ctx, task, question !== "" ? question : failedBy(outcome), "", "QUALIFIED") }
        },
        finish: async (task, outcome, _job, ctx) => {
            const merge     = merges.get(task.id)
            const changeset = ctx.flow(task, "Changeset")
            merges.delete(task.id)
            if (merge === undefined)
                return

            /*  undo an unfinished merge (which only touched the files of the merge), and
                drop the branch of a finished one (kept, if it is still checked out)  */
            if (!outcome.success)
                await ctx.exec("git", [ "reset", "--merge" ], { cwd: merge.dir })
            else if (changeset?.type === "branch"
                && (await ctx.exec("git", [ "branch", "-D", changeset.name ], { cwd: merge.dir })).code !== 0)
                ctx.log("warning", `branch "${changeset.name}" kept, as it cannot be deleted`)
        }
    }
}

export default {
    kind: "slim-integrator",
    description:
        "Drive the \"Integration\" phase of the \"enterprise\" task lifecycle model like the agent \"integrator\" in its " +
        "mode \"squash\", but merging by plain Git, with the agent tool for merge conflicts only, and asking the " +
        "user one concrete question (\"DEFERRED\") if a task cannot be merged",
    modeDesc: "\"squash\" to integrate the changeset into the target by a squash commit",
    mode:     "squash",
    modes:    { squash: definition }
} satisfies AgentKind
