import { useEffect, useRef } from "react";
import toast from "react-hot-toast";
import type { ChatMessageItem } from "../components/chat/types";

interface UseDeletedMessageToastOptions {
  messages: ChatMessageItem[];
  currentUserId?: string;
  loading?: boolean;
  enabled?: boolean;
}

/**
 * Watches polled chat messages and fires a live toast notification when
 * another participant deletes a message in the active conversation.
 */
export function useDeletedMessageToast({
  messages,
  currentUserId,
  loading = false,
  enabled = true,
}: UseDeletedMessageToastOptions): void {
  const knownDeletedIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      initializedRef.current = false;
      return;
    }
    if (loading) return;

    if (!initializedRef.current) {
      messages.forEach((m) => {
        if (m.isDeleted) knownDeletedIdsRef.current.add(m._id);
      });
      initializedRef.current = true;
      return;
    }

    for (const m of messages) {
      if (m.isDeleted && !knownDeletedIdsRef.current.has(m._id)) {
        knownDeletedIdsRef.current.add(m._id);
        const deletedBySelf =
          Boolean(m.deletedBy && currentUserId && String(m.deletedBy) === String(currentUserId));
        if (!deletedBySelf) {
          const actorName = m.deletedByName || m.senderName || "A team member";
          toast(`${actorName} has deleted the message`, {
            id: `chat-del-${m._id}`,
            icon: "🗑️",
            duration: 4500,
          });
        }
      }
    }
  }, [enabled, loading, messages, currentUserId]);
}
