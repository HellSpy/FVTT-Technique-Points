# Technique prefixes

Every technique's identifier starts with its school's prefix, then a hyphen, then the technique's name. The module counts a character's techniques by that prefix, so all techniques of one school must share it.

## Schools

| School | Prefix | Techniques known, in formulas |
|---|---|---|
| Sword God | `sg` | `@flags.technique-points.known.sg` |
| North God | `ng` | `@flags.technique-points.known.ng` |
| Outlaw | `ol` | `@flags.technique-points.known.ol` |
| Deadeye | `de` | `@flags.technique-points.known.de` |

The pool of points itself is the feature with the identifier `technique-points`. It is not a technique.

## Forms

Every school belongs to a form. When a technique needs a DC, its form sets the DC.

| Form | DC | Formula in Foundry |
|---|---|---|
| Martial Forms | 8 + proficiency bonus + Strength or Dexterity modifier, whichever is higher | `8 + @prof + max(@abilities.str.mod, @abilities.dex.mod)` |
| Arcane Forms | 8 + proficiency bonus + Intelligence, Wisdom or Charisma modifier, whichever is highest | `8 + @prof + max(@abilities.int.mod, @abilities.wis.mod, @abilities.cha.mod)` |
| Sacred Arts | 8 + proficiency bonus + Intelligence, Wisdom or Charisma modifier, whichever is highest | `8 + @prof + max(@abilities.int.mod, @abilities.wis.mod, @abilities.cha.mod)` |

| School | Form | Kind |
|---|---|---|
| Sword God | Martial Forms | Sword |
| Water God | Martial Forms | Sword |
| North God | Martial Forms | Sword |
| Lantern God | Martial Forms | Sword. Custom to this campaign: the old fighting style of the Aethelmere miners |
| Deadeye | Martial Forms | Bow |
| Outlaw | Martial Forms | Bow |
| Arcane Archer | Martial Forms | Bow |
| Spellweaver | Arcane Forms | |
| Spellbreaker | Arcane Forms | |
| Speaker Magic | Sacred Arts | |
| Sage Arts | Sacred Arts | |

Only the schools in the Schools table above have a prefix and techniques in the compendium so far.

## Techniques

| Technique | School | Identifier | Cost | What Foundry handles |
|---|---|---|---|---|
| Momentum | Sword God | `sg-momentum` | 1 Tp | Melee damage bonus that grows with techniques known and hits landed |
| Burst | Sword God | `sg-burst` | 2 Tp | Reminder effect until the next melee weapon attack roll this turn. The player picks Advantage in the roll dialog |
| Refined Strike | Sword God | `sg-refined-strike` | 2 Tp | Adds 1d10 to the next melee weapon damage roll this turn. Use it after the hit, before rolling damage |
| Lasting Strike | Sword God | `sg-lasting-strike` | 3 Tp | Strength saving throw for the target, against the Martial Forms DC. On a failure, add a Minor injury with the + next to the target’s Injuries |
| Desperation | North God | `ng-desperation` | 1 Tp | Marker effect only |
| Sword Throwing | North God | `ng-sword-throwing` | 1 Tp | Spends the points only. Roll the weapon’s attack as usual. The range is 30/60 ft, with disadvantage beyond 30 ft |
| Quick Draw | Outlaw | `ol-quick-draw` | 1 Tp | Initiative bonus equal to Outlaw techniques known, for 1 minute |
| Point Blank | Outlaw | `ol-point-blank` | 2 Tp | Reminder effect until the next ranged weapon attack roll this turn. The player picks Advantage in the roll dialog |
| Combat Roll | Outlaw | `ol-combat-roll` | 2 Tp | Resistance to all damage until the character takes damage or the turn ends |
| Marksman | Deadeye | `de-marksman` | 2 Tp | Reminder effect until the next ranged weapon attack roll this turn. The player picks Advantage in the roll dialog |
| Focus | Deadeye | `de-focus` | 1 Tp | For 1 minute: a bigger crit range on ranged weapon attacks, and on a crit with a proficient ranged weapon, a choice of max weapon dice or a Moderate injury when rolling damage. Ends early when the character is incapacitated |

## Effect changes in use

