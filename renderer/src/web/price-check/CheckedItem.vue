<template>
  <div v-if="noUniqueSelection" class="layout-column min-h-0 p-4">
    <filter-name :filters="itemFilters" :item="item" />
    <!-- <price-prediction v-if="showPredictedPrice" class="mb-4" :item="item" /> -->
    <!-- <price-trend v-else :item="item" :filters="itemFilters" /> -->
    <price-trend :item="item" :filters="itemFilters" />
    <filters-block
      ref="filtersComponent"
      :filters="itemFilters"
      :stats="itemStats"
      :item="item"
      :presets="presets"
      @preset="selectPreset"
      @submit="doSearch = true"
    />
    <div class="mb-2 flex flex-wrap items-center gap-2">
      <label class="inline-flex items-center gap-2">
        <input
          type="checkbox"
          :checked="recommendationsEnabled"
          @change="toggleRecommendations"
        />
        {{ isThai ? "ตัวกรองแนะนำ" : "Suggested filters" }}
      </label>
      <span v-if="item.unknownModifiers.length" class="text-orange-400">
        {{ isThai ? "ม็อดที่ยังอ่านไม่ได้" : "Unrecognized modifiers" }}
        ({{ item.unknownModifiers.length }})
      </span>
    </div>
    <craft-advice
      :item="item"
      :stats="itemStats"
      :thai="isThai"
      :listings="doSearch ? craftListings : []"
    />
    <trade-listing
      v-if="tradeAPI === 'trade' && doSearch"
      ref="tradeService"
      @broaden="broadenTradeSearch"
      @craft-sample="craftListings = $event"
      :filters="itemFilters"
      :stats="itemStats"
      :item="item"
    />
    <trade-bulk
      v-if="tradeAPI === 'bulk' && doSearch"
      ref="tradeService"
      :filters="itemFilters"
      :item="item"
    />
    <div v-if="!doSearch" class="flex items-center justify-between">
      <div class="flex w-40" @mouseenter="handleSearchMouseenter">
        <button class="btn" @click="doSearch = true" style="min-width: 5rem">
          {{ t("Search") }}
        </button>
      </div>
      <div class="flex flex-row gap-1">
        <trade-links v-if="tradeAPI === 'trade'" :get-link="makeTradeLink" />
      </div>
    </div>
    <stack-value :filters="itemFilters" :item="item" />
    <div v-if="showSupportLinks" class="mt-auto border border-dashed p-2">
      <!-- <div class="mb-1">
        {{ t("Support development on") }}
        <a
          href="https://patreon.com/awakened_poe_trade"
          class="inline-flex align-middle animate__animated animate__fadeInRight"
          target="_blank"
          ><img class="inline h-5" src="/images/Patreon.svg"
        /></a>
      </div> -->
      <i18n-t keypath="app.thanks_3rd_party" tag="div">
        <a
          href="https://poe.ninja/support"
          target="_blank"
          class="rounded bg-gray-900 px-1"
          >poe.ninja</a
        >
      </i18n-t>
    </div>
    <tip v-else-if="showTip" :selected="showTip" />

    <item-check-links
      v-if="showItemCheck"
      class="mt-auto"
      :item="item"
      :native="false"
    />
  </div>
</template>

<script lang="ts">
import {
  defineComponent,
  PropType,
  watch,
  ref,
  nextTick,
  computed,
  ComponentPublicInstance,
} from "vue";
import { useI18n } from "vue-i18n";
import { ItemRarity, ItemCategory, ParsedItem } from "@/parser";
import type { PricingResult } from "./trade/pathofexile-trade";
import CraftAdvice from "./craft/CraftAdvice.vue";
import TradeListing from "./trade/TradeListing.vue";
import TradeBulk from "./trade/TradeBulk.vue";
import TradeLinks from "./trade/TradeLinks.vue";
import { apiToSatisfySearch, getTradeEndpoint } from "./trade/common";
import {
  recommendTradeFilters,
  shouldPreviewTrade,
} from "./filters/recommend-trade-filters";
import { broadeningCandidate } from "./trade/market-sample";
import { makeTradeSearchLink } from "./trade/trade-search-link";
import PriceTrend from "./trends/PriceTrend.vue";
import FiltersBlock from "./filters/FiltersBlock.vue";
import { createPresets } from "./filters/create-presets";
import PricePrediction from "./price-prediction/PricePrediction.vue";
import StackValue from "./stack-value/StackValue.vue";
import FilterName from "./filters/FilterName.vue";
import Tip from "../help/Tip.vue";
import {
  CATEGORY_TO_TRADE_ID,
  createTradeRequest,
} from "./trade/pathofexile-trade";
import { AppConfig, saveConfig, TipsFrequency } from "@/web/Config";
import { FilterPreset } from "./filters/interfaces";
import { PriceCheckWidget } from "../overlay/interfaces";
import { useTradeData } from "@/web/background/TradeData";
import { useLeagues } from "@/web/background/Leagues";
import { randomTip, TIP_FREQUENCY_MAP } from "../help/tips";
import ItemCheckLinks from "../item-check/ItemCheckLinks.vue";

