const GROUPS = { leftLeg: "leg", rightLeg: "leg", leftArm: "arm", rightArm: "arm", torso: "torso", head: "head" };

const SLOWED = [{ key: "system.attributes.movement.bonus", type: "add", value: "-5" }];

export const PRESETS = {
  minor: {
    leg: [{ id: "limp", described: true, changes: SLOWED }],
    arm: [
      { id: "weakenedGrip", described: true },
      { id: "strainedArm", described: true },
      { id: "unsteadyHand", described: true }
    ],
    torso: [{ id: "openWound" }, { id: "severeBruising" }],
    head: [{ id: "concussion" }, { id: "damagedEye" }, { id: "throatInjury" }]
  },
  moderate: {
    leg: [{ id: "brokenLeg" }],
    arm: [{ id: "brokenArm" }],
    torso: [{ id: "deepWound" }, { id: "brokenRibs" }, { id: "festeringWound" }],
    head: [
      { id: "majorConcussion" }, { id: "severeHeadaches" }, { id: "partialBlindness" }, { id: "majorThroatInjury" }
    ]
  },
  severe: {
    leg: [{ id: "lostLeg" }],
    arm: [{ id: "lostArm" }],
    torso: [{ id: "heartProblems" }, { id: "elementSensitivity" }],
    head: [
      { id: "lostEye" }, { id: "destroyedVocalCords" }, { id: "disfigured" }, { id: "lostEar" },
      { id: "brainInjury" }, { id: "insanity" }
    ]
  }
};

export function presetsFor(severity, part) {
  return PRESETS[severity]?.[GROUPS[part]] ?? [];
}

export function findPreset(severity, part, id) {
  return presetsFor(severity, part).find(preset => preset.id === id) ?? null;
}
