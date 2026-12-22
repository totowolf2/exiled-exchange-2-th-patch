import { ItemCategory, ItemRarity } from "@/parser";
import type { ParsedItem } from "@/parser";
import { ARMOUR, MARTIAL_WEAPON } from "@/parser/meta";
import type { PricingResult } from "../trade/pathofexile-trade";
import type { getOpenCraftSlots } from "./craft-advice";

export interface CraftComparable {
  base: string;
  level: number;
  quality: number;
  sockets: number;
  mods: Array<{ group: string; hash: string; text: string }>;
}

const targets = {
  movement: {
    slot: "Prefix",
    ref: "#% increased Movement Speed",
    hash: "stat_2250533757",
    minimum: 25,
    th: "ความเร็วเคลื่อนที่อย่างน้อย 25%",
    en: "at least 25% movement speed",
    value:
      /^(?:(\d+)% increased Movement Speed|เพิ่มความเร็วในการเคลื่อนที่ (\d+)%)$/i,
  },
  life: {
    slot: "Prefix",
    ref: "# to maximum Life",
    hash: "stat_3299347043",
    minimum: 60,
    th: "พลังชีวิตสูงสุดอย่างน้อย +60",
    en: "at least +60 maximum life",
    value: /^(?:\+?(\d+) to maximum Life|พลังชีวิตสูงสุด \+?(\d+))$/i,
  },
  casting: {
    slot: "Suffix",
    ref: "#% increased Cast Speed",
    hash: "stat_2891184298",
    minimum: 15,
    th: "ความเร็วร่ายอย่างน้อย 15%",
    en: "at least 15% cast speed",
    value: /^(?:(\d+)% increased Cast Speed|เพิ่มความเร็วในการร่าย (\d+)%)$/i,
  },
  attackSpeed: {
    slot: "Suffix",
    ref: "#% increased Attack Speed",
    hash: "stat_210067635",
    minimum: 15,
    th: "ความเร็วโจมตีอย่างน้อย 15%",
    en: "at least 15% attack speed",
    value: /^(?:(\d+)% increased Attack Speed|เพิ่มความเร็วในการโจมตี (\d+)%)$/i,
  },
};

type Target = (typeof targets)[keyof typeof targets];
type Listing = Pick<
  PricingResult,
  "accountName" | "priceAmount" | "priceCurrency" | "isMine" | "gone"
> & {
  craftComparable?: CraftComparable;
};

export function craftValueTargets(
  item: ParsedItem,
  advice: ReturnType<typeof getOpenCraftSlots>,
) {
  if (
    !advice ||
    item.rarity !== ItemRarity.Rare ||
    item.isFractured ||
    !item.category ||
    item.itemLevel == null
  )
    return [];
  const applicable: Target[] = [];
  if (advice.openPrefixes > 0) {
    if (item.category === ItemCategory.Boots) applicable.push(targets.movement);
    const pureEnergyShield = Boolean(
      item.armourES && !item.armourAR && !item.armourEV,
    );
    if (
      !pureEnergyShield &&
      (ARMOUR.has(item.category) ||
        [ItemCategory.Ring, ItemCategory.Amulet, ItemCategory.Belt].includes(
          item.category,
        ))
    ) {
      applicable.push(targets.life);
    }
  }
  if (
    advice.openSuffixes > 0 &&
    ([ItemCategory.Wand, ItemCategory.Staff, ItemCategory.Focus].includes(
      item.category,
    ) ||
      (item.category === ItemCategory.Ring &&
        item.statsByType.some(
          ({ stat }) =>
            stat.ref === "#% increased Spell Damage" ||
            /^# to Level of all .*Spell Skills$/.test(stat.ref),
        )))
  )
    applicable.push(targets.casting);
  if (
    advice.openSuffixes > 0 &&
    MARTIAL_WEAPON.has(item.category) &&
    item.category !== ItemCategory.Crossbow &&
    item.category !== ItemCategory.Trap
  )
    applicable.push(targets.attackSpeed);
  return applicable.filter(
    (target) => !item.statsByType.some(({ stat }) => stat.ref === target.ref),
  );
}

const MIN_SELLERS = 3;
const MIN_UPLIFT_PERCENT = 10;
const MIN_CONSERVATIVE_UPLIFT_PERCENT = 5;

function median(sorted: readonly number[]) {
  return (
    sorted[Math.floor((sorted.length - 1) / 2)] / 2 +
    sorted[Math.floor(sorted.length / 2)] / 2
  );
}

