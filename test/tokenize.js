const vsctm = require("vscode-textmate");
const { applyTheme, createRegistry, loadTheme } = require("../scripts/vscode");

const loaded = {};

async function load(root, themeFile) {
  const registry = await createRegistry();
  if (themeFile) applyTheme(registry, loadTheme(themeFile));
  return { registry, grammar: await registry.loadGrammar(root) };
}

// Colors are only resolved when a theme file is given.
async function tokenize(source, { root = "source.hcl.terraform", themeFile } = {}) {
  const { registry, grammar } = await (loaded[`${root} ${themeFile}`] ??= load(root, themeFile));
  const colorMap = registry.getColorMap();
  const tokens = [];
  let stack = vsctm.INITIAL;
  for (const line of source.split("\n")) {
    const result = grammar.tokenizeLine(line, stack);
    const packed = themeFile && grammar.tokenizeLine2(line, stack).tokens;
    stack = result.ruleStack;
    for (const t of result.tokens) {
      const token = { text: line.slice(t.startIndex, t.endIndex), scopes: t.scopes };
      if (packed) {
        let i = packed.length - 2;
        while (packed[i] > t.startIndex) i -= 2;
        token.color = colorMap[(packed[i + 1] >>> 15) & 0x1ff];
      }
      tokens.push(token);
    }
  }
  return { tokens, depth: stack.depth - 1 };
}

module.exports = { tokenize };
