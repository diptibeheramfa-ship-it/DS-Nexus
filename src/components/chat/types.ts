export interface ChatMessageAttachment {
  type: "image" | "file" | "audio" | "contact";
  url: string;
  name?: string;
  size?: number;
  mimeType?: string;
  duration?: number; // In seconds for voice recordings
  contactData?: {
    name: string;
    phone?: string;
    email?: string;
    role?: string;
    department?: string;
  };
}

export interface ChatMessageMention {
  userId?: string;
  name: string;
  isAll?: boolean;
}

export interface ChatAssignedJob {
  userId?: string | null;
  name: string;
  role?: string;
  assignedAt?: string;
}

export interface ChatMessageReaction {
  emoji: string;
  userId: string;
  userName?: string;
  createdAt?: string;
}

export interface ChatReplyTo {
  messageId: string;
  senderName: string;
  senderId?: string;
  message?: string;
  hasAttachment?: boolean;
  attachmentType?: string;
}

export interface ChatMessageItem {
  _id: string;
  senderId: string;
  senderName: string;
  senderRole: "ADMIN" | "EMPLOYEE";
  senderEmail?: string;
  senderDepartment?: string;
  conversationId: string;
  channel: string;
  recipientId?: string | null;
  message: string;
  tag: string;
  jobCategory?: string | null;
  attachments?: ChatMessageAttachment[];
  mentions?: ChatMessageMention[];
  assignedTo?: ChatAssignedJob | null;
  replyTo?: ChatReplyTo | null;
  isEdited?: boolean;
  editedAt?: string;
  isPinned?: boolean;
  pinnedAt?: string | null;
  pinnedBy?: string | null;
  pinnedByName?: string;
  reactions?: ChatMessageReaction[];
  readBy: Array<{ userId: string; readAt: string }>;
  createdAt: string;
  updatedAt?: string;
  isDeleted?: boolean;
  deletedBy?: string | null;
  deletedByName?: string;
  deletedAt?: string | null;
  isOptimistic?: boolean;
}

export interface StakeholderMember {
  userId: string;
  name: string;
  email: string;
  role: "ADMIN" | "EMPLOYEE";
  position: string;
  department: string;
  employeeCode: string;
  isOnline: boolean;
}

export const MESSAGE_EDIT_TIME_LIMIT_MS = 30 * 60 * 1000;

export const isWithinEditWindow = (createdAt?: string | null): boolean => {
  if (!createdAt) return false;
  const elapsedMs = Date.now() - new Date(createdAt).getTime();
  return Number.isFinite(elapsedMs) && elapsedMs >= 0 && elapsedMs <= MESSAGE_EDIT_TIME_LIMIT_MS;
};

export const DISCUSSION_TAGS = [
  { id: "general", label: "General", icon: "MessageCircle", color: "bg-slate-100 text-slate-700 border-slate-200" },
  { id: "announcement", label: "Announcement", icon: "Pin", color: "bg-amber-50 text-amber-800 border-amber-200" },
  { id: "discussion", label: "Discussion", icon: "Lightbulb", color: "bg-blue-50 text-blue-800 border-blue-200" },
  { id: "action_item", label: "Action Item", icon: "Zap", color: "bg-rose-50 text-rose-800 border-rose-200" },
  { id: "query", label: "Query", icon: "HelpCircle", color: "bg-sky-50 text-sky-800 border-sky-200" },
];

export const QUICK_EMOJIS = ["👍", "👏", "🎯", "💼", "✅", "📌", "🚀", "💡", "🤝", "🙏", "❤️", "🔥"];

export interface JobCategoryItem {
  id: string;
  tag: string;
  label: string;
  icon: string;
  description: string;
}

export const JOB_CATEGORIES: JobCategoryItem[] = [
  { id: "transaction", tag: "/transaction", label: "Transaction", icon: "CreditCard", description: "Mutual funds, equity or financial transactions" },
  { id: "portfolioReview", tag: "/portfolioReview", label: "Portfolio Review", icon: "BarChart3", description: "Client portfolio analysis and reporting" },
  { id: "otherJobs", tag: "/otherJobs", label: "Other Jobs", icon: "Pin", description: "General operational & administrative duties" },
  { id: "valueAddedServices", tag: "/valueAddedServices", label: "Value Added Services", icon: "Star", description: "Client advisory, consulting & premium support" },
  { id: "productivity", tag: "/productivity", label: "Productivity", icon: "Zap", description: "Process efficiency, workflow & performance task" },
  { id: "newBusinessAdded", tag: "/newBusinessAdded", label: "New Business Added", icon: "Rocket", description: "New client conversion, lead closing & onboarding" },
  { id: "newClientAddition", tag: "/newClientAddition", label: "New Client Addition", icon: "UserPlus", description: "New client acquisition, account opening & KYC setup" },
  { id: "clientEngagement", tag: "/clientEngagement", label: "Client Engagement", icon: "Users", description: "Client follow-ups, relationship calls & retention" },
];
