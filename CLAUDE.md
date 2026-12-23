# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

VS Code extension that provides TextMate syntax highlighting for Terraform, OpenTofu and HCL. It has no runtime code and no build step. The goal is good highlighting in Dark+, Monokai, Nord, One Dark and GitHub themes.

## Commands

```sh
npm install
npm test
node --test --test-name-pattern='arn_parse' test/*.test.js   # single case
node scripts/preview.js examples/sample.tf /tmp/preview.html [other-grammar.json]
```

`preview.js` renders the file with real theme files, optionally next to another grammar. The preview and the tests share `scripts/vscode.js`, which reads built-in grammars and themes from `/usr/share/code` (override with `VSCODE_BUILTIN`) and third-party themes from `~/.vscode/extensions`; themes that are not installed are skipped. The tests need an installed VS Code.

F5 ("Run Extension") opens `examples/sample.tf` in a development host with the `pjmiravalle` Terraform highlighter disabled.

## Architecture

- `syntaxes/terraform.tmLanguage.json` holds the whole grammar. `syntaxes/hcl.tmLanguage.json` includes it, so `.hcl` and `.tf` behave the same. VS Code applies `injections` only from the root grammar of a file, so every entry there must exist in both files.
- Rule order inside `repository` matters. `body` (block, attribute, expression) applies at top level and inside block braces. Braces met inside an expression go to `object`, where `key =` is a map key, not an attribute.
- Heredocs have one rule per embedded language (JSON, YAML, shell), selected by tag name. The inner `while` pattern repeats the tag list so that unterminated embedded syntax cannot run past the closing tag. Change both together.
- Scope names are chosen for theme coverage, not only for TextMate convention (for example, attributes use `entity.other.attribute-name`). Themes color different scopes, so check a scope change with `preview.js`.
- A new embedded language needs entries in the grammar, in `embeddedLanguages` in `package.json` (both grammars), and in `grammarFiles` in `scripts/vscode.js`.
- Meta-arguments depend on the block. The rules inside `block` find the block keyword with a lookbehind on the line of the `{`.
- `aws_vpc.main` and an iterator such as `my_item.name` look the same, and a TextMate pattern cannot use a name captured on an earlier line. On the line of the `for` the iterator is matched by name. On later lines the `*-iterator` rules guess from the shape, so `my_item.a.b` there keeps the resource type color.
- `embedded.terraform` on punctuation exists for One Dark, which colors punctuation inside strings as string text.
- Tests run every case with both root grammars and the real JSON, YAML and shell grammars. They assert the scope of a token, the theme color of punctuation inside templates, and that no rule stays open at end of input.
