# Techniques and Injuries

![Foundry VTT](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FHellSpy%2FFVTT-Techniques-and-Injuries%2Fmain%2Fmodule.json&query=%24.compatibility.verified&label=Foundry%20VTT&color=fe6a1f&style=flat-square&logo=foundryvirtualtabletop&logoColor=white)
![D&D 5e](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FHellSpy%2FFVTT-Techniques-and-Injuries%2Fmain%2Fmodule.json&query=%24.relationships.systems%5B0%5D.compatibility.verified&label=D%26D%205e&color=e40712&style=flat-square&logo=dungeonsanddragons&logoColor=white)
![Version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FHellSpy%2FFVTT-Techniques-and-Injuries%2Fmain%2Fmodule.json&query=%24.version&label=version&prefix=v&color=22cdee&style=flat-square)

A Foundry VTT module for the D&D 5e system. It adds a Technique Points bar to the character sheet, below Hit Dice, and a list of the character's lingering injuries.

Built for Foundry VTT 14 and D&D 5e 6.0.

## Setup

The bar shows the limited uses of a feature on the character. The module comes with that feature: open the Compendium Packs tab, then the **Techniques** compendium in the **Techniques and Injuries** folder, and drag **Technique Points** onto a character. It gives one point per character level and refills on a short or long rest.

The bar appears on every character that has the feature. Characters without it are unchanged.

So that players can apply a technique's effect to themselves, turn on **Allow Player Effect Application** in Game Settings, Configure Settings, Dungeons & Dragons Fifth Edition. Without it, only the Gamemaster sees the Apply button on the technique's chat card. With it, a player who uses a technique selects their own token and clicks Apply on the effect in the card.

To make the feature yourself:

1. Create a feature named **Technique Points**. If you give it another name, set its identifier to `technique-points` on the Details tab.
2. On the Details tab, under Usage, set the Limited Uses maximum. `@details.level` gives one point per character level.
3. Add a recovery, for example Short Rest with Recover All Uses.
4. Add the feature to a character.

## Techniques compendium

The Techniques compendium holds Technique Points and the techniques, in a folder for each school:

| Folder | Techniques |
|---|---|
| Sword God | Burst, Lasting Strike, Momentum, Refined Strike |
| North God | Beast Step, Captor's Edge, Desperation, Environmental Escape, Outmaneuver, Sword Throwing, Unbound, Unfair Diversion, Versatile Armaments, Weightless Attacks |
| Outlaw | Combat Roll, Point Blank, Quick Draw |
| Deadeye | Focus, Marksman |

Drag a technique onto a character to teach it. Using it spends its cost from Technique Points and applies its effect.

A technique with an effect has range Self and targets Self, and dnd5e would show a Self tag for each. The module shows Self once on chat cards, tooltips and item sheets. This also applies to dnd5e's own features that use the same range and target, such as Rage and Second Wind.

A technique on a character keeps the version it was given. To get a newer version after the module updates, delete the technique from the character and drag it in again.

## Using the bar

- Click the bar and type a number to set the points. Type `+2` or `-1` to add or remove points.
- Press Enter to save or Escape to cancel.
- In edit mode, the cog next to the bar's name opens the feature.

## Counting techniques

The module counts the items on a character by the first part of their identifier, the part before the first hyphen. Formulas on that character can read a count as `@flags.technique-points.known.<prefix>`.

For example, a character with the features `sg-momentum`, `sg-burst` and `sg-refined-strike` has `@flags.technique-points.known.sg` equal to 3. An active effect that adds this value to a damage bonus grows as the character learns more techniques.

The counts are worked out when a formula asks for them. Nothing is saved on the character.

## Counting hits

An effect on a character can count the character's melee weapon hits while it is active. The count is `@flags.technique-points.<name>Hits`, where `<name>` is the effect's name in camel case: an effect named **Momentum** uses `momentumHits`, and one named **Battle Rage** uses `battleRageHits`.

To make an effect count hits, use its own counter in one of its changes. For a bonus that grows by 1 with each hit:

- Attribute Key: `system.rolls.damage.mwak.bonus`
- Type: Add
- Value: `@flags.technique-points.momentumHits`
- Replacement: No Change

The counter starts at 0 and goes up by 1 after each melee weapon damage roll, so the first hit gets no bonus from it and the second gets +1. Foundry does not know whether an attack hit, so a damage roll is what counts as a hit.

The counter returns to 0 when the effect is applied again, and it is removed together with the effect.

## Ending an effect on damage

The module adds an Expiry Event named **Damage Taken or Turn End** to the Duration tab of an active effect. An effect that uses it is removed from the character at the first of these:

- the character takes damage
- the current turn in combat ends
- the combat ends

The damage is worked out before the effect is removed, so a resistance granted by the effect still halves that damage. Use it for a reaction that covers a single attack.

