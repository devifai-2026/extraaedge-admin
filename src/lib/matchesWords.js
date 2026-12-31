// True when every word typed is somewhere in the text, in any order.
// "Roshni Memane" finds "Roshni Mahadev Memane". An empty search matches all.
export const matchesWords = (text, query) => {
  const t = String(text ?? '').toLowerCase();
  return String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean).every((w) => t.includes(w));
};
