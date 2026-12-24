// Geometry of the density chart. No DOM access.

const GAP = 2;

// Bars and marker of the chart of a digit, in a width x height box with its
// origin at the top left. digitMeta is an entry of digits in model.json.
export function chartGeometry(
  digitMeta, histRange, logDensity, percentile, width, height) {
  const { hist, quantiles } = digitMeta;
  const [low, high] = histRange;
  const step = width / hist.length;
  const highest = Math.max(...hist);
  const toX = (value) => (value - low) / (high - low) * width;
  const thresholdX = percentile === 0
    ? -Infinity
    : toX(quantiles[percentile]);

  const bars = hist.map((share, i) => {
    const barHeight = share / highest * height;
    return {
      x: i * step + GAP / 2,
      y: height - barHeight,
      width: step - GAP,
      height: barHeight,
      share,
      rejected: (i + 0.5) * step < thresholdX,
    };
  });
  const marker = Math.min(width, Math.max(0, toX(logDensity)));
  return { bars, marker };
}
