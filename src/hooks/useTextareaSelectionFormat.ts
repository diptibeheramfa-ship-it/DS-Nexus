import { useState, useCallback, useEffect, type RefObject } from "react";
import {
  applyChatTextFormat,
  continueListOnNewline,
  type ChatFormatType,
  type TextSelectionRange,
} from "../utils/chatFormatting";

interface UseTextareaFormatOptions {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  setValue: (next: string) => void;
  onAfterFormat?: (nextValue: string) => void;
}

/**
 * Tracks text selection in a textarea across mouse, keyboard, and mobile touch selection,
 * and supports manual toggle + Shift+Enter list continuation.
 */
export const useTextareaSelectionFormat = ({
  textareaRef,
  value,
  setValue,
  onAfterFormat,
}: UseTextareaFormatOptions) => {
  const [selection, setSelection] = useState<TextSelectionRange | null>(null);
  const [manualSelection, setManualSelection] = useState<TextSelectionRange | null>(null);

  const syncSelection = useCallback(() => {
    const el = textareaRef.current;
    if (!el) {
      setSelection(null);
      return;
    }
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (start < end && el.value.slice(start, end).trim().length > 0) {
      setSelection({ start, end });
    } else {
      setSelection(null);
    }
    setManualSelection((prev) => (prev ? { start, end } : null));
  }, [textareaRef]);

  // Mobile touch handles often fire document selectionchange instead of textarea onSelect
  useEffect(() => {
    const handleDocSelectionChange = () => {
      const el = textareaRef.current;
      if (!el || document.activeElement !== el) return;
      syncSelection();
    };
    const handlePointerDownOutside = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest("[data-format-toolbar]") ||
        target?.closest("[data-format-toggle]") ||
        target === textareaRef.current
      ) {
        return;
      }
      setSelection(null);
      setManualSelection(null);
    };
    document.addEventListener("selectionchange", handleDocSelectionChange);
    document.addEventListener("pointerdown", handlePointerDownOutside, true);
    return () => {
      document.removeEventListener("selectionchange", handleDocSelectionChange);
      document.removeEventListener("pointerdown", handlePointerDownOutside, true);
    };
  }, [textareaRef, syncSelection]);

  const applyFormat = useCallback(
    (format: ChatFormatType) => {
      const el = textareaRef.current;
      const start =
        el && typeof el.selectionStart === "number"
          ? el.selectionStart
          : selection?.start ?? manualSelection?.start ?? value.length;
      const end =
        el && typeof el.selectionEnd === "number"
          ? el.selectionEnd
          : selection?.end ?? manualSelection?.end ?? start;

      const { nextValue, nextSelectionStart, nextSelectionEnd } = applyChatTextFormat(
        value,
        start,
        end,
        format
      );
      if (nextValue === value) return;

      setValue(nextValue);
      if (nextSelectionStart < nextSelectionEnd) {
        setSelection({ start: nextSelectionStart, end: nextSelectionEnd });
      } else {
        setSelection(null);
      }
      setManualSelection(null);
      onAfterFormat?.(nextValue);

      window.requestAnimationFrame(() => {
        const target = textareaRef.current;
        if (!target) return;
        target.focus();
        target.setSelectionRange(nextSelectionStart, nextSelectionEnd);
      });
    },
    [textareaRef, selection, manualSelection, value, setValue, onAfterFormat]
  );

  const handleListNewline = useCallback((): boolean => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart ?? value.length : value.length;
    const end = el ? el.selectionEnd ?? start : start;
    const result = continueListOnNewline(value, start, end);
    if (!result.handled) return false;

    setValue(result.nextValue);
    setSelection(null);
    onAfterFormat?.(result.nextValue);

    window.requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(result.nextCursor, result.nextCursor);
    });
    return true;
  }, [textareaRef, value, setValue, onAfterFormat]);

  const toggleManualToolbar = useCallback(() => {
    setManualSelection((prev) => {
      if (prev) return null;
      const el = textareaRef.current;
      const start = el?.selectionStart ?? value.length;
      const end = el?.selectionEnd ?? start;
      return { start, end };
    });
  }, [textareaRef, value.length]);

  const clearSelection = useCallback(() => {
    setSelection(null);
    setManualSelection(null);
  }, []);

  return {
    selection: selection || manualSelection,
    hasTextSelection: Boolean(selection),
    isManualOpen: Boolean(manualSelection),
    toggleManualToolbar,
    syncSelection,
    applyFormat,
    handleListNewline,
    clearSelection,
  };
};
