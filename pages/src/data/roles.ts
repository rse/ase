/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the target roles of ASE: one entry per role, with its typical entry points
    and its main skills. The skill ids are checked against the skill catalog of
    `skills.ts`, so a renamed or removed skill breaks the build instead of
    silently rendering a dead link. The `body` and `entry` texts carry the same
    lightweight inline HTML the other data modules use.  */

import type { AstroComponent } from "@lucide/astro"
import ClipboardList           from "@lucide/astro/icons/clipboard-list"
import DraftingCompass         from "@lucide/astro/icons/drafting-compass"
import CodeXml                 from "@lucide/astro/icons/code-xml"
import { skillGroups }         from "./skills.ts"

export type Role = {
    icon:   AstroComponent  /*  Lucide icon rendered as prefix of the title  */
    title:  string          /*  name of the role                             */
    body:   string          /*  one- to two-sentence focus of the role       */
    entry:  string          /*  the typical entry points of the role         */
    skills: string[]        /*  the main skills of the role, by skill id     */
}

export const roles: Role[] = [
    {
        icon:   ClipboardList,
        title:  "Requirements Engineer",
        body:   "You elicit, structure, and validate requirements and keep the specification " +
                "aligned with what actually got built.",
        entry:  "browser-based task board with its task chat, terminal",
        skills: [
            "ase-spec-edit", "ase-spec-grill", "ase-spec-lint", "ase-spec-activate",
            "ase-sync-import", "ase-sync-reconcile", "ase-sync-export",
            "ase-task-edit", "ase-task-grill", "ase-task-lint", "ase-task-dissect", "ase-task-estimate",
            "ase-docs-distill", "ase-docs-proofread", "ase-docs-refine", "ase-meta-brainstorm"
        ]
    },
    {
        icon:   DraftingCompass,
        title:  "Software Architect",
        body:   "You shape the structure of the system, pick its components, and have to " +
                "defend your decisions with reasoning instead of a hunch.",
        entry:  "terminal, browser-based task board",
        skills: [
            "ase-arch-analyze", "ase-arch-discover",
            "ase-meta-evaluate", "ase-meta-diaboli", "ase-meta-steelman", "ase-meta-quorum",
            "ase-task-research", "ase-code-insight", "ase-code-explain", "ase-code-triage",
            "ase-repo-review"
        ]
    },
    {
        icon:   CodeXml,
        title:  "Software Developer",
        body:   "You implement, verify, and integrate the change sets, and keep the " +
                "history of the repository clean.",
        entry:  "terminal, autonomous agents",
        skills: [
            "ase-code-edit", "ase-code-analyze", "ase-code-lint",
            "ase-task-implement", "ase-task-compete", "ase-task-prove", "ase-task-integrate",
            "ase-repo-stage", "ase-repo-commit", "ase-repo-merge", "ase-repo-resolve", "ase-repo-dissect"
        ]
    }
]

/*  fail the build on any skill id not known to the skill catalog  */
const known = new Set(skillGroups.flatMap((group) => group.skills))
for (const role of roles)
    for (const id of role.skills)
        if (!known.has(id))
            throw new Error(`roles.ts: unknown skill "${id}" for role "${role.title}"`)

