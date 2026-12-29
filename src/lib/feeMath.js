// Fee offer maths, shared by the Configure Fee Offer modal (which saves the
// result) and the discount preview shown at conversion, so both always agree.

// Flat waiver for paying the whole fee: Pay-in-full, or a split offer with
// "part payment on full" on. Not the program's registration amount.
export const FULL_PAYMENT_WAIVER = 5000;
// Online mode of training: flat cut. Stacks with the full-payment waiver.
export const ONLINE_DEDUCTION = 10000;

// Both cuts come off BEFORE the discount %. `payable` is what the student pays.
export const computeFee = ({ courseFees, discountPct = 0, online = false, fullWaiver = false }) => {
  const onlineCut = online ? ONLINE_DEDUCTION : 0;
  const waiverCut = fullWaiver ? FULL_PAYMENT_WAIVER : 0;
  const discountBase = Math.max(0, Number(courseFees || 0) - onlineCut - waiverCut);
  const payable = Math.round(discountBase * (1 - Number(discountPct || 0) / 100) * 100) / 100;
  return { onlineCut, waiverCut, discountBase, payable };
};
