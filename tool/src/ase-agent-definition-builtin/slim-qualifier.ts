/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  agent "ase agent slim-qualifier": the agent "qualifier" with self-contained prompts, which
    executes the claims of the plan (instead of only reviewing the change set), optionally
    reviews the proven change set in a second, fresh session (where the task waits in between in
    "IMPLEMENTED", and hence can never be integrated), and which sends a refuted task back
    to the implementer with the evidence, before it asks the user  */

import path from "node:path"

import type { AgentDefinition, AgentHookContext, AgentHookJob, AgentHookTask } from "../ase-agent-definition-api.js"
import type { AgentKind } from "../ase-agent-definition-loader.js"
import {
    paramsCommon, projectRoot, promptMax, safety, tagRetry, tagReview, tagReviewed, run, planPoints,
    isClaim, isActive, markPlan, blockedBy, escalate, failedBy, notify
} from "./slim-common.js"

/*  the temporary, detached worktree in which a "branch:" changeset is
    proven, as the engine leaves such a changeset in place  */
const proofDir = (task: AgentHookTask, job: AgentHookJob): string =>
    path.join(job.dir, ".ase", "worktree", `prove-${task.id.replace(/[^A-Za-z0-9_-]/g, "_")}`)

/*  remove the temporary worktree (if any)  */
const proofClean = async (task: AgentHookTask, job: AgentHookJob, ctx: AgentHookContext): Promise<void> => {
    await ctx.exec("git", [ "worktree", "remove", "--force", proofDir(task, job) ], { cwd: job.dir })
}

/*  the results of the points reported by "POINT <title>: PASS|FAIL <evidence>"  */
const results = (output: readonly string[]): { title: string, pass: boolean }[] =>
    output.flatMap((line) => {
        const m = /^\W*POINT\W+(.+?)\W*:\W*(PASS|FAIL)\b/.exec(line)
        return m === null ? [] : [ { title: m[1], pass: m[2] === "PASS" } ]
    })

/*  whether a reported title is the one of a point, with or without a kind ("CON: <title>", "CON <title>")  */
const same = (title: string, point: { title: string }): boolean => {
    const plain = (text: string) => text.toLowerCase().replace(/\W+/g, "")
    return [ title, title.replace(/^[A-Z]{3}\b/, "") ].some((text) => plain(text) === plain(point.title))
}

/*  whether a task is in its review, i.e., already proven  */
const reviewing = (task: AgentHookTask): boolean => task.tags.includes(`${tagReviewed}:pending`)

/*  whether a task has to be reviewed after its proof  */
const reviewed = (task: AgentHookTask, ctx: AgentHookContext): boolean =>
    ctx.params.review === "always" || (ctx.params.review === "tagged" && task.tags.includes(tagReview))

/*  the findings reported by "FINDING SEVERE|MINOR <title>: <evidence>"  */
const findings = (output: readonly string[], severity: "SEVERE" | "MINOR"): string[] =>
    output.filter((line) => new RegExp(`^\\W*FINDING\\W+${severity}\\b`).test(line))

