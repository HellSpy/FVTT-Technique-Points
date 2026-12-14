export const SEVERITIES = ["minor", "moderate", "severe"];

export const BODY_PARTS = ["leftLeg", "rightLeg", "leftArm", "rightArm", "torso", "head"];

export const PERMANENT_AFTER = { moderate: 3, minor: 5 };

export function bodyPartForRoll(total) {
  return BODY_PARTS[total - 1] ?? null;
}

export function injuryFromHit({ amount, max, critical, feature } = {}) {
  if ( !(amount > 0) ) return null;
  const reasons = [];
  let points = 0;
  if ( critical ) {
    reasons.push("critical");
    points += 1;
  }
  if ( (max > 0) && (amount > max) ) {
    reasons.push("overMax");
    points += 2;
  } else if ( (max > 0) && (amount > (max / 2)) ) {
    reasons.push("overHalf");
    points += 1;
  }
  if ( feature ) {
    reasons.push("feature");
    points += 1;
  }
  if ( !points ) return null;
  return { severity: SEVERITIES[Math.min(points, SEVERITIES.length) - 1], reasons };
}

export function injuryFromSave({ failed, feature } = {}) {
  return (failed && feature) ? { severity: "minor", reasons: ["failedSave"] } : null;
}

export function isPermanent(injury) {
  return (injury?.severity === "severe") || !!injury?.permanent;
}

export function permanentThreshold(injuries) {
  for ( const [severity, limit] of Object.entries(PERMANENT_AFTER) ) {
    let count = 0;
    for ( const injury of injuries ?? [] ) {
      if ( (injury.severity === severity) && !isPermanent(injury) ) count++;
    }
    if ( count >= limit ) return severity;
  }
  return null;
}
