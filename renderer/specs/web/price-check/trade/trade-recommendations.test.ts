import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import { createTestCreateOptions } from "@specs/helper";
import { HighDamageRareItem } from "@specs/Parser/items";
import { setupTests } from "@specs/vitest.setup";
import { describe, expect, it } from "vitest";
import { ItemCategory } from "@/parser/meta";
import { ItemRarity } from "@/parser/ParsedItem";
import {
  recommendTradeFilters,
  shouldPreviewTrade,
} from "@/web/price-check/filters/recommend-trade-filters";
import type { StatFilter } from "@/web/price-check/filters/interfaces";
import { makeTradeSearchLink } from "@/web/price-check/trade/trade-search-link";

function candidate(id: string, value = 1, hidden?: string) {
  const roll: StatFilter["roll"] = {
    value,
    min: value,
    max: undefined,
    default: { min: value, max: value },
    dp: false,
    isNegated: false,
  };
  return { tradeId: [id], roll, hidden };
}

describe("trade filter recommendations", () => {
  it.each([
    [ItemCategory.Crossbow, ["item.physical_dps", "item.reload_time"]],
    [
      ItemCategory.Trap,
      ["explicit.stat_239953100", "implicit.stat_4001105802"],
    ],
    [ItemCategory.Buckler, ["item.evasion_rating", "item.block"]],
    [ItemCategory.TowerShield, ["item.armour", "item.block"]],
    [ItemCategory.CrestShield, ["item.energy_shield", "item.block"]],
  ])("recommends useful visible filters for %s", (category, ids) => {
    const stats = [...ids.map((id) => candidate(id)), candidate("item.crit")];
    const before = structuredClone(stats);
    expect(
      recommendTradeFilters(category, ItemRarity.Rare, false, stats),
    ).toEqual([true, true, false]);
    expect(stats).toEqual(before);
  });

  it("uses total DPS for an identified rare one-handed sword", () => {
    const stats = [
      candidate("item.total_dps", 86),
      candidate("item.physical_dps", 81),
      candidate("item.aps", 1.45),
    ];
    expect(
      recommendTradeFilters(
        ItemCategory.OneHandedSword,
        ItemRarity.Rare,
        false,
        stats,
      ),
    ).toEqual([true, false, false]);
  });

  it("ignores hidden, absent and invalid rolls", () => {
    const stats = [
      candidate("item.physical_dps", 400, "hidden"),
      candidate("item.physical_dps", 0),
      candidate("item.physical_dps", NaN),
      { tradeId: ["item.physical_dps"], roll: undefined },
      candidate("item.reload_time", 0.9),
    ];
    expect(
      recommendTradeFilters(
        ItemCategory.Crossbow,
        ItemRarity.Rare,
        false,
        stats,
      ),
    ).toEqual([false, false, false, false, true]);
  });

  it("uses game tiers for other categories and caps the filters at two", () => {
    const withTier = (id: string, tier: number, disabled = true) => ({
      ...candidate(id),
      disabled,
      sources: [{ modifier: { info: { tier } } }],
    });
    const filters = [
      withTier("explicit.stat_1", 8, false),
      withTier("explicit.stat_2", 5),
      withTier("explicit.stat_3", 1),
      withTier("explicit.stat_4", 2),
      { ...withTier("explicit.stat_5", 1), not: true as const },
      withTier("", 1),
    ];
    for (const rarity of [ItemRarity.Magic, ItemRarity.Rare]) {
      expect(
        recommendTradeFilters(ItemCategory.Focus, rarity, false, filters),
      ).toEqual([true, false, true, false, false, false]);
    }
  });

  it("accepts a known option on an item with no numeric roll", () => {
    const filters = [
      { tradeId: ["explicit.stat_1"], roll: undefined, option: { value: 0 } },
    ];
    expect(
      recommendTradeFilters(undefined, ItemRarity.Rare, false, filters),
    ).toEqual([true]);
  });

  it("uses an already-loaded trade catalogue without requiring it offline", () => {
    const filters = [
      candidate("explicit.stat_1"),
      candidate("explicit.stat_2"),
      candidate("item.energy_shield"),
    ];
    const verify = (knownTradeIds: ReadonlySet<string>) =>
      recommendTradeFilters(
        ItemCategory.Focus,
        ItemRarity.Rare,
        false,
        filters,
        knownTradeIds,
      );
    expect(verify(new Set(["explicit.stat_2"]))).toEqual([false, true, true]);
    expect(verify(new Set())).toEqual([true, true, false]);
  });

  it("preserves native defaults for uniques, unidentified items and empty stats", () => {
    const stats = [candidate("item.block")];
    expect(
      recommendTradeFilters(
        ItemCategory.Buckler,
        ItemRarity.Unique,
        false,
        stats,
      ),
    ).toEqual([]);
    expect(
      recommendTradeFilters(ItemCategory.Buckler, ItemRarity.Rare, true, stats),
    ).toEqual([]);
    expect(
      recommendTradeFilters(ItemCategory.Crossbow, ItemRarity.Rare, false, []),
    ).toEqual([]);
  });
});
describe("browser trade search link", () => {
  it.each(["available", "securable", "online"])(
    "preserves the query for %s listings",
    (option) => {
      const request = {
        query: {
          status: { option },
          name: "ทดสอบ & +1 # 💎",
          stats: [{ type: "and" }],
        },
        sort: { price: "asc" },
      };
      const url = new URL(
        makeTradeSearchLink("th.pathofexile.com", "ลีก / #1", request),
      );
      expect(url.hostname).toBe("th.pathofexile.com");
      expect(decodeURIComponent(url.pathname)).toBe(
        "/trade2/search/poe2/ลีก / #1",
      );
      expect(JSON.parse(url.searchParams.get("q")!)).toEqual(request);
      expect(url.hash).toBe("");
    },
  );
});

