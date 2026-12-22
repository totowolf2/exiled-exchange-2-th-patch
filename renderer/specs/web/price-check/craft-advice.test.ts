import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { ItemCategory, ItemRarity } from "@/parser";
import { ModifierType } from "@/parser/modifiers";
import { createParsedStat, createTestItem } from "@specs/helper";
import { setupTests } from "@specs/vitest.setup";
import { getOpenCraftSlots } from "@/web/price-check/craft/craft-advice";

beforeAll(async () => {
  setupTests();
  await init("en");
});

const rareRing = () => ({
  ...createTestItem(),
  category: ItemCategory.Ring,
  rarity: ItemRarity.Rare,
});

function mod(generation: "prefix" | "suffix") {
  return {
    info: { type: ModifierType.Explicit, generation, tier: 2, tags: [] },
    stats: [createParsedStat("# to maximum Life", 60)],
  };
}

describe("verified open crafting slots", () => {
  it("returns no slots for restricted or unsupported gear", () => {
    for (const state of [
      { isCorrupted: {} },
      { isMirrored: true },
      { isSanctified: true },
      { isFractured: true },
      { rarity: ItemRarity.Normal },
    ]) {
      expect(
        getOpenCraftSlots({ ...rareRing(), ...state }, []),
      ).toBeUndefined();
    }
  });

  it("withholds slot totals when modifiers are incomplete", () => {
    const item = rareRing();
    expect(
      getOpenCraftSlots(
        {
          ...item,
          unknownModifiers: [{ type: ModifierType.Explicit, text: "unknown" }],
        },
        [],
      ),
    ).toBeUndefined();
    expect(
      getOpenCraftSlots(
        {
          ...item,
          newMods: [
            {
              ...mod("prefix"),
              info: { type: ModifierType.Explicit, tags: [] },
            },
          ],
        },
        [],
      ),
    ).toBeUndefined();
  });

  it("uses the existing slot limits for rare rings and jewels", () => {
    const item = {
      ...rareRing(),
      newMods: [mod("prefix"), mod("prefix"), mod("suffix"), mod("suffix")],
    };
    expect(getOpenCraftSlots(item, [])).toEqual({
      openPrefixes: 1,
      openSuffixes: 1,
    });
    expect(
      getOpenCraftSlots({ ...item, category: ItemCategory.Jewel }, []),
    ).toEqual({
      openPrefixes: 0,
      openSuffixes: 0,
    });
  });
});