| Technique | Attribute Key | Type | Value |
|---|---|---|---|
| Momentum | `system.rolls.damage.mwak.bonus` | Add | `@flags.technique-points.known.sg` |
| Momentum | `system.rolls.damage.mwak.bonus` | Add | `@flags.technique-points.momentumHits` |
| Combat Roll | `system.traits.dr.value` | Add | `ALL` |
| Quick Draw | `system.attributes.init.roll.bonus` | Add | `@flags.technique-points.known.ol` |
| Refined Strike | `system.rolls.damage.mwak.bonus` | Add | `1d10` |
| Focus | `flags.technique-points.critRange.rwak` | Override | `1 + floor(max(@flags.technique-points.known.de - 1, 0) / 2)` |
| Focus | `flags.technique-points.critChoice.rwak` | Override | `true` |

Leave Replacement on No Change for every change. Any other setting freezes the value when the effect is applied.

No effect gives advantage or disadvantage. Players pick it in the roll dialog, so a technique that grants it keeps an effect only as a reminder.

## Effect durations in use

| Technique | Expiry Event | Ends when |
|---|---|---|
| Combat Roll | Damage Taken or Turn End | The character takes damage, the current turn ends, or the combat ends |
| Burst | Next Roll or Turn End | The character rolls a melee weapon attack, hit or miss, the current turn ends, or the combat ends |
| Refined Strike | Next Roll or Turn End | The character rolls melee weapon damage, the current turn ends, or the combat ends |
| Point Blank | Next Roll or Turn End | The character rolls a ranged weapon attack, hit or miss, the current turn ends, or the combat ends |
| Marksman | Next Roll or Turn End | The character rolls a ranged weapon attack, hit or miss, the current turn ends, or the combat ends |

## Effects that end after a named roll

| Technique | Roll |
|---|---|
| Burst | `attack.mwak` |
| Point Blank | `attack.rwak` |
| Marksman | `attack.rwak` |

These effects change no roll, so the flag `flags.technique-points.endsAfterRoll` names the roll that ends them. Without it they would end after any attack or damage roll. Foundry’s effect sheet does not show flags, so set it in the technique’s JSON.

## Effects that end when incapacitated

| Technique |
|---|
| Focus |

These effects carry the flag `flags.technique-points.endsWhenIncapacitated` set to `true`. Foundry’s effect sheet does not show flags, so set it in the technique’s JSON.

## Saving throws in use

| Technique | Saving Throw | DC |
|---|---|---|
| Lasting Strike | Strength | Martial Forms |

On the save activity, set DC Calculation to Custom Formula and put the formula of the school’s form, from the Forms table, in DC Formula.

## Causing injuries

A hit prompts the Gamemaster for an injury when what dealt it is marked. Mark a technique in one of two ways:

| The technique | How to mark it |
|---|---|
| Rolls the damage itself | Tick **Causes Injury** in the feature's properties on the Details tab |
| Makes the character's other attacks injure | Add the change below to the technique's effect |

| Attribute Key | Type | Value |
|---|---|---|
| `flags.technique-points.causesInjury` | Override | `1` |

No technique uses either yet. Focus marks a single damage roll instead: when the player picks Moderate Injury on a critical hit, that roll counts as causing injuries.

## Every technique's activity

Each technique has one Use activity that spends its cost from the pool:

- Consumption Type: Item Uses
- Consumption Amount: the cost in Tp
- Consumption Target: `technique-points`

A technique with an effect also sets Targeting to Self on its activity’s Targeting tab. dnd5e only shows the effect’s Apply button to a player when the activity targets Self. Keep its range at Self too: the module hides the repeated Self tag that range Self and target Self would show.

## Where the techniques are kept

Each technique is a JSON file in `packs/_source/techniques/`, inside the folder of its school, named after its identifier: `sword-god/sg-momentum.json`. Each school folder also holds a `_folder.json` that names the folder. The pool, `technique-points.json`, sits at the top. The module’s own technique images are in `icons/techniques/`.

`npm run build` turns these files into the Techniques compendium. See Building from source in the README.

## Adding a school

1. Pick a short prefix that no other school uses. Letters and numbers only, no hyphen.
2. Add a row to the Schools table.
3. Start the identifier of every technique in that school with the prefix and a hyphen.
4. Add a folder for the school in `packs/_source/techniques/` with its `_folder.json`.
