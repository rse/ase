/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

/*  the "Fit Check" self-qualification entries

    ASE is deliberately opinionated, so it inherently fits some people and
    inherently repels others. The two lists below state this plainly instead of
    leaving the visitor to discover it after installing: `fitFor` restates the
    documented design assumptions from the visitor's point of view, `fitAgainst`
    states the honest boundaries and the non-goals.

    The `body` texts carry the same lightweight inline HTML the other data
    modules use, so the section renders them via `set:html`.

    The optional `icon` carries a Lucide component that the section renders as a
    prefix of the title. The icons are imported one by one from
    `@lucide/astro/icons/*` instead of the package barrel, so only the used ones
    are pulled through the bundler.  */

import type { AstroComponent } from "@lucide/astro"
import CircleGauge             from "@lucide/astro/icons/circle-gauge"
import DraftingCompass         from "@lucide/astro/icons/drafting-compass"
import Brain                   from "@lucide/astro/icons/brain"
import ShieldCheck             from "@lucide/astro/icons/shield-check"
import SquareTerminal          from "@lucide/astro/icons/square-terminal"
import Cpu                     from "@lucide/astro/icons/cpu"
import WandSparkles            from "@lucide/astro/icons/wand-sparkles"
import Sprout                  from "@lucide/astro/icons/sprout"
import Briefcase               from "@lucide/astro/icons/briefcase"
import PiggyBank               from "@lucide/astro/icons/piggy-bank"
import SlidersHorizontal       from "@lucide/astro/icons/sliders-horizontal"
import BatteryLow              from "@lucide/astro/icons/battery-low"

export type Fit = {
    icon?: AstroComponent  /*  Lucide icon rendered as prefix of the title          */
    title: string          /*  short, bold headline of the qualification criterion  */
    body:  string          /*  one- to two-sentence elaboration of the criterion    */
}

export const fitFor: Fit[] = [
    {
        icon:  CircleGauge,
        title: "You want to stay in the driver's seat",
        body:  "You decide and trigger the next operation, and you review what came back. " +
               "<b>ASE</b> hands you the wheel — it does not take it."
    },
    {
        icon:  DraftingCompass,
        title: "You are an experienced software engineer",
        body:  "Whether you specify, design, or develop, you can tell a good result from a " +
               "plausible one. <b>ASE</b> raises the " +
               "<i>ceiling</i> of what you produce; it does not raise the <i>floor</i> of what you know."
    },
    {
        icon:  Brain,
        title: "You prefer more thinking before acting",
        body:  "You accept an approach funnel and a written plan before the first line changes, " +
               "because post-hoc repair of a wrong change set costs more than the detour."
    },
    {
        icon:  ShieldCheck,
        title: "You have to defend your decisions",
        body:  "Component picks, architecture calls, and refactorings get challenged sooner or later. " +
               "<b>ASE</b> hands you weighted decision matrices, an <i>Advocatus Diaboli</i>, and a " +
               "<i>Steelman</i> — so you arrive with reasoning instead of a hunch."
    },
    {
        icon:  SquareTerminal,
        title: "You prefer explicit commands over nudging a chat",
        body:  "<b>ASE</b> skills are explicit commands with Unix-style options, like " +
               "<code>/ase-task-edit --approach --next IMPLEMENT</code>, reachable from the terminal " +
               "as well as from the task chat of the browser-based task board."
    },
    {
        icon:  Cpu,
        title: "You run a mainstream agent harness with a strong LLM",
        body:  "<b>ASE</b> is primarily developed against <b>Anthropic Claude Code CLI</b> plus " +
               "<b>Claude Opus</b> or <b>Claude Fable</b>, with <b>GitHub Copilot CLI</b> and " +
               "<b>OpenAI Codex CLI</b> as secondary targets, and needs that class of instruction-following."
    }
]

export const fitAgainst: Fit[] = [
    {
        icon:  WandSparkles,
        title: "You want plain Vibe Coding",
        body:  "If \"prompt it, ship it, never read it\" is your goal, <b>ASE</b> only adds " +
               "ceremony you will route around anyway."
    },
    {
        icon:  Sprout,
        title: "You are new to software engineering",
        body:  "<b>ASE</b> assumes you can spot a plausible but wrong result and reject it. " +
               "It amplifies existing expertise, but it neither teaches the craft nor replaces it."
    },
    {
        icon:  Briefcase,
        title: "You do management or operations",
        body:  "<b>ASE</b> primarily targets the recurring tasks of <i>Requirements Engineering</i>, " +
               "<i>Software Architecture</i>, and <i>Software Development</i>, although various skills " +
               "are also useful outside this scope."
    },
    {
        icon:  PiggyBank,
        title: "You optimize for the smallest token bill",
        body:  "Methodology costs tokens: a preloaded constitution, on-demand meta descriptions, " +
               "approach funnels, and plans. Even if the <code>persona</code> setting can trim the output tokens, stringency has its price."
    },
    {
        icon:  SlidersHorizontal,
        title: "You want an unopinionated framework",
        body:  "<b>ASE</b> ships strict artifact formats, fixed skill families, and built-in tenets. " +
               "You can configure it to some extent, but you cannot make it neutral."
    },
    {
        icon:  BatteryLow,
        title: "You are on a weak LLM or a non-mainstream harness",
        body:  "<b>ASE</b> leans on elaborate control constructs and XML placeholders. Weaker models " +
               "and non-mainstream harnesses follow them only partially."
    }
]

