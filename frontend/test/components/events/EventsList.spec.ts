// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Mock } from "vitest";

import { fireEvent, screen, within } from "@testing-library/vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

import type { CommunityEvent } from "../../../shared/types/event";

import EventsList from "../../../app/components/events/EventsList.vue";
import { createUseLocalePathMock } from "../../mocks/composableMocks";
import { createMockEvent, createMockEventText } from "../../mocks/factories";
import render from "../../render";

const eventNames = ["First Event", "Second Event", "Third Event"];

const events: CommunityEvent[] = eventNames.map((name, index) =>
  createMockEvent({
    id: `event-${index + 1}`,
    name,
    texts: [createMockEventText({ description: `About the ${name}` })],
  })
);

// Wraps the list with focusable elements before and after it so that the
// Ctrl+Home / Ctrl+End "leave the feed" behavior has somewhere to go.
const TestWrapper = defineComponent({
  props: {
    events: { type: Array as () => CommunityEvent[], default: () => [] },
    busy: { type: Boolean, default: false },
    label: { type: String, default: undefined },
    labelledby: { type: String, default: undefined },
    withElementsBefore: { type: Boolean, default: true },
    withElementsAfter: { type: Boolean, default: true },
  },
  setup(props) {
    return () =>
      h("div", [
        // A heading the feed can reference through aria-labelledby.
        h("h2", { id: "events-heading" }, "Upcoming events"),
        props.withElementsBefore
          ? [h("button", "Before 1"), h("button", "Before 2")]
          : null,
        h(EventsList, {
          events: props.events,
          busy: props.busy,
          // createWrapper always supplies a label, so the fallback is
          // only there for the type checker.
          ...(props.labelledby
            ? { labelledby: props.labelledby, label: props.label }
            : { label: props.label ?? "Events" }),
        }),
        props.withElementsAfter
          ? [h("button", "After 1"), h("button", "After 2")]
          : null,
      ]);
  },
});

const createWrapper = async (
  props: {
    events?: CommunityEvent[];
    busy?: boolean;
    label?: string;
    labelledby?: string;
    withElementsBefore?: boolean;
    withElementsAfter?: boolean;
  } = {}
) =>
  await render(TestWrapper, {
    props: { events, label: "Events", ...props },
  });

// The fixture always renders three events, so the cards are typed as a tuple.
const getCards = () =>
  screen.getAllByRole("article") as [HTMLElement, HTMLElement, HTMLElement];

// A focusable element inside a card, used to test keys pressed within a card.
const getElementInCard = (card: HTMLElement) =>
  within(card).getByRole("button", { name: "More actions" });

const getButton = (name: string) => screen.getByRole("button", { name });