const definition: AgentDefinition = {
    definition:  "builtin:qualifier-qualify",
    title:       "Prove implemented tasks, or send them back (slim)",
    description:
        "Claims every IMPLEMENTED task unassigned or assigned to the agent into QUALIFYING, executes the " +
        "claims of its plan in a fresh session, optionally reviews the proven change set, and attaches the " +
        "evidence. A proven task becomes QUALIFIED. A refuted one returns into PLANNED for a fix, and after too " +
        "many retries, or if only the user can decide, it becomes DECLINED and is assigned to the user with " +
        "one concrete question.",
    params: {
        ...paramsCommon,
        "retries": {
            desc:    "how often a refuted task is sent back to the implementer, before the user is asked",
            default: "2",
            allow:   [ "0", "1", "2", "3", "4", "5" ]
        },
        "review": {
            desc:    `which proven tasks are reviewed for severe defects not covered by their plan ("tagged": those with the tag "${tagReview}")`,
            default: "tagged",
            allow:   [ "tagged", "always", "never" ]
        }
    },
    workdir:     "changeset-read",
    prompt:      { text: "{id}" },
    state:       { verdict: [ "PROVEN=QUALIFIED", "REFUTED=PLANNED", "BLOCKED=DECLINED" ] },
    verdict:     { label: "PROOF VERDICT", allow: [ "PROVEN", "REFUTED", "BLOCKED" ] },

    /*  a proven task returns into its incoming state for its review,
        where its tag "pending" keeps it from being proven again  */
    tag:         { success: "none" },
    hooks: {
        ready: () => true,
        prepare: async (task, job, ctx) => {
            /*  the engine leaves a task in "IMPLEMENTED", even if its change set was not committed  */
            if (task.tags.includes("ase-agent-implementer:failed"))
                throw new Error("the change set was not committed or published by the implementer, see its log, and commit or discard it")
            const changeset = ctx.flow(task, "Changeset")
            if (changeset?.type === "branch") {
                await proofClean(task, job, ctx)
                await run(ctx, "git", [ "worktree", "add", "--quiet", "--force", "--detach", proofDir(task, job), changeset.name ], { cwd: job.dir })
            }
        },
        prompt: async (task, _prompt, job, ctx) => {
            const changeset = ctx.flow(task, "Changeset")
            const source    = ctx.flow(task, "Source")
            const branch    = changeset?.type === "branch"
            const dir       = branch ? proofDir(task, job) : job.dir
            const diffArgs  = branch ?
                [ "diff", `${source?.type === "branch" ? source.name : "HEAD"}...${changeset.name}`, "--", ".", ":(exclude).ase" ] :
                [ "diff", "HEAD", "--", ".", ":(exclude).ase" ]
            const diff      = await run(ctx, "git", diffArgs, { cwd: job.dir })
            const plan      = await ctx.plan(task) ?? ""
            const material  = [
                plan.length <= promptMax ? `<plan>\n${plan.trim()}\n</plan>` :
                    `Read the plan with: cd ${projectRoot} && ase task load ${task.id}`,
                "",
                diff.length <= promptMax ? `<changeset>\n${diff.trim()}\n</changeset>` :
                    `Read the change set with: cd ${job.dir} && git ${diffArgs.map((arg) => `"${arg}"`).join(" ")}`
            ]
            if (reviewing(task))
                return {
                    text: [
                        `Review the change set below for severe defects, before it is merged. You run unattended. Its task plan "${task.id}" is`,
                        "already proven to be fulfilled, so do not check it again: look for what the plan does not mention.",
                        "",
                        `-   The result is checked out in ${dir}. Run everything there. Never fix or change it, and write scratch files only to a temporary directory.`,
                        `-   ${safety}`,
                        "-   Read the changed code completely, and the code it works with. First list each step at which it changes something lasting or shared,",
                        "    like files, databases, or services. Then examine every step of this list, also with data of the version before: what is left behind if the",
                        "    program is interrupted, the system or its power fails, or the resource itself fails right there, and does everything still work afterwards?",
                        "-   Then look for security holes, crashes on realistic input, and behavior of the version before which is broken.",
                        "-   Try each suspicion out, with the worst case which can really occur, and compare with the version before the change where it helps.",
                        "-   Do not stop at the first severe defect, as all of them are fixed at once.",
                        "-   SEVERE is only a defect which you reproduced, and which crashes, loses or damages data, opens a security hole, or breaks what worked before.",
                        "    Everything else is MINOR, also what only happens in a use the documentation advises against. Style, taste, missing extras, and what the plan explicitly demands or excludes are not findings.",
                        "",
                        "Finish with exactly this, and nothing else:",
                        "",
                        "-   for every finding one line \"FINDING SEVERE|MINOR <title>: <file and line, command, and expected and actual result>\"",
                        "-   the last line \"REVIEW VERDICT: APPROVE\" (nothing severe), or \"REVIEW VERDICT: REJECT\" (something severe)",
                        "",
                        ...material
                    ].join("\n")
                }
            return {
                text: [
                    `Check independently whether the change set below really fulfills the task plan "${task.id}". You run unattended.`,
                    "Try to refute it: a claim holds only if you executed it and saw the expected result.",
                    "",
                    `-   The result is checked out in ${dir}. Run everything there. Never fix or change it, and write scratch files only to a temporary directory.`,
                    `-   ${safety} A claim which needs this is BLOCKED.`,
                    "-   Execute every CON, REG, and TST claim of the plan, and the tests of the project.",
                    "-   Check every other point of the plan against the code, and execute its edge cases (boundaries, errors, formats) with few combined commands.",
                    "-   Only a violated point of the plan, or a defect making the result wrong or unsafe, is a FAIL. Style, taste, and missing extras are not,",
                    "    and neither is a failure only on absurd input the plan does not mention, like a number with thousands of digits.",
                    "-   If two points of the plan contradict each other, so no implementation can fulfill both, this is for the user to decide, not for the implementer.",
                    "",
                    "Finish with exactly this, and nothing else:",
                    "",
                    "-   for every CON, REG, and TST claim (without any, for every DOM and IFC point), and for every other failed point, one line",
                    "    \"POINT <title of the point>: PASS|FAIL <evidence: command, and expected and actual result>\"",
                    "-   if only the user can decide, the line \"BLOCKED: <one concrete question>\"",
                    "-   the last line \"PROOF VERDICT: PROVEN\" (nothing failed), \"PROOF VERDICT: REFUTED\" (something failed, and can be fixed), " +
                    "or \"PROOF VERDICT: BLOCKED\" (only the user can decide)",
                    "",
                    ...material
                ].join("\n")
            }
        },

        /*  never accept a proof with a failed point, or without evidence for every claim,
            and a review by its findings only  */
        verdict: async (task, result, ctx) => {
            if (reviewing(task)) {
                const verdict = result.output.map((line) => /\bREVIEW VERDICT\b\W*(APPROVE|REJECT)\b/.exec(line)?.[1] ?? "").filter((word) => word !== "").pop()
                return findings(result.output, "SEVERE").length > 0 ? "REFUTED" : verdict === "APPROVE" ? "PROVEN" : ""
            }
            if (result.verdict !== "PROVEN")
                return undefined
            const points = results(result.output)
            const claims = planPoints(await ctx.plan(task) ?? "").filter((point) => isClaim(point) && isActive(point))
            const open   = claims.filter((claim) => !points.some((point) => same(point.title, claim)))
            if (points.some((point) => !point.pass))
                return "REFUTED"
            if (open.length > 0 || points.length === 0) {
                ctx.log("warning", `proof rejected, as it lacks evidence for: ${open.map((claim) => claim.title).join(", ") || "anything"}`)
                return ""
            }
            return undefined
        },
        settle: async (task, outcome, ctx) => {
            const { output, verdict } = outcome.result
            const review = reviewing(task)
            if (output.length > 0)
                await ctx.update(task, { attach: [ { kind: review ? "review" : "proof", desc: `output of agent "${ctx.agent.name}"`, data: `${output.join("\n")}\n` } ] })
            if (ctx.signal.aborted)
                return undefined
            const evidence = (review ? findings(output, "SEVERE") : output.filter((line) => /\bPOINT\b.*\bFAIL\b/.test(line))).join("\n")
            const rework   = async () => ctx.update(task, { tags: { remove: [ "ase-agent-implementer", "ase-agent-implementer:failed" ] } })
            if (outcome.success && verdict === "PROVEN" && !review && reviewed(task, ctx)) {
                await ctx.update(task, { tags: { add: [ `${tagReviewed}:pending` ] } })
                ctx.log("info", "proven -- to be reviewed")
                return { state: "IMPLEMENTED", tag: null }
            }
            else if (outcome.success && verdict === "PROVEN") {
                await ctx.update(task, { tags: { remove: [ tagRetry ], ...(review ? { add: [ `${tagReviewed}:approved` ] } : {}) } })
                await notify(ctx, task, "proven", `Task "${task.id}" is implemented${review ? ", proven, and reviewed" : " and proven"}.`)
                return { tag: "proven" }
            }
            else if (outcome.success && verdict === "REFUTED" && ctx.flow(task, "Changeset")?.type === "branch") {
                const count = Number(/^.*:(\d+)$/.exec(task.tags.find((tag) => tag.startsWith(`${tagRetry}:`)) ?? "")?.[1] ?? 0)
                if (count < Number(ctx.params.retries)) {
                    await rework()
                    await ctx.update(task, { tags: { remove: [ tagReviewed ] } })
                    await ctx.update(task, { tags: { add: [ `${tagRetry}:${count + 1}`, ...(review ? [ `${tagReviewed}:rejected` ] : []) ] } })
                    ctx.log("info", `${review ? "review rejected" : "proof refuted"} -- sent back to the implementer (${count + 1} of ${ctx.params.retries})`)
                    return { tag: null }
                }
            }

            /*  ask the user, where both agents can process the task again after its next release  */
            const blocked  = review ? "" : blockedBy(output)
            const question = blocked !== "" ? blocked : verdict !== "REFUTED" ? failedBy(outcome) : review ?
                "The implementation fulfills its plan, but its review still finds severe defects after all retries. " +
                    `Should the plan change, or do you accept them (by: ase task assign ${task.id} none && ase task status ${task.id} QUALIFIED)?` :
                "The implementation still fails its proof after all retries. Should the plan change, or be tried again?"
            await rework()
            return { state: "DECLINED", tag: null, assignee: await escalate(ctx, task, question, evidence) }
        },
        finish: async (task, outcome, job, ctx) => {
            await proofClean(task, job, ctx)
            if (ctx.signal.aborted || reviewing(task))
                return
            const points = results(outcome.result.output)
            await markPlan(ctx, task.id, (point) => {
                const result = points.find((entry) => same(entry.title, point))
                return result === undefined ? undefined : result.pass ? "x" : "/"
            })
        }
    }
}

export default {
    kind: "slim-qualifier",
    description:
        "Drive the \"Qualification\" phase of the \"enterprise\" task lifecycle model unattended: execute every claim " +
        "of the plan of an \"IMPLEMENTED\" task, optionally review its proven change set for severe defects, and put it " +
        "into \"QUALIFIED\", back into \"PLANNED\" for a fix by the agent \"slim-implementer\", or, with one concrete " +
        "question to the user, into \"DECLINED\"",
    modeDesc: "\"prove\" to execute the claims of the plan of the task",
    mode:     "prove",
    modes:    { prove: definition }
} satisfies AgentKind
