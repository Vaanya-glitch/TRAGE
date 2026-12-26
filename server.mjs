import "dotenv/config";
import express from "express";
import { extractBrain1FromQuestion } from "./brain_1/extractBrain1.mjs";
import { brain1ToBrain2 } from "./brain_1/brain1ToBrain2.mjs";
import { createBrain2Session } from "./math-engine/index.ts";

const app = express();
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

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`TRAGE API server running on http://localhost:${PORT}`);
});