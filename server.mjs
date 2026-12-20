import "dotenv/config";
import express from "express";
import { extractBrain1FromQuestion } from "./brain_1/extractBrain1.mjs";

const app = express();
app.use(express.json());

app.post("/api/extract-brain1", async (req, res) => {
  const startMs = Date.now();
  try {
    const { problemText } = req.body || {};
    if (!problemText || !String(problemText).trim()) {
      return res.status(400).json({ error: "problemText is required" });
    }

    const cleanText = String(problemText).trim();
    const result = await extractBrain1FromQuestion(cleanText);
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

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Brain 1 API server running on http://localhost:${PORT}`);
});