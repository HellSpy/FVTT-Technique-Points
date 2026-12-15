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
| Burst | Sword God | `sg-burst` | 2 Tp | Advantage on the next melee weapon attack roll this turn |
| Refined Strike | Sword God | `sg-refined-strike` | 2 Tp | Adds 1d10 to the next melee weapon damage roll this turn. Use it after the hit, before rolling damage |
| Lasting Strike | Sword God | `sg-lasting-strike` | 3 Tp | Strength saving throw for the target, against the Martial Forms DC. On a failure, the Gamemaster gets a card to add a Minor injury |
| Desperation | North God | `ng-desperation` | 1 Tp | Marker effect for 1 minute |
| Sword Throwing | North God | `ng-sword-throwing` | 1 Tp | Spends the points only. Roll the weapon’s attack as usual. The range is 30/60 ft, with disadvantage beyond 30 ft |
| Weightless Attacks | North God | `ng-weightless-attacks` | 1 Tp | The weapon dropped on the card gains Finesse for 1 minute, or Light if it already has Finesse. Heavy and special weapons are refused. A timer shows it on the character’s Effects tab and token |
| Versatile Armaments | North God | `ng-versatile-armaments` | 1 Tp | Proficiency with every melee weapon and improvised weapon for 1 minute |
| Unbound | North God | `ng-unbound` | 1 Tp | Marker effect for 1 minute. dnd5e gives no attack penalty for Restrained, so there is nothing to cancel |
| Captor's Edge | North God | `ng-captors-edge` | 2 Tp | Wisdom saving throw for the hostage’s allies, against the Martial Forms DC. The player picks Advantage against them, and the Gamemaster runs a failure |
| Unfair Diversion | North God | `ng-unfair-diversion` | 3 Tp | Constitution saving throw for a creature within 5 ft, against the Martial Forms DC. On a failure, the Gamemaster applies dnd5e’s Blinded condition from the card for 1 round |
| Beast Step | North God | `ng-beast-step` | 3 Tp | For 1 round: +10 ft walking speed, half cover, no slowing from difficult terrain, and no speed penalty from injuries |
| Outmaneuver | North God | `ng-outmaneuver` | 3 Tp | Marker effect until the end of the turn. Used as a reaction, it spends the points only, and the Gamemaster treats the grapple, shove or restrain as failed |
| Environmental Escape | North God | `ng-environmental-escape` | 3 Tp | Spends the points only. The Gamemaster gives three-quarters cover (+5 instead of +2) for that attack or save, or runs the bluff |
| Quick Draw | Outlaw | `ol-quick-draw` | 1 Tp | Initiative bonus equal to Outlaw techniques known, for 1 minute |
| Point Blank | Outlaw | `ol-point-blank` | 2 Tp | Advantage on the next ranged weapon attack roll this turn |
| Combat Roll | Outlaw | `ol-combat-roll` | 2 Tp | Resistance to all damage until the character takes damage or the turn ends |
| Marksman | Deadeye | `de-marksman` | 2 Tp | Advantage on the next ranged weapon attack roll this turn |
| Focus | Deadeye | `de-focus` | 1 Tp | For 1 minute: a bigger crit range on ranged weapon attacks, and on a crit with a proficient ranged weapon, a choice of max weapon dice or a Moderate injury when rolling damage. Ends early when the character is incapacitated |

## Effect changes in use

