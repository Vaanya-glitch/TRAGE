export const BRAIN_1_RESPONSE_SCHEMA = {
  type: "OBJECT",
  required: ["phases", "inferredItems"],
  properties: {
    mode: {
      type: "STRING",
      enum: ["linear_1d", "projectile_2d", "relative_2d"],
      description: "Kinematics problem category.",
    },
    detectedFrame: {
      type: "STRING",
      description: "Reference frame label such as 'ground' or 'water'.",
    },
    initialPosition: {
      type: "OBJECT",
      required: ["x", "y"],
      properties: {
        x: { type: "NUMBER" },
        y: { type: "NUMBER" },
      },
    },
    crossingDistance_m: {
      type: "NUMBER",
      description: "Optional river width or perpendicular crossing distance in meters for relative_2d problems.",
    },
    secondaryBodies: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: ["id", "name", "relativeTo", "velocity"],
        properties: {
          id: { type: "STRING" },
          name: { type: "STRING" },
          relativeTo: {
            type: "STRING",
            description: "The reference this velocity is measured against: 'ground', or the id of another body.",
          },
          velocity: {
            type: "OBJECT",
            required: ["x", "y"],
            properties: {
              x: { type: "NUMBER" },
              y: { type: "NUMBER" },
            },
          },
        },
      },
    },
    target: {
      type: "OBJECT",
      description: "For relative_2d: the body asked about and the reference body it is measured against. Both must be ids from secondaryBodies (or 'ground').",
      required: ["body", "relativeTo"],
      properties: {
        body: { type: "STRING" },
        relativeTo: { type: "STRING" },
      },
    },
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
                unit: { type: "STRING" },
              },
            },
          },
        },
      },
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
          clue: { type: "STRING" },
        },
      },
    },
  },
};