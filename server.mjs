import "dotenv/config";
import express from "express";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractBrain1FromQuestion } from "./brain_1/extractBrain1.mjs";
import { brain1ToBrain2 } from "./brain_1/brain1ToBrain2.mjs";
import { createBrain2Session } from "./math-engine/index.ts";
import { applyConfirmedValues } from "./brain_1/applyConfirmed.mjs";

const app = express();

// Brain 2 results are saved here, one JSON file per confirmed solve.
const RESULTS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "brain_2_results");
app.use(express.json());

app.post("/api/extract-brain1", async (req, res) => {
  const startMs = Date.now();
  try {
    const { problemText, mode } = req.body || {};
    if (!problemText || !String(problemText).trim()) {
      return res.status(400).json({ error: "problemText is required" });
    }

    const cleanText = String(problemText).trim();
    const result = await extractBrain1FromQuestion(cleanText, { mode });
    const elapsedMs = Date.now() - startMs;

    console.log(`[Brain 1] ${elapsedMs}ms | phases=${result?.phases?.length ?? 0}`);
    if (process.env.DEBUG_BRAIN1 === "1") {
      console.log("[Brain 1 RAW]", JSON.stringify(result, null, 2));
    }

    return res.json(result);
  } catch (err) {
    const elapsedMs = Date.now() - startMs;
    console.error(`Brain 1 extraction error (${elapsedMs}ms):`, err);
    return res.status(500).json({ error: "Failed to extract parameters" });
  }
});

app.post("/api/solve", async (req, res) => {
  const startMs = Date.now();
  try {
    const { problemText, problemId, activeFrame } = req.body || {};
    if (!problemText || !String(problemText).trim()) {
      return res.status(400).json({ error: "problemText is required" });
    }

    const cleanText = String(problemText).trim();
    const brain1 = await extractBrain1FromQuestion(cleanText);

    const adapted = brain1ToBrain2(brain1, {
      problemId: problemId || `prob_${Date.now()}`,
      problemText: cleanText,
    });

    const warnings = Array.isArray(adapted?.warnings) ? adapted.warnings : [];
    const brain2Input = adapted?.brain2Input ?? adapted;

    if (warnings.length > 0) {
      console.warn("[Adapter Warnings]", warnings);
    }

    const session = createBrain2Session(brain2Input, activeFrame);
    const elapsedMs = Date.now() - startMs;
    console.log(`[Solve] ${elapsedMs}ms | mode=${brain2Input.mode}`);

    return res.json({
      brain1,
      brain2Input,
      warnings,
      result: session.result,
    });
  } catch (err) {
    const elapsedMs = Date.now() - startMs;
    console.error(`Solve pipeline error (${elapsedMs}ms):`, err);
    return res.status(500).json({ error: "Failed to solve kinematics problem" });
  }
});

// Solves the problem using the values the user confirmed on the card.
app.post("/api/solve-confirmed", async (req, res) => {
  const startMs = Date.now();
  try {
    const { brain1, confirmedParts, problemText } = req.body || {};
    if (!brain1 || typeof brain1 !== "object") {
      return res.status(400).json({ error: "brain1 is required" });
    }

    const { patched, errors } = applyConfirmedValues(brain1, confirmedParts);
    if (errors.length > 0) {
      return res.status(400).json({ error: "Invalid confirmed values", details: errors });
    }

    const adapted = brain1ToBrain2(patched, {
      problemId: `prob_${Date.now()}`,
      problemText: String(problemText ?? ""),
    });

    if (Array.isArray(adapted?.missing) && adapted.missing.length > 0) {
      return res.status(422).json({ error: "Missing values", missing: adapted.missing });
    }

    const brain2Input = adapted?.brain2Input ?? adapted;
    const session = createBrain2Session(brain2Input);

    // Save the Brain 2 result to a file, so it can be checked later.
    const savedAt = new Date().toISOString();
    const fileName = `${brain2Input.problemId}_${savedAt.replace(/[:.]/g, "-")}.json`;
    await mkdir(RESULTS_DIR, { recursive: true });
    await writeFile(
      path.join(RESULTS_DIR, fileName),
      JSON.stringify(
        {
          savedAt,
          problemText: String(problemText ?? ""),
          confirmedParts: confirmedParts ?? {},
          brain2Input,
          warnings: Array.isArray(adapted?.warnings) ? adapted.warnings : [],
          result: session.result,
        },
        null,
        2
      ),
      "utf8"
    );

    const elapsedMs = Date.now() - startMs;
    console.log(`[Solve confirmed] ${elapsedMs}ms | mode=${brain2Input.mode} | saved=${fileName}`);

    return res.json({
      savedAs: fileName,
      warnings: Array.isArray(adapted?.warnings) ? adapted.warnings : [],
      highlightedValues: session.result.highlightedValues,
      result: session.result,
    });
  } catch (err) {
    const elapsedMs = Date.now() - startMs;
    console.error(`Confirmed solve error (${elapsedMs}ms):`, err);
    return res.status(500).json({ error: "Failed to solve confirmed values" });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`TRAGE API server running on http://localhost:${PORT}`);
});