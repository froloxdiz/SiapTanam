// Desktop two-column body of an inner screen: a wide left column (7/12) and a sticky right column (5/12).
// Phones stack left then right. With `interleave`, both columns dissolve on phones (`contents`), so each child's
// `order-N lg:order-none` class sets the phone order and the screen keeps its original mobile sequence.
// `wide` uses the larger gutter (gap-gutter-lg), for screens whose <main> already spaces its blocks that way.
export function TwoCol({ left, right, interleave = false, wide = false, className = "" }) {
  // Full class names only, so Tailwind's scanner sees them.
  const gap = wide ? "gap-gutter-lg" : "gap-gutter-md";
  const col = interleave
    ? (wide ? "contents lg:flex lg:flex-col lg:gap-gutter-lg" : "contents lg:flex lg:flex-col lg:gap-gutter-md")
    : `flex flex-col ${gap}`;
  return (
    <div className={`flex flex-col ${gap} lg:grid lg:grid-cols-12 lg:items-start lg:gap-gutter-lg ${className}`}>
      <div className={`${col} lg:col-span-7`}>{left}</div>
      <div className={`${col} lg:sticky lg:top-24 lg:col-span-5`}>{right}</div>
    </div>
  );
}
