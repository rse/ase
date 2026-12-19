/*
**  Agentic Software Engineering (ASE)
**  Copyright (c) 2025-2026 Dr. Ralf S. Engelschall <rse@engelschall.com>
**  Licensed under Apache 2.0 <https://spdx.org/licenses/Apache-2.0>
*/

import pluginJs        from "@eslint/js"
import * as pluginStd  from "neostandard"
import pluginPromise   from "eslint-plugin-promise"
import pluginTS        from "typescript-eslint"
import pluginVue       from "eslint-plugin-vue"
import globals         from "globals"
import parserTS        from "@typescript-eslint/parser"
import parserVue       from "vue-eslint-parser"

/*  the rules shared by the TypeScript and the Vue sources  */
const rules = {
    "curly":                                              "off",
    "require-atomic-updates":                             "off",
    "dot-notation":                                       "off",
    "no-labels":                                          "off",
    "no-useless-constructor":                             "off",

    "@stylistic/indent":                                  [ "error", 4, { SwitchCase: 1 } ],
    "@stylistic/linebreak-style":                         [ "error", "unix" ],
    "@stylistic/semi":                                    [ "error", "never" ],
    "@stylistic/operator-linebreak":                      [ "error", "after", { overrides: { "&&": "before", "||": "before", "|": "ignore", ":": "after" } } ],
    "@stylistic/brace-style":                             [ "error", "stroustrup", { allowSingleLine: true } ],
    "@stylistic/quotes":                                  [ "error", "double" ],

    "@stylistic/no-multi-spaces":                         "off",
    "@stylistic/no-multiple-empty-lines":                 "off",
    "@stylistic/key-spacing":                             "off",
    "@stylistic/object-property-newline":                 "off",
    "@stylistic/space-in-parens":                         "off",
    "@stylistic/array-bracket-spacing":                   "off",
    "@stylistic/lines-between-class-members":             "off",
    "@stylistic/multiline-ternary":                       "off",
    "@stylistic/quote-props":                             "off",

    "@typescript-eslint/no-empty-function":               "off",
    "@typescript-eslint/no-explicit-any":                 "off",
    "@typescript-eslint/no-unused-vars":                  "off",
    "@typescript-eslint/ban-ts-comment":                  "off",
    "@typescript-eslint/no-this-alias":                   "off",
    "@typescript-eslint/no-non-null-assertion":           "off",
    "@typescript-eslint/consistent-type-definitions":     "off",
    "@typescript-eslint/array-type":                      "off",
    "@typescript-eslint/no-extraneous-class":             "off",
    "@typescript-eslint/consistent-indexed-object-style": "off"
}

export default [
    pluginJs.configs.recommended,
    ...pluginTS.configs.strict,
    ...pluginTS.configs.stylistic,
    ...pluginStd.neostandard({
        ts:      true,
        filesTs: [ "src/*.vue" ],
        ignores: pluginStd.resolveIgnoresFromGitignore()
    }),
    ...pluginVue.configs["flat/recommended"],
    {
        plugins: {
            "promise": pluginPromise
        },
        files: [ "src/**/*.ts" ],
        languageOptions: {
            ecmaVersion: 2022,
            sourceType:  "module",
            parser:      parserTS,
            parserOptions: {
                ecmaFeatures: {
                    jsx: false
                }
            },
            globals: {
                ...globals.node,
                ...globals.commonjs
            }
        },
        rules
    },
    {
        plugins: {
            "promise": pluginPromise
        },
        files: [ "src/*.vue" ],
        languageOptions: {
            ecmaVersion: 2022,
            sourceType:  "module",
            parser:      parserVue,
            parserOptions: {
                parser:              parserTS,
                extraFileExtensions: [ ".vue" ]
            },
            globals: {
                ...globals.browser
            }
        },
        rules: {
            ...rules,
            "vue/html-indent":                                [ "error", 4, { alignAttributesVertically: false } ],
            "vue/max-attributes-per-line":                    "off",
            "vue/first-attribute-linebreak":                  "off",
            "vue/html-closing-bracket-newline":               "off",
            "vue/singleline-html-element-content-newline":    "off",
            "vue/multiline-html-element-content-newline":     "off",
            "vue/html-self-closing":                          "off",
            "vue/multi-word-component-names":                 "off"
        }
    }
]

