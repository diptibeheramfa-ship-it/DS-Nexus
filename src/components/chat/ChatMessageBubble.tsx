import React, { useRef } from "react";
import {
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  CornerUpLeft,
  Download,
  Edit2,
  FileText,
  KanbanSquare,
  ArrowUpRight,
  Maximize2,
  Pin,
  PinOff,
  Smile,
  Trash2,
  UserCheck,
  Ban,
  Clock,
} from "lucide-react";
import { DiscussionTagIcon } from "../tasks/WorkTypeIcon";
import { AudioPlayer } from "./AudioPlayer";
import { ContactCard } from "./ContactCard";
import { LiquidHeartButton } from "../ui/MotionPrimitives";
import {
  DISCUSSION_TAGS,
  isWithinEditWindow,
  type ChatMessageItem,
  type StakeholderMember,
} from "./types";
import {
  formatChatTime,
  getDeletedNoticeLabel,
  getMessageReceiptStatus,
  isStructuredMessageContent,
  renderFormattedChatText,
} from "../../utils/chatFormatting";
import { safeDownloadAttachment } from "../../utils/attachmentUtils";

const WHATSAPP_QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

const getInitials = (name: string): string => {
  const parts = (name || "").split(" ").filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (name?.[0] || "U").toUpperCase();
};

export interface ChatMessageBubbleProps {
  message: ChatMessageItem;
  members: StakeholderMember[];
  currentUserId?: string;
  currentUserRole: string;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  isMenuOpen: boolean;
  isReacting: boolean;
  openUpwards: boolean;
  variant?: "page" | "widget";
  domIdPrefix?: string;
  onToggleMenu: (msgId: string) => void;
  onCloseMenu: () => void;
  onToggleReactBar: (msgId: string | null) => void;
  onReact: (msgId: string, emoji: string) => void;
  onReply: (msg: ChatMessageItem) => void;
  onCopy: (msg: ChatMessageItem) => void;
  onTogglePin: (msg: ChatMessageItem) => void;
  onEdit: (msg: ChatMessageItem) => void;
  onDelete: (msg: ChatMessageItem) => void;
  onTagAssign: (msg: ChatMessageItem) => void;
  onPreviewImage: (img: { url: string; name: string }) => void;
  onJumpToMessage: (msgId?: string | null) => void;
  onOpenDojo: () => void;
}

