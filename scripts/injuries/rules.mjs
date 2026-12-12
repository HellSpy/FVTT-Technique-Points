export const SEVERITIES = ["minor", "moderate", "severe"];

export const BODY_PARTS = ["leftLeg", "rightLeg", "leftArm", "rightArm", "torso", "head"];

export const PERMANENT_AFTER = { moderate: 3, minor: 5 };

export function bodyPartForRoll(total) {
  return BODY_PARTS[total - 1] ?? null;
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
