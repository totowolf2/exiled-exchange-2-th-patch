import { ItemRarity, itemIsModifiable } from "@/parser";
import type { ParsedItem } from "@/parser";
import { EXPLICIT_MOD_TYPES } from "@/parser/modifiers";
import { itemMaxModifiersBySlot } from "../filters/create-stat-filters";
import { ItemHasEmptyModifier } from "../filters/interfaces";
import type { StatFilter } from "../filters/interfaces";

export function getOpenCraftSlots(
  item: ParsedItem,
  filters: readonly StatFilter[],
) {
  if (
    item.rarity !== ItemRarity.Rare ||
    !itemIsModifiable(item) ||
    item.isFractured ||
    item.isUnidentified ||
    item.isVeiled ||
    item.unknownModifiers.length
  )
    return undefined;

  const mods = item.newMods.filter((mod) =>
    EXPLICIT_MOD_TYPES.has(mod.info.type),
  );
  if (
    mods.some(
      (mod) =>
        !mod.stats.length ||
        (mod.info.generation !== "prefix" && mod.info.generation !== "suffix"),
    )
  ) {
    return undefined;
  }

  const capacity = itemMaxModifiersBySlot(item, [...filters]);
  const openPrefixes =
    capacity[ItemHasEmptyModifier.Prefix] -
    mods.filter(({ info }) => info.generation === "prefix").length;
  const openSuffixes =
    capacity[ItemHasEmptyModifier.Suffix] -
    mods.filter(({ info }) => info.generation === "suffix").length;
  if (openPrefixes < 0 || openSuffixes < 0) return undefined;
  return { openPrefixes, openSuffixes };
}
