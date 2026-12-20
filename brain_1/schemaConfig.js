export const BRAIN_1_RESPONSE_SCHEMA = {
  type: "OBJECT",
  required: ["phases", "inferredItems"],
  properties: {
    phases: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: ["phase", "parameters"],
        properties: {
          phase: { type: "INTEGER" },
          parameters: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              required: ["key", "label", "value", "unit"],
              properties: {
                key: { type: "STRING" },
                label: { type: "STRING" },
                value: { type: "NUMBER" },
                unit: { type: "STRING" }
              }
            }
          }
        }
      }
    },
    inferredItems: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: ["phase", "key", "value", "unit", "clue"],
        properties: {
          phase: { type: "INTEGER" },
          key: { type: "STRING" },
          label: { type: "STRING" },
          value: { type: "NUMBER" },
          unit: { type: "STRING" },
          clue: { type: "STRING" }
        }
      }
    }
  }
};