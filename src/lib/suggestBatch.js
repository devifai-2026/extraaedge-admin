// Which batch fits new students best: the one with enough free seats that
// starts closest to today, so they miss the least and wait the least. Only a
// suggestion: a person always picks.
export const seatsLeft = (b) => (b.capacity ? Math.max(0, b.capacity - (b.student_count || 0)) : null); // null: no limit set

const daysAway = (b) => (b.start_date ? Math.abs(Date.now() - new Date(b.start_date)) : Infinity);
export const suggestBatch = (batches, count = 1) => batches
  .filter((b) => (seatsLeft(b) ?? Infinity) >= count && !(b.end_date && new Date(b.end_date) < Date.now()))
  .sort((a, b) => daysAway(a) - daysAway(b) || (a.student_count || 0) - (b.student_count || 0))[0] || null;

export const seatText = (b) => { const n = seatsLeft(b); return n === null ? '' : n === 0 ? 'Full' : `${n} seat${n === 1 ? '' : 's'} left`; };
