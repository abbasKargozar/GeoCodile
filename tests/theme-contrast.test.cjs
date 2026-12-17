const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

function luminance(hex) {
  if (hex.length === 4) hex = `#${Array.from(hex.slice(1), digit => digit + digit).join("")}`;
  const channels = hex.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

test("shared text colors remain readable on light and dark surfaces", () => {
  const css = fs.readFileSync("Style/main.css", "utf8");
  for (const selector of [":root", '[data-theme="dark"]']) {
    const block = css.slice(css.indexOf(selector) + selector.length).match(/\{([^}]*)\}/)[1];
    const colors = Object.fromEntries(Array.from(block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6}|#[0-9a-f]{3})\b/gi), match => [match[1], match[2]]));
    for (const textColor of ["--text", "--text-2", "--text-muted", "--brand", "--success", "--warning", "--error", "--calculation"]) {
      for (const background of ["--bg-app", "--bg-surface", "--bg-elevated"]) {
        const values = [luminance(colors[textColor]), luminance(colors[background])].sort((first, second) => second - first);
        const contrast = (values[0] + 0.05) / (values[1] + 0.05);
        assert.ok(contrast >= 4.5, `${selector} ${textColor} on ${background}: ${contrast.toFixed(2)}`);
      }
    }
  }
});
