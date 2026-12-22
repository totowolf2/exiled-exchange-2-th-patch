import { beforeEach, describe, expect, it } from "vitest";
import { createTestModInfo } from "./mods";
import { parseModInfoLine, parseModType } from "@/parser/advanced-mod-desc";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { ModifierType } from "@/parser/modifiers";

describe("parseModType", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it.each(createTestModInfo())("%#. Parses mod type", (mod) => {
    const { modType } = parseModType(mod.rawText.split("\n"));

    const allowed: Partial<Record<ModifierType, ModifierType[]>> = {
      [ModifierType.Implicit]: [ModifierType.Explicit, ModifierType.Implicit],
      [ModifierType.Fractured]: [ModifierType.Explicit, ModifierType.Fractured],
      [ModifierType.Desecrated]: [
        ModifierType.Explicit,
        ModifierType.Desecrated,
      ],
      [ModifierType.Crafted]: [ModifierType.Explicit, ModifierType.Crafted],
    };

    const valid = allowed[mod.type];
    if (valid) expect(valid).toContain(modType);
    else expect(modType).toBe(mod.type);
  });
});

describe("parseModInfoLine", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it.each(createTestModInfo())("%#. Parses mod type %s", (mod) => {
    const { modType, lines } = parseModType(mod.rawText.split("\n"));
    const modInfo = parseModInfoLine(lines[0], modType);

    expect(modInfo.type).toBe(mod.type);
  });

  it.each(createTestModInfo())("%#. Parses generation %s", (mod) => {
    const { modType, lines } = parseModType(mod.rawText.split("\n"));
    const modInfo = parseModInfoLine(lines[0], modType);

    expect(modInfo.generation).toBe(mod.generation);
  });

  it.each(createTestModInfo())("%#. Parses name %s", (mod) => {
    const { modType, lines } = parseModType(mod.rawText.split("\n"));
    const modInfo = parseModInfoLine(lines[0], modType);

    expect(modInfo.name).toBe(mod.name);
  });

  it.each(createTestModInfo())("%#. Parses tags %s", (mod) => {
    const { modType, lines } = parseModType(mod.rawText.split("\n"));
    const modInfo = parseModInfoLine(lines[0], modType);

    expect(modInfo.tags).toEqual(mod.tags);
  });

  it.each(createTestModInfo())("%#. Parses tier %s", (mod) => {
    const { modType, lines } = parseModType(mod.rawText.split("\n"));
    const modInfo = parseModInfoLine(lines[0], modType);

    expect(modInfo.tier).toBe(mod.tier);
  });
});

describe("Thai advanced modifier headers", () => {
  beforeEach(async () => {
    setupTests();
    await init("th");
  });

  it.each([
    ["สามานย์ ม็อดพรีฟิกซ์", "prefix", ModifierType.Desecrated],
    ["ม็อดพรีฟิกซ์", "prefix", ModifierType.Explicit],
    ["แตกร้าว ม็อดซัฟฟิกซ์", "suffix", ModifierType.Fractured],
    ["ที่ถูกคราฟท์ ม็อดซัฟฟิกซ์", "suffix", ModifierType.Crafted],
  ] as const)(
    "reads qualifiers before the name in %s",
    (heading, generation, type) => {
      expect(
        parseModInfoLine(
          `{ ${heading} "Example — Name" (อันดับ : 3) — โจมตี }`,
          ModifierType.Explicit,
        ),
      ).toMatchObject({
        generation,
        name: "Example — Name",
        tier: 3,
        type,
        tags: ["โจมตี"],
      });
    },
  );

  it.each([
    ["สามานย์", ModifierType.Desecrated],
    ["แตกร้าว", ModifierType.Fractured],
    ["ที่ถูกคราฟท์", ModifierType.Crafted],
    ["สามานย์ แตกร้าว", ModifierType.Fractured],
  ] as const)("reads qualifiers after the name in %s", (qualifier, type) => {
    expect(
      parseModInfoLine(
        `{ ม็อดซัฟฟิกซ์ "Example" ${qualifier} (อันดับ: 2) }`,
        ModifierType.Explicit,
      ),
    ).toMatchObject({
      generation: "suffix",
      name: "Example",
      tier: 2,
      type,
    });
  });

  it("keeps tier and rank on unnamed mods", () => {
    expect(
      parseModInfoLine("{ ม็อดแฝง (อันดับ: 2) (ระดับ: 4) }", ModifierType.Explicit),
    ).toMatchObject({
      type: ModifierType.Implicit,
      tier: 2,
      rank: 4,
    });
  });

  it("keeps valid roll scaling and rejects unexpected scaling syntax", () => {
    expect(
      parseModInfoLine(
        '{ ม็อดซัฟฟิกซ์ "Example" — โจมตี — เพิ่มขึ้น 20% }',
        ModifierType.Explicit,
      ).rollIncr,
    ).toBe(20);
    expect(
      parseModInfoLine(
        '{ ม็อดซัฟฟิกซ์ "Example" — โจมตี — การขยายใหม่ }',
        ModifierType.Explicit,
      ).unrecognized,
    ).toBe(true);
    expect(
      parseModInfoLine(
        '{ ม็อดซัฟฟิกซ์ "Example" — เพิ่มขึ้น ไม่ทราบ% }',
        ModifierType.Explicit,
      ).unrecognized,
    ).toBe(true);
  });
});
