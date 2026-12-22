import React from "react";
import { Bold, Italic, Strikethrough, Code2, ListOrdered, List, Quote } from "lucide-react";
import {
  getActiveChatFormats,
  type ChatFormatType,
  type TextSelectionRange,
} from "../../utils/chatFormatting";

interface TextFormatToolbarProps {
  value: string;
  selection: TextSelectionRange | null;
  allowEmptyCursor?: boolean;
  onApply: (format: ChatFormatType) => void;
  className?: string;
}

const FORMAT_BUTTONS: Array<{
  id: ChatFormatType;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: "bold", label: "Bold (*text*)", icon: Bold },
  { id: "italic", label: "Italic (_text_)", icon: Italic },
  { id: "strikethrough", label: "Strikethrough (~text~)", icon: Strikethrough },
  { id: "monospace", label: "Monospace (`text`)", icon: Code2 },
  { id: "numbered", label: "Numbered list (1.)", icon: ListOrdered },
  { id: "bulleted", label: "Bulleted list (-)", icon: List },
  { id: "quote", label: "Quote (>)", icon: Quote },
];

/**
 * Floating WhatsApp-style formatting pill displayed when text inside a chat box is selected or toggled.
 */
export const TextFormatToolbar: React.FC<TextFormatToolbarProps> = ({
  value,
  selection,
  allowEmptyCursor = false,
  onApply,
  className = "",
}) => {
  if (!selection) return null;
  const hasSelectedText =
    selection.start < selection.end && value.slice(selection.start, selection.end).trim().length > 0;
  if (!hasSelectedText && !allowEmptyCursor) return null;

  const activeFormats = getActiveChatFormats(value, selection.start, selection.end);

  return (
    <div
      data-format-toolbar
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
      role="toolbar"
      aria-label="Text formatting options"
      className={`inline-flex items-center gap-0.5 bg-white border border-slate-200/95 rounded-full shadow-xl px-1.5 py-1 max-w-[calc(100%-1rem)] overflow-x-auto z-50 animate-in fade-in zoom-in-95 duration-100 select-none ${className}`}
    >
      {FORMAT_BUTTONS.map(({ id, label, icon: Icon }) => {
        const isActive = activeFormats.has(id);
        return (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={isActive}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onApply(id);
            }}
            className={`size-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isActive
                ? "bg-indigo-100 text-indigo-700"
                : "text-slate-700 hover:bg-slate-100 active:bg-slate-200"
            }`}
          >
            <Icon className="size-4 stroke-[2.25]" />
          </button>
        );
      })}
    </div>
  );
};
