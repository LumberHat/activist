// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEventListener } from "@vueuse/core";
import { warn } from "vue";

/**
 * Keyboard navigation between the items of a list or feed, following the
 * WAI-ARIA feed pattern:
 * - Page Down / Page Up move focus to the next / previous item, from the item
 *   itself or from any element inside it. They are ignored with Ctrl or Alt.
 * - Ctrl+End / Ctrl+Home move focus to the first element in the tab order
 *   after / the last one before the container.
 *
 * One keydown listener on the container handles every item.
 * The listener follows the container if it changes.
 *
 * @param container The element that contains the items.
 * @param itemSelector A CSS selector matching the items within the container.
 *    Recommended to include an attribute that is unique to the container so that
 *    multiple lists on the page don't interfere with each other.
 *
 * Requirements:
 * Items must be focusable: give them a tabindex of 0, or -1 to keep them out of
 * the Tab order.
 */
export function useListKeyboardNavigation(
  container: Ref<HTMLElement | null>,
  itemSelector: string
) {
  const { getTabbableElements } = useGetFocusableElements();

  // Items are read from the DOM on key press to avoid issues with list updates.
  const getItems = () => {
    return Array.from(
      container.value?.querySelectorAll<HTMLElement>(itemSelector) ?? []
    );
  };

  /**
   * Focuses the item at the given index and scrolls it into view. Does nothing
   * if there is no focusable item at that index.
   */
  const focusItem = (index: number) => {
    const item = getItems()[index];
    if (!item) return;
    item.focus();
    // Checking where focus landed also catches items that have a tabindex but
    // can't take focus, such as hidden or inert ones.
    if (document.activeElement !== item) {
      // Running into a non-focusable item reports the issue and does nothing.
      warn(
        `useListKeyboardNavigation: the item at index ${index} matching "${itemSelector}" ` +
          `could not take focus. Give items a tabindex of 0 or -1.`
      );
      return;
    }
    item.scrollIntoView({ block: "center" });
  };

  /**
   * Focuses the nearest element in the tab order outside the container in the
   * given direction. Does nothing if there is none.
   */
  const focusOutside = (direction: "after" | "before") => {
    const list = container.value;
    if (!list) return;
    const tabbableElements = getTabbableElements().filter(
      (element) =>
        !list.contains(element) &&
        (direction === "after"
          ? list.compareDocumentPosition(element) &
            Node.DOCUMENT_POSITION_FOLLOWING
          : list.compareDocumentPosition(element) &
            Node.DOCUMENT_POSITION_PRECEDING)
    );

    const target =
      direction === "after" ? tabbableElements[0] : tabbableElements.at(-1);
    target?.focus();
  };

  // Returns the list item that contains the element, which may be the item itself.
  // Used to allow keyboard controls to work when focus is on an element inside the list item.
  const getItemContaining = (element: EventTarget | null) => {
    if (!(element instanceof Element)) return null;
    const item = element.closest<HTMLElement>(itemSelector);
    return item && container.value?.contains(item) ? item : null;
  };

  const onKeydown = (event: KeyboardEvent) => {
    if (event.ctrlKey && (event.key === "End" || event.key === "Home")) {
      event.preventDefault();
      focusOutside(event.key === "End" ? "after" : "before");
      return;
    }

    // Ctrl or Alt with Page Down / Page Up are left to avoid interfering with other shortcuts.
    if (
      (event.key === "PageDown" || event.key === "PageUp") &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      const current = getItemContaining(event.target);
      if (!current) return;
      event.preventDefault();
      const offset = event.key === "PageDown" ? 1 : -1;
      focusItem(getItems().indexOf(current) + offset);
    }
  };

  useEventListener(container, "keydown", onKeydown);

  return {
    focusItem,
    focusOutside,
  };
}
