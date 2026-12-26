const margin = 320;

// Absolute half-open UTF-16 offsets, always tied to the verified occurrence.
export function passageContext(
  text: string,
  quote: string,
  position: { start: number; end: number } | null | undefined,
  locale: "en" | "ru",
) {
  if (!position || !quote.trim()) return null;
  const { start, end } = position;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > text.length ||
      end <= start || text.slice(start, end) !== quote) return null;

  // Segment only a bounded neighborhood, with extra space to detect boundaries.
  const base = Math.max(0, start - 2 * margin);
  const local = text.slice(base, end + 2 * margin);
  const spans = Array.from(new Intl.Segmenter(locale, { granularity: "sentence" }).segment(local))
    .filter(part => part.segment.trim());
  const first = spans.findIndex(part => base + part.index + part.segment.trimEnd().length > start);
  const next = spans.find(part => base + part.index >= end);
  let left = Math.max(start - margin, base + (spans[Math.max(0, first - 1)]?.index ?? 0));
  let right = Math.min(end + margin, next ? base + next.index + next.segment.trimEnd().length : text.length);
  if (left < start && /[\uDC00-\uDFFF]/.test(text.charAt(left))) left++;
  if (right > end && /[\uD800-\uDBFF]/.test(text.charAt(right - 1))) right--;
  if (left > start || right < end || !(text.slice(left, start).trim() || text.slice(end, right).trim())) return null;
  return { start: left, end: right, text: text.slice(left, right) };
}
