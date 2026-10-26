import { test } from "node:test";
import assert from "node:assert/strict";
import { convertToIls } from "../lib/fx.js";

const rates = { ILS: 3.7, EUR: 0.92, USD: 1 };

test("convertToIls passes ILS through unchanged", () => {
  assert.equal(convertToIls(100, "ILS", rates), 100);
});

test("convertToIls converts USD directly via the ILS rate", () => {
  assert.equal(convertToIls(100, "USD", rates), 370);
});

test("convertToIls converts a third currency via USD", () => {
  const result = convertToIls(92, "EUR", rates);
  assert.ok(Math.abs(result - 370) < 0.01);
});
