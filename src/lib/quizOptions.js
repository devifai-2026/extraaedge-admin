// Drops blank options and keeps the correct answer on the same option.
// correct_index is null when the correct one was blank or never picked.
export const cleanOptions = (options, correct) => {
  const kept = options.map((text, i) => ({ text: String(text).trim(), i })).filter((o) => o.text);
  const at = kept.findIndex((o) => o.i === correct);
  return { options: kept.map((o) => o.text), correct_index: at < 0 ? null : at };
};