it("carries recommendations from a parsed crossbow into the official trade link", async () => {
  setupTests();
  await init("en");
  const item = parseClipboard(HighDamageRareItem.rawText)._unsafeUnwrap();
  const league = "Conquerors of Wraeclast";
  const { presets, active } = createPresets(item, {
    ...createTestCreateOptions(),
    league,
    listingType: "securable",
  });
  const { filters, stats } = presets.find((preset) => preset.id === active)!;
  const selected = recommendTradeFilters(
    item.category,
    item.rarity,
    false,
    stats,
  );
  stats.forEach((stat, index) => {
    stat.disabled = !selected[index];
  });
  const request = createTradeRequest(filters, stats, item);
  const link = new URL(
    makeTradeSearchLink("www.pathofexile.com", league, request),
  );
  const query = JSON.parse(link.searchParams.get("q")!).query;
  expect(decodeURIComponent(link.pathname)).toBe(
    `/trade2/search/poe2/${league}`,
  );
  expect(query.status.option).toBe("securable");
  expect(query.filters.equipment_filters.filters.pdps.min).toBeGreaterThan(0);
  expect(
    query.filters.equipment_filters.filters.reload_time.max,
  ).toBeGreaterThan(0);
  expect(query.stats[0].filters).not.toHaveLength(0);
  expect(
    query.stats[0].filters.every(
      (filter: { disabled?: boolean }) => filter.disabled,
    ),
  ).toBe(true);
});

describe("overlay trade preview", () => {
  it.each([
    [true, true, false, true],
    [false, true, false, false],
    [true, false, false, false],
    [true, true, true, false],
  ])(
    "preview for changed=%s, initial search=%s, veiled=%s is %s",
    (itemChanged, initialSearchEnabled, veiled, expected) => {
      expect(
        shouldPreviewTrade(itemChanged, initialSearchEnabled, veiled),
      ).toBe(expected);
    },
  );
});