Damage that is reduced to 0 does not remove the effect, and neither does healing. A disabled effect is left alone. Removal at the end of a turn or combat needs a Gamemaster to be connected.

## Ending an effect after its next roll

The module also adds an Expiry Event named **Next Roll or Turn End**. An effect that uses it is removed from the character at the first of these:

- the character makes the next roll the effect changes
- the current turn in combat ends
- the combat ends

A change to `system.rolls.attack` ends it after the next attack roll, hit or miss, and a change to `system.rolls.damage` after the next damage roll. A change for one kind of attack, such as `system.rolls.damage.mwak.bonus`, waits for a roll of that kind, so a ranged attack leaves a melee bonus in place. An effect that changes neither ends after the character's next attack or damage roll.

Taking damage does not remove it. Outside combat there is no turn to end, so the effect stays until the roll. A disabled effect is left alone. Removal at the end of a turn or combat needs a Gamemaster to be connected.

Refined Strike uses it: hit with a melee weapon, use Refined Strike, then roll damage, and the 1d10 is already in the roll. Burst and Point Blank use it for advantage on a single attack roll.

## Critical hits

Two changes on an active effect alter a character's critical hits with one kind of attack. Put `mwak`, `rwak`, `msak` or `rsak` at the end of the key for melee weapon, ranged weapon, melee spell or ranged spell attacks.

| Attribute Key | Type | Value | What it does |
|---|---|---|---|
| `flags.technique-points.critRange.rwak` | Override | a number or formula | Lowers the roll needed for a critical hit by that much |
| `flags.technique-points.critChoice.rwak` | Override | `true` | Offers a choice on a critical hit, see below |

The crit range is lowered from whatever the attack already has, so it stacks with dnd5e's own crit range, such as a Champion's Improved Critical. A formula can use roll data: Focus uses `1 + floor(max(@flags.technique-points.known.de - 1, 0) / 2)`, which is 1 plus 1 for every 2 other Deadeye techniques known.

With the crit choice, clicking Damage on the card of a critical hit with a weapon the character is proficient with asks for one of these:

- **Max Weapon Dice**: every die of the weapon's own damage, the extra critical dice included, counts as its highest roll. Other dice in the roll, such as Refined Strike's d10, are rolled as usual.
- **Moderate Injury**: the damage roll counts as causing injuries. With the critical hit, the Gamemaster's injury card then suggests a Moderate injury. See Injury prompts.

Closing the window takes neither. The question only comes from the Damage button on an attack's chat card.

## Ending an effect when incapacitated

An effect with the flag `flags.technique-points.endsWhenIncapacitated` set to `true` is removed when the character gets the Incapacitated condition, or a condition that includes it: Paralyzed, Petrified, Stunned or Unconscious. Focus uses it. Foundry's effect sheet does not show flags, so set it in the effect's data.

## Applying conditions

When the Gamemaster applies Unfair Diversion's Blinded from the chat card, the target gets dnd5e's own Blinded condition, lit up in the Conditions grid on its Effects tab, for 1 round. A creature that is already blinded keeps the Blinded it has.

Another technique's effect does the same when it sets one status that is a dnd5e condition and carries the flag `flags.technique-points.asCondition` set to `true`.

## Melee weapon proficiency

An active effect with this change makes the character proficient with every simple melee, martial melee and improvised weapon while it lasts. Versatile Armaments uses it.

| Attribute Key | Type | Value |
|---|---|---|
| `flags.technique-points.meleeProficiency` | Override | `true` |

A weapon set to a fixed proficiency on its sheet keeps that setting. Ranged weapons are not affected.

## Finesse or Light

Weightless Attacks uses an Enchant activity. After using it, the player drags the melee weapon they are wielding from their sheet onto the drop area of the chat card. For 1 minute that weapon gains the Finesse property, so the attack roll dialog offers Dexterity. A weapon that already has Finesse gains the Light property instead. A weapon with the Heavy or Special property is refused with a message.

While the enchantment lasts, Weightless Attacks shows on the character's Effects tab and token with the time left, as long as the weapon is equipped. The enchantment ends by itself after 1 minute. To end it early, click the undo icon next to the weapon on the chat card, or delete the enchantment from the weapon's Effects tab.

An enchantment of another technique does the same when it adds `fin` to `system.properties` and carries the flag `flags.technique-points.finesseOrLight` set to `true`.

## Injuries

Character and NPC sheets list lingering injuries in the sidebar: above Favorites on a character, below the other sections on an NPC. Each injury has a severity (Minor, Moderate or Severe) and a body part.

To add an injury, the Gamemaster clicks the **+** next to the Injuries heading and picks:

- the severity
- the body part. The dice button next to it rolls a d6 for it: 1 Left Leg, 2 Right Leg, 3 Left Arm, 4 Right Arm, 5 Torso, 6 Head. The roll is posted to chat.
- the injury, from a list that fits the severity and body part, such as Concussion or Broken Leg. Each injury in the list has its own icon. Leave it on Custom for an injury that is not in the list; it gets a blood drop icon.
- a name, if you want one other than the picked injury's. A custom injury without a name is named after its severity and body part.
- whether it is permanent. A Severe injury is always permanent.

