// SPDX-License-Identifier: AGPL-3.0-or-later
const FOCUSABLE_SELECTORS = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary:not(:disabled)",
  "[tabindex]:not([disabled])",
  '[contenteditable="true"]',
].join(", ");

// Checks for a valid tabindex. Assumes any input has matched FOCUSABLE_SELECTORS.
const isTabbable = (element: HTMLElement): boolean => {
  const tabindex = element.getAttribute("tabindex");
  if (tabindex === null) {
    // Matched one of the natively focusable selectors.
    return true;
  }

  const value = Number.parseInt(tabindex);
  return Number.isNaN(value) ? element.tabIndex >= 0 : value >= 0;
};

export function useGetFocusableElements(rootElement?: HTMLElement) {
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
        isTabbable(element) &&
        element.checkVisibility({ visibilityProperty: true })
    );
  };

  return {
    getFocusableElements,
  };
}
