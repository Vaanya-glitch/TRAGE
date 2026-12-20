import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { BRAIN_1_SYSTEM_PROMPT } from "./prompt.js";
import { BRAIN_1_RESPONSE_SCHEMA } from "./schemaConfig.js";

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

  // Check values/units/base-keys per phase (ignoring indexing & clue wording)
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

  // Soft warning for label/symbol phrasing differences (order-independent)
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

async function runDryTests() {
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

  console.log(`Summary: ${passedCount}/${cases.length} passed.`);
}

runDryTests().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});cd