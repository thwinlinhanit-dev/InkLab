export type EditorShortcutAction = "run" | "step_back" | "step_forward" | "toggle_play";

export interface ShortcutLikeEvent {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  target: EventTarget | null;
}

export function isEditableElement(target: EventTarget | null): boolean {
  const el = target as (Element & { isContentEditable?: boolean }) | null;
  if (!el || typeof el.tagName !== "string") return false;
  const tag = el.tagName.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "OPTION") return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === "function") {
    const editable = el.getAttribute("contenteditable");
    if (editable === "" || editable === "true" || editable === "plaintext-only") return true;
    if (el.getAttribute("role") === "textbox") return true;
  }
  return false;
}

/**
 * Maps a keyboard event to an InkLab power-user shortcut, ignoring events while
 * focus is inside text inputs, textareas, selects, or content-editable regions.
 */
export function getEditorShortcutAction(event: ShortcutLikeEvent): EditorShortcutAction | null {
  if (isEditableElement(event.target)) return null;
  if (event.altKey) return null;

  if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.shiftKey) {
    return "run";
  }
  if (event.metaKey || event.ctrlKey) return null;

  if (event.key === "ArrowLeft" && !event.shiftKey) return "step_back";
  if (event.key === "ArrowRight" && !event.shiftKey) return "step_forward";
  if (event.key === " ") {
    if (event.shiftKey) return null;
    return "toggle_play";
  }
  return null;
}