| Technique | Attribute Key | Type | Value |
|---|---|---|---|
| Momentum | `system.rolls.damage.mwak.bonus` | Add | `@flags.technique-points.known.sg` |
| Momentum | `system.rolls.damage.mwak.bonus` | Add | `@flags.technique-points.momentumHits` |
| Combat Roll | `system.traits.dr.value` | Add | `ALL` |
| Quick Draw | `system.attributes.init.roll.bonus` | Add | `@flags.technique-points.known.ol` |
| Burst | `system.rolls.attack.mwak.mode` | Add | `1` |
| Refined Strike | `system.rolls.damage.mwak.bonus` | Add | `1d10` |
| Point Blank | `system.rolls.attack.rwak.mode` | Add | `1` |
| Marksman | `system.rolls.attack.rwak.mode` | Add | `1` |
| Focus | `flags.technique-points.critRange.rwak` | Override | `1 + floor(max(@flags.technique-points.known.de - 1, 0) / 2)` |
| Focus | `flags.technique-points.critChoice.rwak` | Override | `true` |
| Weightless Attacks | `system.properties` | Add | `fin` |
| Versatile Armaments | `flags.technique-points.meleeProficiency` | Override | `true` |
| Desperation | `flags.technique-points.desperation` | Override | `true` |
| Unbound | `flags.technique-points.unbound` | Override | `true` |
| Weightless Attacks | `flags.technique-points.weightlessAttacks` | Override | `true` |
| Beast Step | `system.attributes.movement.speeds.walk` | Add | `10` |
| Beast Step | `system.attributes.movement.ignoredDifficultTerrain` | Add | `all` |
| Beast Step | `flags.technique-points.ignoreInjurySpeed` | Override | `true` |
| Outmaneuver | `flags.technique-points.outmaneuver` | Override | `true` |

Leave Replacement on No Change for every change. Any other setting freezes the value when the effect is applied.

Every technique effect needs at least one change or status: Foundry only shows an effect’s name over the token when the effect changes something. An effect that only marks the character, like Desperation, Unbound or the Weightless Attacks timer, sets a flag named after itself.

## Effect durations in use

| Technique | Expiry Event | Ends when |
|---|---|---|
| Combat Roll | Damage Taken or Turn End | The character takes damage, the current turn ends, or the combat ends |
| Burst | Next Roll or Turn End | The character rolls a melee weapon attack, hit or miss, the current turn ends, or the combat ends |
| Refined Strike | Next Roll or Turn End | The character rolls melee weapon damage, the current turn ends, or the combat ends |
| Point Blank | Next Roll or Turn End | The character rolls a ranged weapon attack, hit or miss, the current turn ends, or the combat ends |
| Marksman | Next Roll or Turn End | The character rolls a ranged weapon attack, hit or miss, the current turn ends, or the combat ends |
| Outmaneuver | Turn End | The character’s turn ends. Outside combat, any passing of time ends it |

## Statuses in use

| Technique | Status | ID |
|---|---|---|
| Unfair Diversion | Blinded | `blinded` |
| Beast Step | Half Cover | `coverHalf` |

Pick these in Status Conditions on the effect’s sheet. A status counts as a change, so Foundry shows the effect’s name over the token. Half Cover adds 2 to AC and Dexterity saving throws. dnd5e only marks Blinded: players pick advantage or disadvantage on the rolls themselves.

## Effects applied as dnd5e conditions

| Technique | Effect | Condition |
|---|---|---|
| Unfair Diversion | Blinded | `blinded` |

These effects carry the flag `flags.technique-points.asCondition` set to `true` and set exactly one status, a dnd5e condition. When one is applied to a creature, the module gives the creature dnd5e’s own condition instead, with the effect’s duration, so it lights up in the Conditions grid on the Effects tab. A creature that already has the condition keeps it as it is. Foundry’s effect sheet does not show flags, so set it in the technique’s JSON.

## Enchantments that pick Finesse or Light

| Technique |
|---|
| Weightless Attacks |

These enchantments carry the flag `flags.technique-points.finesseOrLight` set to `true`. Their change adds `fin` to the weapon’s properties, and the module turns it into `lgt` when the weapon already has Finesse. The module also refuses a weapon with the Heavy or Special property. Foundry’s effect sheet does not show flags, so set it in the technique’s JSON.

## Enchantment timers

| Technique |
|---|
| Weightless Attacks |

An enchantment sits on the weapon, so the character’s Effects tab and token do not show it. Each of these techniques has a second effect, a timer, with the same name, image and duration as the enchantment. dnd5e adds the timer to the weapon with the enchantment and removes it with the enchantment. The timer applies to the character, so it shows on the Effects tab and token with the time left.