let _showSupportLinksCounter = 0;
let _showTipCounter = 15;

export default defineComponent({
  name: "CheckedItem",
  emits: ["item-editor-selection"],
  components: {
    PricePrediction,
    TradeListing,
    CraftAdvice,
    TradeBulk,
    TradeLinks,
    PriceTrend,
    FiltersBlock,
    FilterName,
    StackValue,
    Tip,
    ItemCheckLinks,
  },
  props: {
    item: {
      type: Object as PropType<ParsedItem>,
      required: true,
    },
    advancedCheck: {
      type: Boolean,
      required: true,
    },
  },
  setup(props, ctx) {
    const widget = computed(() => AppConfig<PriceCheckWidget>("price-check")!);
    const leagues = useLeagues();
    const { tradeStatDataSet } = useTradeData();

    const presets = ref<{ active: string; presets: FilterPreset[] }>(null!);
    const itemFilters = computed(
      () =>
        presets.value.presets.find(
          (preset) => preset.id === presets.value.active,
        )!.filters,
    );
    const itemStats = computed(
      () =>
        presets.value.presets.find(
          (preset) => preset.id === presets.value.active,
        )!.stats,
    );
    const doSearch = ref(false);
    const craftListings = ref<PricingResult[]>([]);
    const manualFilterSearch = ref(false);
    const isThai = computed(() => AppConfig().language === "th");
    const recommendationsEnabled = computed(
      () => widget.value.recommendTradeFiltersByDefault !== false,
    );
    const originalSelections = new Map<
      FilterPreset["stats"][number],
      boolean
    >();

    function applyRecommendation() {
      if (tradeAPI.value !== "trade") return;
      manualFilterSearch.value = true;
      doSearch.value = false;
      const recommendation = recommendTradeFilters(
        props.item.category,
        props.item.rarity,
        Boolean(props.item.isUnidentified),
        itemStats.value,
        tradeStatDataSet.value,
      );
      if (!recommendation.length) return;
      itemStats.value.forEach((stat, index) => {
        if (!originalSelections.has(stat)) {
          originalSelections.set(stat, stat.disabled);
        }
        stat.disabled = !recommendation[index];
      });
    }

    function toggleRecommendations() {
      widget.value.recommendTradeFiltersByDefault =
        !recommendationsEnabled.value;
      saveConfig();
      if (recommendationsEnabled.value) {
        applyRecommendation();
      } else {
        manualFilterSearch.value = false;
        for (const [stat, disabled] of originalSelections)
          stat.disabled = disabled;
        originalSelections.clear();
      }
    }

    async function broadenTradeSearch() {
      const filter = broadeningCandidate(itemStats.value, props.item.category);
      if (!filter) return;
      const item = props.item;
      doSearch.value = false;
      filter.disabled = true;
      await nextTick();
      if (props.item === item) doSearch.value = true;
    }

    function makeTradeLink() {
      return makeTradeSearchLink(
        getTradeEndpoint(),
        itemFilters.value.trade.league,
        createTradeRequest(itemFilters.value, itemStats.value, props.item),
      );
    }
    const tradeAPI = ref<"trade" | "bulk">("bulk");

    // TradeListing.vue OR TradeBulk.vue
    const tradeService = ref<{ execSearch(): void } | null>(null);
    // FiltersBlock.vue
    const filtersComponent = ref<ComponentPublicInstance>(null!);

    watch(
      () => props.item,
      (item, prevItem) => {
        manualFilterSearch.value = false;
        craftListings.value = [];
        originalSelections.clear();
        performance.mark("checked-item-item-changed");
        const prevCurrency =
          presets.value != null ? itemFilters.value.trade.currency : null;

        presets.value = createPresets(item, {
          league: leagues.selectedId.value!,
          collapseListings: widget.value.collapseListings,
          activateStockFilter: widget.value.activateStockFilter,
          searchStatRange: widget.value.searchStatRange,
          useEn:
            (AppConfig().language === "cmn-Hant" &&
              AppConfig().realm === "pc-ggg") ||
            AppConfig().preferredTradeSite === "www",
          currency:
            prevItem &&
            item.info.namespace === prevItem.info.namespace &&
            item.info.refName === prevItem.info.refName
              ? prevCurrency
              : widget.value.defaultCurrency,
          listingType: widget.value.listingType,
          defaultAllSelected: widget.value.defaultAllSelected,
        });

        if (
          (!props.advancedCheck && !widget.value.smartInitialSearch) ||
          (props.advancedCheck && !widget.value.lockedInitialSearch)
        ) {
          doSearch.value = false;
        } else {
          doSearch.value = Boolean(
            item.rarity === ItemRarity.Unique ||
            item.category === ItemCategory.HeistBlueprint ||
            item.category === ItemCategory.SanctumRelic ||
            item.category === ItemCategory.Charm ||
            !CATEGORY_TO_TRADE_ID.has(item.category!) ||
            item.isUnidentified ||
            item.isVeiled,
          );
        }

        tradeAPI.value = apiToSatisfySearch(
          props.item,
          itemStats.value,
          itemFilters.value,
        );

        if (tradeAPI.value === "bulk") {
          itemFilters.value.trade.listingType = "online";
        }
        if (recommendationsEnabled.value && tradeAPI.value === "trade") {
          applyRecommendation();
          doSearch.value = shouldPreviewTrade(
            item !== prevItem,
            props.advancedCheck
              ? widget.value.lockedInitialSearch
              : widget.value.smartInitialSearch,
            Boolean(item.isVeiled),
          );
        }
        performance.mark("checked-item-switch-item-end");
      },
      { immediate: true, deep: true },
    );

    watch(
      () => [props.item, doSearch.value],
      () => {
        if (doSearch.value === false) return;

        tradeAPI.value = apiToSatisfySearch(
          props.item,
          itemStats.value,
          itemFilters.value,
        );

        // NOTE: child `trade-xxx` component renders/receives props on nextTick
        nextTick(() => {
          if (doSearch.value && tradeService.value) {
            tradeService.value.execSearch();
          }
        });
      },
      { deep: false, immediate: true },
    );

    watch(
      () => [props.item, doSearch.value, itemStats.value, itemFilters.value],
      (curr, prev) => {
        const cItem = curr[0];
        const pItem = prev[0];
        const cIntaracted = curr[1];
        const pIntaracted = prev[1];

        if (cItem === pItem && cIntaracted === true && pIntaracted === true) {
          // force user to press Search button on change
          doSearch.value = false;
        }
      },
      { deep: true },
    );

    watch(
      () => [props.item, JSON.stringify(itemFilters.value.trade)],
      (curr, prev) => {
        const cItem = curr[0];
        const pItem = prev[0];
        const cTrade = curr[1];
        const pTrade = prev[1];

        if (!manualFilterSearch.value && cItem === pItem && cTrade !== pTrade) {
          nextTick(() => {
            doSearch.value = true;
          });
        }
      },
      { deep: false },
    );

    const noUniqueSelection = computed(() => {
      return !(
        props.item.rarity === ItemRarity.Unique &&
        props.item.isUnidentified &&
        props.item.info.unique == null
      );
    });

    function handleSearchMouseenter(e: MouseEvent) {
      if (manualFilterSearch.value) return;
      if (
        (filtersComponent.value.$el as HTMLElement).contains(
          e.relatedTarget as HTMLElement,
        )
      ) {
        doSearch.value = true;

        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      }
    }

    const showSupportLinks = ref(false);
    const showTip = ref(0);
    watch(
      () => [props.item, doSearch.value],
      ([cItem, cInteracted], [pItem]) => {
        if (
          _showSupportLinksCounter >= 13 &&
          (!cInteracted || tradeAPI.value === "bulk")
        ) {
          showSupportLinks.value = true;
          _showSupportLinksCounter = 0;
        } else {
          showSupportLinks.value = false;
          if (
            AppConfig().tipsFrequency !== TipsFrequency.Never &&
            (AppConfig().tipsFrequency === TipsFrequency.Always ||
              _showTipCounter >=
                TIP_FREQUENCY_MAP[AppConfig().tipsFrequency]) &&
            !cInteracted
          ) {
            _showTipCounter = 0;
            showTip.value = randomTip();
          } else {
            showTip.value = 0;
            if (cItem !== pItem) {
              _showTipCounter += 1;
            }
          }

          if (cItem !== pItem) {
            _showSupportLinksCounter += 1;
          }
        }
      },
    );

    watch(
      () => itemFilters.value.itemEditorSelection,
      (val) => {
        ctx.emit("item-editor-selection", val);
      },
      { deep: true },
    );

    const { t } = useI18n();

    return {
      t,
      itemFilters,
      itemStats,
      doSearch,
      craftListings,
      tradeAPI,
      tradeService,
      filtersComponent,
      showTip,
      noUniqueSelection,
      handleSearchMouseenter,
      showSupportLinks,
      presets: computed(() =>
        presets.value.presets.map((preset) => ({
          id: preset.id,
          active: preset.id === presets.value.active,
        })),
      ),
      selectPreset(id: string) {
        presets.value.active = id;
        if (recommendationsEnabled.value) applyRecommendation();
      },
      makeTradeLink,
      broadenTradeSearch,
      isThai,
      recommendationsEnabled,
      toggleRecommendations,
      showItemCheck: computed(() => widget.value.showItemCheck),
    };
  },
});
</script>