describe("build synergy", () => {
  function affix(statRef: string, id = "explicit.stat_1") {
    return { ...candidate(id), statRef };
  }

  it("takes four complementary boot filters without including filler", () => {
    const stats = [
      affix("#% increased Movement Speed"),
      affix("+# total maximum Life"),
      affix("#% total Elemental Resistance"),
      affix("#% increased Rarity of Items found"),
      affix("# to maximum Mana"),
    ];
    expect(
      recommendTradeFilters(ItemCategory.Boots, ItemRarity.Rare, false, stats),
    ).toEqual([true, true, true, true, false]);
  });

  it("adds weapon critical bonus only when the critical chance line is useful", () => {
    const stats = [
      candidate("item.total_dps", 86),
      candidate("item.physical_dps", 81),
      affix("# to Level of all Attack Skills"),
      affix("#% to Critical Hit Chance"),
      affix("#% to Critical Damage Bonus"),
      affix("#% increased Critical Hit Chance for Spells"),
    ];
    expect(
      recommendTradeFilters(
        ItemCategory.OneHandedSword,
        ItemRarity.Rare,
        false,
        stats,
      ),
    ).toEqual([true, false, true, true, true, false]);
    expect(
      recommendTradeFilters(
        ItemCategory.OneHandedSword,
        ItemRarity.Rare,
        false,
        stats.filter((_, i) => i !== 3),
      ),
    ).toEqual([true, false, true, false, false]);
  });

  it("chooses one amulet skill line plus Spirit and compatible support", () => {
    const stats = [
      affix("# to Level of all Trap Skills"),
      affix("# to Level of all Fire Spell Skills"),
      candidate("item.spirit", 20),
      affix("#% total Elemental Resistance"),
    ];
    expect(
      recommendTradeFilters(ItemCategory.Amulet, ItemRarity.Rare, false, stats),
    ).toEqual([true, false, true, true]);
  });
});

it.each(["กับดักสะเก็ดระเบิด", "<size:37>{กับดักสะเก็ดระเบิด}"])(
  "keeps the Thai Clockwork Trap searchable with its built-in skill %s",
  async (skill) => {
    setupTests();
    await init("th");
    const item = parseClipboard(`ชนิดไอเทม: กับดัก
ความหายาก: แรร์
Rapture Gear
Clockwork Trap
--------
ความเสียหายกายภาพ: 31-58
--------
เลเวลไอเทม: 63
--------
ให้สกิล: ${skill}
--------
{ ม็อดแฝง }
สกิลที่โยนกับดัก เก็บการใช้งานได้ +1 ครั้ง
`)._unsafeUnwrap();
    expect(item.category).toBe(ItemCategory.Trap);
    expect(item.unknownModifiers).toEqual([]);
    expect(
      item.statsByType.some(
        ({ stat }) => stat.ref === "Grants Skill: Shrapnel Trap",
      ),
    ).toBe(false);
    const { presets, active } = createPresets(item, createTestCreateOptions());
    const { filters, stats } = presets.find((preset) => preset.id === active)!;
    const recommended = recommendTradeFilters(
      item.category,
      item.rarity,
      false,
      stats,
    );
    console.log(
      item.rarity,
      item.statsByType.map((m) => [m.stat.ref, m.type]),
      stats.map((x) => [x.statRef, x.tradeId, x.roll?.value, x.hidden]),
      recommended,
    );
    expect(
      stats.some(
        (stat, index) =>
          recommended[index] &&
          stat.tradeId.includes("implicit.stat_4001105802"),
      ),
    ).toBe(true);
    stats.forEach((stat, index) => {
      stat.disabled = !recommended[index];
    });
    const request = createTradeRequest(filters, stats, item);
    expect(request.query.stats[0].filters).toContainEqual(
      expect.objectContaining({ id: "implicit.stat_4001105802" }),
    );
  },
);

it("compares armour/evasion chests with life, total resists and matching Deflection", () => {
  const affix = (id: string, statRef: string, value: number) => ({
    ...candidate(id, value),
    statRef,
  });
  const stats = [
    candidate("item.armour", 660),
    candidate("item.evasion_rating", 616),
    affix("pseudo.resist", "#% total Elemental Resistance", 39),
    affix("explicit.strength", "# to Strength", 25),
    affix("pseudo.life", "+# total maximum Life", 57),
    affix("rune.mana", "#% increased Mana Regeneration Rate", 36),
    affix(
      "explicit.deflection",
      "Gain Deflection Rating equal to #% of Evasion Rating",
      22,
    ),
  ];
  expect(
    recommendTradeFilters(
      ItemCategory.BodyArmour,
      ItemRarity.Rare,
      false,
      stats,
    ),
  ).toEqual([true, true, true, false, true, false, true]);
  const esOnly = [candidate("item.energy_shield", 500), ...stats.slice(2)];
  expect(
    recommendTradeFilters(
      ItemCategory.BodyArmour,
      ItemRarity.Rare,
      false,
      esOnly,
    ),
  ).toEqual([true, true, false, false, false, false]);
});

