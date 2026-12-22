import { describe, expect, it } from "vitest";
import { ItemCategory, ItemRarity } from "@/parser";
import { createTestItem } from "@specs/helper";
import { getOpenCraftSlots } from "@/web/price-check/craft/craft-advice";
import { estimateCraftValue } from "@/web/price-check/craft/craft-value";

const fixture = createTestItem();
const item = {
  ...fixture,
  info: { ...fixture.info, name: "Gold Ring", refName: "Gold Ring" },
  itemLevel: 81,
  category: ItemCategory.Ring,
  rarity: ItemRarity.Rare,
};
const advice = getOpenCraftSlots(item, []);

function listing(
  accountName: string,
  priceAmount: number,
  life?: number,
  priceCurrency = "exalted",
) {
  return {
    accountName,
    priceAmount,
    priceCurrency,
    isMine: false,
    gone: false,
    craftComparable: {
      base: "Gold Ring",
      level: 81,
      quality: 0,
      sockets: 0,
      mods:
        life === undefined
          ? []
          : [
              {
                group: "explicit",
                hash: "explicit.stat_3299347043",
                text: `พลังชีวิตสูงสุด +${life}`,
              },
            ],
    },
  };
}

describe("automatic craft value", () => {
  it("compares same-currency medians of independent matching sellers", () => {
    const matching = [
      listing("a", 8),
      listing("b", 10),
      listing("c", 11),
      listing("d", 12, 60),
      listing("e", 15, 65),
      listing("f", 60, 70),
      listing("e", 99, 65),
      listing("low", 100, 30),
      listing("other", 1, 70, "divine"),
    ];
    const result = estimateCraftValue(item, advice, matching);
    expect(result?.market).toMatchObject({
      percent: 50,
      before: 10,
      after: 15,
      currency: "exalted",
      beforeCount: 3,
      afterCount: 3,
    });
  });

  it("rejects wrong bases, unsupported item states and insufficient samples", () => {
    const wrongBase = listing("c", 10);
    wrongBase.craftComparable.base = "Iron Ring";
    const matching = [
      listing("a", 8),
      listing("b", 10),
      wrongBase,
      listing("d", 12, 60),
      listing("e", 15, 65),
      listing("f", 60, 70),
    ];
    expect(estimateCraftValue(item, advice, matching)?.market).toBeUndefined();
    expect(
      estimateCraftValue({ ...item, isFractured: true }, advice, matching),
    ).toBeUndefined();
    expect(estimateCraftValue(item, undefined, matching)).toBeUndefined();
  });

  it("does not count a seller in both groups or use non-affix life rolls", () => {
    const rune = listing("g", 25, 70);
    rune.craftComparable.mods[0].group = "rune";
    const matching = [
      listing("a", 8),
      listing("b", 10),
      listing("c", 12),
      listing("a", 16, 60),
      listing("e", 15, 65),
      listing("f", 60, 70),
      rune,
    ];
    expect(estimateCraftValue(item, advice, matching)?.market).toBeUndefined();
  });
});

