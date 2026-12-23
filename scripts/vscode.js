// Tokenizes with the grammars and themes of the installed VS Code, as the editor does.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vsctm = require("vscode-textmate");
const oniguruma = require("vscode-oniguruma");

const root = path.join(__dirname, "..");
const builtin = process.env.VSCODE_BUILTIN ?? "/usr/share/code/resources/app/extensions";
const user = path.join(os.homedir(), ".vscode/extensions");

function readJsonc(file) {
  const text = fs.readFileSync(file, "utf8");
  const stripped = text.replace(/("(?:[^"\\]|\\.)*")|\/\/.*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? "");
  return JSON.parse(stripped.replace(/("(?:[^"\\]|\\.)*")|,(?=\s*[}\]])/g, (m, str) => str ?? ""));
}

function loadTheme(file) {
  const theme = readJsonc(file);
  const base = theme.include ? loadTheme(path.join(path.dirname(file), theme.include)) : { colors: {}, rules: [] };
  return {
    colors: { ...base.colors, ...theme.colors },
    rules: [...base.rules, ...(theme.tokenColors ?? theme.settings ?? [])],
  };
}

function extension(prefix) {
  const dir = fs.existsSync(user) && fs.readdirSync(user).find((d) => d.startsWith(prefix));
  return dir && path.join(user, dir);
}

const themes = [
  ["Dark+", builtin, "theme-defaults/themes/dark_plus.json"],
  ["Monokai", builtin, "theme-monokai/themes/monokai-color-theme.json"],
  ["Nord", extension("arcticicestudio.nord-"), "themes/nord-color-theme.json"],
  ["One Dark", extension("akamud.vscode-theme-onedark-"), "themes/OneDark.json"],
  ["GitHub Dark", extension("github.github-vscode-theme-"), "themes/dark-default.json"],
].map(([name, dir, file]) => ({ name, file: dir && path.join(dir, file) }));

const grammarFiles = {
  "source.hcl.terraform": path.join(root, "syntaxes/terraform.tmLanguage.json"),
  "source.hcl": path.join(root, "syntaxes/hcl.tmLanguage.json"),
  "source.json": path.join(builtin, "json/syntaxes/JSON.tmLanguage.json"),
  "source.shell": path.join(builtin, "shellscript/syntaxes/shell-unix-bash.tmLanguage.json"),
  "source.yaml": path.join(builtin, "yaml/syntaxes/yaml.tmLanguage.json"),
  // source.yaml only delegates to these.
  "source.yaml.1.0": path.join(builtin, "yaml/syntaxes/yaml-1.0.tmLanguage.json"),
  "source.yaml.1.1": path.join(builtin, "yaml/syntaxes/yaml-1.1.tmLanguage.json"),
  "source.yaml.1.2": path.join(builtin, "yaml/syntaxes/yaml-1.2.tmLanguage.json"),
  "source.yaml.1.3": path.join(builtin, "yaml/syntaxes/yaml-1.3.tmLanguage.json"),
  "source.yaml.embedded": path.join(builtin, "yaml/syntaxes/yaml-embedded.tmLanguage.json"),
};

let wasm;

async function createRegistry(files = grammarFiles) {
  wasm ??= oniguruma.loadWASM(fs.readFileSync(require.resolve("vscode-oniguruma/release/onig.wasm")).buffer);
  await wasm;
  return new vsctm.Registry({
    onigLib: Promise.resolve({
      createOnigScanner: (patterns) => new oniguruma.OnigScanner(patterns),
      createOnigString: (text) => new oniguruma.OnigString(text),
    }),
    loadGrammar: async (scope) => (files[scope] ? readJsonc(files[scope]) : null),
  });
}

function applyTheme(registry, theme) {
  const background = theme.colors["editor.background"] ?? "#1e1e1e";
  const foreground = theme.colors["editor.foreground"] ?? "#d4d4d4";
  registry.setTheme({ settings: [{ settings: { foreground, background } }, ...theme.rules] });
  return background;
}

module.exports = { applyTheme, createRegistry, grammarFiles, loadTheme, readJsonc, themes };
