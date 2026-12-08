const test = require("node:test");
const assert = require("node:assert/strict");
global.window = {};
require("../Script/SymbolLibrary.js");
const {entries, resolve, svg, textSymbol, roman} = window.SymbolLibrary;

test("resolve standard numeric R symbols without changing the original value", () => {
  for (let code = 0; code <= 25; code++) {
    assert.equal(resolve(code).value, code);
    assert.equal(resolve(String(code)).value, code);
    assert.match(svg(resolve(code)), /^<svg /);
  }
  assert.equal(resolve(0).label, "Square");
  assert.equal(resolve(1).label, "Circle");
  assert.equal(resolve(4).label, "Cross");
  assert.equal(resolve(25).label, "Triangle down with fill");
  assert.equal(resolve("circle").value, 19);
  assert.equal(resolve("triangle-up").value, 17);
  assert.equal(resolve("unknown"), null);
  assert.equal(resolve(null), null);
  assert.equal(new Set(entries.map(entry => String(entry.value))).size, entries.length);
});

test("include filled, open and combined shapes with safe fixed SVG", () => {
  for (const value of ["rectangle-open", "rectangle-solid", "pentagon-plus", "hexagon-cross", "star-open", "star-solid"]) {
    assert.ok(resolve(value), value);
    assert.match(svg(resolve(value)), /^<svg /);
  }
  assert.match(svg(resolve(21)), /var\(--symbol-fill/);
  assert.match(svg(resolve(15)), /fill="currentColor"/);
  assert.match(svg(resolve(0)), /fill="none"/);
});

test("keep logo and typed characters distinct from numeric plotting codes", () => {
  assert.match(svg(resolve("geocodile-logo")), /geocodile-reference\.png/);
  for (const [kind, value] of [["upper", "A"], ["lower", "a"], ["number", "1"], ["roman", "I"]]) {
    const symbol = textSymbol(kind, value);
    assert.equal(resolve(symbol.value).text, value);
    assert.match(svg(symbol), /<text/);
  }
  assert.equal(resolve(1).label, "Circle");
  assert.equal(resolve("crocodile-head"), null);
  assert.equal(textSymbol("upper", "<script>"), null);
  assert.equal(textSymbol("roman", "IIII"), null);
  assert.equal(roman(0), null);
  assert.equal(roman(49), "XLIX");
  assert.equal(roman(3999), "MMMCMXCIX");
  assert.equal(roman(4000), null);
});

test("Roman symbols use serif letterforms and inherit their color", () => {
  const numeral = svg(resolve("text:roman:IV"));
  assert.match(numeral, /Georgia.*Times New Roman.*serif/);
  assert.match(numeral, /fill="currentColor"/);
  assert.doesNotMatch(numeral, /<path/);
  assert.match(svg(resolve("text:upper:I")), /fill="currentColor"/);
  assert.match(svg(resolve("text:number:1")), /fill="currentColor"/);
});