describe("selecting the best supported crafting target", () => {
  const boots = {
    ...item,
    category: ItemCategory.Boots,
    info: { ...item.info, name: "Rawhide Boots", refName: "Rawhide Boots" },
  };
  const bootAdvice = getOpenCraftSlots(boots, []);
  function bootListing(
    name: string,
    price: number,
    movement?: number,
    life?: number,
  ) {
    const entry = listing(name, price, life);
    entry.craftComparable.base = boots.info.refName;
    if (movement !== undefined) {
      entry.craftComparable.mods.push({
        group: "explicit",
        hash: "explicit.stat_2250533757",
        text: `เพิ่มความเร็วในการเคลื่อนที่ ${movement}%`,
      });
    }
    return entry;
  }

  it("compares both eligible targets and ignores listings with both upgrades", () => {
    const listings = [
      bootListing("a", 9),
      bootListing("b", 10),
      bootListing("c", 11),
      bootListing("d", 12, 25),
      bootListing("e", 13, 26),
      bootListing("f", 14, 27),
      bootListing("g", 19, undefined, 60),
      bootListing("h", 20, undefined, 62),
      bootListing("i", 21, undefined, 64),
      bootListing("both", 999, 30, 90),
    ];
    const estimate = estimateCraftValue(boots, bootAdvice, listings);
    expect(estimate).toMatchObject({
      target: { ref: "# to maximum Life" },
      market: { percent: 100, before: 10, after: 20, afterCount: 3 },
    });
  });

  it("prefers a repeatable uplift over a larger but noisy median", () => {
    const listings = [
      bootListing("a", 9),
      bootListing("b", 10),
      bootListing("c", 12),
      bootListing("d", 2, 25),
      bootListing("e", 25, 26),
      bootListing("f", 120, 27),
      bootListing("g", 15, undefined, 60),
      bootListing("h", 16, undefined, 62),
      bootListing("i", 17, undefined, 64),
    ];
    // The movement-speed group looks better by median, but falls below
    // the stable option when the favorable quotes are removed.
    listings[4].priceAmount = 18;
    expect(estimateCraftValue(boots, bootAdvice, listings)).toMatchObject({
      target: { ref: "# to maximum Life" },
    });
  });

  it("returns nothing if comparable upgrades list for less", () => {
    const listings = [
      bootListing("a", 9),
      bootListing("b", 10),
      bootListing("c", 11),
      bootListing("d", 5, 25),
      bootListing("e", 6, 26),
      bootListing("f", 7, 27),
    ];
    expect(estimateCraftValue(boots, bootAdvice, listings)).toBeUndefined();
  });
});

describe("direct dagger craft recommendations", () => {
  const dagger = {
    ...item,
    info: {
      ...item.info,
      name: "Ceremonial Dagger",
      refName: "Ceremonial Dagger",
    },
    category: ItemCategory.Dagger,
    itemLevel: 66,
  };
  const slots = { openPrefixes: 1, openSuffixes: 1 };

  function daggerListing(seller: string, price: number, speed?: number) {
    const entry = listing(seller, price, undefined, "regal");
    entry.craftComparable.base = dagger.info.refName;
    entry.craftComparable.level = 66;
    if (speed) {
      entry.craftComparable.mods.push({
        group: "explicit",
        hash: "explicit.stat_210067635",
        text: `เพิ่มความเร็วในการโจมตี ${speed}%`,
      });
    }
    return entry;
  }

  it("abstains when the loaded one-regal listings show no price gain", () => {
    const listings = [
      daggerListing("a", 1),
      daggerListing("b", 1),
      daggerListing("c", 1),
      daggerListing("d", 1, 15),
      daggerListing("e", 1, 17),
      daggerListing("f", 1, 19),
    ];
    expect(estimateCraftValue(dagger, slots, listings)).toBeUndefined();
  });

  it("only proposes a concrete suffix when an open slot and uplift are supported", () => {
    const listings = [
      daggerListing("a", 1),
      daggerListing("b", 1),
      daggerListing("c", 1),
      daggerListing("d", 2, 15),
      daggerListing("e", 2, 17),
      daggerListing("f", 2, 19),
    ];
    expect(estimateCraftValue(dagger, slots, listings)).toMatchObject({
      target: { slot: "Suffix", minimum: 15, ref: "#% increased Attack Speed" },
      market: { percent: 100, currency: "regal" },
    });
    expect(
      estimateCraftValue(dagger, { ...slots, openSuffixes: 0 }, listings),
    ).toBeUndefined();
  });

  it("suppresses a marginal or unstable difference", () => {
    const marginal = [
      daggerListing("a", 1),
      daggerListing("b", 1),
      daggerListing("c", 1),
      daggerListing("d", 1.05, 15),
      daggerListing("e", 1.06, 17),
      daggerListing("f", 1.07, 19),
    ];
    expect(estimateCraftValue(dagger, slots, marginal)).toBeUndefined();
    const noisy = [
      daggerListing("a", 1),
      daggerListing("b", 1),
      daggerListing("c", 4),
      daggerListing("d", 1, 15),
      daggerListing("e", 3, 17),
      daggerListing("f", 9, 19),
    ];
    expect(estimateCraftValue(dagger, slots, noisy)).toBeUndefined();
  });
});
