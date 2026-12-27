// Applies the values the user confirmed on the Confirmation Card to the
// Brain 1 JSON, so the adapter and solver run on what the user approved.
//
// Card keys:
//   - phases:        the Brain 1 parameter key itself (e.g. "u", "a", "t1", "theta")
//   - relative rows: "vx_<bodyId>" (east-west) and "vy_<bodyId>" (north-south)

export function applyConfirmedValues(brain1, confirmedParts) {
  const patched = structuredClone(brain1 ?? {});
  const errors = [];

  for (const partValues of Object.values(confirmedParts ?? {})) {
    for (const [key, raw] of Object.entries(partValues ?? {})) {
      const num = Number(String(raw).trim());
      if (String(raw).trim() === "" || !Number.isFinite(num)) {
        errors.push(`"${key}" is not a number: "${raw}"`);
        continue;
      }

      const bodyKey = key.match(/^v([xy])_(.+)$/);
      if (bodyKey) {
        const [, axis, bodyId] = bodyKey;
        const body = (patched.secondaryBodies ?? []).find((b) => b?.id === bodyId);
        if (!body) {
          errors.push(`unknown body "${bodyId}" for "${key}"`);
          continue;
        }
        body.velocity = { x: 0, y: 0, ...(body.velocity ?? {}), [axis]: num };
        continue;
      }

      let found = false;
      for (const phase of patched.phases ?? []) {
        for (const param of phase.parameters ?? []) {
          if (param?.key === key) {
            param.value = num;
            found = true;
          }
        }
      }
      if (!found) {
        errors.push(`unknown parameter "${key}"`);
      }
    }
  }

  return { patched, errors };
}