import { GoogleGenAI } from "@google/genai";
import BRAIN_1_SYSTEM_PROMPT from "./prompt.js";
import { BRAIN_1_RESPONSE_SCHEMA } from "./schemaConfig.js";

const ai = new GoogleGenAI({}); // Reads GEMINI_API_KEY from environment

function isTimeParameter(param) {
  if (!param || typeof param !== "object") return false;
  const key = String(param.key ?? "").trim().toLowerCase();
  const symbol = String(param.symbol ?? "").trim().toLowerCase();
  const label = String(param.label ?? "").trim().toLowerCase();

  return (
    key === "time" ||
    key === "t" ||
    /^t\d*$/.test(key) ||
    /^t\d*$/.test(symbol) ||
    label.startsWith("time(")
  );
}

function normalizeTimeLabel(label, timeKey) {
  const upperKey = timeKey.toUpperCase();
  if (typeof label === "string" && label.trim().length > 0) {
    if (/\([^)]*\)/.test(label)) {
      return label.replace(/\([^)]*\)/, `(${timeKey})`);
    }
    return `${label.trim()}(${timeKey})`;
  }
  return `Time(${upperKey === "T" ? "t" : timeKey})`;
}

export function normalizePhaseTimeSymbols(payload) {
  if (!payload || typeof payload !== "object") return payload;

  const phases = Array.isArray(payload.phases) ? payload.phases : null;
  if (!phases || phases.length <= 1) {
    return payload;
  }

  const phaseTimeKeyByIndex = new Map();

  phases.forEach((phase, index) => {
    const phaseNumber = index + 1;
    const expectedKey = `t${phaseNumber}`;
    phaseTimeKeyByIndex.set(phase?.phase ?? phaseNumber, expectedKey);

    const params = Array.isArray(phase?.parameters) ? phase.parameters : null;
    if (!params) return;

    for (const param of params) {
      if (!isTimeParameter(param)) continue;

      if ("key" in param && typeof param.key === "string") {
        param.key = expectedKey;
      }
      if ("symbol" in param) {
        param.symbol = expectedKey;
      }
      param.label = normalizeTimeLabel(param.label, expectedKey);
    }
  });

  if (Array.isArray(payload.inferredItems)) {
    for (const item of payload.inferredItems) {
      if (!item || typeof item !== "object" || !isTimeParameter(item)) continue;

      const expectedKey =
        phaseTimeKeyByIndex.get(item.phase) ??
        (typeof item.phase === "number" ? `t${item.phase}` : null);

      if (!expectedKey) continue;

      if ("key" in item && typeof item.key === "string") {
        item.key = expectedKey;
      }
      if ("symbol" in item) {
        item.symbol = expectedKey;
      }
      item.label = normalizeTimeLabel(item.label, expectedKey);
    }
  }

  return payload;
}

async function callGeminiWithRetry(params, maxRetries = 3) {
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

      const jitterMs = Math.floor(Math.random() * 250);
      const delayMs = attempt * 2000 + jitterMs;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

// Mode is a HINT from the user's button choice, not a rule. Brain 1 still
// overrides it when the question clearly describes a different kind of motion.
const ALLOWED_MODE_HINTS = ["linear_1d", "projectile_2d", "relative_2d"];

export async function extractBrain1FromQuestion(question, options = {}) {
  const modeHint = ALLOWED_MODE_HINTS.includes(options.mode) ? options.mode : null;
  const contents = modeHint
    ? `${question}\n\n[User-selected mode: ${modeHint}. Use it unless the question clearly describes a different kind of motion.]`
    : question;

  const response = await callGeminiWithRetry({
    model: "gemini-3.5-flash-lite",
    contents,
    config: {
      systemInstruction: BRAIN_1_SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: BRAIN_1_RESPONSE_SCHEMA,
      temperature: 0,
    },
  });

  const parsed = JSON.parse(response.text);
  return normalizePhaseTimeSymbols(parsed);
}