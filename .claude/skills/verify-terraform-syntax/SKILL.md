---
name: verify-terraform-syntax
description: Prove the Terraform/HCL highlighter works in a real VS Code, with screenshots per color theme. Use after changing the grammar, language contributions or package.json, before opening a PR, or when someone reports wrong colors.
---

# Verify the highlighter in real VS Code

`npm test` and `scripts/preview.js` tokenize outside the editor. This skill launches VS Code with the extension under development, which also proves that the language is detected and the theme colors reach the screen.

`drive.js` (next to this file) does launch, drive, capture and cleanup. Run every command from the repo root.

## Launch

Each run starts its own VS Code with a throwaway profile and an empty extensions folder, under a virtual display. It does not touch the user's VS Code, so runs can go side by side.

```sh
npm install
xvfb-run -a -s "-screen 0 1600x6400x24" node .claude/skills/verify-terraform-syntax/drive.js
```

Ready means: the status bar names the language and the editor shows at least four token colors. The driver waits for both.

Keep the `-s` screen size. The window is as tall as the file, and a smaller screen crops the screenshot.

## Doctor

Read-only. Run it first when a launch fails.

```sh
command -v xvfb-run && test -x "${VSCODE_BIN:-/usr/share/code/code}" && node -e "require('playwright-core')" && ls "${VSCODE_EXTENSIONS:-$HOME/.vscode/extensions}" | grep -E 'nord-visual|onedark|github-vscode'
```

Three theme folders must be listed. A missing one makes that theme report `skipped` and the run fail.

## Drive

| Goal | Options |
| --- | --- |
| All themes on `examples/sample.tf` | none |
| Some themes | `--themes "Nord,Monokai"` |
| Another file | `--file examples/terragrunt.hcl --language HCL` |
| Why a token has its color | `--inspect <text>` adds a screenshot of VS Code's scope inspector |
| Keep the evidence apart | `--out <dir>` |

Theme names are the labels VS Code shows, listed in `THEMES` in `drive.js`.

## Evidence

Screenshots and `report.json` go to `.verification/` (ignored by git), or to `--out`.

- Exit code 0 means every theme loaded and no two themes produced the same colors. It does not mean the colors are right.
- Read the screenshots. Compare neighbors: block keyword, type label, name label, attribute, reference, function, string.
- For a grammar fix, run before and after into two folders.
- `report.json` holds the editor background and a few token colors per theme.

Never commit screenshots to any folder or branch. Upload them into the PR body with `gh pr edit <number> --body-file body.md --attach ./nord.png ...`: a `![Nord](./nord.png)` reference in the body is rewritten to the uploaded URL. Paths are relative to the body file.

Rule: show screenshots in a table with 3 columns per row, each cell holding the name and its screenshot. This applies to PR descriptions, reports and replies that show them. Leave the unused cells of the last row empty.

```markdown
| Monokai | Nord | One Dark |
| --- | --- | --- |
| ![Monokai](./monokai.png) | ![Nord](./nord.png) | ![One Dark](./atom-one-dark.png) |
| **GitHub Dark** | **GitHub Light** | |
| ![GitHub Dark](./github-dark-default.png) | ![GitHub Light](./github-light-default.png) | |
```

## Cleanup

`drive.js` closes the VS Code it started and deletes its profile. Evidence stays. If a run is killed, remove the leftover `vt-*` folder in the system temp directory, and only processes whose command line contains that folder.

## Features

See [features/README.md](features/README.md).
