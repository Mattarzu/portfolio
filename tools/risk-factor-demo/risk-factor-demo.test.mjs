import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const {
  evaluatePosition,
  SAFE,
  WATCH,
  LIQUIDATE,
  NO_DEBT,
  INVALID,
} = require("../../assets/js/risk-factor-demo.js");

function evaluateFactor(factor) {
  return evaluatePosition({
    collateral: factor * 10_000,
    debt: 10_000,
    threshold: 1,
  });
}

test("status uses the unrounded health factor at the liquidation boundary", () => {
  const below = evaluateFactor(0.9992);
  assert.equal(below.state, LIQUIDATE);
  assert.ok(below.factor < 1);
  assert.equal(below.factorText, "1.00");

  const exact = evaluateFactor(1);
  assert.equal(exact.state, WATCH);
  assert.equal(exact.factor, 1);
  assert.equal(exact.factorText, "1.00");

  const justAbove = evaluateFactor(1.0001);
  assert.equal(justAbove.state, WATCH);
  assert.ok(justAbove.factor > 1);
  assert.equal(justAbove.factorText, "1.00");
});

test("status uses the unrounded health factor at the watch/safe boundary", () => {
  const belowSafe = evaluateFactor(1.4992);
  assert.equal(belowSafe.state, WATCH);
  assert.ok(belowSafe.factor < 1.5);
  assert.equal(belowSafe.factorText, "1.50");

  const exactSafe = evaluateFactor(1.5);
  assert.equal(exactSafe.state, SAFE);
  assert.equal(exactSafe.factor, 1.5);
  assert.equal(exactSafe.factorText, "1.50");

  const justSafe = evaluateFactor(1.5001);
  assert.equal(justSafe.state, SAFE);
  assert.ok(justSafe.factor > 1.5);
  assert.equal(justSafe.factorText, "1.50");
});

test("nearby rounding traps stay on the exact side of each threshold", () => {
  assert.equal(evaluateFactor(0.995).state, LIQUIDATE);
  assert.equal(evaluateFactor(0.9999).state, LIQUIDATE);
  assert.equal(evaluateFactor(1.499).state, WATCH);
  assert.equal(evaluateFactor(1.4999).state, WATCH);
});

test("published demo presets keep their documented bands", () => {
  assert.equal(
    evaluatePosition({ collateral: 9200, debt: 4000, threshold: 0.8 }).state,
    SAFE,
  );
  assert.equal(
    evaluatePosition({ collateral: 6000, debt: 4000, threshold: 0.8 }).state,
    WATCH,
  );
  assert.equal(
    evaluatePosition({ collateral: 5000, debt: 4200, threshold: 0.8 }).state,
    LIQUIDATE,
  );
});

test("display rounding does not change the stored exact factor", () => {
  const result = evaluateFactor(0.9992);
  assert.equal(result.factor, 0.9992);
  assert.equal(result.factorText, "1.00");
  assert.notEqual(result.factor, Number(result.factorText));
});

test("no-debt and invalid inputs keep their existing states", () => {
  assert.equal(
    evaluatePosition({ collateral: 1000, debt: 0, threshold: 0.8 }).state,
    NO_DEBT,
  );
  assert.equal(
    evaluatePosition({ collateral: "nope", debt: 1000, threshold: 0.8 }).state,
    INVALID,
  );
});
