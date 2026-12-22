export function makeTradeSearchLink(
  host: string,
  league: string,
  request: object,
): string {
  const url = new URL(
    `https://${host}/trade2/search/poe2/${encodeURIComponent(league)}`,
  );
  url.searchParams.set("q", JSON.stringify(request));
  return url.toString();
}
