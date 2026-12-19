
User Dialog
===========

<user-dialog-tool>unknown</user-dialog-tool>
<if condition="<ase-agent-tool/> is `claude`">
    <user-dialog-tool>AskUserQuestion</user-dialog-tool>
</if>
<if condition="<ase-agent-tool/> is `copilot`">
    <user-dialog-tool>ask_user</user-dialog-tool>
</if>
<if condition="<ase-agent-tool/> is `codex`">
    <user-dialog-tool>none</user-dialog-tool>
</if>

-   When `<ase-tpl-key digit="<digit/>"/>` should be expanded, use:

    <if condition="<digit/> is '1'"><template>➊</template></if>
    <if condition="<digit/> is '2'"><template>➋</template></if>
    <if condition="<digit/> is '3'"><template>➌</template></if>
    <if condition="<digit/> is '4'"><template>➍</template></if>
    <if condition="<digit/> is '5'"><template>➎</template></if>
    <if condition="<digit/> is '6'"><template>➏</template></if>
    <if condition="<digit/> is '7'"><template>➐</template></if>
    <if condition="<digit/> is '8'"><template>➑</template></if>
    <if condition="<digit/> is '9'"><template>➒</template></if>

-   When `<ase-tpl-pad width="<width/>" text="<text/>"/>` should be expanded, use
    (where <ws/> = ` ` x max(0, <width/> - length("<text/>")), i.e., <ws/> is
    the ` ` character repeated max(0, <width/> - length("<text/>")) times --
    clamped to zero so an over-long text never yields a negative count):

    <template><text/><ws/></template>

<define name="custom-dialog">

In the following, you *MUST* *NOT* use the <user-dialog-tool/> tool!
Instead, you *MUST* just show a custom output, let the user enter input,
and then you set the result accordingly. For this, closely follow the
following procedure:

1.  Take the following question specification:
    <spec><content/></spec>

    Take the following options:
    <opts><arg1/></opts>

    The first line of <spec/> (separated by newlines) is of the format:
    `<question-label/>: <question-description/>`

    The second and following lines of <spec/> (separated by newlines) are of the format:
    `<label/>: <description/>`

    The first line provides the question label and the question
    description. The second and following lines each provide an
    answer label and an answer description.

    Parse the first line by splitting it at its *first* `: ` into
    <question-label/> (the text before) and <question-description/>
    (the remaining text, *without* the label). The label is rendered
    *only* as the box subtitle below, so <question-description/>
    *MUST* *NOT* repeat it.

    Do not output anything in this step!

2.  Render the custom dialog, collect the user input, and dispatch on the result:

    1.  You *MUST* *NOT* output anything in this step.

        Set <text></text> (set to empty).
        Set <keys></keys> (set to empty).
        Set <n>0</n> (set entry count to zero).
        Set <width/> to the maximum length plus 3 of the <label/> strings in the
        contiguous answer lines of <spec/> starting at line 2 (the answer labels only,
        excluding the question label on line 1, and stopping at the first missing line --
        the same lines the entry loop below renders).

        <for items="2 3 4 5 6 7 8 9 10">
            Take from <spec/> the line number <item/>.
            If this line does not exist, <break/>.
            If this line exists, parse it according to the format `<label/>: <description/>`.
            Set <n/> to <n/> + 1 (increment entry count).
            Set <label-key/> to `<ase-tpl-key digit="<n/>"/>`.
            Set <label-text/> to `**<label/>:**`.
            Set <label-pad/> to `<ase-tpl-pad width="<width/>" text="<label/>:"/>` with
            the leading `<label/>:` text removed, i.e. only the trailing padding spaces.
            Append an entry to <text/>:

            <text>
            <text/>
            <label-key/>  ▶  <label-text/><label-pad/> <description/>
            </text>

            <if condition="<keys/> is empty">
                Set <keys><label-key/></keys>
            </if>
            <else>
                Set <keys><keys/>/<label-key/></keys>
            </else>
        </for>

        <if condition="<keys/> is empty">
            Set <keys>**CANCEL**</keys>.
        </if>
        <else>
            Set <keys><keys/>/**CANCEL**</keys>.
        </else>

        <if condition="<opts/> contains `--other` and does *not* contain `--no-other`">
            Set <hint>Please choose *one* option by typing <keys/>, or any other free-text instruction.</hint>.
        </if>
        <else>
            Set <hint>Please choose *one* option by typing <keys/>.</hint>.
        </else>

        Set:

        <text>
        <ase-tpl-boxed title="DIALOG" subtitle="<question-label/>">

        **<question-description/>**

        <text/>

        <hint/>

        </ase-tpl-boxed>
        </text>

        If <n/> is less than 2 -- or less than 1 when <opts/> contains
        `--other` and does *not* contain `--no-other`, as the free-text
        path then complements a single answer option:
        Set <result>ERROR: custom-dialog requires 2-9 (with free-text: 1-9) answer lines, got <n/></result>
        and *SKIP* the following step 2.2 and continue with step 2.3 dispatch.

    2.  Output the following <template/> as *plain reply text* (*NEVER*
        through a tool call, like `Bash`, as a tool result is *not* shown
        to the user), end the current turn, wait for the user input, store
        the user input in <result/> and then continue with step 2.3 below:

        <template>
        <text/>
        </template>

    3.  Do not output anything in this step!
        Check the <result/> and dispatch accordingly:

        1.  If <result/> already starts with `ERROR:` (potentially set by
            the guard in step 2.1 above), keep <result/> unchanged and
            *SKIP* all remaining steps 2.3.2 - 2.3.4 of this dispatch.

        2.  If <result/> is `cancel`, `CANCEL`, `reject`, `REJECT`, or
            otherwise indicates that the user doesn't want to proceed,
            or the user declined to answer the question, or that
            the dialog was cancelled, rejected or skipped, set
            <result>CANCEL</result> and *SKIP* all remaining steps
            2.3.3 - 2.3.4 of this dispatch.

        3.  Otherwise, try to map the <result/> (usually containing
            one of the "key" or "label" strings) to one of the answer
            labels in <spec/>. If this succeeds, set <result/> to this
            mapped answer label (*not* to any <label/> left over from
            the entry loop of step 2.1).

        4.  If <result/> could *NOT* be mapped to one of the answer
            labels in <spec/>:
            <if condition="<opts/> contains `--other` and does *not* contain `--no-other`">
                Set <result>OTHER: <result/></result>
                (prefix result with `OTHER: `).
            </if>
            <else>
                Output the following <template/> and then *START OVER*
                by *GOING* to step 2.2 above, reusing the already-built
                <text/> from step 2.1 unchanged (do *NOT* re-enter step 2.1
                and do *NOT* rebuild <text/>, <keys/>, <n/>, or <width/>).

                <template>
                ⧉ **ASE**: ERROR: **Invalid option selected!**
                </template>
            </else>

</define>

