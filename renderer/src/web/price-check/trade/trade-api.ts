import { ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import { shallowRef, computed } from "vue";
import { ItemFilters, StatFilter } from "../filters/interfaces";
import {
  SearchResult,
  PricingResult,
  createTradeRequest,
  requestTradeResultList,
  requestResults,
} from "@/web/price-check/trade/pathofexile-trade";

const FETCH_BATCH_SIZE = 10;
const INITIAL_RESULTS = 20;
const API_FETCH_LIMIT = 100;
const MIN_NOT_GROUPED = 7;
const MIN_GROUPED = 10;

export function useTradeApi() {
  let activeSearch: AbortController | undefined;
  const loading = shallowRef<"search" | "listings" | null>(null);
  const listingsError = shallowRef<string | null>(null);
  const error = shallowRef<string | null>(null);
  const searchResult = shallowRef<SearchResult | null>(null);
  const fetchResults = shallowRef<PricingResult[]>([]);

  const groupedResults = computed(() => {
    const out: Array<PricingResult & { listedTimes: number }> = [];
    for (const result of fetchResults.value) {
      if (result == null) break;
      if (out.length === 0) {
        out.push({ listedTimes: 1, ...result });
        continue;
      }
      const existingRes = out.find(
        (added, idx) =>
          (added.accountName === result.accountName &&
            added.priceCurrency === result.priceCurrency &&
            added.priceAmount === result.priceAmount) ||
          (added.accountName === result.accountName && out.length - idx <= 2), // last or prev
      );
      if (existingRes) {
        if (existingRes.stackSize) {
          existingRes.stackSize += result.stackSize!;
        } else {
          existingRes.listedTimes += 1;
        }
      } else {
        out.push({ listedTimes: 1, ...result });
      }
    }
    return out;
  });

  function cancel() {
    activeSearch?.abort();
    activeSearch = undefined;
    loading.value = null;
  }

  async function search(
    filters: ItemFilters,
    stats: StatFilter[],
    item: ParsedItem,
  ) {
    cancel();
    const controller = new AbortController();
    activeSearch = controller;
    const { signal } = controller;
    error.value = null;
    listingsError.value = null;
    searchResult.value = null;
    fetchResults.value = [];
    loading.value = "search";

    try {
      const request = createTradeRequest(filters, stats, item);
      const results = await requestTradeResultList(
        request,
        filters.trade.league,
        signal,
      );
      if (signal.aborted) return;
      searchResult.value = results;
      if (!results.result.length) return;
      loading.value = "listings";

      const accountName = AppConfig().accountName;
      const available = Math.min(results.result.length, API_FETCH_LIMIT);
      const fetchBatch = (offset: number) =>
        requestResults(
          results.id,
          results.result.slice(offset, offset + FETCH_BATCH_SIZE),
          { accountName, signal },
        );

      // Start both initial batches through the shared rate limiter. Publish
      // whichever arrives first, and keep trade search order as batches fill in.
      const initialOffsets = [0, FETCH_BATCH_SIZE].filter(
        (offset) => offset < available,
      );
      const initialBatches: PricingResult[][] = [];
      const initialOutcomes = await Promise.allSettled(
        initialOffsets.map(async (offset, index) => {
          const listings = await fetchBatch(offset);
          if (signal.aborted) return;
          initialBatches[index] = listings;
          fetchResults.value = initialBatches.flat();
        }),
      );
      if (signal.aborted) return;
      const failedBatch = initialOutcomes.find(
        (outcome) => outcome.status === "rejected",
      );
      if (failedBatch) throw failedBatch.reason;

      for (
        let offset = INITIAL_RESULTS;
        offset < available;
        offset += FETCH_BATCH_SIZE
      ) {
        if (
          groupedResults.value.length >= MIN_GROUPED &&
          groupedResults.value.filter((result) => result.listedTimes <= 2)
            .length >= MIN_NOT_GROUPED
        )
          break;
        const listings = await fetchBatch(offset);
        if (signal.aborted) return;
        fetchResults.value = [...fetchResults.value, ...listings];
      }
    } catch (err) {
      if (signal.aborted) return;
      const message = (err as Error).message;
      if (fetchResults.value.length) listingsError.value = message;
      else error.value = message;
    } finally {
      if (activeSearch === controller) {
        activeSearch = undefined;
        loading.value = null;
      }
    }
  }

  return {
    error,
    listingsError,
    loading,
    searchResult,
    groupedResults,
    fetchResults,
    search,
    cancel,
  };
}