describe("equipment profile audit", () => {
  const affix = (statRef: string, id = "explicit.stat_1", value = 30) => ({
    ...candidate(id, value),
    statRef,
  });
  const life = affix("+# total maximum Life");
  const resists = affix("#% total Elemental Resistance");
  const flatAttack = affix("Adds # to # Physical Damage to Attacks");
  const attackSpeed = affix("#% increased Attack Speed");
  const castSpeed = affix("#% increased Cast Speed");
  const spellDamage = affix("#% increased Spell Damage");
  const spellLevel = affix("# to Level of all Spell Skills");
  const manaRegen = affix("#% increased Mana Regeneration Rate");
  const strength = affix("# to Strength");
  const armour = { ...candidate("item.armour", 200), statRef: "" };
  const es = { ...candidate("item.energy_shield", 200), statRef: "" };
  const filler = affix("# to Light Radius");

  it.each([
    [
      "life helmet",
      ItemCategory.Helmet,
      [armour, life, resists, filler],
      [true, true, true, false],
    ],
    [
      "pure ES helmet",
      ItemCategory.Helmet,
      [es, life, resists, filler],
      [true, false, true, false],
    ],
    [
      "attack gloves",
      ItemCategory.Gloves,
      [castSpeed, flatAttack, attackSpeed, life, resists],
      [false, true, true, true, true],
    ],
    [
      "attack ring",
      ItemCategory.Ring,
      [castSpeed, flatAttack, attackSpeed, life, resists, manaRegen],
      [false, true, true, true, true, false],
    ],
    [
      "caster ring",
      ItemCategory.Ring,
      [flatAttack, castSpeed, spellDamage, resists, manaRegen],
      [false, true, true, true, true],
    ],
    [
      "defensive ring",
      ItemCategory.Ring,
      [life, resists, strength, filler],
      [true, true, true, false],
    ],
    [
      "belt",
      ItemCategory.Belt,
      [life, resists, strength, filler],
      [true, true, true, false],
    ],
    [
      "quiver",
      ItemCategory.Quiver,
      [
        flatAttack,
        attackSpeed,
        affix("#% increased Damage with Bows"),
        castSpeed,
      ],
      [true, true, true, false],
    ],
    [
      "wand",
      ItemCategory.Wand,
      [spellLevel, spellDamage, castSpeed, flatAttack],
      [true, true, true, false],
    ],
    [
      "staff",
      ItemCategory.Staff,
      [spellLevel, spellDamage, castSpeed, flatAttack],
      [true, true, true, false],
    ],
    [
      "focus",
      ItemCategory.Focus,
      [spellLevel, spellDamage, castSpeed, es, resists],
      [true, true, true, true, true],
    ],
    [
      "sceptre",
      ItemCategory.Sceptre,
      [
        affix("# to Spirit"),
        affix("# to Level of all Minion Skills"),
        attackSpeed,
      ],
      [true, true, false],
    ],
    [
      "attack jewel",
      ItemCategory.Jewel,
      [flatAttack, attackSpeed, castSpeed, filler],
      [true, true, false, false],
    ],
  ] as const)(
    "uses coherent filters for %s",
    (_, category, stats, selected) => {
      expect(
        recommendTradeFilters(category, ItemRarity.Rare, false, stats),
      ).toEqual(selected);
    },
  );

  it("only requires one flat damage line for a ring and one resistance summary", () => {
    const stats = [
      flatAttack,
      affix("Adds # to # Fire damage to Attacks"),
      attackSpeed,
      resists,
      affix("#% to Cold Resistance"),
    ];
    expect(
      recommendTradeFilters(ItemCategory.Ring, ItemRarity.Rare, false, stats),
    ).toEqual([true, false, true, true, false]);
  });
});