The minor leg injury in the list, Limp, lowers movement speed by 5. No other injury in the list changes the character or NPC by itself.

Each injury is an active effect on the character or NPC. Click it in the list to open it, then add changes for what the injury does, for example a lower walking speed. You can change its icon there too. A disabled injury stays in the list, greyed out.

To remove an injury that has healed, the Gamemaster clicks the trash icon on it in the list and confirms. This deletes the effect.

The list shows a warning when a character has 3 Moderate or 5 Minor injuries that are not permanent and not disabled.

For an NPC with unlinked tokens, open the sheet from a token to injure only that token. An injury added from the Actors sidebar is on every token of that NPC.

Players see the injuries on the sheets they can open but cannot add them. A sheet without injuries shows no Injuries heading to players.

The module stores the injury on the effect as the flag `flags.technique-points.injury`, with `severity`, `part` and `permanent`.

## Ignoring injury speed

An active effect with this change makes the character ignore what their injuries do to their speed while it lasts: every change an injury makes under `system.attributes.movement` is skipped, such as Limp's −5 ft. Beast Step uses it.

| Attribute Key | Type | Value |
|---|---|---|
| `flags.technique-points.ignoreInjurySpeed` | Override | `true` |

## Injury prompts

When damage is applied to a character or NPC, the module checks whether the hit should cause an injury. If it should, a card is whispered to the Gamemaster with the reasons and a suggested severity. The **Add Injury** button on the card opens the add dialog for that creature with the severity filled in. Nothing is added until you confirm the dialog.

A hit causes an injury for any of these reasons:

| Reason | Counts as |
|---|---|
| The damage roll was a critical hit | 1 Minor |
| The damage is more than half the target's hit point maximum | 1 Minor |
| The damage is more than the target's hit point maximum | 1 Moderate, in place of the row above |
| The hit came from something marked as causing injuries | 1 Minor |

The reasons from one hit add up. Two Minor make a Moderate and three make a Severe, with a Moderate counting as two Minor. The damage is the amount applied after resistances, vulnerabilities and immunities.

There are two ways to mark what causes injuries:

- **An item that rolls the damage or forces the save.** On a feature or weapon, tick **Causes Injury** in its properties on the Details tab. A failed saving throw against it counts too, see Failed saving throws below.
- **A technique that makes the character's other attacks injure.** Give its active effect this change. While the effect is active, every damage roll of that character counts.
  - Attribute Key: `flags.technique-points.causesInjury`
  - Type: Override
  - Value: `1`
- **A single damage roll.** When the player picks Moderate Injury for a critical hit, see Critical hits, that roll counts.

What to know:

- The check runs when damage is applied from the tray under a damage roll, from a chat message's context menu, or by changing a token's hit point bar. Changing hit points on the sheet does not run it.
- A critical hit and a marked item or attacker are only known when the damage comes from a damage roll in chat. A token bar change is judged by its size alone.
- An NPC reduced to 0 hit points gets no card. A character does.
- Healing and damage reduced to 0 never produce a card.
- When a player applies damage to their own character, that player also sees the card, without the button.

### Failed saving throws

A creature that fails a saving throw against a feature or weapon marked **Causes Injury** also brings a card to the Gamemaster, suggesting a Minor injury. Lasting Strike is marked, so a creature that fails its Strength save brings the card.

- The card's button opens the add dialog for the token that rolled the save, so an NPC with unlinked tokens gets the injury on that token only.
- A passed save, a concentration or death save, and an NPC at 0 hit points get no card.
- If the creature then turns the failure into a success with Legendary Resistance, the card stays. Ignore it.
- When a player rolls the save for their own character, that player also sees the card, without the button.

## Install

The module is not in the Foundry package list yet, so install it with its manifest URL:

1. In Foundry's setup screen, open **Add-on Modules** and click **Install Module**.
2. Paste this URL into the Manifest URL box and click **Install**:

   ```
   https://github.com/HellSpy/FVTT-Techniques-and-Injuries/releases/latest/download/module.json
   ```

3. Launch your world and enable **Techniques and Injuries** under Manage Modules.

## Building from source

The compendium is built from the JSON files in `packs/_source/`. Built compendiums are not kept in git.

1. Install [Node.js](https://nodejs.org), then run `npm install` in the repo folder.
2. Run `npm run build` to build the compendiums into `packs/`.
3. Run `npm test` to run the tests.

Return to Foundry’s setup screen before building. Foundry keeps a compendium open while a world is running, and the build stops with a message if it is.

Changes made to the compendium inside Foundry are lost at the next build. Make them in the JSON files instead.

## Credits

Initial technique & injury ideas by Archangel.
