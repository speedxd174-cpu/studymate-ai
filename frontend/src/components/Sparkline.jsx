// A small line chart of a product's price readings, oldest to newest.
// The line ends on a dot: green when the latest price is at or below where
// it started, red when it is above. The shape is described in words next to
// it on the Tracker page, so the chart itself is hidden from screen readers.

export default function Sparkline({ prices, width = 160, height = 44 }) {
  if (!prices || prices.length < 2) return null;

  const pad = 5;
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const spread = high - low || 1;
  const x = (index) => pad + (index * (width - pad * 2)) / (prices.length - 1);
  // A flat history draws as a level line through the middle.
  const y = (price) => (high === low ? height / 2 : pad + ((high - price) * (height - pad * 2)) / spread);

  const points = prices.map((price, index) => `${x(index).toFixed(1)},${y(price).toFixed(1)}`).join(' ');
  const last = prices.length - 1;
  const direction = prices[last] > prices[0] ? 'up' : 'down';

  return (
    <svg className={`sparkline sparkline--${direction}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
      <polyline points={points} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(last)} cy={y(prices[last])} r="3.5" />
    </svg>
  );
}
