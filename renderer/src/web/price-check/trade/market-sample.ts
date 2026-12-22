import type { PricingResult } from "./pathofexile-trade";
import type { ItemCategory } from "@/parser/meta";
import {
  isCoreTradeFilter,
  tradeSupportPriority,
} from "../filters/recommend-trade-filters";
import type { StatFilter } from "../filters/interfaces";

type Listing = Pick<
  PricingResult,
  "accountName" | "priceAmount" | "priceCurrency" | "isMine" | "gone"
>;

export function summarizeMarketSample(
  total: number,
  listings: readonly Listing[],
) {
  const sellers = new Set<string>();
  for (const listing of listings) {
    if (
      listing.accountName &&
      !listing.isMine &&
      !listing.gone &&
      Number.isFinite(listing.priceAmount) &&
      listing.priceAmount > 0
    ) {
      sellers.add(listing.accountName);
    }
  }
  const status =
    total === 0 ? "empty" : total <= 5 || sellers.size < 3 ? "thin" : "sample";
  return { status, sellers: sellers.size };
}

export function broadeningCandidate<
  T extends Pick<StatFilter, "disabled" | "not"> &
    Partial<Pick<StatFilter, "tradeId" | "statRef">>,
>(stats: readonly T[], category?: ItemCategory): T | undefined {
  const enabled = stats.filter((stat) => !stat.disabled && !stat.not);
  if (enabled.length < 2) return undefined;
  let candidate: T | undefined;
  let priority = -1;
  const matches = enabled.map((stat) => ({
    tradeId: stat.tradeId ?? [],
    statRef: stat.statRef,
  }));
  for (const [index, stat] of enabled.entries()) {
    const match = matches[index];
    if (isCoreTradeFilter(category, match, matches)) continue;
    const rank = tradeSupportPriority(category, match, matches);
    if (rank >= priority) {
      candidate = stat;
      priority = rank;
    }
  }
  return candidate;
}
