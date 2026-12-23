// Renders a .tf file with real VS Code themes: node scripts/preview.js <file.tf> <out.html> [other-grammar.json]
const fs = require("node:fs");
const vsctm = require("vscode-textmate");
const { applyTheme, createRegistry, grammarFiles, loadTheme, readJsonc, themes } = require("./vscode");

const [, , input, output, other] = process.argv;

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

async function render(grammarFile, theme) {
  const { scopeName } = readJsonc(grammarFile);
  const registry = await createRegistry({ ...grammarFiles, [scopeName]: grammarFile });
  const background = applyTheme(registry, theme);
  const colorMap = registry.getColorMap();
  const grammar = await registry.loadGrammar(scopeName);
  let stack = vsctm.INITIAL;
  const lines = fs.readFileSync(input, "utf8").trimEnd().split("\n").map((line) => {
    const { tokens, ruleStack } = grammar.tokenizeLine2(line, stack);
    stack = ruleStack;
    let html = "";
    for (let i = 0; i < tokens.length; i += 2) {
      const metadata = tokens[i + 1];
      const color = colorMap[(metadata >>> 15) & 0x1ff];
      const italic = (metadata >>> 11) & 1 ? ";font-style:italic" : "";
      html += `<span style="color:${color}${italic}">${escape(line.slice(tokens[i], tokens[i + 2] ?? line.length))}</span>`;
    }
    return html;
  });
  return `<pre style="background:${background}">${lines.join("\n")}</pre>`;
}

async function main() {
  const columns = [["ours", grammarFiles["source.hcl.terraform"]]];
  if (other) columns.unshift(["other", other]);
  let body = "";
  for (const { name, file } of themes) {
    if (!file) continue;
    const theme = loadTheme(file);
    for (const [label, grammarFile] of columns) {
      body += `<section><h2>${name} · ${label}</h2>${await render(grammarFile, theme)}</section>`;
    }
  }
  const style = `body{margin:0;padding:12px;background:#000;color:#fff;font:13px sans-serif;display:grid;grid-template-columns:repeat(${columns.length === 1 ? 3 : 2},max-content);gap:12px}h2{font-size:14px;margin:0 0 4px}pre{margin:0;padding:12px;font:13px/1.45 monospace}`;
  fs.writeFileSync(output, `<!doctype html><meta charset="utf-8"><style>${style}</style>${body}`);
}

main();