// Asserts the feed shows exactly these events, in order, with matching
// aria-posinset values and an aria-setsize equal to the number shown.
const expectFeedOrder = (names: string[]) => {
  const articles = screen.getAllByRole("article");

  expect(
    articles.map((article) =>
      within(article).getByRole("heading").textContent?.trim()
    )
  ).toEqual(names);
  expect(
    articles.map((article) => article.getAttribute("aria-posinset"))
  ).toEqual(names.map((_, index) => String(index + 1)));
  articles.forEach((article) => {
    expect(article.getAttribute("aria-setsize")).toBe(String(names.length));
  });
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

describe("EventsList", () => {
  let scrollIntoView: Mock<Element["scrollIntoView"]>;

  beforeEach(() => {
    // The event cards build their links with useLocalePath.
    vi.stubGlobal("useLocalePath", createUseLocalePathMock());

    // The test DOM does not implement scrollIntoView, so it is mocked.
    scrollIntoView = vi.fn<Element["scrollIntoView"]>();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // MARK: Feed Structure

  describe("feed structure", () => {
    it("renders a feed with a focusable, labelled article for each event", async () => {
      await createWrapper();

      expect(screen.getByRole("feed")).toBeTruthy();

      const cards = getCards();
      expect(cards).toHaveLength(3);
      cards.forEach((card) => {
        expect(card.getAttribute("tabindex")).toBe("0");
        expect(card.getAttribute("aria-setsize")).toBe("3");
      });
    });

    it("describes the feed's keyboard shortcuts", async () => {
      await createWrapper();
      const feed = screen.getByRole("feed", {
        description: /Page Down and Page Up.*Control \+ End.*Control \+ Home/,
      });
      const help = document.getElementById(
        feed.getAttribute("aria-describedby") ?? ""
      );

      expect(help).toBeTruthy();
      // The help text sits outside the feed, which may only contain articles.
      expect(feed.contains(help)).toBe(false);
      expect(help?.classList.contains("sr-only")).toBe(true);
    });

    it("contains only articles as direct children of the feed", async () => {
      await createWrapper();
      const feed = screen.getByRole("feed");

      expect(feed.children).toHaveLength(3);
      Array.from(feed.children).forEach((child) => {
        expect(child.tagName).toBe("ARTICLE");
      });
    });

    it("labels each article by the event title heading inside it", async () => {
      await createWrapper();

      getCards().forEach((card, index) => {
        const titleId = card.getAttribute("aria-labelledby");
        const heading = within(card).getByRole("heading", { level: 3 });

        expect(titleId).toBeTruthy();
        expect(heading.id).toBe(titleId);
        expect(card.hasAttribute("aria-label")).toBe(false);
        expect(screen.getByRole("article", { name: eventNames[index] })).toBe(
          card
        );
      });

      // Each article references a different heading.
      const ids = getCards().map((card) =>
        card.getAttribute("aria-labelledby")
      );
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("describes each article by the event description inside it", async () => {
      await createWrapper();

      getCards().forEach((card, index) => {
        const descriptionId = card.getAttribute("aria-describedby");
        const description = within(card).getByTestId("entity-description");

        expect(descriptionId).toBeTruthy();
        expect(description.id).toBe(descriptionId);
        expect(description.textContent?.trim()).toBe(
          `About the ${eventNames[index]}`
        );
      });

      const ids = getCards().map((card) =>
        card.getAttribute("aria-describedby")
      );
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("sets aria-posinset to each card's 1-based position in the feed", async () => {
      await createWrapper();

      expect(
        getCards().map((card) => card.getAttribute("aria-posinset"))
      ).toEqual(["1", "2", "3"]);
    });

    it("updates aria-posinset and aria-setsize when more events load", async () => {
      const { rerender } = await createWrapper();

      await rerender({
        events: [
          ...events,
          createMockEvent({ id: "event-4", name: "Fourth Event" }),
        ],
      });

      const cards = screen.getAllByRole("article");
      expect(cards.map((card) => card.getAttribute("aria-posinset"))).toEqual([
        "1",
        "2",
        "3",
        "4",
      ]);
      cards.forEach((card) => {
        expect(card.getAttribute("aria-setsize")).toBe("4");
      });
    });

    // Filters replace the list in place when the new results are already cached,
    // so existing articles can be removed, moved or swapped out entirely.
    it("updates position info when the list shrinks and reorders", async () => {
      const { rerender } = await createWrapper();
      const [first, , third] = events;

      await rerender({ events: [third, first] });

      expectFeedOrder(["Third Event", "First Event"]);
    });

    it("updates position info when the list is replaced with new events", async () => {
      const { rerender } = await createWrapper({ busy: true });

      await rerender({
        busy: false,
        events: [
          createMockEvent({ id: "event-10", name: "Tenth Event" }),
          createMockEvent({ id: "event-11", name: "Eleventh Event" }),
        ],
      });

      expectFeedOrder(["Tenth Event", "Eleventh Event"]);
      expect(screen.getByRole("feed").getAttribute("aria-busy")).toBe("false");
    });

    it("updates aria-busy when the busy prop changes", async () => {
      const { rerender } = await createWrapper({ busy: true });
      const feed = screen.getByRole("feed");
      expect(feed.getAttribute("aria-busy")).toBe("true");

      await rerender({ busy: false });
      expect(feed.getAttribute("aria-busy")).toBe("false");

      await rerender({ busy: true });
      expect(feed.getAttribute("aria-busy")).toBe("true");
    });
  });

  // MARK: Accessible Name

  describe("feed accessible name", () => {
    it("falls back to aria-label when no labelledby is given", async () => {
      await createWrapper({ label: "Community events" });
      const feed = screen.getByRole("feed", { name: "Community events" });

      expect(feed.getAttribute("aria-label")).toBe("Community events");
      expect(feed.hasAttribute("aria-labelledby")).toBe(false);
    });

    it("is named by the referenced element when only labelledby is given", async () => {
      await createWrapper({ label: undefined, labelledby: "events-heading" });
      const feed = screen.getByRole("feed", { name: "Upcoming events" });

      expect(feed.getAttribute("aria-labelledby")).toBe("events-heading");
      expect(feed.hasAttribute("aria-label")).toBe(false);
    });

    it("renders both aria-labelledby and aria-label when both are given", async () => {
      await createWrapper({
        label: "Community events",
        labelledby: "events-heading",
      });
      const feed = screen.getByRole("feed");

      expect(feed.getAttribute("aria-labelledby")).toBe("events-heading");
      expect(feed.getAttribute("aria-label")).toBe("Community events");
    });
  });

  // MARK: Page Down / Page Up

  describe("PageDown / PageUp", () => {
    describe("in the middle of the list", () => {
      it("moves focus to the next card on PageDown", async () => {
        await createWrapper();
        const [, middle, last] = getCards();

        middle.focus();
        await fireEvent.keyDown(middle, { key: "PageDown" });

        expect(document.activeElement).toBe(last);
        expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
      });

      it("moves focus to the previous card on PageUp", async () => {
        await createWrapper();
        const [first, middle] = getCards();

        middle.focus();
        await fireEvent.keyDown(middle, { key: "PageUp" });

        expect(document.activeElement).toBe(first);
        expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
      });

      it("moves to the next card when PageDown is pressed inside a card", async () => {
        await createWrapper();
        const [, middle, last] = getCards();
        const element = getElementInCard(middle);

        element.focus();
        await fireEvent.keyDown(element, { key: "PageDown" });

        expect(document.activeElement).toBe(last);
      });

      it("moves to the previous card when PageUp is pressed inside a card", async () => {
        await createWrapper();
        const [first, middle] = getCards();
        const element = getElementInCard(middle);

        element.focus();
        await fireEvent.keyDown(element, { key: "PageUp" });

        expect(document.activeElement).toBe(first);
      });
    });

    describe("at the edge of the list", () => {
      it("keeps focus on the last card when PageDown is pressed", async () => {
        await createWrapper();
        const [, , last] = getCards();

        last.focus();
        await fireEvent.keyDown(last, { key: "PageDown" });

        expect(document.activeElement).toBe(last);
        expect(scrollIntoView).not.toHaveBeenCalled();
      });

      it("keeps focus on the first card when PageUp is pressed", async () => {
        await createWrapper();
        const [first] = getCards();

        first.focus();
        await fireEvent.keyDown(first, { key: "PageUp" });

        expect(document.activeElement).toBe(first);
        expect(scrollIntoView).not.toHaveBeenCalled();
      });
    });

    describe("stops default action", () => {
      it("prevents the default page scroll on PageUp / PageDown", async () => {
        await createWrapper();
        const [, middle] = getCards();

        expect(isDefaultPrevented(middle, { key: "PageDown" })).toBe(true);
        expect(isDefaultPrevented(middle, { key: "PageUp" })).toBe(true);
      });
    });
  });

  // MARK: Ctrl+Home / Ctrl+End

  describe("Ctrl+Home / Ctrl+End", () => {
    it("moves focus to the last focusable element before the feed on Ctrl+Home", async () => {
      await createWrapper();
      const [, middle] = getCards();

      middle.focus();
      await fireEvent.keyDown(middle, { key: "Home", ctrlKey: true });

      expect(document.activeElement).toBe(getButton("Before 2"));
    });

    it("leaves the feed on Ctrl+Home when focus is inside a card", async () => {
      await createWrapper();
      const [, middle] = getCards();
      const element = getElementInCard(middle);

      element.focus();
      await fireEvent.keyDown(element, { key: "Home", ctrlKey: true });

      expect(document.activeElement).toBe(getButton("Before 2"));
    });

    it("keeps focus in place when nothing focusable is before the feed", async () => {
      await createWrapper({ withElementsBefore: false });
      const [, middle] = getCards();

      middle.focus();
      await fireEvent.keyDown(middle, { key: "Home", ctrlKey: true });

      expect(document.activeElement).toBe(middle);
    });

    it("moves focus to the first focusable element after the feed on Ctrl+End", async () => {
      await createWrapper();
      const [, middle] = getCards();

      middle.focus();
      await fireEvent.keyDown(middle, { key: "End", ctrlKey: true });

      expect(document.activeElement).toBe(getButton("After 1"));
    });

    it("leaves the feed on Ctrl+End when focus is inside a card", async () => {
      await createWrapper();
      const [, middle] = getCards();
      const element = getElementInCard(middle);

      element.focus();
      await fireEvent.keyDown(element, { key: "End", ctrlKey: true });

      expect(document.activeElement).toBe(getButton("After 1"));
    });

    it("keeps focus in place when nothing focusable is after the feed", async () => {
      await createWrapper({ withElementsAfter: false });
      const [, middle] = getCards();

      middle.focus();
      await fireEvent.keyDown(middle, { key: "End", ctrlKey: true });

      expect(document.activeElement).toBe(middle);
    });

    describe("stops default action", () => {
      it("prevents the default action on Ctrl+Home / Ctrl+End", async () => {
        await createWrapper();
        const [, middle] = getCards();

        expect(isDefaultPrevented(middle, { key: "Home", ctrlKey: true })).toBe(
          true
        );
        expect(isDefaultPrevented(middle, { key: "End", ctrlKey: true })).toBe(
          true
        );
      });

      it("does not intercept Home / End without Ctrl", async () => {
        await createWrapper();
        const [, middle] = getCards();

        middle.focus();
        expect(isDefaultPrevented(middle, { key: "Home" })).toBe(false);
        expect(isDefaultPrevented(middle, { key: "End" })).toBe(false);
        expect(document.activeElement).toBe(middle);
      });
    });
  });
});
