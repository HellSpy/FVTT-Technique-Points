const GROUPS = { leftLeg: "leg", rightLeg: "leg", leftArm: "arm", rightArm: "arm", torso: "torso", head: "head" };
const SLOWED = [{ key: "system.attributes.movement.bonus", type: "add", value: "-5" }];

export const DEFAULT_ICON = "icons/skills/wounds/blood-drip-droplet-red.webp";

export const PRESETS = {
  minor: {
    leg: [
      { id: "limp", img: "icons/skills/wounds/bone-broken-knee-beam.webp", described: true, changes: SLOWED }
    ],
    arm: [
      { id: "weakenedGrip", img: "icons/skills/melee/unarmed-punch-fist.webp", described: true },
      { id: "strainedArm", img: "icons/magic/control/buff-strength-muscle-damage.webp", described: true },
      { id: "unsteadyHand", img: "icons/skills/wounds/injury-hand-blood-red.webp", described: true }
    ],
    torso: [
      { id: "openWound", img: "icons/skills/wounds/injury-triple-slash-bleed.webp" },
      { id: "severeBruising", img: "icons/skills/wounds/injury-pain-body-orange.webp" }
    ],
    head: [
      { id: "concussion", img: "icons/skills/wounds/injury-face-impact-orange.webp" },
      { id: "damagedEye", img: "icons/skills/wounds/injury-eyes-blood-red-pink.webp" },
      { id: "throatInjury", img: "icons/creatures/abilities/mouth-teeth-human.webp" }
    ]
  },
  moderate: {
    leg: [
      { id: "brokenLeg", img: "icons/commodities/bones/bone-broken-brown.webp" }
    ],
    arm: [
      { id: "brokenArm", img: "icons/commodities/bones/bone-broken-grey.webp" }
    ],
    torso: [
      { id: "deepWound", img: "icons/skills/wounds/injury-stitched-flesh-red.webp" },
      { id: "brokenRibs", img: "icons/commodities/bones/bones-broken-rib-tan.webp" },
      { id: "festeringWound", img: "icons/skills/wounds/illness-disease-glowing-green.webp" }
    ],
    head: [
      { id: "majorConcussion", img: "icons/commodities/bones/skull-deformed-white.webp" },
      { id: "severeHeadaches", img: "icons/commodities/biological/organ-brain-red.webp" },
      { id: "partialBlindness", img: "icons/creatures/eyes/humanoid-single-blind.webp" },
      { id: "majorThroatInjury", img: "icons/magic/sonic/scream-wail-shout-teal.webp" }
    ]
  },
  severe: {
    leg: [
      { id: "lostLeg", img: "icons/skills/wounds/bone-broken-marrow-red.webp" }
    ],
    arm: [
      { id: "lostArm", img: "icons/commodities/biological/hand-yellow-red.webp" }
    ],
    torso: [
      { id: "heartProblems", img: "icons/skills/wounds/anatomy-organ-heart-red.webp" },
      { id: "elementSensitivity", img: "icons/magic/symbols/elements-air-earth-fire-water.webp" }
    ],
    head: [
      { id: "lostEye", img: "icons/commodities/biological/eye-brown-red.webp" },
      { id: "destroyedVocalCords", img: "icons/commodities/biological/tongue-red.webp" },
      { id: "disfigured", img: "icons/skills/wounds/injury-stapled-flesh-tan.webp" },
      { id: "lostEar", img: "icons/commodities/biological/ear-grey-brown.webp" },
      { id: "brainInjury", img: "icons/skills/wounds/anatomy-organ-brain-pink-red.webp" },
      { id: "insanity", img: "icons/magic/control/hypnosis-mesmerism-swirl.webp" }
    ]
  }
};

export function presetsFor(severity, part) {
  return PRESETS[severity]?.[GROUPS[part]] ?? [];
}

export function findPreset(severity, part, id) {
  return presetsFor(severity, part).find(preset => preset.id === id) ?? null;
}