interface MarketComparison {
  target: Target;
  market: {
    percent: number;
    conservativePercent: number;
    before: number;
    after: number;
    currency: string;
    beforeCount: number;
    afterCount: number;
  };
}

function matchesTarget(hash: string, target: Target) {
  return hash.split(".").at(-1) === target.hash;
}

export function estimateCraftValue(
  item: ParsedItem,
  advice: ReturnType<typeof getOpenCraftSlots>,
  listings: readonly Listing[],
) {
  const choices = craftValueTargets(item, advice);
  if (!choices.length) return undefined;
  const comparisons: MarketComparison[] = [];
  for (const target of choices) {
    const byCurrency = new Map<
      string,
      { before: Map<string, number>; after: Map<string, number> }
    >();
    for (const listing of listings) {
      const gear = listing.craftComparable;
      if (
        !gear ||
        listing.isMine ||
        listing.gone ||
        !listing.accountName ||
        !listing.priceCurrency ||
        !Number.isFinite(listing.priceAmount) ||
        listing.priceAmount <= 0 ||
        (gear.base !== item.info.refName && gear.base !== item.info.name) ||
        Math.abs(gear.level - item.itemLevel!) > 5 ||
        gear.quality !== (item.quality ?? 0) ||
        gear.sockets !== (item.augmentSockets?.current ?? 0)
      )
        continue;
      // Do not attribute another eligible upgrade to this target.
      if (
        gear.mods.some(({ hash }) =>
          choices.some(
            (other) => other !== target && matchesTarget(hash, other),
          ),
        )
      )
        continue;
      const mod = gear.mods.find(({ hash }) => matchesTarget(hash, target));
      if (mod) {
        if (!["explicit", "crafted", "desecrated"].includes(mod.group))
          continue;
        const m = target.value.exec(mod.text.trim());
        if (!m || Number(m[1] ?? m[2]) < target.minimum) continue;
      }
      const groups = byCurrency.get(listing.priceCurrency) ?? {
        before: new Map<string, number>(),
        after: new Map<string, number>(),
      };
      byCurrency.set(listing.priceCurrency, groups);
      const sellers = mod ? groups.after : groups.before;
      sellers.set(
        listing.accountName,
        Math.min(
          listing.priceAmount,
          sellers.get(listing.accountName) ?? Infinity,
        ),
      );
    }
    const samples = [...byCurrency.entries()]
      .map(([currency, { before, after }]) => {
        for (const seller of before.keys()) {
          if (after.delete(seller)) before.delete(seller);
        }
        return { currency, before, after };
      })
      .filter(
        ({ before, after }) => Math.min(before.size, after.size) >= MIN_SELLERS,
      )
      .sort(
        (a, b) =>
          Math.min(b.before.size, b.after.size) -
          Math.min(a.before.size, a.after.size),
      );
    const sample = samples[0];
    if (!sample) continue;
    const basePrices = [...sample.before.values()].sort((a, b) => a - b);
    const upgradedPrices = [...sample.after.values()].sort((a, b) => a - b);
    const before = median(basePrices);
    const after = median(upgradedPrices);
    const percent = (after / before - 1) * 100;
    // Sensitivity check: discard the most favorable seller from each side.
    // This is a robustness check, not a statistical confidence interval.
    const conservativePercent =
      (median(upgradedPrices.slice(0, -1)) / median(basePrices.slice(1)) - 1) *
      100;
    if (!Number.isFinite(percent) || !Number.isFinite(conservativePercent))
      continue;
    comparisons.push({
      target,
      market: {
        percent,
        conservativePercent,
        before,
        after,
        currency: sample.currency,
        beforeCount: sample.before.size,
        afterCount: sample.after.size,
      },
    });
  }
  const byUplift = (a: MarketComparison, b: MarketComparison) =>
    b.market.percent - a.market.percent ||
    b.market.conservativePercent - a.market.conservativePercent ||
    Math.min(b.market.beforeCount, b.market.afterCount) -
      Math.min(a.market.beforeCount, a.market.afterCount);
  return comparisons
    .filter(
      ({ market }) =>
        market.percent >= MIN_UPLIFT_PERCENT &&
        market.conservativePercent >= MIN_CONSERVATIVE_UPLIFT_PERCENT,
    )
    .sort(byUplift)[0];
}
