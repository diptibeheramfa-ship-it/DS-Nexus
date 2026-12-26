import { MessageCircle, X, ArrowUpRight } from "lucide-react";

export interface ChatNotificationPreviewItem {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderDepartment: string;
  senderContext: string;
  sourceContext: string;
  preview: string;
  attachmentSummary?: string;
  category?: string | null;
  isMentioned?: boolean;
  isAssigned?: boolean;
  isReplyToMe?: boolean;
  createdAt: string;
}

interface WhatsAppHeadsUpToastProps {
  message: ChatNotificationPreviewItem | null;
  totalUnread: number;
  onOpenChat: (messageId: string) => void;
  onDismiss: () => void;
}

const getInitials = (name: string) => {
  const parts = (name || "U").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const formatShortTime = (iso: string) => {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "now";
  }
};

export function WhatsAppHeadsUpToast({
  message,
  totalUnread,
  onOpenChat,
  onDismiss,
}: WhatsAppHeadsUpToastProps) {
  if (!message) return null;

  return (
    <div
      className="fixed top-3 left-3 right-3 sm:left-auto sm:right-5 sm:top-4 sm:w-[390px] z-[80] animate-in fade-in slide-in-from-top-3 duration-200"
      role="status"
      aria-live="polite"
    >
      <div className="bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-2xl shadow-[0_14px_38px_-10px_rgba(15,23,42,0.22)] overflow-hidden">
        {/* Source Header Strip: shows exactly WHERE the notification came from */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-emerald-50/90 border-b border-emerald-100/80">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-600 text-white shrink-0">
              <MessageCircle className="w-3 h-3" />
            </span>
            <span className="text-[11px] font-semibold text-emerald-950 truncate">
              {message.sourceContext || "DS Nexus • Team Chat"}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10.5px] font-medium text-emerald-800/80">
              {formatShortTime(message.createdAt)}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss();
              }}
              aria-label="Dismiss chat notification"
              className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-emerald-100/70 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Clickable Body: shows FROM WHOM + FULL MESSAGE DETAILS */}
        <button
          type="button"
          onClick={() => onOpenChat(message.id)}
          className="w-full text-left px-3.5 py-3 flex items-start gap-3 hover:bg-slate-50/80 active:bg-slate-100/70 transition-colors"
        >
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-semibold text-[13px] flex items-center justify-center shrink-0 shadow-sm">
            {getInitials(message.senderName)}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[13.5px] font-semibold text-slate-900 truncate max-w-[190px]">
                {message.senderName}
              </span>
              {message.senderContext && (
                <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                  {message.senderContext}
                </span>
              )}
              {totalUnread > 1 && (
                <span className="ml-auto text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {totalUnread} unread
                </span>
              )}
            </div>

            <p className="mt-1 text-[13px] leading-snug text-slate-700 line-clamp-2 break-words">
              {message.preview}
            </p>

            <div className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
              <span>Tap to open & reply</span>
              <ArrowUpRight className="w-3 h-3" />
            </div>
          </div>
        </button>
      </div>
    </div>
  );
}
