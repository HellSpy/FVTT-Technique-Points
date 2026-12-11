# Technique Points

A Foundry VTT module for the D&D 5e system. It adds a Technique Points bar to the character sheet, below Hit Dice.

Built for Foundry VTT 14 and D&D 5e 6.0.

## Setup

The bar shows the limited uses of a feature on the character.

1. Create a feature named **Technique Points**. If you give it another name, set its identifier to `technique-points` on the Details tab.
2. On the Details tab, under Usage, set the Limited Uses maximum. `@details.level` gives one point per character level.
3. Add a recovery, for example Short Rest with Recover All Uses.
4. Add the feature to a character.

The bar appears on every character that has the feature. Characters without it are unchanged.

## Using the bar

- Click the bar and type a number to set the points. Type `+2` or `-1` to add or remove points.
- Press Enter to save or Escape to cancel.
- In edit mode, the cog next to the bar's name opens the feature.

## Install

The module is not in the Foundry package list yet. To install it by hand:

1. Copy or clone this repository into `Data/modules/technique-points` in your Foundry user data folder. The folder must be named `technique-points`.
2. Restart Foundry.
3. Enable **Technique Points** under Manage Modules in your world.
