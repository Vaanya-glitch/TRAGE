import assert from "node:assert/strict";
import { brain1ToBrain2 } from "./brain1ToBrain2.mjs";

// Offline adapter checks. No API key needed.
// They test relative_2d using the `target` field that Brain 1 now returns.
// The live check (Gemini -> adapter -> Brain 2 answer) is in liveProbe.ts.

const body = (id, name, relativeTo, x, y) => ({ id, name, relativeTo, velocity: { x, y } });
const oneT = [{ phase: 1, parameters: [{ key: "t", value: 2 }] }];

const cases = [
  {
    name: "Cars A vs B, both west (f05): frame is carB, primary v = -20",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("carA", "Car A", "ground", -20, 0), body("carB", "Car B", "ground", -30, 0)],
      target: { body: "carA", relativeTo: "carB" },
      phases: oneT,
    },
    check(out) {
      assert.equal(out.detectedFrame, "carB");
      assert.equal(out.primaryBody.id, "carA");
      assert.deepEqual(out.primaryBody.phases[0].initialVelocity, { x: -20, y: 0 });
      assert.equal(out.needsConfirmation, false);
    },
  },
  {
    name: "Trains A vs B, list order normal: frame train_b, primary v = 20",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("train_a", "Train A", "ground", 20, 0), body("train_b", "Train B", "ground", -15, 0)],
      target: { body: "train_a", relativeTo: "train_b" },
      phases: oneT,
    },
    check(out) {
      assert.equal(out.detectedFrame, "train_b");
      assert.deepEqual(out.primaryBody.phases[0].initialVelocity, { x: 20, y: 0 });
      assert.equal(out.needsConfirmation, false);
    },
  },
  {
    name: "Trains A vs B, list order reversed: target still decides (frame train_b)",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("train_b", "Train B", "ground", -15, 0), body("train_a", "Train A", "ground", 20, 0)],
      target: { body: "train_a", relativeTo: "train_b" },
      phases: oneT,
    },
    check(out) {
      assert.equal(out.primaryBody.id, "train_a");
      assert.equal(out.detectedFrame, "train_b");
      assert.deepEqual(out.primaryBody.phases[0].initialVelocity, { x: 20, y: 0 });
    },
  },
  {
    name: "Chained: B is relative to A (B ground = 20 - 15 = 5), target A vs B -> primary v = 20, frame train_b",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("train_a", "Train A", "ground", 20, 0), body("train_b", "Train B", "train_a", -15, 0)],
      target: { body: "train_a", relativeTo: "train_b" },
      phases: oneT,
    },
    check(out) {
      assert.equal(out.detectedFrame, "train_b");
      assert.deepEqual(out.primaryBody.phases[0].initialVelocity, { x: 20, y: 0 });
      const b = out.secondaryBodies.find((s) => s.id === "train_b");
      assert.deepEqual(b.phases[0].initialVelocity, { x: 5, y: 0 });
      assert.equal(out.needsConfirmation, false);
    },
  },
  {
    name: "Car + wind (2D): wind vs car -> primary ground v = (12, 5), frame car",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("car", "Car", "ground", 12, 0), body("wind", "Wind", "car", 0, 5)],
      target: { body: "wind", relativeTo: "car" },
      phases: oneT,
    },
    check(out) {
      assert.equal(out.detectedFrame, "car");
      assert.deepEqual(out.primaryBody.phases[0].initialVelocity, { x: 12, y: 5 });
      assert.equal(out.needsConfirmation, false);
    },
  },
  {
    name: "Target relativeTo ground: frame stays detectedFrame (ground)",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("train_a", "Train A", "ground", 20, 0), body("train_b", "Train B", "ground", -15, 0)],
      target: { body: "train_a", relativeTo: "ground" },
      phases: oneT,
    },
    check(out) {
      assert.equal(out.detectedFrame, "ground");
      assert.deepEqual(out.primaryBody.phases[0].initialVelocity, { x: 20, y: 0 });
    },
  },
  {
    name: "No target: flagged as missing 'target', needsConfirmation = true",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("train_a", "Train A", "ground", 20, 0), body("train_b", "Train B", "ground", -15, 0)],
      phases: oneT,
    },
    check(out) {
      assert.ok(out.missing.some((m) => m.key === "target"));
      assert.equal(out.needsConfirmation, true);
    },
  },
  {
    name: "Target body not in the list: flagged as missing 'target'",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("carA", "Car A", "ground", -20, 0), body("carB", "Car B", "ground", -30, 0)],
      target: { body: "ghost", relativeTo: "carB" },
      phases: oneT,
    },
    check(out) {
      assert.ok(out.missing.some((m) => m.key === "target" && m.reason.includes("ghost")));
      assert.equal(out.needsConfirmation, true);
    },
  },
  {
    name: "relativeTo points to an unknown body: flagged as missing 'relativeTo'",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("carA", "Car A", "train_z", -20, 0), body("carB", "Car B", "ground", -30, 0)],
      target: { body: "carA", relativeTo: "carB" },
      phases: oneT,
    },
    check(out) {
      assert.ok(out.missing.some((m) => m.key === "relativeTo"));
      assert.equal(out.needsConfirmation, true);
    },
  },
  {
    name: "Circular relativeTo (A -> B -> A): flagged, not silently 0",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("carA", "Car A", "carB", 5, 0), body("carB", "Car B", "carA", 5, 0)],
      target: { body: "carA", relativeTo: "carB" },
      phases: oneT,
    },
    check(out) {
      assert.ok(out.missing.some((m) => m.reason === "circular reference"));
      assert.equal(out.needsConfirmation, true);
    },
  },
  {
    name: "Missing relativeTo on a body: flagged as missing 'relativeTo'",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [
        { id: "carA", name: "Car A", velocity: { x: -20, y: 0 } },
        body("carB", "Car B", "ground", -30, 0),
      ],
      target: { body: "carA", relativeTo: "carB" },
      phases: oneT,
    },
    check(out) {
      assert.ok(out.missing.some((m) => m.key === "relativeTo"));
      assert.equal(out.needsConfirmation, true);
    },
  },
  {
    name: "No bodies at all: MISSING_SECONDARY_BODIES warning and needsConfirmation",
    input: { mode: "relative_2d", detectedFrame: "ground", secondaryBodies: [] },
    check(out) {
      assert.ok(out.warnings.includes("MISSING_SECONDARY_BODIES"));
      assert.equal(out.needsConfirmation, true);
    },
  },
  {
    name: "Zero duration is ignored with a warning",
    input: {
      mode: "relative_2d",
      detectedFrame: "ground",
      secondaryBodies: [body("carA", "Car A", "ground", -20, 0), body("carB", "Car B", "ground", -30, 0)],
      target: { body: "carA", relativeTo: "carB" },
      phases: [{ phase: 1, parameters: [{ key: "t", value: 0 }] }],
    },
    check(out) {
      assert.ok(out.warnings.some((w) => w.includes("Ignored non-positive/invalid duration")));
    },
  },
  {
    name: "Crossing width given: RIVER_CROSSING_OUT_OF_V1_SCOPE warning",
    input: {
      mode: "relative_2d",
      crossingDistance_m: 120,
      secondaryBodies: [body("river", "River", "ground", 3, 0), body("boat", "Boat", "river", 0, 5)],
      target: { body: "boat", relativeTo: "river" },
    },
    check(out) {
      assert.ok(out.warnings.includes("RIVER_CROSSING_OUT_OF_V1_SCOPE"));
    },
  },
];

let passed = 0;
console.log(`Running ${cases.length} offline relative_2d adapter checks...\n`);

for (const c of cases) {
  try {
    const out = brain1ToBrain2(c.input, { problemId: c.name });
    c.check(out);
    passed++;
    console.log(`PASS - ${c.name}`);
  } catch (err) {
    console.log(`FAIL - ${c.name}\n  ${err.message.split("\n").slice(0, 6).join("\n  ")}`);
  }
}

console.log(`\nSummary: ${passed}/${cases.length} offline checks passed.`);
if (passed < cases.length) process.exitCode = 1;