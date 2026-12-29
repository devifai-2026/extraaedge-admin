// A focused <input type="number"> changes its value when the mouse wheel or
// trackpad scrolls over it, and on ArrowUp / ArrowDown. On a long fee form that
// silently turns ₹5,000 into ₹4,976 while someone is only trying to scroll.
//
// Installed once for the whole app so every amount box, present and future, is
// covered. Typing is unaffected.
const isNumberInput = (el) => el instanceof HTMLInputElement && el.type === 'number';

export function installNumberInputGuard(doc = document) {
  // Dropping focus (rather than preventDefault) lets the page keep scrolling.
  doc.addEventListener('wheel', () => {
    if (isNumberInput(doc.activeElement)) doc.activeElement.blur();
  }, { capture: true, passive: true });
  doc.addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && isNumberInput(e.target)) e.preventDefault();
  }, { capture: true });
}
