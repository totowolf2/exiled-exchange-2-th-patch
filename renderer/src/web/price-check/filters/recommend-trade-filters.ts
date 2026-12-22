import { ItemCategory, MARTIAL_WEAPON } from "@/parser/meta";
import { ItemRarity } from "@/parser/ParsedItem";
import type { StatFilter } from "./interfaces";

const SHIELD_IDS = [
  "item.armour",
  "item.evasion_rating",
  "item.energy_shield",
  "item.block",
];
const CROSSBOW_IDS = [
  "item.physical_dps",
  "implicit.stat_1823942939",
  "explicit.stat_1823942939",
  "fractured.stat_1823942939",
  "desecrated.stat_1823942939",
  "crafted.stat_1823942939",
];
const TRAP_IDS = [
  "explicit.stat_239953100",
  "fractured.stat_239953100",
  "desecrated.stat_239953100",
  "implicit.stat_4001105802",
  "explicit.stat_4001105802",
  "desecrated.stat_4001105802",
];

type Candidate = Pick<StatFilter, "tradeId" | "hidden" | "roll"> &
  Partial<Pick<StatFilter, "disabled" | "not" | "option" | "statRef">> & {
    sources?: ReadonlyArray<{ modifier: { info: { tier?: number } } }>;
  };

type Matchable = Pick<Candidate, "tradeId" | "statRef">;
type Rule = string | RegExp;
type Profile = {
  core: readonly Rule[];
  support: readonly Rule[][];
  coreGroups?: readonly Rule[][];
};

const ATTACK_CRIT = [
  "#% to Critical Hit Chance",
  "#% increased Critical Hit Chance for Attacks",
];
const ATTACK_CRIT_DAMAGE = [
  "#% to Critical Damage Bonus",
  "#% increased Critical Damage Bonus",
  "#% increased Critical Damage Bonus for Attack Damage",
];
const BODY_DEFENCES = [
  "item.armour",
  "item.evasion_rating",
  "item.energy_shield",
  "item.runic_ward",
];
const MAX_LIFE = ["+# total maximum Life", "# to maximum Life"];
const EVASION_DEFLECTION = [
  "Gain Deflection Rating equal to #% of Evasion Rating",
];
const ARMOUR_DEFLECTION = ["Gain Deflection Rating equal to #% of Armour"];
const BOOT_DEFENCE = [
  ...MAX_LIFE,
  "+# total maximum Energy Shield",
  "item.energy_shield",
];
const RESISTANCE = [
  "#% total Elemental Resistance",
  "# total Elemental Resistances",
  /^#% (?:total )?to (?:Fire|Cold|Lightning|Chaos) Resistance$/,
];
const SKILL_LEVEL = /^# to Level of all .+Skills?(?: Gems)?$/;
const RARITY = "#% increased Rarity of Items found";

const FLAT_ATTACK =
  /^Adds # to # (?:Physical|Fire|Cold|Lightning|Chaos) Damage(?: to Attacks)?$/i;
const ATTACK_SPEED = "#% increased Attack Speed";
const CAST_SPEED = "#% increased Cast Speed";
const MANA = ["+# total maximum Mana", "# to maximum Mana"];
const ATTRIBUTES = [
  "+# total to all Attributes",
  /^\+?# (?:total )?to (?:Strength|Dexterity|Intelligence)$/,
];
const MANA_REGEN = ["#% increased Mana Regeneration Rate"];
const SPELL_DAMAGE = [
  "#% increased Spell Damage",
  /^#% increased (?:Fire|Cold|Lightning|Chaos|Physical) Spell Damage$/,
];
const SPELL_LEVEL = /^# to Level of all (?:.+ )?Spell Skills?(?: Gems)?$/;
const ATTACK_LEVEL =
  /^# to Level of all (?:Attack|Melee|Projectile|Strike|Slam) Skills?(?: Gems)?$/;
const FLAT_GROUP = [FLAT_ATTACK];
const ATTACK_ACCESSORY = [[ATTACK_LEVEL], FLAT_GROUP, [ATTACK_SPEED]];
const CAST_ACCESSORY = [[CAST_SPEED], SPELL_DAMAGE, [SPELL_LEVEL]];
const LIFE_RESIST = [MAX_LIFE, RESISTANCE];

function matches(stat: Matchable, rules: readonly Rule[]) {
  return rules.some((rule) =>
    typeof rule === "string"
      ? stat.statRef === rule || stat.tradeId.includes(rule)
      : rule.test(stat.statRef ?? ""),
  );
}

