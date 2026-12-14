# Technique prefixes

Every technique's identifier starts with its school's prefix, then a hyphen, then the technique's name. The module counts a character's techniques by that prefix, so all techniques of one school must share it.

## Schools

| School | Prefix | Techniques known, in formulas |
|---|---|---|
| Sword God | `sg` | `@flags.technique-points.known.sg` |
| North God | `ng` | `@flags.technique-points.known.ng` |
| Outlaw | `ol` | `@flags.technique-points.known.ol` |

The pool of points itself is the feature with the identifier `technique-points`. It is not a technique.

## Techniques

| Technique | School | Identifier | Cost | What Foundry handles |
|---|---|---|---|---|
| Momentum | Sword God | `sg-momentum` | 1 Tp | Melee damage bonus that grows with techniques known and hits landed |
| Burst | Sword God | `sg-burst` | 2 Tp | Spends the points only. Choose Advantage in the attack roll window |
| Refined Strike | Sword God | `sg-refined-strike` | 2 Tp | Spends the points only. Type `1d10` in the damage roll window’s Situational Bonus box |
| Desperation | North God | `ng-desperation` | 1 Tp | Marker effect only |
| Quick Draw | Outlaw | `ol-quick-draw` | 1 Tp | Initiative bonus equal to Outlaw techniques known, for 1 minute |
| Point Blank | Outlaw | `ol-point-blank` | 2 Tp | Advantage on ranged weapon attacks until the current turn ends |
| Combat Roll | Outlaw | `ol-combat-roll` | 2 Tp | Resistance to all damage until the character takes damage or the turn ends |

## Effect changes in use

| Technique | Attribute Key | Type | Value |
|---|---|---|---|
| Momentum | `system.rolls.damage.mwak.bonus` | Add | `@flags.technique-points.known.sg` |
| Momentum | `system.rolls.damage.mwak.bonus` | Add | `@flags.technique-points.momentumHits` |
| Combat Roll | `system.traits.dr.value` | Add | `ALL` |
| Quick Draw | `system.attributes.init.roll.bonus` | Add | `@flags.technique-points.known.ol` |
| Point Blank | `system.rolls.attack.rwak.mode` | Add | `1` |

Leave Replacement on No Change for every change. Any other setting freezes the value when the effect is applied.

## Effect durations in use

| Technique | Expiry Event | Ends when |
|---|---|---|
| Combat Roll | Damage Taken or Turn End | The character takes damage, the current turn ends, or the combat ends |
| Point Blank | Damage Taken or Turn End | The character takes damage, the current turn ends, or the combat ends |

## Causing injuries

A hit prompts the Gamemaster for an injury when what dealt it is marked. Mark a technique in one of two ways:

| The technique | How to mark it |
|---|---|
| Rolls the damage itself | Tick **Causes Injury** in the feature's properties on the Details tab |
| Makes the character's other attacks injure | Add the change below to the technique's effect |

| Attribute Key | Type | Value |
|---|---|---|
| `flags.technique-points.causesInjury` | Override | `1` |

No technique uses this yet.

## Every technique's activity

Each technique has one Use activity that spends its cost from the pool:

- Consumption Type: Item Uses
- Consumption Amount: the cost in Tp
- Consumption Target: `technique-points`

## Where the techniques are kept

Each technique is a JSON file in `packs/_source/techniques/`, inside the folder of its school, named after its identifier: `sword-god/sg-momentum.json`. Each school folder also holds a `_folder.json` that names the folder. The pool, `technique-points.json`, sits at the top. The module’s own technique images are in `icons/techniques/`.

`npm run build` turns these files into the Techniques compendium. See Building from source in the README.

## Adding a school

1. Pick a short prefix that no other school uses. Letters and numbers only, no hyphen.
2. Add a row to the Schools table.
3. Start the identifier of every technique in that school with the prefix and a hyphen.
4. Add a folder for the school in `packs/_source/techniques/` with its `_folder.json`.
