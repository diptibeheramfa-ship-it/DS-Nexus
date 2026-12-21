export interface TaskHistoryItem {
  action: string;
  fromStatus?: string;
  toStatus?: string;
  changedBy?: {
    userId?: string | null;
    name?: string;
    role?: string;
  };
  timestamp: string;
  note?: string;
}

export interface TaskItem {
  _id: string;
  title: string;
  description: string;
  typeOfWork: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  priority: "HIGH" | "MEDIUM" | "NORMAL";
  assignedTo: {
    userId?: string | null;
    name: string;
    role?: string;
    email?: string;
    department?: string;
  };
  assignedBy?: {
    userId?: string | null;
    name: string;
    role?: string;
  };
  chatMessageId?: string | null;
  dueDate?: string | null;
  order: number;
  startedAt?: string | null;
  completedAt?: string | null;
  history?: TaskHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface StakeholderUser {
  userId: string;
  employeeId?: string;
  name: string;
  role: string;
  position?: string;
  department?: string;
  email?: string;
  employeeCode?: string;
}

export const TYPE_OF_WORK_STYLES: Record<
  string,
  {
    label: string;
    icon: string;
    badgeBg: string;
    textColor: string;
    borderColor: string;
    pillBg: string;
    ringColor: string;
  }
> = {
  transaction: {
    label: "Transaction",
    icon: "CreditCard",
    badgeBg: "bg-amber-50 text-amber-800 border-amber-300",
    textColor: "text-amber-800",
    borderColor: "border-amber-300",
    pillBg: "bg-amber-500/10 text-amber-800 border-amber-300 hover:bg-amber-500/20",
    ringColor: "ring-amber-500",
  },
  portfolioReview: {
    label: "Portfolio Review",
    icon: "BarChart3",
    badgeBg: "bg-blue-50 text-blue-800 border-blue-300",
    textColor: "text-blue-800",
    borderColor: "border-blue-300",
    pillBg: "bg-blue-500/10 text-blue-800 border-blue-300 hover:bg-blue-500/20",
    ringColor: "ring-blue-500",
  },
  valueAddedServices: {
    label: "Value Added Services",
    icon: "Star",
    badgeBg: "bg-violet-50 text-violet-800 border-violet-300",
    textColor: "text-violet-800",
    borderColor: "border-violet-300",
    pillBg: "bg-violet-500/10 text-violet-800 border-violet-300 hover:bg-violet-500/20",
    ringColor: "ring-violet-500",
  },
  productivity: {
    label: "Productivity",
    icon: "Zap",
    badgeBg: "bg-cyan-50 text-cyan-800 border-cyan-300",
    textColor: "text-cyan-800",
    borderColor: "border-cyan-300",
    pillBg: "bg-cyan-500/10 text-cyan-800 border-cyan-300 hover:bg-cyan-500/20",
    ringColor: "ring-cyan-500",
  },
  newBusinessAdded: {
    label: "New Business Added",
    icon: "Rocket",
    badgeBg: "bg-emerald-50 text-emerald-800 border-emerald-300",
    textColor: "text-emerald-800",
    borderColor: "border-emerald-300",
    pillBg: "bg-emerald-500/10 text-emerald-800 border-emerald-300 hover:bg-emerald-500/20",
    ringColor: "ring-emerald-500",
  },
  newClientAddition: {
    label: "New Client Addition",
    icon: "UserPlus",
    badgeBg: "bg-indigo-50 text-indigo-800 border-indigo-300",
    textColor: "text-indigo-800",
    borderColor: "border-indigo-300",
    pillBg: "bg-indigo-500/10 text-indigo-800 border-indigo-300 hover:bg-indigo-500/20",
    ringColor: "ring-indigo-500",
  },
  clientEngagement: {
    label: "Client Engagement",
    icon: "Users",
    badgeBg: "bg-rose-50 text-rose-800 border-rose-300",
    textColor: "text-rose-800",
    borderColor: "border-rose-300",
    pillBg: "bg-rose-500/10 text-rose-800 border-rose-300 hover:bg-rose-500/20",
    ringColor: "ring-rose-500",
  },
  otherJobs: {
    label: "Other Jobs",
    icon: "Pin",
    badgeBg: "bg-slate-100 text-slate-800 border-slate-300",
    textColor: "text-slate-800",
    borderColor: "border-slate-300",
    pillBg: "bg-slate-500/10 text-slate-800 border-slate-300 hover:bg-slate-500/20",
    ringColor: "ring-slate-500",
  },
  general: {
    label: "General Operations",
    icon: "Briefcase",
    badgeBg: "bg-teal-50 text-teal-800 border-teal-300",
    textColor: "text-teal-800",
    borderColor: "border-teal-300",
    pillBg: "bg-teal-500/10 text-teal-800 border-teal-300 hover:bg-teal-500/20",
    ringColor: "ring-teal-500",
  },
};

export const STATUS_COLUMNS = [
  {
    id: "PENDING" as const,
    label: "Pending",
    subtitle: "Awaiting action or start",
    headerBg: "bg-amber-50 text-amber-900 border-amber-300",
    containerBg: "bg-amber-50/40 border-amber-200/80",
    dropHighlight: "ring-2 ring-amber-400 bg-amber-100/40 border-amber-400",
    dotColor: "bg-amber-500",
    badgeColor: "bg-amber-200/70 text-amber-900",
  },
  {
    id: "IN_PROGRESS" as const,
    label: "On Progress",
    subtitle: "Actively being worked on",
    headerBg: "bg-blue-50 text-blue-900 border-blue-300",
    containerBg: "bg-blue-50/40 border-blue-200/80",
    dropHighlight: "ring-2 ring-blue-400 bg-blue-100/40 border-blue-400",
    dotColor: "bg-blue-600",
    badgeColor: "bg-blue-200/70 text-blue-900",
  },
  {
    id: "COMPLETED" as const,
    label: "Completed",
    subtitle: "Finished & verified",
    headerBg: "bg-emerald-100/90 text-emerald-900 border-emerald-300",
    containerBg: "bg-emerald-50/30 border-emerald-200/90",
    dropHighlight: "ring-2 ring-emerald-400 bg-emerald-100/40 border-emerald-400",
    dotColor: "bg-emerald-600",
    badgeColor: "bg-emerald-200/70 text-emerald-900",
  },
];

export const formatTaskTimeIST = (dateStr?: string | null): string => {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

export const formatTaskDuration = (startStr?: string | null, endStr?: string | null): string | null => {
  if (!startStr || !endStr) return null;
  const start = new Date(startStr).getTime();
  const end = new Date(endStr).getTime();
  if (isNaN(start) || isNaN(end) || end < start) return null;

  const totalMins = Math.round((end - start) / 60000);
  if (totalMins < 1) return "<1m";
  const days = Math.floor(totalMins / 1440);
  const hrs = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;

  if (days > 0) return hrs > 0 ? `${days}d ${hrs}h` : `${days}d`;
  if (hrs > 0) return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  return `${mins}m`;
};

export interface TaskLifecycleTimes {
  assignedAt: string;
  pendingAt: string;
  reopenedPendingAt: string | null;
  inProgressAt: string | null;
  completedAt: string | null;
}

export const getTaskLifecycleTimes = (task: TaskItem): TaskLifecycleTimes => {
  const history = Array.isArray(task.history) ? task.history : [];

  const createdEvent = history.find(
    (h) => h.action === "CREATED" || h.action === "ASSIGNED_IN_CHAT" || h.toStatus === "PENDING"
  );
  const pendingAt = task.createdAt || createdEvent?.timestamp || "";

  const statusChangePendingEvents = history.filter(
    (h) => h.action === "STATUS_CHANGE" && h.toStatus === "PENDING"
  );
  const reopenedPendingAt =
    statusChangePendingEvents.length > 0
      ? statusChangePendingEvents[statusChangePendingEvents.length - 1].timestamp
      : null;

  const inProgressEvents = history.filter((h) => h.toStatus === "IN_PROGRESS");
  const latestInProgressFromHistory =
    inProgressEvents.length > 0 ? inProgressEvents[inProgressEvents.length - 1].timestamp : null;
  const inProgressAt = task.startedAt || latestInProgressFromHistory || null;

  const completedEvents = history.filter((h) => h.toStatus === "COMPLETED");
  const latestCompletedFromHistory =
    completedEvents.length > 0 ? completedEvents[completedEvents.length - 1].timestamp : null;
  const completedAt =
    task.status === "COMPLETED"
      ? task.completedAt || latestCompletedFromHistory || task.updatedAt || null
      : task.completedAt || latestCompletedFromHistory || null;

  return {
    assignedAt: task.createdAt,
    pendingAt,
    reopenedPendingAt,
    inProgressAt,
    completedAt,
  };
};