function profile(
  category: ItemCategory | undefined,
  stats: readonly Matchable[] = [],
): Profile | undefined {
  const has = (rule: Rule) => stats.some((stat) => matches(stat, [rule]));
  const firstLane = stats.find((stat) =>
    matches(stat, [...ATTACK_ACCESSORY.flat(), ...CAST_ACCESSORY.flat()]),
  );
  const presentGroups = (groups: readonly Rule[][]) =>
    groups.filter((group) => stats.some((stat) => matches(stat, group))).length;
  const attackSignals = presentGroups(ATTACK_ACCESSORY);
  const casterSignals = presentGroups(CAST_ACCESSORY);
  const caster =
    casterSignals > attackSignals ||
    (casterSignals === attackSignals &&
      firstLane !== undefined &&
      matches(firstLane, CAST_ACCESSORY.flat()));
  const hasEnergyShield = has("item.energy_shield");
  const hasLifeDefence = has("item.armour") || has("item.evasion_rating");

  switch (category) {
    case ItemCategory.Crossbow:
      return {
        core: CROSSBOW_IDS,
        support: [["item.reload_time"], ATTACK_CRIT, ATTACK_CRIT_DAMAGE],
      };
    case ItemCategory.Trap:
      return {
        core: TRAP_IDS,
        support: [
          ["#% increased Hazard Critical Hit Chance"],
          ["#% increased Hazard Critical Damage Bonus"],
        ],
      };
    case ItemCategory.Buckler:
    case ItemCategory.TowerShield:
    case ItemCategory.CrestShield:
    case ItemCategory.Targe:
      return { core: SHIELD_IDS, support: [RESISTANCE] };
    case ItemCategory.BodyArmour:
      return {
        core: BODY_DEFENCES,
        support: [MAX_LIFE, RESISTANCE, EVASION_DEFLECTION, ARMOUR_DEFLECTION],
      };
    case ItemCategory.Helmet:
      return {
        core: BODY_DEFENCES,
        support: [
          ...(hasEnergyShield && !hasLifeDefence
            ? [RESISTANCE, MANA]
            : LIFE_RESIST),
          ATTACK_CRIT,
          [RARITY],
        ],
      };
    case ItemCategory.Gloves:
    case ItemCategory.Ring:
    case ItemCategory.Jewel:
    case ItemCategory.AbyssJewel: {
      const groups = caster ? CAST_ACCESSORY : ATTACK_ACCESSORY;
      const hasBuild = firstLane !== undefined;
      return {
        core: hasBuild
          ? groups.flat()
          : category === ItemCategory.Gloves
            ? BODY_DEFENCES
            : [...MAX_LIFE, ...RESISTANCE],
        coreGroups: hasBuild
          ? groups
          : category === ItemCategory.Gloves
            ? undefined
            : LIFE_RESIST,
        support: [
          ...(category === ItemCategory.Gloves && hasBuild
            ? [BODY_DEFENCES]
            : []),
          ...LIFE_RESIST,
          ...(caster ? [MANA, MANA_REGEN] : []),
          ...(category === ItemCategory.Gloves && hasBuild && !caster
            ? [ATTACK_CRIT, ATTACK_CRIT_DAMAGE]
            : []),
          ATTRIBUTES,
          [RARITY],
        ],
      };
    }
    case ItemCategory.Belt:
      return {
        core: [...MAX_LIFE, ...RESISTANCE],
        support: [
          ATTRIBUTES,
          [
            "#% increased Flask Charges gained",
            "#% increased Life Flask Charges gained",
          ],
        ],
      };
    case ItemCategory.Quiver: {
      const groups = [
        [ATTACK_LEVEL],
        FLAT_GROUP,
        ["#% increased Damage with Bows"],
        [ATTACK_SPEED],
      ];
      return {
        core: groups.flat(),
        coreGroups: groups,
        support: [
          ATTACK_CRIT,
          ATTACK_CRIT_DAMAGE,
          ["#% increased Projectile Speed"],
        ],
      };
    }
    case ItemCategory.Wand:
    case ItemCategory.Staff:
    case ItemCategory.Focus:
      return {
        core: [SPELL_LEVEL, ...SPELL_DAMAGE, CAST_SPEED],
        coreGroups: CAST_ACCESSORY,
        support: [
          ...(category === ItemCategory.Focus
            ? [["item.energy_shield"], RESISTANCE]
            : []),
          [
            "#% increased Critical Hit Chance for Spells",
            "#% to Spell Critical Hit Chance",
          ],
          MANA,
        ],
      };
    case ItemCategory.Sceptre:
      return {
        core: ["item.spirit", "# to Spirit", "# to Level of all Minion Skills"],
        support: [["Minions deal #% increased Damage"], MANA],
      };
    case ItemCategory.Boots:
      return {
        core: ["#% increased Movement Speed"],
        support: [BOOT_DEFENCE, RESISTANCE, [RARITY]],
      };
    case ItemCategory.Amulet:
      return {
        core: [SKILL_LEVEL, "item.spirit", "# to Spirit"],
        support: [BOOT_DEFENCE, RESISTANCE],
      };
    default:
      return category && MARTIAL_WEAPON.has(category)
        ? {
            core: ["item.total_dps"],
            support: [
              [
                "# to Level of all Attack Skills",
                "# to Level of all Melee Skills",
                "# to Level of all Projectile Skills",
              ],
              ATTACK_CRIT,
              ATTACK_CRIT_DAMAGE,
            ],
          }
        : undefined;
  }
}

