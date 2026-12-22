<template>
  <section
    v-if="estimate"
    class="mb-2 rounded bg-gray-800 px-2 py-1 text-xs"
    aria-live="polite"
  >
    <p class="font-semibold text-green-300">
      {{ thai ? "แนะนำให้เติม" : "Suggested craft" }} {{ estimate.target.slot }} ·
      {{ thai ? estimate.target.th : estimate.target.en }} · {{ uplift }}
    </p>
    <p class="text-gray-400">
      {{ thai ? "ราคากลางของประกาศ" : "Median asking prices" }}
      {{ estimate.market.before }} → {{ estimate.market.after }}
      {{ estimate.market.currency }} · {{ thai ? "ผู้ขาย" : "sellers" }}
      {{ estimate.market.beforeCount }}/{{ estimate.market.afterCount }}
    </p>
    <p class="text-gray-400">
      {{
        thai
          ? "ส่วนต่างราคาประกาศก่อนหักต้นทุน ผลคราฟต์และราคาขายจริงอาจต่างออกไป"
          : "Asking-price difference before costs. Craft results and sale prices may vary."
      }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import type { StatFilter } from "../filters/interfaces";
import type { PricingResult } from "../trade/pathofexile-trade";
import { getOpenCraftSlots } from "./craft-advice";
import { estimateCraftValue } from "./craft-value";

const props = defineProps<{
  item: ParsedItem;
  stats: StatFilter[];
  thai: boolean;
  listings?: PricingResult[];
}>();

const estimate = computed(() =>
  estimateCraftValue(
    props.item,
    getOpenCraftSlots(props.item, props.stats),
    props.listings ?? [],
  ),
);
const uplift = computed(() => {
  const percent = estimate.value?.market.percent ?? 0;
  return new Intl.NumberFormat(props.thai ? "th" : "en", {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  }).format(percent / 100);
});
</script>
