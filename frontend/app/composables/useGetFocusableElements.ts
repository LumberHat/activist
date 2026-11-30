// SPDX-License-Identifier: AGPL-3.0-or-later
const NATIVELY_FOCUSABLE_SELECTORS = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary:not(:disabled)",
  '[contenteditable="true"]',
].join(", ");

const FOCUSABLE_SELECTORS = [
  NATIVELY_FOCUSABLE_SELECTORS,
  "[tabindex]:not([disabled])",
].join(", ");

// Returns the tabindex attribute as a number, or null if it is missing or not
// a valid integer. Browsers ignore an invalid tabindex.
const parseTabindex = (element: HTMLElement): number | null => {
  const value = Number.parseInt(element.getAttribute("tabindex") ?? "");
  return Number.isNaN(value) ? null : value;
};

// Assumes the element matched FOCUSABLE_SELECTORS.
const isFocusable = (element: HTMLElement): boolean => {
  // Any valid tabindex, including a negative one, makes an element focusable.
  // Without one, only natively focusable elements can take focus.
  return (
    parseTabindex(element) !== null ||
    element.matches(NATIVELY_FOCUSABLE_SELECTORS)
  );
};

// Assumes the element is focusable.
const isTabbable = (element: HTMLElement): boolean => {
  // A negative tabindex removes an element from the tab order. Without a valid
  // tabindex, a focusable element is natively in the tab order.
  const tabindex = parseTabindex(element);
  return tabindex === null || tabindex >= 0;
};

export function useGetFocusableElements(rootElement?: HTMLElement) {
  /**
   * Returns the visible elements within the root that can take focus, from
   * the keyboard or from code, in document order. This includes elements with
   * a negative tabindex, which can be focused but are not in the tab order.
   */
  const getFocusableElements = (): HTMLElement[] => {
    if (typeof document === "undefined") {
      return [];
    }

    const root = rootElement ?? document.body;
    const elements = Array.from(
      root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTORS)
    );

    return elements.filter(
      (element) =>
        isFocusable(element) &&
        element.checkVisibility({ visibilityProperty: true })
    );
  };

  /**
   * Returns the visible elements within the root that are in the tab order,
   * meaning the Tab key can reach them, in document order. Elements with a
   * positive tabindex are not moved ahead of the others.
   */
  const getTabbableElements = (): HTMLElement[] => {
    return getFocusableElements().filter(isTabbable);
  };

  return {
    getFocusableElements,
    getTabbableElements,
  };
}
