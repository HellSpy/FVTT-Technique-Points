# Technique Points

![Foundry VTT](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FHellSpy%2FFVTT-Technique-Points%2Fmain%2Fmodule.json&query=%24.compatibility.verified&label=Foundry%20VTT&color=fe6a1f&style=flat-square&logo=foundryvirtualtabletop&logoColor=white)
![D&D 5e](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FHellSpy%2FFVTT-Technique-Points%2Fmain%2Fmodule.json&query=%24.relationships.systems%5B0%5D.compatibility.verified&label=D%26D%205e&color=e40712&style=flat-square&logo=dungeonsanddragons&logoColor=white)
![Version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FHellSpy%2FFVTT-Technique-Points%2Fmain%2Fmodule.json&query=%24.version&label=version&prefix=v&color=22cdee&style=flat-square)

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

## Counting techniques

The module counts the items on a character by the first part of their identifier, the part before the first hyphen. Formulas on that character can read a count as `@flags.technique-points.known.<prefix>`.

For example, a character with the features `sg-momentum`, `sg-burst` and `sg-refined-strike` has `@flags.technique-points.known.sg` equal to 3. An active effect that adds this value to a damage bonus grows as the character learns more techniques.

The counts are worked out when a formula asks for them. Nothing is saved on the character.

## Install

The module is not in the Foundry package list yet. To install it by hand:

1. Copy or clone this repository into `Data/modules/technique-points` in your Foundry user data folder. The folder must be named `technique-points`.
2. Restart Foundry.
3. Enable **Technique Points** under Manage Modules in your world.