export function isCoreTradeFilter(
  category: ItemCategory | undefined,
  stat: Matchable,
  stats: readonly Matchable[] = [],
): boolean {
  const rules = profile(category, stats);
  return rules !== undefined && matches(stat, rules.core);
}

export function tradeSupportPriority(
  category: ItemCategory | undefined,
  stat: Matchable,
  stats: readonly Matchable[] = [],
): number {
  const index =
    profile(category, stats)?.support.findIndex((group) =>
      matches(stat, group),
    ) ?? -1;
  return index < 0 ? Infinity : index;
}

export function recommendTradeFilters(
  category: ItemCategory | undefined,
  rarity: ItemRarity | undefined,
  unidentified: boolean,
  stats: readonly Candidate[],
  knownTradeIds?: ReadonlySet<string>,
): boolean[] {
  if (
    unidentified ||
    (rarity !== ItemRarity.Rare && rarity !== ItemRarity.Magic)
  )
    return [];

  const candidates = stats.flatMap((stat, index) => {
    const isKnown = stat.tradeId.some(
      (id) =>
        id.length > 0 &&
        (!knownTradeIds?.size ||
          id.startsWith("item.") ||
          knownTradeIds.has(id.split("|", 1)[0])),
    );
    const value = stat.roll?.value;
    const hasRoll = value !== undefined && Number.isFinite(value) && value > 0;
    if (
      stat.hidden ||
      stat.not ||
      !isKnown ||
      (!hasRoll && !Number.isFinite(stat.option?.value))
    ) {
      return [];
    }
    const tier = Math.min(
      Infinity,
      ...(stat.sources ?? []).map(({ modifier }) => {
        const tier = modifier.info.tier;
        return tier && tier > 0 ? tier : Infinity;
      }),
    );
    return [{ stat, index, tier }];
  });
  const ranked = candidates.sort(
    (a, b) =>
      Number(Boolean(a.stat.disabled)) - Number(Boolean(b.stat.disabled)) ||
      a.tier - b.tier ||
      a.index - b.index,
  );
  const rules = profile(
    category,
    ranked.map(({ stat }) => stat),
  );
  const core = ranked.filter(({ stat }) => rules && matches(stat, rules.core));
  if (rules?.coreGroups) {
    const picks = new Set(
      rules.coreGroups.map((group) =>
        core.find(({ stat }) => matches(stat, group)),
      ),
    );
    for (let index = core.length - 1; index >= 0; index--) {
      if (!picks.has(core[index])) core.splice(index, 1);
    }
  }
  if (category === ItemCategory.Amulet) {
    const topSkill = core.find(({ stat }) => matches(stat, [SKILL_LEVEL]));
    for (let index = core.length - 1; index >= 0; index--) {
      if (
        core[index] !== topSkill &&
        matches(core[index].stat, [SKILL_LEVEL])
      ) {
        core.splice(index, 1);
      }
    }
  }
  const chosen = core.length ? [...core] : ranked.slice(0, 2);
  if (core.length && rules) {
    for (const alternatives of rules.support) {
      if (
        (category === ItemCategory.Gloves &&
          alternatives === MAX_LIFE &&
          core.some(({ stat }) => matches(stat, ["item.energy_shield"])) &&
          core.every(({ stat }) => matches(stat, ["item.energy_shield"]))) ||
        (alternatives === EVASION_DEFLECTION &&
          !core.some(({ stat }) => matches(stat, ["item.evasion_rating"]))) ||
        (alternatives === ARMOUR_DEFLECTION &&
          !core.some(({ stat }) => matches(stat, ["item.armour"]))) ||
        (category === ItemCategory.BodyArmour &&
          alternatives === MAX_LIFE &&
          core.every(({ stat }) => matches(stat, ["item.energy_shield"])))
      )
        continue;
      let candidate;
      for (const rule of alternatives) {
        candidate = ranked.find(({ stat }) => matches(stat, [rule]));
        if (candidate) break;
      }
      if (!candidate || chosen.includes(candidate)) continue;
      if (
        (alternatives === ATTACK_CRIT_DAMAGE &&
          !chosen.some(({ stat }) => matches(stat, ATTACK_CRIT))) ||
        (category === ItemCategory.Trap &&
          alternatives[0] === "#% increased Hazard Critical Damage Bonus" &&
          !chosen.some(({ stat }) =>
            matches(stat, ["#% increased Hazard Critical Hit Chance"]),
          ))
      )
        continue;
      chosen.push(candidate);
    }
  }
  if (!chosen.length) return [];
  return stats.map((_, index) => chosen.some((entry) => entry.index === index));
}

export function shouldPreviewTrade(
  itemChanged: boolean,
  initialSearchEnabled: boolean,
  veiled: boolean,
): boolean {
  return itemChanged && initialSearchEnabled && !veiled;
}
