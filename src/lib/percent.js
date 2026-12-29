// Percent text rules shared by every discount % input. Values stay as the TEXT
// the user typed until submit: converting on each keystroke turned "22.0" into
// "22", so typing 22.08 became 228 and was capped to 100.

// Up to 3 digits and 2 decimals (the DB column is numeric(5,2)). Also matches
// half-typed values such as "22." and ".5".
const TYPING = /^\d{0,3}(\.\d{0,2})?$/;

export const canTypePercent = (text) => TYPING.test(text);

// '' when valid, otherwise the message to show.
export const percentError = (value) => {
  const text = String(value ?? '').trim();
  if (text === '') return 'Enter a %';
  const n = Number(text);
  if (!canTypePercent(text) || !Number.isFinite(n)) return 'Use a number like 22.08';
  if (n > 100) return 'Cannot be more than 100';
  return '';
};
