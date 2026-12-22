import { ItemCategory } from "@/parser/meta";
import { describe, expect, it } from "vitest";
import {
  broadeningCandidate,
  summarizeMarketSample,
} from "@/web/price-check/trade/market-sample";

const listing = {
  accountName: "first",
  priceCurrency: "divine",
  priceAmount: 1,
  isMine: false,
  gone: false,
};

describe("market sample", () => {
  it("reports zero matches without estimating demand or price", () => {
    expect(summarizeMarketSample(0, [])).toEqual({
      status: "empty",
      sellers: 0,
    });
  });

  it("counts distinct priced sellers and excludes own and unavailable listings", () => {
    expect(
      summarizeMarketSample(100, [
        listing,
        { ...listing, priceAmount: 1000 },
        { ...listing, accountName: "mine", isMine: true },
        { ...listing, accountName: "gone", gone: true },
        { ...listing, accountName: "unpriced", priceAmount: 0 },
        { ...listing, accountName: "second" },
      ]),
    ).toEqual({ status: "thin", sellers: 2 });
  });

  it("keeps a narrow market distinct from a larger sample", () => {
    const sellers = [
      listing,
      { ...listing, accountName: "2" },
      { ...listing, accountName: "3" },
    ];
    expect(summarizeMarketSample(3, sellers).status).toBe("thin");
    expect(summarizeMarketSample(6, sellers).status).toBe("sample");
  });

  it("loosens one active modifier and leaves at least one comparison condition", () => {
    const keep = { disabled: false };
    const drop = { disabled: false };
    expect(broadeningCandidate([keep, drop, { disabled: true }])).toBe(drop);
    expect(broadeningCandidate([keep, { disabled: true }])).toBeUndefined();
  });
});

it("keeps both trap build requirements when removing a supporting filter", () => {
  const cooldown = { disabled: false, tradeId: ["implicit.stat_4001105802"] };
  const levels = { disabled: false, tradeId: ["explicit.stat_239953100"] };
  const support = {
    disabled: false,
    tradeId: ["explicit.stat_1"],
    statRef: "#% increased Hazard Critical Hit Chance",
  };
  expect(
    broadeningCandidate([support, cooldown, levels], ItemCategory.Trap),
  ).toBe(support);
  expect(
    broadeningCandidate([cooldown, levels], ItemCategory.Trap),
  ).toBeUndefined();
});

it("drops a chest's Deflection before life or resists regardless of row order", () => {
  const deflection = {
    disabled: false,
    statRef: "Gain Deflection Rating equal to #% of Evasion Rating",
  };
  const life = { disabled: false, statRef: "+# total maximum Life" };
  const resists = { disabled: false, statRef: "#% total Elemental Resistance" };
  const evasion = {
    disabled: false,
    statRef: "Evasion Rating: #",
    tradeId: ["item.evasion_rating"],
  };
  expect(
    broadeningCandidate(
      [deflection, life, resists, evasion],
      ItemCategory.BodyArmour,
    ),
  ).toBe(deflection);
  expect(
    broadeningCandidate([resists, life, evasion], ItemCategory.BodyArmour),
  ).toBe(resists);
});

it("preserves caster ring anchors when loosening its resistance filter", () => {
  const cast = { disabled: false, statRef: "#% increased Cast Speed" };
  const spell = { disabled: false, statRef: "#% increased Spell Damage" };
  const resists = { disabled: false, statRef: "#% total Elemental Resistance" };
  expect(broadeningCandidate([resists, cast, spell], ItemCategory.Ring)).toBe(
    resists,
  );
  expect(broadeningCandidate([cast, spell], ItemCategory.Ring)).toBeUndefined();
});
