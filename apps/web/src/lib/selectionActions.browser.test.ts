import { describe, expect, it, vi } from "vite-plus/test";

import { fakeTimers } from "../../test/render";
import { observeSelectionActions, SELECTION_MULTI_CLICK_INTERVAL_MS } from "./selectionActions";

describe("observeSelectionActions", () => {
  it.each([
    { immediateMultiClick: false, nextFrame: [], afterInterval: [[{ x: 40, y: 12 }]] },
    { immediateMultiClick: true, nextFrame: [[null]], afterInterval: [[null]] },
  ])(
    "double-click with immediateMultiClick=$immediateMultiClick",
    ({ immediateMultiClick, nextFrame, afterInterval }) => {
      using stack = new DisposableStack();
      const element = stack.adopt(document.body.appendChild(document.createElement("div")), (e) =>
        e.remove(),
      );
      stack.use(fakeTimers());
      const onSelection = vi.fn();
      const actions = observeSelectionActions({
        element,
        immediateMultiClick,
        onSelection,
        onDismiss: () => {},
      });
      stack.defer(() => actions.dispose());

      element.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, isPrimary: true, button: 0 }),
      );
      element.dispatchEvent(
        new MouseEvent("mouseup", {
          bubbles: true,
          button: 0,
          detail: 2,
          clientX: 40,
          clientY: 12,
        }),
      );

      vi.advanceTimersByTime(20);
      expect(onSelection.mock.calls).toEqual(nextFrame);
      vi.advanceTimersByTime(SELECTION_MULTI_CLICK_INTERVAL_MS - 21);
      expect(onSelection.mock.calls).toEqual(nextFrame);
      vi.advanceTimersByTime(50);
      expect(onSelection.mock.calls).toEqual(afterInterval);
    },
  );

  it("reports a touch long-press selection that cancels the pointer", async () => {
    const element = document.createElement("div");
    element.textContent = "Select this text on a phone";
    document.body.append(element);
    const onSelection = vi.fn();
    const actions = observeSelectionActions({ element, onSelection, onDismiss: vi.fn() });
    document.addEventListener("selectionchange", actions.selectionChanged);
    using _cleanup = {
      [Symbol.dispose]: () => {
        document.removeEventListener("selectionchange", actions.selectionChanged);
        actions.dispose();
        element.remove();
      },
    };

    const touch = { bubbles: true, isPrimary: true, pointerType: "touch", button: 0 };
    element.dispatchEvent(new PointerEvent("pointerdown", touch));
    element.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    window.dispatchEvent(new PointerEvent("pointercancel", touch));
    window.getSelection()!.selectAllChildren(element);

    await vi.waitFor(() => expect(onSelection).toHaveBeenCalledWith(null));
  });

  it("keeps a dismissed touch selection hidden when the viewport scrolls", () => {
    const element = document.createElement("div");
    element.textContent = "Select this text on a phone";
    document.body.append(element);
    const onSelection = vi.fn();
    const actions = observeSelectionActions({
      element,
      restoreAfterScroll: true,
      onSelection,
      onDismiss: vi.fn(),
    });
    using _timers = fakeTimers();
    using _cleanup = {
      [Symbol.dispose]: () => {
        actions.dispose();
        element.remove();
      },
    };

    const touch = { bubbles: true, isPrimary: true, pointerType: "touch", button: 0 };
    element.dispatchEvent(new PointerEvent("pointerdown", touch));
    window.dispatchEvent(new PointerEvent("pointercancel", touch));
    actions.selectionChanged();
    vi.advanceTimersByTime(1_000);
    expect(onSelection).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    element.dispatchEvent(new Event("scroll"));
    actions.selectionChanged();
    vi.advanceTimersByTime(1_000);
    expect(onSelection).toHaveBeenCalledTimes(1);
  });

  it("consumes Escape only while an action element is shown", () => {
    using stack = new DisposableStack();
    // A side chat pane listens around the viewport; the main chat listens on the window.
    const pane = stack.adopt(document.body.appendChild(document.createElement("div")), (e) =>
      e.remove(),
    );
    const element = pane.appendChild(document.createElement("div"));
    let actionElement: HTMLElement | null = document.createElement("button");
    const onDismiss = vi.fn(() => {
      actionElement = null;
    });
    const actions = observeSelectionActions({
      element,
      getActionElement: () => actionElement,
      onSelection: () => {},
      onDismiss,
    });
    stack.defer(() => actions.dispose());
    const reached: string[] = [];
    const onPane = () => reached.push("pane");
    const onWindow = () => reached.push("window");
    pane.addEventListener("keydown", onPane);
    window.addEventListener("keydown", onWindow);
    stack.defer(() => {
      pane.removeEventListener("keydown", onPane);
      window.removeEventListener("keydown", onWindow);
    });
    const escape = (target: EventTarget) => {
      const event = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };

    expect(escape(element)).toBe(true);
    expect(reached).toEqual([]);
    expect(escape(element)).toBe(false);
    expect(reached).toEqual(["pane", "window"]);

    reached.length = 0;
    actionElement = document.createElement("button");
    expect(escape(document.body)).toBe(true);
    expect(reached).toEqual([]);
    expect(onDismiss).toHaveBeenCalledTimes(3);
  });
});
