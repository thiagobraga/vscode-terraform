#!/usr/bin/env node
// Drives a real VS Code with this extension under development and captures proof.
// Usage: xvfb-run -a -s "-screen 0 1600x1200x24" node .claude/skills/verify-terraform-syntax/drive.js [options]
//   --out <dir>      where screenshots and report.json go (default .verification)
//   --file <path>    file to open (default examples/sample.tf)
//   --themes <a,b>   theme labels (default: all of THEMES)
//   --language <n>   language name expected in the status bar (default Terraform)
//   --inspect <txt>  also screenshot "Inspect Editor Tokens and Scopes" on the first <txt>
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require("playwright-core");

const root = path.resolve(__dirname, "../../..");
const THEMES = {
  "Default Dark Modern": null,
  "Default Light Modern": null,
  Monokai: null,
  Nord: "arcticicestudio.nord-visual-studio-code-",
  "Atom One Dark": "akamud.vscode-theme-onedark-",
  "GitHub Dark Default": "github.github-vscode-theme-",
  "GitHub Light Default": "github.github-vscode-theme-",
};

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const out = path.resolve(option("--out", path.join(root, ".verification")));
const file = path.resolve(option("--file", path.join(root, "examples/sample.tf")));
const themes = option("--themes", Object.keys(THEMES).join(",")).split(",");
const inspect = option("--inspect");
const language = option("--language", "Terraform");
// Tall enough to show the whole file at once (18px a line), within the Xvfb screen.
const height = Math.min(6400, fs.readFileSync(file, "utf8").split("\n").length * 18 + 180);
const executablePath = process.env.VSCODE_BIN ?? "/usr/share/code/code";
const installed = process.env.VSCODE_EXTENSIONS ?? path.join(os.homedir(), ".vscode/extensions");
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

async function run(theme) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "vt-"));
  const extensions = path.join(profile, "ext");
  fs.mkdirSync(extensions);
  fs.mkdirSync(path.join(profile, "User"));
  const prefix = THEMES[theme];
  if (prefix) {
    const dir = fs.readdirSync(installed).find((d) => d.startsWith(prefix));
    if (!dir) return { theme, skipped: `theme extension ${prefix}* is not installed` };
    fs.cpSync(path.join(installed, dir), path.join(extensions, dir), { recursive: true });
  }
  fs.writeFileSync(
    path.join(profile, "User/settings.json"),
    JSON.stringify({
      "workbench.colorTheme": theme,
      "workbench.startupEditor": "none",
      "workbench.secondarySideBar.defaultVisibility": "hidden",
      "workbench.tips.enabled": false,
      "chat.disableAIFeatures": true,
      "editor.minimap.enabled": false,
      "breadcrumbs.enabled": false,
      "editor.fontSize": 13,
      "editor.lineHeight": 18,
      "editor.stickyScroll.enabled": false,
      "telemetry.telemetryLevel": "off",
      "update.mode": "none",
      "extensions.ignoreRecommendations": true,
    }),
  );
  const app = await _electron.launch({
    executablePath,
    args: [
      `--extensionDevelopmentPath=${root}`,
      `--user-data-dir=${profile}`,
      `--extensions-dir=${extensions}`,
      "--disable-workspace-trust",
      "--skip-welcome",
      "--skip-release-notes",
      "--disable-gpu",
      "--no-sandbox",
      file,
    ],
  });
  try {
    const page = await app.firstWindow();
    await app.evaluate(
      ({ BrowserWindow }, height) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1100, height }),
      height,
    );
    await page.locator(".view-line span span").first().waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: language, exact: true }).waitFor({ timeout: 30000 });
    // The grammar and theme apply after the first paint.
    await page.waitForFunction(
      () => new Set([...document.querySelectorAll(".view-line span span")].map((s) => getComputedStyle(s).color)).size >= 4,
      null,
      { timeout: 30000 },
    );
    await page.waitForTimeout(1500);
    const screenshots = [`${slug(theme)}.png`];
    await page.screenshot({ path: path.join(out, screenshots[0]) });
    const result = await page.evaluate(() => {
      const spans = [...document.querySelectorAll(".view-line span span")];
      const colorOf = (text) => {
        const span = spans.find((s) => s.textContent.trim() === text);
        return span ? getComputedStyle(span).color : null;
      };
      return {
        background: getComputedStyle(document.querySelector(".monaco-editor")).backgroundColor,
        distinctColors: new Set(spans.map((s) => getComputedStyle(s).color)).size,
        tokens: Object.fromEntries(["terraform", "resource", "locals", "for_each"].map((t) => [t, colorOf(t)])),
      };
    });
    if (inspect) {
      // Lines outside the viewport are not in the DOM, so find scrolls to the text.
      await page.keyboard.press("Control+F");
      await page.keyboard.type(inspect);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Control+Shift+P");
      await page.keyboard.type("Developer: Inspect Editor Tokens and Scopes");
      await page.keyboard.press("Enter");
      await page.locator(".token-inspect-widget").waitFor();
      screenshots.push(`${slug(theme)}-scopes.png`);
      await page.screenshot({ path: path.join(out, screenshots[1]) });
    }
    return { theme, ...result, screenshots };
  } finally {
    await app.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const report = [];
  for (const theme of themes) {
    report.push(await run(theme).catch((error) => ({ theme, error: error.message.split("\n")[0] })));
    console.log(JSON.stringify(report.at(-1)));
  }
  fs.writeFileSync(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  // A theme that silently fell back to the default would repeat another theme's colors.
  const signatures = report.filter((r) => r.tokens).map((r) => JSON.stringify([r.background, r.tokens]));
  const failed = report.filter((r) => r.error || r.skipped).length;
  if (failed || new Set(signatures).size !== signatures.length) process.exitCode = 1;
}

main();