To add a timer, turn on Apply Effect to Actor on the second effect, and pick it in Additional Effects, under Attached, on the enchantment in the activity’s Effects tab. Give it the flag `flags.technique-points.enchantmentTimer` set to `true`: the module then starts its clock with the enchantment’s. Without the flag, dnd5e leaves the timer’s clock unstarted, and its time left never goes down. Foundry’s effect sheet does not show flags, so set it in the technique’s JSON.

## Effects that end when incapacitated

| Technique |
|---|
| Focus |

These effects carry the flag `flags.technique-points.endsWhenIncapacitated` set to `true`. Foundry’s effect sheet does not show flags, so set it in the technique’s JSON.

## Saving throws in use

| Technique | Saving Throw | DC |
|---|---|---|
| Lasting Strike | Strength | Martial Forms |
| Captor's Edge | Wisdom | Martial Forms |
| Unfair Diversion | Constitution | Martial Forms |

On the save activity, set DC Calculation to Custom Formula and put the formula of the school’s form, from the Forms table, in DC Formula.

A save technique with an effect, like Unfair Diversion, targets a creature, and its effect only applies on a failed save. The Gamemaster applies it from the card to the creatures that failed.

## Prerequisites

| Technique | Prerequisite |
|---|---|
| Unfair Diversion | 5th Level, 2 Level 1 North God Techniques known |
| Beast Step | 5th Level, 2 Level 1 North God Techniques known |
| Outmaneuver | 5th Level, 2 Level 1 North God Techniques known |
| Environmental Escape | 5th Level, 2 Level 1 North God Techniques known |

A technique without a prerequisite is a level 1 technique. For one with a prerequisite, put the text in Requirements and the level in Required Level on the Details tab, and start its description with `Prerequisite:` and that text, before the cost. dnd5e only checks the level when a feature is picked while levelling up, so the Gamemaster checks it when dragging a technique onto a sheet.

## Causing injuries

A hit, or a failed saving throw, prompts the Gamemaster for an injury when what caused it is marked. Mark a technique in one of two ways:

| The technique | How to mark it |
|---|---|
| Rolls the damage itself, or forces a saving throw | Tick **Causes Injury** in the feature's properties on the Details tab |
| Makes the character's other attacks injure | Add the change below to the technique's effect |

| Attribute Key | Type | Value |
|---|---|---|
| `flags.technique-points.causesInjury` | Override | `1` |

Lasting Strike ticks **Causes Injury**: a creature that fails its save against it brings the Gamemaster a Minor injury card. No technique uses the effect change yet. Focus marks a single damage roll instead: when the player picks Moderate Injury on a critical hit, that roll counts as causing injuries.

## Every technique's activity

Each technique has one Use activity that spends its cost from the pool:

- Consumption Type: Item Uses
- Consumption Amount: the cost in Tp
- Consumption Target: `technique-points`

Weightless Attacks uses an Enchant activity instead of a Use activity. Its effect is an enchantment that the player puts on a weapon by dropping the weapon on the chat card, so its Targeting stays empty. The activity only accepts simple and martial melee weapons.

Any other technique with an effect sets Targeting to Self on its activity’s Targeting tab. dnd5e only shows the effect’s Apply button to a player when the activity targets Self. Keep its range at Self too: the module hides the repeated Self tag that range Self and target Self would show.

## Where the techniques are kept

Each technique is a JSON file in `packs/_source/techniques/`, inside the folder of its school, named after its identifier: `sword-god/sg-momentum.json`. Each school folder also holds a `_folder.json` that names the folder. The pool, `technique-points.json`, sits at the top. The module’s own technique images are in `icons/techniques/`.

`npm run build` turns these files into the Techniques compendium. See Building from source in the README.

## Adding a school

1. Pick a short prefix that no other school uses. Letters and numbers only, no hyphen.
2. Add a row to the Schools table.
3. Start the identifier of every technique in that school with the prefix and a hyphen.
4. Add a folder for the school in `packs/_source/techniques/` with its `_folder.json`.