const ChatMessageBubbleComponent: React.FC<ChatMessageBubbleProps> = ({
  message: m,
  members,
  currentUserId,
  currentUserRole,
  isFirstInGroup,
  isLastInGroup,
  isMenuOpen,
  isReacting,
  openUpwards,
  variant = "page",
  domIdPrefix = "msg-",
  onToggleMenu,
  onCloseMenu,
  onToggleReactBar,
  onReact,
  onReply,
  onCopy,
  onTogglePin,
  onEdit,
  onDelete,
  onTagAssign,
  onPreviewImage,
  onJumpToMessage,
  onOpenDojo,
}) => {
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMe = String(m.senderId) === String(currentUserId);
  const tagConfig = DISCUSSION_TAGS.find((t) => t.id === m.tag);
  const isWidget = variant === "widget";

  const receiptStatus = isMe ? getMessageReceiptStatus(m, members, currentUserId) : null;

  const renderReceipt = () => {
    if (!isMe || !receiptStatus) return null;
    if (receiptStatus === "optimistic") {
      return (
        <span title="Sending...">
          <Clock className="size-2.5 text-purple-600/70" />
        </span>
      );
    }
    if (receiptStatus === "read") {
      return (
        <span title="Read by all participants">
          <CheckCheck className="size-3.5 text-sky-600" />
        </span>
      );
    }
    if (receiptStatus === "delivered") {
      return (
        <span title="Delivered (all members online)">
          <CheckCheck className="size-3.5 text-purple-700/70" />
        </span>
      );
    }
    return (
      <span title="Sent">
        <Check className="size-3 text-purple-700/70" />
      </span>
    );
  };

  // Grouping radii & tight spacing between consecutive messages from the same sender
  const bubbleCorners = isMe
    ? isFirstInGroup && isLastInGroup
      ? "rounded-2xl rounded-tr-xs"
      : isFirstInGroup
      ? "rounded-2xl rounded-tr-xs rounded-br-md"
      : isLastInGroup
      ? "rounded-2xl rounded-tr-md"
      : "rounded-2xl rounded-r-md"
    : isFirstInGroup && isLastInGroup
    ? "rounded-2xl rounded-tl-xs"
    : isFirstInGroup
    ? "rounded-2xl rounded-tl-xs rounded-bl-md"
    : isLastInGroup
    ? "rounded-2xl rounded-tl-md"
    : "rounded-2xl rounded-l-md";

  const groupSpacing = isFirstInGroup ? "mt-3" : "mt-1";
  const hasReactions = !m.isDeleted && Boolean(m.reactions && m.reactions.length > 0);
  const bubbleWidthClass = isWidget
    ? "max-w-[85%]"
    : "max-w-[88%] sm:max-w-[78%] md:max-w-[70%]";

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const msgLower = (m.message || "").toLowerCase();
  const hasInlineAssignee =
    Boolean(m.assignedTo?.name) &&
    (/@(?:me|all|everyone)\b/i.test(msgLower) ||
      msgLower.includes(`@${m.assignedTo!.name.trim().toLowerCase()}`));
  const hasInlineCategory =
    Boolean(m.jobCategory) &&
    msgLower.includes(`/${m.jobCategory!.toLowerCase()}`);

  const showAssignee = Boolean(m.assignedTo?.name) && !hasInlineAssignee;
  const showCategory = Boolean(m.jobCategory) && !hasInlineCategory;
  const showDojo = Boolean(m.assignedTo?.name);

  const isStructured = isStructuredMessageContent(m.message);
  const renderedContent = m.message
    ? renderFormattedChatText(m.message, {
        mentions: m.mentions,
        members,
        isMe,
        variant,
      })
    : null;

  const receiptMeta = (
    <>
      {m.isPinned && (
        <span title="Pinned message">
          <Pin className="size-2.5 text-amber-600 rotate-45" />
        </span>
      )}
      {m.isEdited && (
        <span className={`italic text-[9px] ${isMe ? "text-purple-700/75" : "text-slate-500"}`}>
          (edited)
        </span>
      )}
      <span className={`font-mono text-[10px] ${isMe ? "text-purple-800/75" : "text-slate-500"}`}>
        {formatChatTime(m.createdAt)}
      </span>
      {renderReceipt()}
    </>
  );

  return (
    <div
      className={`flex items-start gap-1.5 ${isMe ? "justify-end" : "justify-start"} ${groupSpacing} ${
        hasReactions ? "mb-2.5" : ""
      } group relative`}
    >
      {/* Compact Avatar on First Message of Incoming Group; Aligned Spacer on Follow-ups */}
      {!isMe && !isWidget && (
        isFirstInGroup ? (
          <div
            title={`${m.senderName} (${m.senderRole === "ADMIN" ? "Admin" : m.senderDepartment || "Team"})`}
            className="size-7 rounded-full bg-indigo-100 text-indigo-700 font-bold text-[10px] flex items-center justify-center shrink-0 border border-indigo-200/70 mt-0.5 select-none"
          >
            {getInitials(m.senderName)}
          </div>
        ) : (
          <div className="w-7 shrink-0" aria-hidden="true" />
        )
      )}

      {/* Desktop Subtle Hover Action Pill (Quick Reply & React without cluttering bubbles at rest) */}
      {!m.isDeleted && !isMenuOpen && !isReacting && !isWidget && (
        <div
          className={`hidden md:flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-white border border-slate-200/90 shadow-xs opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 self-center shrink-0 ${
            isMe ? "order-first mr-1" : "order-last ml-1"
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReply(m);
            }}
            className="p-1 rounded-full text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer transition-colors"
            title="Reply"
          >
            <CornerUpLeft className="size-3.5" />
          </button>
          <LiquidHeartButton
            liked={Boolean(
              m.reactions?.some(
                (r) => String(r.userId) === String(currentUserId) && r.emoji === "❤️"
              )
            )}
            onToggle={(e) => {
              e.stopPropagation();
              onReact(m._id, "❤️");
            }}
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleReactBar(m._id);
            }}
            className="p-1 rounded-full text-slate-500 hover:text-amber-600 hover:bg-amber-50 cursor-pointer transition-colors"
            title="React"
          >
            <Smile className="size-3.5" />
          </button>
          {m.message?.trim() && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCopy(m);
              }}
              className="p-1 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer transition-colors"
              title="Copy text"
            >
              <Copy className="size-3.5" />
            </button>
          )}
        </div>
      )}

      <div
        id={`${domIdPrefix}${m._id}`}
        onDoubleClick={m.isDeleted ? undefined : () => onReply(m)}
        onContextMenu={
          m.isDeleted
            ? undefined
            : (e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleReactBar(m._id);
              }
        }
        onTouchStart={
          m.isDeleted
            ? undefined
            : () => {
                clearLongPress();
                longPressTimerRef.current = setTimeout(() => {
                  if (typeof navigator !== "undefined" && navigator.vibrate) {
                    navigator.vibrate(30);
                  }
                  onToggleReactBar(m._id);
                }, 400);
              }
        }
        onTouchEnd={clearLongPress}
        onTouchMove={clearLongPress}
        className={`relative min-w-[96px] ${
          m.isDeleted ? "pl-3 pr-3 py-1.5" : "pl-3 pr-8 pt-1.5"
        } ${hasReactions ? "pb-2.5" : "pb-1.5"} ${bubbleCorners} ${bubbleWidthClass} transition-colors duration-150 shadow-2xs ${
          isMe
            ? "bg-purple-100 text-slate-900 border border-purple-200/90"
            : "bg-slate-200/85 text-slate-900 border border-slate-300/75"
        }`}
      >
        {m.isDeleted ? (
          <div className="flex items-center justify-between gap-3 py-0.5 select-none">
            <div className="flex items-center gap-1.5 text-[12.5px] sm:text-[13px] italic text-slate-500">
              <Ban className="size-3.5 shrink-0 text-slate-400" />
              <span>{getDeletedNoticeLabel(m, currentUserId)}</span>
            </div>
            <span
              className={`font-mono text-[10px] shrink-0 ${
                isMe ? "text-purple-800/70" : "text-slate-500"
              }`}
            >
              {formatChatTime(m.createdAt)}
            </span>
          </div>
        ) : (
          <>
            {/* Floating Quick Reaction Bar */}
            {isReacting && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-transparent cursor-default"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReactBar(null);
                  }}
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    onToggleReactBar(null);
                  }}
                />
                <div
                  data-reactions-bar
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute -top-11 ${
                    isMe ? "right-1 origin-menu-bottom-right" : "left-1 origin-menu-bottom-left"
                  } z-50 bg-white border border-slate-200 shadow-xl rounded-full px-2 py-1 flex items-center gap-1.5 select-none`}
                >
                  {WHATSAPP_QUICK_REACTIONS.map((emoji) => {
                    const hasReacted = m.reactions?.some(
                      (r) => String(r.userId) === String(currentUserId) && r.emoji === emoji
                    );
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onReact(m._id, emoji);
                          onToggleReactBar(null);
                        }}
                        className={`text-lg p-1 hover:scale-125 active:scale-95 transition-transform cursor-pointer rounded-full ${
                          hasReacted ? "bg-indigo-100 ring-1 ring-indigo-400" : "hover:bg-slate-100"
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Incoming Sender Header (Only shown on first message of consecutive group) */}
            {!isMe && isFirstInGroup && (
              <div className="flex items-center gap-1.5 mb-0.5 leading-tight flex-wrap">
                <span
                  className={`text-[11.5px] font-bold text-left ${
                    m.senderRole === "ADMIN" ? "text-indigo-700" : "text-slate-900"
                  }`}
                >
                  {m.senderName}
                </span>

                {m.senderRole === "ADMIN" ? (
                  <span className="text-[10px] font-medium text-indigo-600/85">• Admin</span>
                ) : (
                  m.senderDepartment && (
                    <span className="text-[10px] text-slate-500">• {m.senderDepartment}</span>
                  )
                )}

                {m.tag && m.tag !== "general" && tagConfig && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600">
                    <DiscussionTagIcon tagId={m.tag} className="size-2.5 shrink-0" />
                    <span>{tagConfig.label}</span>
                  </span>
                )}
              </div>
            )}

            {/* Show Topic Tag cleanly if incoming follow-up message uses a non-general tag or outgoing non-general tag */}
            {((isMe && m.tag && m.tag !== "general" && tagConfig) ||
              (!isMe && !isFirstInGroup && m.tag && m.tag !== "general" && tagConfig)) &&
              tagConfig && (
                <div
                  className={`mb-0.5 flex items-center gap-1 text-[10px] font-semibold ${
                    isMe ? "text-purple-800/80" : "text-slate-600"
                  }`}
                >
                  <DiscussionTagIcon tagId={m.tag} className="size-2.5 shrink-0" />
                  <span>{tagConfig.label}</span>
                </div>
              )}

            {/* Quiet Dojo / Assignee Chip */}
            {(showAssignee || showCategory || showDojo) && (
              <div className="flex items-center gap-2 flex-wrap mb-0.5 text-[10.5px] leading-tight">
                {showAssignee && (
                  <span className={`font-semibold ${isMe ? "text-purple-800" : "text-slate-600"}`}>
                    → {m.assignedTo!.name}
                  </span>
                )}
                {showCategory && (
                  <span
                    className={`font-mono font-bold ${isMe ? "text-purple-700" : "text-sky-700"}`}
                  >
                    /{m.jobCategory}
                  </span>
                )}
                {showDojo && (
                  <button
                    type="button"
                    onClick={onOpenDojo}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                      isMe
                        ? "bg-white text-purple-700 hover:bg-purple-50 border border-purple-200"
                        : "bg-white text-indigo-700 hover:bg-indigo-50 border border-slate-300"
                    }`}
                    title="View on Dojo"
                  >
                    <KanbanSquare className="size-2.5" />
                    <span>Dojo</span>
                    <ArrowUpRight className="size-2.5" />
                  </button>
                )}
              </div>
            )}

            {/* Attachments */}
            {m.attachments && m.attachments.length > 0 && (
              <div className="space-y-1.5 mb-1.5">
                {m.attachments.map((att, i) => {
                  if (att.type === "image") {
                    return (
                      <button
                        type="button"
                        key={i}
                        onClick={() =>
                          onPreviewImage({
                            url: att.url,
                            name: att.name || "Attached Image",
                          })
                        }
                        className="group/img relative block rounded-lg overflow-hidden border border-black/5 max-w-full cursor-pointer text-left"
                        title="Click to view image in full screen"
                      >
                        <img
                          src={att.url}
                          alt={att.name || "Attached Image"}
                          loading="lazy"
                          decoding="async"
                          className="max-h-52 w-auto object-cover rounded-lg group-hover/img:brightness-95 transition-[filter]"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover/img:bg-black/20 flex items-center justify-center transition-colors pointer-events-none opacity-0 group-hover/img:opacity-100">
                          <span className="p-1.5 rounded-full bg-slate-900/80 text-white shadow-md">
                            <Maximize2 className="size-4" />
                          </span>
                        </div>
                      </button>
                    );
                  }
                  if (att.type === "audio") {
                    return (
                      <AudioPlayer
                        key={i}
                        url={att.url}
                        duration={att.duration}
                        isMe={isMe}
                      />
                    );
                  }
                  if (att.type === "contact" && att.contactData) {
                    return (
                      <ContactCard key={i} contactData={att.contactData} isMe={isMe} />
                    );
                  }
                  if (att.type === "file") {
                    return (
                      <button
                        type="button"
                        key={i}
                        onClick={() => safeDownloadAttachment(att.url, att.name || "document")}
                        className={`flex items-center gap-2 p-2 rounded-lg text-xs font-semibold truncate cursor-pointer transition-colors ${
                          isMe
                            ? "bg-white text-purple-800 border border-purple-200 hover:bg-purple-50"
                            : "bg-white text-indigo-700 border border-slate-300 hover:bg-slate-50"
                        }`}
                        title="Click to download document"
                      >
                        <FileText className="size-3.5 shrink-0" />
                        <span className="truncate">{att.name || "Attached Document"}</span>
                        <Download className="size-3 shrink-0 ml-auto opacity-75" />
                      </button>
                    );
                  }
                  return null;
                })}
              </div>
            )}

            {/* Quoted Reply Box */}
            {m.replyTo && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpToMessage(m.replyTo?.messageId);
                }}
                className={`mb-1.5 rounded-lg border-l-4 px-2.5 py-1.5 text-xs cursor-pointer hover:opacity-95 select-none ${
                  isMe
                    ? "border-purple-600 bg-white/80 text-slate-700"
                    : "border-indigo-600 bg-white/85 text-slate-700"
                }`}
                title="Click to jump to replied message"
              >
                <div
                  className={`font-bold text-[11px] truncate flex items-center gap-1 ${
                    isMe ? "text-purple-700" : "text-indigo-600"
                  }`}
                >
                  <CornerUpLeft className="size-3 shrink-0" />
                  <span>{m.replyTo.senderName || "Replying to message"}</span>
                </div>
                <p className="text-[11px] truncate leading-tight mt-0.5 text-slate-600">
                  {m.replyTo.message ||
                    (m.replyTo.hasAttachment
                      ? `[${m.replyTo.attachmentType || "Attachment"}]`
                      : "Message")}
                </p>
              </div>
            )}

            {/* Message Body + Inline / Bottom Timestamp */}
            {isStructured ? (
              <>
                {renderedContent && (
                  <div className="text-[13px] sm:text-[13.5px] text-slate-900 min-w-0 text-left break-words [overflow-wrap:anywhere]">
                    {renderedContent}
                  </div>
                )}
                <div className="mt-1 flex items-center justify-end gap-1 text-[10px] select-none leading-none">
                  {receiptMeta}
                </div>
              </>
            ) : (
              <div className="flow-root text-[13px] sm:text-[13.5px] leading-snug break-words [overflow-wrap:anywhere]">
                {renderedContent && <span className="text-slate-900">{renderedContent}</span>}
                <span className="inline-flex items-center gap-1 float-right pl-3 pt-1 text-[10px] select-none shrink-0 leading-none">
                  {receiptMeta}
                </span>
              </div>
            )}

            {/* Message Context Menu Button */}
            <div
              data-message-menu
              className={`absolute top-1.5 right-1.5 ${isMenuOpen ? "z-50" : "z-10"}`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMenu(m._id);
                }}
                className={`p-0.5 rounded flex items-center justify-center cursor-pointer bg-transparent border-none transition-opacity opacity-70 md:opacity-0 md:group-hover:opacity-100 ${
                  isMenuOpen ? "!opacity-100" : ""
                } ${
                  isMe
                    ? "text-purple-700 hover:text-purple-950"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                title="Message Options"
              >
                <ChevronDown className="size-3.5" />
              </button>

              {isMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-transparent cursor-default"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseMenu();
                    }}
                    onTouchStart={(e) => {
                      e.stopPropagation();
                      onCloseMenu();
                    }}
                  />
                  <div
                    data-message-menu
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute right-0 ${
                      openUpwards
                        ? "bottom-full mb-1.5 origin-menu-bottom-right"
                        : "top-full mt-1.5 origin-menu-top-right"
                    } bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-50 w-44 text-xs text-slate-700 divide-y divide-slate-100`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onReply(m);
                        onCloseMenu();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-indigo-50 flex items-center gap-2 cursor-pointer text-slate-700 hover:text-indigo-700 font-semibold"
                    >
                      <CornerUpLeft className="size-3.5 text-indigo-600" />
                      <span>Reply</span>
                    </button>

                    {!m.isOptimistic && (
                      <button
                        type="button"
                        onClick={() => {
                          onTagAssign(m);
                          onCloseMenu();
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-indigo-50 flex items-center gap-2 cursor-pointer text-indigo-700 font-semibold"
                      >
                        <UserCheck className="size-3.5 text-indigo-600" />
                        <span>Tag / Assign Task</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onToggleReactBar(m._id);
                        onCloseMenu();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-700 font-semibold"
                    >
                      <Smile className="size-3.5 text-amber-500" />
                      <span>React</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onTogglePin(m);
                        onCloseMenu();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-amber-50/80 flex items-center gap-2 cursor-pointer text-slate-700 hover:text-amber-700 font-semibold"
                    >
                      {m.isPinned ? (
                        <>
                          <PinOff className="size-3.5 text-amber-600" />
                          <span>Unpin Message</span>
                        </>
                      ) : (
                        <>
                          <Pin className="size-3.5 text-amber-600" />
                          <span>Pin Message</span>
                        </>
                      )}
                    </button>

                    {m.message?.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          onCopy(m);
                          onCloseMenu();
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-700 font-semibold"
                      >
                        <Copy className="size-3.5 text-slate-500" />
                        <span>Copy Message</span>
                      </button>
                    )}

                    {isMe && !m.isOptimistic && (
                      isWithinEditWindow(m.createdAt) ? (
                        <button
                          type="button"
                          onClick={() => {
                            onEdit(m);
                            onCloseMenu();
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-800 font-semibold"
                        >
                          <Edit2 className="size-3.5 text-indigo-600" />
                          <span>Edit Message</span>
                        </button>
                      ) : (
                        <div
                          className="w-full px-3 py-2 text-left flex items-center gap-2 text-slate-400 font-medium cursor-not-allowed select-none"
                          title="Editing is only allowed within 30 minutes of sending"
                        >
                          <Edit2 className="size-3.5 text-slate-300" />
                          <span>Edit (30m expired)</span>
                        </div>
                      )
                    )}

                    {(isMe || currentUserRole === "ADMIN") && !m.isOptimistic && (
                      isWithinEditWindow(m.createdAt) ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDelete(m);
                            onCloseMenu();
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-rose-50 flex items-center gap-2 cursor-pointer text-rose-600 font-semibold"
                        >
                          <Trash2 className="size-3.5 text-rose-500" />
                          <span>Delete</span>
                        </button>
                      ) : (
                        <div
                          className="w-full px-3 py-2 text-left flex items-center gap-2 text-slate-400 font-medium cursor-not-allowed select-none"
                          title="Deleting is only allowed within 30 minutes of sending"
                        >
                          <Trash2 className="size-3.5 text-slate-300" />
                          <span>Delete (30m expired)</span>
                        </div>
                      )
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Reaction Count Badge */}
            {m.reactions && m.reactions.length > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleReactBar(isReacting ? null : m._id);
                }}
                className={`absolute -bottom-2.5 ${
                  isMe ? "right-2" : "left-2"
                } z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white border border-slate-200 shadow-2xs text-[11px] cursor-pointer hover:bg-slate-50 transition-colors select-none`}
                title={m.reactions.map((r) => `${r.userName || "User"}: ${r.emoji}`).join(", ")}
              >
                {Array.from(
                  m.reactions
                    .reduce((acc, r) => {
                      acc.set(r.emoji, (acc.get(r.emoji) || 0) + 1);
                      return acc;
                    }, new Map<string, number>())
                    .entries()
                ).map(([emoji, count]) => (
                  <span key={emoji} className="flex items-center gap-0.5 leading-none">
                    <span>{emoji}</span>
                    {count > 1 && (
                      <span className="text-[9.5px] font-bold text-slate-600">{count}</span>
                    )}
                  </span>
                ))}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export const ChatMessageBubble = React.memo(ChatMessageBubbleComponent);
