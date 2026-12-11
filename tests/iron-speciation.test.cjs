const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const context = {window: {}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../Script/IronSpeciation.js"), "utf8"), context);
const {estimate, factor} = context.window.IronSpeciation;

test("Le Maitre volcanic computes weight ratio and conserves total iron", () => {
  const result = estimate({iron: 10, silica: 50, sodium: 3, potassium: 1},
    {method: "volcanic", basis: "FeOT", total: "iron", silica: "silica", sodium: "sodium", potassium: "potassium"});
  assert.equal(result.reason, null);
  assert.ok(Math.abs(result.ox - 0.632) < 1e-12);
  assert.ok(Math.abs(result.feo + factor * result.fe2o3 - 10) < 1e-12);
  assert.ok(Math.abs(result.feo / (result.feo + result.fe2o3) - result.ox) < 1e-12);
});

test("explicit ratio and Fe2O3-total conserve iron", () => {
  const result = estimate({iron: 10}, {method: "ratio", basis: "Fe2O3T", total: "iron", ratio: 0.2});
  assert.equal(result.reason, null);
  assert.ok(Math.abs(result.fe2o3 / result.feo - 0.2) < 1e-12);
  assert.ok(Math.abs(result.feo + factor * result.fe2o3 - 10 * factor) < 1e-12);
});

test("invalid and censored data are excluded rather than imputed", () => {
  const options = {method: "volcanic", basis: "FeOT", total: "iron", silica: "silica", sodium: "sodium", potassium: "potassium"};
  for (const value of [null, "", "<1", -1, "NaN", Infinity]) {
    const result = estimate({iron: value, silica: 50, sodium: 3, potassium: 1}, options);
    assert.equal(result.feo, null);
    assert.ok(result.reason);
  }
  assert.match(estimate({iron: 10, silica: 500, sodium: 3, potassium: 1}, options).reason, /outside 0–1/);
  assert.match(estimate({iron: 10}, {method: "ratio", basis: "FeOT", total: "iron", ratio: ""}).reason, /Missing/);
});

test("plutonic equation and zero iron", () => {
  const result = estimate({iron: 0, silica: 70, sodium: 3, potassium: 4},
    {method: "plutonic", basis: "FeOT", total: "iron", silica: "silica", sodium: "sodium", potassium: "potassium"});
  assert.ok(Math.abs(result.ox - (0.88 - 0.0016 * 70 - 0.027 * 7)) < 1e-12);
  assert.equal(result.feo, 0);
  assert.equal(result.fe2o3, 0);
});
