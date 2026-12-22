import { beforeEach, describe, expect, it, vi } from "vitest";
import { ItemFilters } from "@/web/price-check/filters/interfaces";
import { ParsedItem } from "@/parser";
import { useTradeApi } from "@/web/price-check/trade/trade-api";
import {
  createTradeRequest,
  PricingResult,
  requestResults,
  requestTradeResultList,
} from "@/web/price-check/trade/pathofexile-trade";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";

vi.mock("@/web/price-check/trade/pathofexile-trade", () => {
  return {
    createTradeRequest: vi.fn(),
    requestTradeResultList: vi.fn(),
    requestResults: vi.fn(),
  };
});

describe("useTradeApi", () => {
  let composableResult: ReturnType<typeof useTradeApi>;

  beforeEach(async () => {
    setupTests();
    await init("en");
    composableResult = useTradeApi();
    vi.clearAllMocks();
  });

  it("initializes error and results as empty", () => {
    expect(composableResult.error.value).toBeNull();
    expect(composableResult.searchResult.value).toBeNull();
  });

  it("when trade request throws, error is set", async () => {
    vi.mocked(createTradeRequest).mockImplementation(() => {
      throw new Error("test");
    });

    expect(composableResult.error.value).toBeNull();
    await composableResult.search({} as ItemFilters, [], {} as ParsedItem);
    expect(composableResult.error.value).toBe("test");
    expect(createTradeRequest).toHaveBeenCalled();
  });

  it.each([
    [1, 1],
    [10, 1],
    [11, 2],
    [20, 2],
    [21, 3],
  ])(
    "%#. when result list has %i result(s), requestResults is called %i time(s)",
    async (resultCount, expectedCalls) => {
      vi.mocked(createTradeRequest).mockReturnValue(
        {} as ReturnType<typeof createTradeRequest>,
      );
      vi.mocked(requestTradeResultList).mockResolvedValue({
        id: "test",
        result: Array.from({ length: resultCount }, (_, i) => `test-${i}`),
        total: resultCount,
        inexact: false,
      });
      vi.mocked(requestResults).mockResolvedValue([
        {} as unknown as PricingResult,
      ]);

      expect(composableResult.error.value).toBeNull();
      await composableResult.search(
        { trade: { league: "test" } } as ItemFilters,
        [],
        {} as ParsedItem,
      );
      expect(composableResult.error.value).toBeNull();
      expect(requestResults).toHaveBeenCalledTimes(expectedCalls);
    },
  );

  function deferredListings() {
    let resolve!: (rows: PricingResult[]) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<PricingResult[]>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    return { promise, resolve, reject };
  }

  function listing(id: string) {
    return {
      id,
      accountName: id,
      priceAmount: 1,
      priceCurrency: "exalted",
    } as PricingResult;
  }

  function mockSearch(ids: string[]) {
    vi.mocked(createTradeRequest).mockReturnValue(
      {} as ReturnType<typeof createTradeRequest>,
    );
    vi.mocked(requestTradeResultList).mockResolvedValue({
      id: ids[0],
      result: ids,
      total: ids.length,
    });
  }

  const filters = { trade: { league: "test" } } as ItemFilters;
  const item = {} as ParsedItem;

  it.each([0, 1])("publishes batch %i as soon as it arrives", async (ready) => {
    const batches = [deferredListings(), deferredListings()];
    const ids = ["first", "second"];
    mockSearch(Array.from({ length: 11 }, (_, i) => `id-${i}`));
    vi.mocked(requestResults)
      .mockReturnValueOnce(batches[0].promise)
      .mockReturnValueOnce(batches[1].promise);
    const done = composableResult.search(filters, [], item);

    await Promise.resolve();
    expect(composableResult.loading.value).toBe("listings");
    expect(composableResult.searchResult.value?.total).toBe(11);
    expect(requestResults).toHaveBeenCalledTimes(2);

    batches[ready].resolve([listing(ids[ready])]);
    await Promise.resolve();
    expect(
      composableResult.groupedResults.value.map((result) => result.id),
    ).toEqual([ids[ready]]);
    expect(composableResult.loading.value).toBe("listings");

    const pending = 1 - ready;
    batches[pending].resolve([listing(ids[pending])]);
    await done;
    expect(
      composableResult.groupedResults.value.map((result) => result.id),
    ).toEqual(ids);
    expect(composableResult.loading.value).toBeNull();
  });

  it("stops a superseded search before it queues more batches", async () => {
    const old = deferredListings();
    mockSearch(Array.from({ length: 21 }, (_, i) => `old-${i}`));
    vi.mocked(requestResults)
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce([listing("old-second")]);
    const oldSearch = composableResult.search(filters, [], item);
    await Promise.resolve();
    const oldSignal = vi.mocked(requestResults).mock.calls[0][2].signal;

    mockSearch(["new"]);
    vi.mocked(requestResults).mockResolvedValueOnce([listing("new")]);
    await composableResult.search(filters, [], item);
    expect(oldSignal?.aborted).toBe(true);

    old.resolve([listing("old")]);
    await oldSearch;
    expect(requestResults).toHaveBeenCalledTimes(3);
    expect(
      composableResult.groupedResults.value.map((result) => result.id),
    ).toEqual(["new"]);
  });

  it.each([
    [0, ["id-10"]],
    [1, ["id-0"]],
    [2, ["id-0", "id-10"]],
  ] as const)(
    "retains usable rows if batch %i fails",
    async (failedBatch, expected) => {
      mockSearch(Array.from({ length: 21 }, (_, i) => `id-${i}`));
      vi.mocked(requestResults).mockImplementation(async (_, [firstId]) => {
        if (firstId === `id-${failedBatch * 10}`) {
          throw new Error("batch failed");
        }
        return [listing(firstId)];
      });

      await composableResult.search(filters, [], item);
      expect(
        composableResult.groupedResults.value.map((result) => result.id),
      ).toEqual(expected);
      expect(composableResult.error.value).toBeNull();
      expect(composableResult.listingsError.value).toBe("batch failed");
    },
  );
});
