// SPDX-License-Identifier: AGPL-3.0-or-later
import type { EffectScope, Ref } from "vue";

import { fireEvent } from "@testing-library/vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";

import { useListKeyboardNavigation } from "../../app/composables/generic/useListKeyboardNavigation";

const ITEM_SELECTOR = ".item";

describe("useListKeyboardNavigation", () => {
  let root: HTMLDivElement;
  let container: Ref<HTMLElement | null>;
  let scope: EffectScope;
  let scrollIntoView: ReturnType<typeof vi.fn>;

  const getItems = () =>
    Array.from(root.querySelectorAll<HTMLElement>(ITEM_SELECTOR));

  // A focusable element inside an item, for keys pressed within an item.
  const getButtonIn = (item: HTMLElement) =>
    item.querySelector<HTMLElement>("button")!;

  const getButton = (name: string) =>
    Array.from(root.querySelectorAll<HTMLElement>("button")).find(
      (button) => button.textContent === name
    )!;

  const itemMarkup = (name: string, attributes = 'tabindex="0"') =>
    `<li><article class="item" ${attributes}><h3>${name}</h3><button>${name} action</button></article></li>`;

  // Renders a list of three items, with focusable elements before and after
  // it so that Ctrl+Home / Ctrl+End have somewhere to go, and starts the
  // composable on it.
  const renderList = ({
    itemAttributes = 'tabindex="0"',
    before = "<button>Before 1</button><button>Before 2</button>",
    after = "<button>After 1</button><button>After 2</button>",
  } = {}) => {
    root.innerHTML = `
      ${before}
      <ul id="container">
        ${["Item 1", "Item 2", "Item 3"].map((name) => itemMarkup(name, itemAttributes)).join("")}
      </ul>
      ${after}
    `;
    container.value = root.querySelector<HTMLElement>("#container");
    const navigation = scope.run(() =>
      useListKeyboardNavigation(container, ITEM_SELECTOR)
    )!;
    return {
      navigation,
      items: getItems() as [HTMLElement, HTMLElement, HTMLElement],
    };
  };

  // Dispatches a cancelable keydown and returns whether its default was prevented.
  const isDefaultPrevented = (
    target: HTMLElement,
    init: KeyboardEventInit
  ): boolean => {
    const event = new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      ...init,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };

  beforeEach(() => {
    root = document.createElement("div");
    document.body.appendChild(root);
    container = ref(null);
    scope = effectScope();

    // The test DOM does not implement scrollIntoView, so it is mocked.
    scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    scope.stop();
    root.remove();
    vi.restoreAllMocks();
  });

  // MARK: Page Down / Page Up

  describe("PageDown / PageUp", () => {
    it("moves focus to the next item on PageDown", async () => {
      const [, middle, last] = renderList().items;

      middle.focus();
      await fireEvent.keyDown(middle, { key: "PageDown" });

      expect(document.activeElement).toBe(last);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
    });

    it("moves focus to the previous item on PageUp", async () => {
      const [first, middle] = renderList().items;

      middle.focus();
      await fireEvent.keyDown(middle, { key: "PageUp" });

      expect(document.activeElement).toBe(first);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
    });

    it("moves between items when the key is pressed inside an item", async () => {
      const [first, middle, last] = renderList().items;

      getButtonIn(middle).focus();
      await fireEvent.keyDown(getButtonIn(middle), { key: "PageDown" });
      expect(document.activeElement).toBe(last);

      getButtonIn(middle).focus();
      await fireEvent.keyDown(getButtonIn(middle), { key: "PageUp" });
      expect(document.activeElement).toBe(first);
    });

    it.each(["0", "-1"])(
      "moves focus to items with tabindex %s",
      async (tabindex) => {
        const [first, second] = renderList({
          itemAttributes: `tabindex="${tabindex}"`,
        }).items;

        first.focus();
        await fireEvent.keyDown(first, { key: "PageDown" });

        expect(document.activeElement).toBe(second);
      }
    );

    describe("at the edges of the list", () => {
      it("keeps focus on the last item on PageDown", async () => {
        const [, , last] = renderList().items;

        last.focus();
        await fireEvent.keyDown(last, { key: "PageDown" });

        expect(document.activeElement).toBe(last);
        expect(scrollIntoView).not.toHaveBeenCalled();
      });

      it("keeps focus on the first item on PageUp", async () => {
        const [first] = renderList().items;

        first.focus();
        await fireEvent.keyDown(first, { key: "PageUp" });

        expect(document.activeElement).toBe(first);
        expect(scrollIntoView).not.toHaveBeenCalled();
      });

      // Otherwise the page would scroll instead.
      it("still prevents the default page scroll", () => {
        const [first, , last] = renderList().items;

        expect(isDefaultPrevented(last, { key: "PageDown" })).toBe(true);
        expect(isDefaultPrevented(first, { key: "PageUp" })).toBe(true);
      });
    });

    it("prevents the default page scroll", () => {
      const [, middle] = renderList().items;

      expect(isDefaultPrevented(middle, { key: "PageDown" })).toBe(true);
      expect(isDefaultPrevented(middle, { key: "PageUp" })).toBe(true);
    });

    // Browsers use these for shortcuts such as switching tabs.
    it.each([
      { modifier: "Ctrl", init: { ctrlKey: true } },
      { modifier: "Alt", init: { altKey: true } },
    ])("ignores PageDown / PageUp with $modifier held", async ({ init }) => {
      const [, middle] = renderList().items;

      middle.focus();
      expect(isDefaultPrevented(middle, { key: "PageDown", ...init })).toBe(
        false
      );
      expect(isDefaultPrevented(middle, { key: "PageUp", ...init })).toBe(
        false
      );
      expect(document.activeElement).toBe(middle);
      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it("ignores keys pressed on the container outside any item", () => {
      renderList();
      const list = container.value!;
      list.tabIndex = -1;

      list.focus();
      expect(isDefaultPrevented(list, { key: "PageDown" })).toBe(false);
      expect(document.activeElement).toBe(list);
    });

    // The selector is matched from the focused element upwards, which could
    // reach an element outside the container.
    it("ignores a matching element that encloses the container", () => {
      root.innerHTML = `
        <div class="item" tabindex="0">
          <ul id="container"><li><button>Inside</button></li></ul>
        </div>
      `;
      container.value = root.querySelector<HTMLElement>("#container");
      scope.run(() => useListKeyboardNavigation(container, ITEM_SELECTOR));
      const inside = getButton("Inside");

      inside.focus();
      expect(isDefaultPrevented(inside, { key: "PageUp" })).toBe(false);
      expect(document.activeElement).toBe(inside);
    });
  });

  // MARK: List Changes

  // Items are read from the DOM on each key press, so changes made after the
  // composable starts are picked up.
  describe("when the items change", () => {
    it("follows the new order after items are removed and reordered", async () => {
      const [first, middle, last] = renderList().items;

      middle.closest("li")!.remove();
      container.value!.prepend(last.closest("li")!);

      last.focus();
      await fireEvent.keyDown(last, { key: "PageDown" });
      expect(document.activeElement).toBe(first);

      await fireEvent.keyDown(first, { key: "PageUp" });
      expect(document.activeElement).toBe(last);
    });

    it("includes items added later", async () => {
      const [, , last] = renderList().items;
      container.value!.insertAdjacentHTML("beforeend", itemMarkup("Item 4"));
      const added = getItems()[3];

      last.focus();
      await fireEvent.keyDown(last, { key: "PageDown" });

      expect(document.activeElement).toBe(added);
    });
  });

  // MARK: Ctrl+Home / Ctrl+End

  describe("Ctrl+Home / Ctrl+End", () => {
    it("moves focus to the last element in the tab order before the container on Ctrl+Home", async () => {
      const [, middle] = renderList().items;

      middle.focus();
      await fireEvent.keyDown(middle, { key: "Home", ctrlKey: true });

      expect(document.activeElement).toBe(getButton("Before 2"));
    });

    it("moves focus to the first element in the tab order after the container on Ctrl+End", async () => {
      const [, middle] = renderList().items;

      middle.focus();
      await fireEvent.keyDown(middle, { key: "End", ctrlKey: true });

      expect(document.activeElement).toBe(getButton("After 1"));
    });

    it("leaves the container when the key is pressed inside an item", async () => {
      const [, middle] = renderList().items;

      getButtonIn(middle).focus();
      await fireEvent.keyDown(getButtonIn(middle), {
        key: "Home",
        ctrlKey: true,
      });
      expect(document.activeElement).toBe(getButton("Before 2"));

      getButtonIn(middle).focus();
      await fireEvent.keyDown(getButtonIn(middle), {
        key: "End",
        ctrlKey: true,
      });
      expect(document.activeElement).toBe(getButton("After 1"));
    });

    it("skips elements outside the tab order", async () => {
      const [, middle] = renderList({
        before:
          '<button>Before 1</button><button tabindex="-1">Skipped</button>',
        after: '<button tabindex="-1">Skipped</button><button>After 1</button>',
      }).items;

      middle.focus();
      await fireEvent.keyDown(middle, { key: "Home", ctrlKey: true });
      expect(document.activeElement).toBe(getButton("Before 1"));

      middle.focus();
      await fireEvent.keyDown(middle, { key: "End", ctrlKey: true });
      expect(document.activeElement).toBe(getButton("After 1"));
    });

    it("keeps focus in place when nothing is before the container", async () => {
      const [, middle] = renderList({ before: "" }).items;

      middle.focus();
      await fireEvent.keyDown(middle, { key: "Home", ctrlKey: true });

      expect(document.activeElement).toBe(middle);
    });

    it("keeps focus in place when nothing is after the container", async () => {
      const [, middle] = renderList({ after: "" }).items;

      middle.focus();
      await fireEvent.keyDown(middle, { key: "End", ctrlKey: true });

      expect(document.activeElement).toBe(middle);
    });

    it("prevents the default action on Ctrl+Home / Ctrl+End only", () => {
      const [, middle] = renderList().items;

      middle.focus();
      expect(isDefaultPrevented(middle, { key: "Home", ctrlKey: true })).toBe(
        true
      );
      expect(isDefaultPrevented(middle, { key: "End", ctrlKey: true })).toBe(
        true
      );

      middle.focus();
      expect(isDefaultPrevented(middle, { key: "Home" })).toBe(false);
      expect(isDefaultPrevented(middle, { key: "End" })).toBe(false);
      expect(document.activeElement).toBe(middle);
    });
  });

  // MARK: Container

  describe("container", () => {
    it("moves the key handling to a new container", async () => {
      const [, oldMiddle] = renderList().items;
      const newContainer = document.createElement("ul");
      newContainer.innerHTML = itemMarkup("New 1") + itemMarkup("New 2");
      root.appendChild(newContainer);
      const [newFirst, newSecond] = Array.from(
        newContainer.querySelectorAll<HTMLElement>(ITEM_SELECTOR)
      ) as [HTMLElement, HTMLElement];

      container.value = newContainer;
      await nextTick();

      newFirst.focus();
      await fireEvent.keyDown(newFirst, { key: "PageDown" });
      expect(document.activeElement).toBe(newSecond);

      oldMiddle.focus();
      expect(isDefaultPrevented(oldMiddle, { key: "PageDown" })).toBe(false);
      expect(document.activeElement).toBe(oldMiddle);
    });

    it("stops handling keys when the container is removed", async () => {
      const [, middle] = renderList().items;

      container.value = null;
      await nextTick();

      middle.focus();
      expect(isDefaultPrevented(middle, { key: "PageDown" })).toBe(false);
      expect(document.activeElement).toBe(middle);
    });

    it("stops handling keys when its scope is stopped", () => {
      const [, middle] = renderList().items;

      scope.stop();

      middle.focus();
      expect(isDefaultPrevented(middle, { key: "PageDown" })).toBe(false);
      expect(document.activeElement).toBe(middle);
    });
  });

  // MARK: Returned Functions

  describe("returned functions", () => {
    it("focusItem focuses and scrolls to the item at an index", () => {
      const { navigation, items } = renderList();

      navigation.focusItem(2);

      expect(document.activeElement).toBe(items[2]);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
    });

    it("focusItem does nothing for an index with no item", () => {
      const { navigation, items } = renderList();
      items[0].focus();

      navigation.focusItem(3);
      navigation.focusItem(-1);

      expect(document.activeElement).toBe(items[0]);
      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it("focusOutside focuses the nearest element in the tab order in the given direction", () => {
      const { navigation } = renderList();

      navigation.focusOutside("after");
      expect(document.activeElement).toBe(getButton("After 1"));

      navigation.focusOutside("before");
      expect(document.activeElement).toBe(getButton("Before 2"));
    });
  });

  // MARK: Non-Focusable Items

  describe("when items cannot take focus", () => {
    // Browsers don't focus an article without a tabindex, but the test DOM
    // does, so each item's focus() is stubbed to refuse focus the way a
    // browser would.
    const renderUnfocusableList = () => {
      const rendered = renderList({ itemAttributes: "" });
      rendered.items.forEach((item) => {
        item.focus = () => {};
      });
      return rendered;
    };

    it("leaves focus in place and does not scroll", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const [first] = renderUnfocusableList().items;

      getButtonIn(first).focus();
      await fireEvent.keyDown(getButtonIn(first), { key: "PageDown" });

      expect(document.activeElement).toBe(getButtonIn(first));
      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it("warns in development, naming the item and the selector", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const [first] = renderUnfocusableList().items;

      getButtonIn(first).focus();
      await fireEvent.keyDown(getButtonIn(first), { key: "PageDown" });

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toContain("index 1");
      expect(warn.mock.calls[0]?.[0]).toContain(`"${ITEM_SELECTOR}"`);
    });

    it("still prevents the default page scroll", () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const [first] = renderUnfocusableList().items;

      expect(isDefaultPrevented(getButtonIn(first), { key: "PageDown" })).toBe(
        true
      );
    });
  });
});