it("parses a Thai corrupted fractured Regalia Longsword with a rune and crafted levels", async () => {
  setupTests();
  await init("th");
  const item = parseClipboard(`ชนิดไอเทม: ดาบสองมือ
ความหายาก: แรร์
Carrion Gutter
Regalia Longsword
--------
ค่าคุณภาพ: +20% (augmented)
ความเสียหายกายภาพ: 155-248 (augmented)
ความเสียหายธาตุ: 44-60 (fire), 4-86 (lightning)
โอกาสปะทะคริติคอล: 5.00%
จำนวนครั้งการโจมตีต่อวินาที: 1.25
--------
ต้องการ: เลเวล 58, 102 (augmented) Str, 72 (augmented) Dex
--------
รู: S S
--------
เลเวลไอเทม: 82
--------
เพิ่มความเสียหาย กายภาพ 36% (rune)
--------
{ ม็อดแฝง }
ชำระล้างเมื่อลงมือสังหาร
--------
{ ม็อดพรีฟิกซ์ "Arcing" (อันดับ: 5) — ความเสียหาย, ธาตุ, สายฟ้า, โจมตี }
เสริมความเสียหาย สายฟ้า 4(1-6) ถึง 86(85-112)
{ ม็อดพรีฟิกซ์ "Razor-sharp" สามานย์ (อันดับ: 3) — ความเสียหาย, กายภาพ, โจมตี }
เสริมความเสียหาย กายภาพ 32(21-32) ถึง 48(36-54)
{ ม็อดพรีฟิกซ์ "Scorching" (อันดับ: 5) — ความเสียหาย, ธาตุ, ไฟ, โจมตี }
เสริมความเสียหาย ไฟ 44(36-49) ถึง 60(54-74)
{ ม็อดซัฟฟิกซ์ "of the Leviathan" แตกร้าว (อันดับ: 2) — ค่าคุณสมบัติ }
Strength +28(28-30)
{ ม็อดซัฟฟิกซ์ "of Devouring" (อันดับ: 2) — มานา }
ได้รับมานา 33(28-35) ต่อจำนวนศัตรูที่ถูกสังหาร
{ ม็อดซัฟฟิกซ์ "of the Essence" ที่ถูกคราฟท์ (อันดับ: 1) — โจมตี }
เลเวลของ สกิลโจมตี ทุกสกิล +3
--------
มีมลทิน
--------
ไอเทมแตกร้าว
`)._unsafeUnwrap();
  expect(item.category).toBe(ItemCategory.TwoHandedSword);
  expect(item.isCorrupted).toBeTruthy();
  expect(item.isFractured).toBeTruthy();
  expect(item.newMods.map((mod) => mod.info.type)).toEqual(
    expect.arrayContaining(["rune", "desecrated", "fractured", "crafted"]),
  );
  const { presets, active } = createPresets(item, createTestCreateOptions());
  const { filters, stats } = presets.find((preset) => preset.id === active)!;
  const recommended = recommendTradeFilters(
    item.category,
    item.rarity,
    false,
    stats,
  );
  stats.forEach((stat, index) => {
    stat.disabled = !recommended[index];
  });
  const request = createTradeRequest(filters, stats, item);
  expect(
    request.query.filters?.equipment_filters?.filters.dps?.min,
  ).toBeGreaterThan(0);
  expect(
    stats.some(
      (stat) =>
        stat.statRef === "# to Level of all Attack Skills" && !stat.disabled,
    ),
  ).toBe(true);
});

it("preserves Thai item properties and neighboring mods when one header is unfamiliar", async () => {
  setupTests();
  await init("th");
  const item = parseClipboard(`ชนิดไอเทม: กับดัก
ความหายาก: แรร์
Rapture Gear
Clockwork Trap
--------
ความเสียหายกายภาพ: 31-58
--------
ต้องการ: ข้อความเงื่อนไขรูปแบบใหม่
--------
เลเวลไอเทม: 63
--------
ให้สกิล: กับดักสะเก็ดระเบิด
{ ม็อดแฝง }
สกิลที่โยนกับดัก เก็บการใช้งานได้ +1 ครั้ง
--------
{ ม็อดซัฟฟิกซ์ "Unknown" คุณสมบัติใหม่ (อันดับ: 1) }
Strength +80
{ ม็อดซัฟฟิกซ์ "Good" (อันดับ: 2) }
เลเวลของ สกิลกับดัก ทุกสกิล +2
`)._unsafeUnwrap();
  expect(item.itemLevel).toBe(63);
  expect(item.unknownModifiers.map((mod) => mod.text)).toEqual([
    "Strength +80",
  ]);
  expect(item.statsByType.map(({ stat }) => stat.ref)).toEqual(
    expect.arrayContaining([
      "Skills which Throw Traps have +# Cooldown Use",
      "# to Level of all Trap Skills",
    ]),
  );
  const { presets } = createPresets(item, createTestCreateOptions());
  expect(
    presets[0].stats.some((stat) =>
      stat.tradeId.includes("implicit.stat_4001105802"),
    ),
  ).toBe(true);
});
