import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
// @ts-ignore
import BRAIN_1_SYSTEM_PROMPT from "./prompt.js";
// @ts-ignore
import { BRAIN_1_RESPONSE_SCHEMA } from "./schemaConfig.js";
// @ts-ignore
import { brain1ToBrain2 } from "./brain1ToBrain2.mjs";
import { createBrain2Session } from "../math-engine/index.ts";

// Live probe: runs each question RUNS times through Gemini, then through the
// adapter and Brain 2. Each case gets:
//   VARIANCE  (flag) - the Brain 1 JSON differs across runs, after ignoring key
//                      numbering (t1 vs t) and ordering
//   CATEGORY         - the first failing layer, in this order:
//                      API_ERROR > EXTRACTION (LLM/prompt) > CODE (adapter/Brain 2) > PASS
// Numbers are matched by absolute value, so a sign flip is not hidden here;
// the sign itself is checked by the final-answer comparison (CODE).

const RUNS = Number(process.env.RUNS ?? 3);
const here = path.dirname(fileURLToPath(import.meta.url));
const cases: any[] = JSON.parse(fs.readFileSync(path.join(here, "live_cases.json"), "utf8"));
const ai = new GoogleGenAI({});
const outDir = path.join(here, "live_results");
fs.mkdirSync(outDir, { recursive: true });

async function callOnce(question: string): Promise<string> {
  const res = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: question,
    config: {
      systemInstruction: BRAIN_1_SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: BRAIN_1_RESPONSE_SCHEMA,
      temperature: 0,
    },
  });
  return String(res.text ?? "");
}

function allNumbers(obj: any): number[] {
  const out: number[] = [];
  const walk = (v: any) => {
    if (typeof v === "number" && Number.isFinite(v)) out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(obj);
  return out;
}

function near(a: number, b: number, tol: number) {
  return Math.abs(a - b) <= tol;
}

// Semantic fingerprint of a Brain 1 JSON: ignores labels, key numbering (t1 -> t,
// a2 -> a) and ordering of parameters / bodies, so only real differences count.
function canonical(j: any): string {
  const byJson = (a: any, b: any) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);
  const phases = (j?.phases ?? []).map((p: any) => ({
    phase: p.phase,
    params: (p.parameters ?? [])
      .map((x: any) => ({ key: String(x.key).replace(/\d+$/, ""), value: x.value, unit: x.unit }))
      .sort(byJson),
  }));
  const bodies = (j?.secondaryBodies ?? [])
    .map((b: any) => ({ id: b.id, relativeTo: b.relativeTo ?? null, velocity: b.velocity }))
    .sort(byJson);
  return JSON.stringify({ mode: j?.mode ?? null, phases, bodies });
}

function runBrain2(brain1: any, c: any) {
  const adapted = brain1ToBrain2(brain1, { problemId: c.id, targets: c.targets });
  const { warnings, missing, needsConfirmation, ...brain2Input } = adapted;
  // No activeFrame override: the frame comes from brain1.target via the adapter.
  const session = createBrain2Session(brain2Input as any);
  const got = (session.result.highlightedValues as any)[c.check.target];
  const value =
    typeof got === "number" ? got : got && typeof got === "object" ? got[c.check.component ?? "x"] : undefined;
  return { value, warnings, missing: missing ?? [], brain2Input };
}

async function main() {
  const summary: any[] = [];

  for (const c of cases) {
    console.log(`\n=== ${c.id}: ${c.question}`);
    const runs: any[] = [];

    for (let i = 0; i < RUNS; i++) {
      const run: any = { i };
      try {
        const text = await callOnce(c.question);
        run.raw = text;
        run.json = JSON.parse(text);
        run.numbersFound = c.expectNumbers.every((n: number) =>
          allNumbers(run.json).some((x) => near(Math.abs(x), Math.abs(n), c.tol ?? 0.05))
        );
        const b2 = runBrain2(run.json, c);
        run.answer = b2.value;
        run.warnings = b2.warnings;
        run.missing = b2.missing;
        run.answerOk = typeof b2.value === "number" && near(b2.value, c.check.value, c.check.tol ?? 0.5);
      } catch (err: any) {
        run.error = String(err?.message ?? err).slice(0, 200);
      }
      runs.push(run);
      fs.writeFileSync(path.join(outDir, `${c.id}_run${i + 1}.json`), JSON.stringify(run, null, 2));
      console.log(
        `  run ${i + 1}: ` +
          (run.error
            ? `ERROR ${run.error}`
            : `numbers=${run.numbersFound} answer=${run.answer?.toFixed?.(3) ?? run.answer} ok=${run.answerOk}` +
              (run.missing.length ? ` missing=${run.missing.map((m: any) => m.key).join(",")}` : ""))
      );
    }

    const ok = runs.filter((r) => !r.error);
    const distinct = new Set(ok.map((r) => canonical(r.json))).size;
    const variance = distinct > 1;

    let category: string;
    if (ok.length === 0) category = "API_ERROR";
    else if (ok.some((r) => !r.numbersFound)) category = "EXTRACTION";
    else if (ok.some((r) => !r.answerOk)) category = "CODE";
    else category = "PASS";

    console.log(`  => ${category}${variance ? " + VARIANCE" : ""} (distinct Brain 1 outputs: ${distinct}/${ok.length})`);
    summary.push({ id: c.id, category, variance, distinctOutputs: distinct, okRuns: ok.length });
  }

  fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify(summary, null, 2));
  console.log("\n== SUMMARY ==");
  console.table(summary);
}

main().catch((err) => {
  console.error("Live probe failed:", err);
  process.exit(1);
});