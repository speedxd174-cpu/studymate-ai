// Reads a tracked product's price history: where the price is now, how it
// moved since the last check, the lowest it has been, and whether it has
// reached the shopper's target.
//
// Returns { points, latest, previous, first, lowest, change, changePercent,
// targetReached }. Only readings in the product's own currency count, and
// "change" compares the latest reading with the one before it.
export function summarise(item) {
  const points = (item.points || []).filter((point) => !point.currency || point.currency === item.currency);
  const latest = points.at(-1) || null;
  const previous = points.at(-2) || null;
  const lowest = points.reduce((best, point) => (!best || point.price < best.price ? point : best), null);
  const change = latest && previous ? latest.price - previous.price : 0;

  return {
    points,
    latest,
    previous,
    first: points[0] || null,
    lowest,
    change,
    changePercent: latest && previous && previous.price > 0 ? (change / previous.price) * 100 : 0,
    targetReached: Boolean(latest && item.targetPrice && latest.price <= item.targetPrice),
  };
}
