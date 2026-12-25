import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { BRAIN_1_SYSTEM_PROMPT } from "./prompt.js";
import { BRAIN_1_RESPONSE_SCHEMA } from "./schemaConfig.js";
import { brain1ToBrain2 } from "./brain1ToBrain2.mjs";

async function callGeminiWithRetry(ai, params, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      const msg = String(err?.message || "");
      const isTransient =
        err?.status === 503 ||
        err?.status === 429 ||
        msg.includes("503") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("429");

      if (!isTransient || attempt === maxRetries) {
        throw err;
      }

      const delayMs = attempt * 2000;
      console.log(
        `Server busy (${err?.status || "503"}). Retrying in ${delayMs / 1000}s (attempt ${attempt}/${maxRetries});`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({}); // Reads GEMINI_API_KEY from environment
const casesPath = path.join(__dirname, "dry_run_cases.json");
const cases = JSON.parse(fs.readFileSync(casesPath, "utf-8"));

const baseKey = (key = "") => String(key).replace(/\d+$/, "");

function validateHardRules(actual, expected, question = "") {
  const hardErrors = [];
  const softWarnings = [];
  const rawStr = JSON.stringify(actual);

  if (/\bparts?\b/i.test(rawStr)) {
    hardErrors.push("Forbidden 'part' terminology found in output.");
  }

  if (!Array.isArray(actual?.phases)) {
    hardErrors.push("Missing or invalid 'phases' array.");
    return { hardErrors, softWarnings };
  }

  if (actual.phases.length !== expected.phases.length) {
    hardErrors.push(
      `Phase count mismatch: expected ${expected.phases.length}, got ${actual.phases.length}.`
    );
  }

  const labelRegex = /^.+\([A-Za-z0-9_]+\)$/;
  const hasExplicitDistOrDisp = /\b(distance|displacement)\b/i.test(question);

  for (const phaseObj of actual.phases) {
    if (typeof phaseObj?.phase !== "number") {
      hardErrors.push("Phase entry missing numeric 'phase'.");
    }
    for (const p of phaseObj?.parameters ?? []) {
      if (!labelRegex.test(String(p?.label || ""))) {
        hardErrors.push(`Label '${p?.label}' does not match '<Name>(<symbol>)'.`);
      }
      if (
        !hasExplicitDistOrDisp &&
        /\b(distance|displacement)\b/i.test(String(p?.label || ""))
      ) {
        hardErrors.push(
          `Disallowed distance/displacement label '${p?.label}' without explicit wording.`
        );
      }
    }
  }

  const expectedParams = expected.phases.flatMap((ph) =>
    (ph.parameters ?? []).map(
      (p) => `${ph.phase}:${baseKey(p.key)}:${p.value}:${p.unit}`
    )
  );
  const actualParams = actual.phases.flatMap((ph) =>
    (ph.parameters ?? []).map(
      (p) => `${ph.phase}:${baseKey(p.key)}:${p.value}:${p.unit}`
    )
  );

  for (const item of expectedParams) {
    if (!actualParams.includes(item)) {
      hardErrors.push(`Missing/mismatched parameter tuple '${item}'.`);
    }
  }

  const expectedLabels = expected.phases
    .flatMap((ph) => (ph.parameters ?? []).map((p) => p.label))
    .sort();
  const actualLabels = actual.phases
    .flatMap((ph) => (ph.parameters ?? []).map((p) => p.label))
    .sort();

  if (JSON.stringify(expectedLabels) !== JSON.stringify(actualLabels)) {
    softWarnings.push(
      `Label wording diff -> expected ${JSON.stringify(expectedLabels)}, got ${JSON.stringify(actualLabels)}`
    );
  }

  return { hardErrors, softWarnings };
}

function runAdapterRelative2dTests() {
  const adapterCases = [
    {
      name: "1D relative velocity (Train A vs Train B)",
      input: {
        mode: "relative_2d",
        detectedFrame: "ground",
        secondaryBodies: [
          { id: "train_a", name: "Train A", relativeTo: "ground", velocity: { x: 20, y: 0 } },
          { id: "train_b", name: "Train B", relativeTo: "train_a", velocity: { x: -15, y: 0 } },
        ],
        phases: [{ phase: 1, parameters: [{ key: "t", value: 2 }] }],
      },
      check(out) {
        assert.equal(out.mode, "relative_2d");
        assert.deepEqual(out.warnings, []);
        assert.equal(out.secondaryBodies.length, 2);
        assert.equal(out.primaryBody.phases[0].duration, 2);
        assert.deepEqual(out.primaryBody.phases[0].initialVelocity, { x: 5, y: 0 });
      },
    },
    {
      name: "2D frame shift (Car vs Wind)",
      input: {
        mode: "relative_2d",
        detectedFrame: "ground",
        secondaryBodies: [
          { id: "car", name: "Car", relativeTo: "ground", velocity: { x: 12, y: 0 } },
          { id: "wind", name: "Wind", relativeTo: "car", velocity: { x: 0, y: 5 } },
        ],
        phases: [{ phase: 1, parameters: [{ key: "t", value: 1 }] }],
      },
      check(out) {
        assert.equal(out.mode, "relative_2d");
        assert.ok(!out.warnings.includes("MISSING_SECONDARY_BODIES"));
        assert.ok(!out.warnings.includes("RIVER_CROSSING_OUT_OF_V1_SCOPE"));
        assert.deepEqual(out.primaryBody.phases[0].initialVelocity, { x: 12, y: 5 });
      },
    },
    {
      name: "Missing secondaryBodies guard",
      input: {
        mode: "relative_2d",
        detectedFrame: "ground",
        secondaryBodies: [],
      },
      check(out) {
        assert.ok(out.warnings.includes("MISSING_SECONDARY_BODIES"));
        assert.ok(out.warnings.includes("DEFAULT_DURATION_USED"));
      },
    },
    {
      name: "River-boat crossing out-of-scope guard",
      input: {
        mode: "relative_2d",
        crossingDistance_m: 120,
        secondaryBodies: [
          { id: "river", name: "River", relativeTo: "ground", velocity: { x: 3, y: 0 } },
          { id: "boat", name: "Boat", relativeTo: "river", velocity: { x: 0, y: 5 } },
        ],
      },
      check(out) {
        assert.ok(out.warnings.includes("RIVER_CROSSING_OUT_OF_V1_SCOPE"));
      },
    },
    {
      name: "Non-positive duration guard",
      input: {
        mode: "relative_2d",
        secondaryBodies: [
          { id: "car", name: "Car", relativeTo: "ground", velocity: { x: 10, y: 0 } },
          { id: "wind", name: "Wind", relativeTo: "car", velocity: { x: 0, y: 4 } },
        ],
        phases: [{ phase: 1, parameters: [{ key: "t", value: 0 }] }],
      },
      check(out) {
        assert.ok(
          out.warnings.some((w) => w.includes("Ignored non-positive/invalid duration"))
        );
      },
    },
  ];

  let passed = 0;
  console.log(`Running ${adapterCases.length} offline relative_2d adapter checks...\n`);

  for (const c of adapterCases) {
    const out = brain1ToBrain2(c.input, { problemId: c.name });
    c.check(out);
    passed++;
    console.log(`PASS - ${c.name}`, { warnings: out.warnings });
  }

  console.log("--------------------------------------------------\n");
  return { passed, total: adapterCases.length };
}

async function runDryTests() {
  const adapterResult = runAdapterRelative2dTests();

  console.log(`Running ${cases.length} dry-run cases for Brain 1...\n`);
  let passedCount = 0;

  for (const testCase of cases) {
    const response = await callGeminiWithRetry(ai, {
      model: "gemini-3.5-flash-lite",
      contents: testCase.question,
      config: {
        systemInstruction: BRAIN_1_SYSTEM_PROMPT,
        responseMimeType: "application/json",
        responseSchema: BRAIN_1_RESPONSE_SCHEMA,
        temperature: 0,
      },
    });

    const actual = JSON.parse(response.text);
    const { hardErrors, softWarnings } = validateHardRules(
      actual,
      testCase.expected,
      testCase.question
    );

    const passed = hardErrors.length === 0;
    if (passed) passedCount++;

    console.log(`${passed ? "PASS" : "FAIL"} - ${testCase.id}`);
    console.log("Question:", testCase.question);

    if (softWarnings.length > 0) {
      console.log("Soft warnings:", softWarnings);
    }

    if (!passed) {
      console.log("Hard errors:", hardErrors);
      console.log("Expected:", JSON.stringify(testCase.expected, null, 2));
      console.log("Actual:  ", JSON.stringify(actual, null, 2));
    }
    console.log("--------------------------------------------------\n");
  }

  console.log(
    `Summary: dry-run ${passedCount}/${cases.length} passed, adapter ${adapterResult.passed}/${adapterResult.total} passed.`
  );

  if (passedCount < cases.length || adapterResult.passed < adapterResult.total) {
    process.exitCode = 1;
  }
}

runDryTests().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});