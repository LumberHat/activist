// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useGetFocusableElements } from "../../app/composables/useGetFocusableElements";

const ids = (elements: HTMLElement[]) => elements.map((element) => element.id);

describe("useGetFocusableElements", () => {
  let root: HTMLDivElement;

  beforeEach(() => {
    root = document.createElement("div");
    document.body.appendChild(root);
  });

  afterEach(() => {
    root.remove();
  });

  // Behavior that is the same for every element in and out of the tab order.
  describe.each([
    { name: "getFocusableElements" },
    { name: "getTabbableElements" },
  ] as const)("$name", ({ name }) => {
    const getElements = (rootElement?: HTMLElement) =>
      useGetFocusableElements(rootElement)[name];

    it("returns an empty array when there are no focusable elements", () => {
      root.innerHTML = `<div><p>Text</p><span>More text</span></div>`;

      expect(getElements(root)()).toEqual([]);
    });

    it("finds every natively focusable element type", () => {
      root.innerHTML = `
        <a id="link" href="/somewhere">Link</a>
        <button id="button">Button</button>
        <input id="input" />
        <select id="select"><option>One</option></select>
        <textarea id="textarea"></textarea>
        <details id="details"><summary id="summary">Summary</summary></details>
        <div id="tabindex" tabindex="0"></div>
        <div id="editable" contenteditable="true"></div>
      `;

      expect(ids(getElements(root)())).toEqual([
        "link",
        "button",
        "input",
        "select",
        "textarea",
        "summary",
        "tabindex",
        "editable",
      ]);
    });

    it("excludes elements that cannot take focus", () => {
      root.innerHTML = `
        <a id="anchor-no-href">No href</a>
        <button id="disabled-button" disabled>Disabled</button>
        <input id="disabled-input" disabled />
        <input id="hidden-input" type="hidden" />
        <select id="disabled-select" disabled></select>
        <textarea id="disabled-textarea" disabled></textarea>
        <div id="text-tabindex" tabindex="abc"></div>
        <div id="editable-false" contenteditable="false"></div>
        <button id="enabled">Enabled</button>
      `;

      expect(ids(getElements(root)())).toEqual(["enabled"]);
    });

    // Browsers ignore an invalid tabindex, so a natively focusable element
    // keeps its default behavior.
    it("includes natively focusable elements with an invalid tabindex", () => {
      root.innerHTML = `<button id="button" tabindex="abc">Button</button>`;

      expect(ids(getElements(root)())).toEqual(["button"]);
    });

    it("returns elements in document order", () => {
      root.innerHTML = `
        <div tabindex="0" id="first"></div>
        <section>
          <button id="second">Second</button>
          <div><a id="third" href="#">Third</a></div>
        </section>
        <input id="fourth" />
      `;

      expect(ids(getElements(root)())).toEqual([
        "first",
        "second",
        "third",
        "fourth",
      ]);
    });

    describe("visibility filtering", () => {
      it("excludes elements with display: none", () => {
        root.innerHTML = `
          <button id="hidden" style="display: none">Hidden</button>
          <button id="visible">Visible</button>
        `;

        expect(ids(getElements(root)())).toEqual(["visible"]);
      });

      it("excludes elements inside an ancestor with display: none", () => {
        root.innerHTML = `
          <div style="display: none"><button id="nested">Nested</button></div>
          <button id="visible">Visible</button>
        `;

        expect(ids(getElements(root)())).toEqual(["visible"]);
      });

      it("excludes elements with visibility: hidden", () => {
        root.innerHTML = `
          <button id="hidden" style="visibility: hidden">Hidden</button>
          <button id="visible">Visible</button>
        `;

        expect(ids(getElements(root)())).toEqual(["visible"]);
      });

      it("excludes elements inside an ancestor with visibility: hidden", () => {
        root.innerHTML = `
          <div style="visibility: hidden"><button id="nested">Nested</button></div>
          <button id="visible">Visible</button>
        `;

        expect(ids(getElements(root)())).toEqual(["visible"]);
      });

      it("includes position: fixed elements", () => {
        root.innerHTML = `<button id="fixed" style="position: fixed">Fixed</button>`;

        expect(ids(getElements(root)())).toEqual(["fixed"]);
      });
    });

    describe("root element", () => {
      it("only searches within the provided root", () => {
        const outside = document.createElement("button");
        outside.id = "outside";
        document.body.appendChild(outside);
        root.innerHTML = `<button id="inside">Inside</button>`;

        expect(ids(getElements(root)())).toEqual(["inside"]);
        outside.remove();
      });

      it("does not include the root element itself", () => {
        root.tabIndex = 0;
        root.innerHTML = `<button id="child">Child</button>`;

        expect(ids(getElements(root)())).toEqual(["child"]);
      });

      it("defaults to document.body", () => {
        root.innerHTML = `<button id="in-body">In body</button>`;

        expect(getElements()()).toContain(document.getElementById("in-body"));
      });

      it("returns nothing for a root that is not attached to the document", () => {
        const detached = document.createElement("div");
        detached.innerHTML = `<button>Detached</button>`;

        expect(getElements(detached)()).toEqual([]);
      });
    });

    describe("without a document (SSR)", () => {
      afterEach(() => {
        vi.unstubAllGlobals();
      });

      it("can be created and returns an empty array", () => {
        vi.stubGlobal("document", undefined);

        expect(getElements()()).toEqual([]);
      });
    });

    it("queries the DOM fresh on every call", () => {
      const get = getElements(root);
      expect(get()).toEqual([]);

      root.innerHTML = `<button id="added">Added</button>`;
      expect(ids(get())).toEqual(["added"]);

      (root.firstElementChild as HTMLElement).style.display = "none";
      expect(get()).toEqual([]);
    });
  });

  // MARK: Tab Order

  describe("negative tabindex", () => {
    const negativeTabindexElements = `
      <div id="negative-tabindex" tabindex="-1"></div>
      <div id="more-negative-tabindex" tabindex="-2"></div>
      <button id="button-negative-tabindex" tabindex="-1">Button</button>
      <a id="anchor-negative-tabindex" href="#" tabindex="-1">Link</a>
      <input id="input-negative-tabindex" tabindex="-1" />
      <button id="in-tab-order">In tab order</button>
    `;

    it("getFocusableElements includes elements with a negative tabindex", () => {
      root.innerHTML = negativeTabindexElements;
      const { getFocusableElements } = useGetFocusableElements(root);

      expect(ids(getFocusableElements())).toEqual([
        "negative-tabindex",
        "more-negative-tabindex",
        "button-negative-tabindex",
        "anchor-negative-tabindex",
        "input-negative-tabindex",
        "in-tab-order",
      ]);
    });

    it("getTabbableElements excludes elements with a negative tabindex", () => {
      root.innerHTML = negativeTabindexElements;
      const { getTabbableElements } = useGetFocusableElements(root);

      expect(ids(getTabbableElements())).toEqual(["in-tab-order"]);
    });
  });

  it("getTabbableElements keeps elements with a positive tabindex in document order", () => {
    root.innerHTML = `
      <button id="first">First</button>
      <button id="second" tabindex="1">Second</button>
    `;
    const { getTabbableElements } = useGetFocusableElements(root);

    expect(ids(getTabbableElements())).toEqual(["first", "second"]);
  });
});
