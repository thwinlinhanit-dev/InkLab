import { describe, it, expect } from "vitest";
import {
  getEditorShortcutAction,
  isEditableElement,
  type ShortcutLikeEvent,
} from "../../src/engine/shortcuts.ts";

function event(key: string, overrides: Partial<ShortcutLikeEvent> = {}): ShortcutLikeEvent {
  return {
    key,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    target: null,
    ...overrides,
  };
}

function fakeElement(tagName: string, extra: Record<string, unknown> = {}): EventTarget {
  return {
    tagName,
    isContentEditable: false,
    getAttribute: (name: string) => (extra.attrs as Record<string, string> | undefined)?.[name] ?? null,
    ...extra,
  } as unknown as EventTarget;
}

describe("isEditableElement", () => {
  it("detects form controls, contenteditable regions, and textbox roles", () => {
    expect(isEditableElement(null)).toBe(false);
    expect(isEditableElement({} as EventTarget)).toBe(false);
    expect(isEditableElement(fakeElement("input"))).toBe(true);
    expect(isEditableElement(fakeElement("TEXTAREA"))).toBe(true);
    expect(isEditableElement(fakeElement("select"))).toBe(true);
    expect(isEditableElement(fakeElement("option"))).toBe(true);
    expect(isEditableElement(fakeElement("div", { isContentEditable: true }))).toBe(true);
    expect(isEditableElement(fakeElement("div", { attrs: { contenteditable: "" } }))).toBe(true);
    expect(isEditableElement(fakeElement("div", { attrs: { contenteditable: "true" } }))).toBe(true);
    expect(isEditableElement(fakeElement("div", { attrs: { contenteditable: "plaintext-only" } }))).toBe(true);
    expect(isEditableElement(fakeElement("div", { attrs: { role: "textbox" } }))).toBe(true);
    expect(isEditableElement(fakeElement("button"))).toBe(false);
    expect(isEditableElement(fakeElement("div", { attrs: { contenteditable: "false" } }))).toBe(false);
  });
});

describe("getEditorShortcutAction", () => {
  it("maps Cmd/Ctrl+Enter to run", () => {
    expect(getEditorShortcutAction(event("Enter", { ctrlKey: true }))).toBe("run");
    expect(getEditorShortcutAction(event("Enter", { metaKey: true }))).toBe("run");
    expect(getEditorShortcutAction(event("Enter"))).toBeNull();
    expect(getEditorShortcutAction(event("Enter", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("maps ArrowLeft/ArrowRight to single-step navigation", () => {
    expect(getEditorShortcutAction(event("ArrowLeft"))).toBe("step_back");
    expect(getEditorShortcutAction(event("ArrowRight"))).toBe("step_forward");
    expect(getEditorShortcutAction(event("ArrowLeft", { shiftKey: true }))).toBeNull();
    expect(getEditorShortcutAction(event("ArrowRight", { shiftKey: true }))).toBeNull();
    expect(getEditorShortcutAction(event("ArrowLeft", { ctrlKey: true }))).toBeNull();
    expect(getEditorShortcutAction(event("ArrowUp"))).toBeNull();
  });

  it("maps Space to toggle_play without stealing Shift+Space or modified combos", () => {
    expect(getEditorShortcutAction(event(" "))).toBe("toggle_play");
    expect(getEditorShortcutAction(event(" ", { shiftKey: true }))).toBeNull();
    expect(getEditorShortcutAction(event(" ", { ctrlKey: true }))).toBeNull();
    expect(getEditorShortcutAction(event(" ", { metaKey: true }))).toBeNull();
    expect(getEditorShortcutAction(event(" ", { altKey: true }))).toBeNull();
    expect(getEditorShortcutAction(event("Enter", { ctrlKey: true, altKey: true }))).toBeNull();
  });

  it("ignores every shortcut while focus is in an editable element", () => {
    for (const target of [
      fakeElement("input"),
      fakeElement("textarea"),
      fakeElement("select"),
      fakeElement("div", { isContentEditable: true }),
    ]) {
      expect(getEditorShortcutAction(event("Enter", { ctrlKey: true, target }))).toBeNull();
      expect(getEditorShortcutAction(event("ArrowLeft", { target }))).toBeNull();
      expect(getEditorShortcutAction(event("ArrowRight", { target }))).toBeNull();
      expect(getEditorShortcutAction(event(" ", { target }))).toBeNull();
    }
  });

  it("ignores shortcuts when a modifier combo is used on non-Enter keys", () => {
    expect(getEditorShortcutAction(event("Enter", { metaKey: true, target: fakeElement("body") }))).toBe("run");
    expect(getEditorShortcutAction(event(" ", { target: fakeElement("button") }))).toBe("toggle_play");
  });
});
