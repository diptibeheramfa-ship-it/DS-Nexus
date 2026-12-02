import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  KanbanSquare,
  Clock,
  PlayCircle,
  CheckCircle2,
  Plus,
  Search,
  RefreshCw,
  MessageSquare,
  Calendar,
  AlertCircle,
  ArrowLeft,
  Check,
  Briefcase,
  Layers,
  X,
  Loader2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../../context/useAuth";
import toast from "react-hot-toast";
import { getApiErrorMessage } from "../utils/errorUtils";
import { JOB_CATEGORIES } from "../components/chat/types";
import { playAlertSound } from "../hooks/useAdminNotifications";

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
  createdAt: string;
  updatedAt: string;
}

export interface StakeholderUser {
  userId: string;
  name: string;
  role: string;
  department?: string;
  email?: string;
}

// Distinct visual color configuration for each Type of Work
const TYPE_OF_WORK_STYLES: Record<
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
    icon: "💳",
    badgeBg: "bg-amber-100 text-amber-800 border-amber-300",
    textColor: "text-amber-800",
    borderColor: "border-amber-300",
    pillBg: "bg-amber-500/10 text-amber-800 border-amber-300 hover:bg-amber-500/20",
    ringColor: "ring-amber-500",
  },
  portfolioReview: {
    label: "Portfolio Review",
    icon: "📊",
    badgeBg: "bg-indigo-100 text-indigo-800 border-indigo-300",
    textColor: "text-indigo-800",
    borderColor: "border-indigo-300",
    pillBg: "bg-indigo-500/10 text-indigo-800 border-indigo-300 hover:bg-indigo-500/20",
    ringColor: "ring-indigo-500",
  },
  valueAddedServices: {
    label: "Value Added Services",
    icon: "⭐",
    badgeBg: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300",
    textColor: "text-fuchsia-800",
    borderColor: "border-fuchsia-300",
    pillBg: "bg-fuchsia-500/10 text-fuchsia-800 border-fuchsia-300 hover:bg-fuchsia-500/20",
    ringColor: "ring-fuchsia-500",
  },
  productivity: {
    label: "Productivity",
    icon: "⚡",
    badgeBg: "bg-sky-100 text-sky-800 border-sky-300",
    textColor: "text-sky-800",
    borderColor: "border-sky-300",
    pillBg: "bg-sky-500/10 text-sky-800 border-sky-300 hover:bg-sky-500/20",
    ringColor: "ring-sky-500",
  },
  newBusinessAdded: {
    label: "New Business Added",
    icon: "🚀",
    badgeBg: "bg-emerald-100 text-emerald-800 border-emerald-300",
    textColor: "text-emerald-800",
    borderColor: "border-emerald-300",
    pillBg: "bg-emerald-500/10 text-emerald-800 border-emerald-300 hover:bg-emerald-500/20",
    ringColor: "ring-emerald-500",
  },
  otherJobs: {
    label: "Other Jobs",
    icon: "📌",
    badgeBg: "bg-slate-100 text-slate-800 border-slate-300",
    textColor: "text-slate-800",
    borderColor: "border-slate-300",
    pillBg: "bg-slate-500/10 text-slate-800 border-slate-300 hover:bg-slate-500/20",
    ringColor: "ring-slate-500",
  },
  general: {
    label: "General Operations",
    icon: "💼",
    badgeBg: "bg-blue-100 text-blue-800 border-blue-300",
    textColor: "text-blue-800",
    borderColor: "border-blue-300",
    pillBg: "bg-blue-500/10 text-blue-800 border-blue-300 hover:bg-blue-500/20",
    ringColor: "ring-blue-500",
  },
};

// Distinct visual sections / columns styling configuration
const STATUS_COLUMNS = [
  {
    id: "PENDING",
    label: "Pending",
    subtitle: "Awaiting action or start",
    icon: Clock,
    headerBg: "bg-amber-100/90 text-amber-900 border-amber-300",
    containerBg: "bg-amber-50/30 border-amber-200/90",
    dropHighlight: "ring-2 ring-amber-400 bg-amber-100/40 border-amber-400",
    dotColor: "bg-amber-500",
    badgeColor: "bg-amber-200/70 text-amber-900",
  },
  {
    id: "IN_PROGRESS",
    label: "On Progress",
    subtitle: "Actively being worked on",
    icon: PlayCircle,
    headerBg: "bg-indigo-100/90 text-indigo-900 border-indigo-300",
    containerBg: "bg-indigo-50/30 border-indigo-200/90",
    dropHighlight: "ring-2 ring-indigo-400 bg-indigo-100/40 border-indigo-400",
    dotColor: "bg-indigo-600",
    badgeColor: "bg-indigo-200/70 text-indigo-900",
  },
  {
    id: "COMPLETED",
    label: "Completed",
    subtitle: "Finished & verified",
    icon: CheckCircle2,
    headerBg: "bg-emerald-100/90 text-emerald-900 border-emerald-300",
    containerBg: "bg-emerald-50/30 border-emerald-200/90",
    dropHighlight: "ring-2 ring-emerald-400 bg-emerald-100/40 border-emerald-400",
    dotColor: "bg-emerald-600",
    badgeColor: "bg-emerald-200/70 text-emerald-900",
  },
] as const;

export const TaskBoard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const currentUserId = user?.userId || user?._id || user?.id;

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stakeholders, setStakeholders] = useState<StakeholderUser[]>([]);

  // Filtering & View state
  const [selectedTypeOfWork, setSelectedTypeOfWork] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterAssignee, setFilterAssignee] = useState<"ALL" | "ME" | string>("ALL");
  const [viewMode, setViewMode] = useState<"COLUMNS" | "SWIMLANES">("COLUMNS");

  // Drag and Drop state
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [activeDropZone, setActiveDropZone] = useState<string | null>(null);

  // Create Task Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [newTaskTypeOfWork, setNewTaskTypeOfWork] = useState("transaction");
  const [newTaskAssigneeId, setNewTaskAssigneeId] = useState("");
  const [newTaskDueDate, setNewTaskDueDate] = useState("");
  const [creatingTask, setCreatingTask] = useState(false);

  // Track previous pending task IDs to sound high-priority alert on new task arrival
  const prevPendingIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDoneRef = useRef(false);

  // Fetch all tasks from backend
  const fetchTasks = useCallback(
    async (isBackground = false) => {
      try {
        if (!isBackground) setRefreshing(true);
        const res = await api.get("/tasks");
        if (res.data?.success) {
          const fetchedTasks: TaskItem[] = res.data.tasks || [];
          setTasks(fetchedTasks);

          // Check if any new pending task has arrived to trigger High Priority alert
          const currentPendingIds = new Set(
            fetchedTasks.filter((t) => t.status === "PENDING").map((t) => t._id)
          );

          if (initialLoadDoneRef.current) {
            const hasNewPending = [...currentPendingIds].some(
              (id) => !prevPendingIdsRef.current.has(id)
            );
            if (hasNewPending) {
              // High priority chime and toast
              playAlertSound("PRIORITY");
              toast.custom(
                (t) => (
                  <div
                    className={`${
                      t.visible ? "animate-enter" : "animate-leave"
                    } max-w-md w-full bg-amber-500 text-white shadow-xl rounded-2xl pointer-events-auto flex items-center p-3.5 gap-3 border border-amber-600`}
                  >
                    <div className="p-2 bg-white/20 rounded-xl">
                      <AlertCircle className="size-5 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-black uppercase tracking-wider text-amber-100">
                        🚨 High Priority Task Assigned
                      </p>
                      <p className="text-sm font-semibold truncate">
                        New work arrived in Pending column
                      </p>
                    </div>
                    <button
                      onClick={() => toast.dismiss(t.id)}
                      className="p-1 hover:bg-white/20 rounded-lg text-white/80"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ),
                { duration: 5000 }
              );
            }
          } else {
            initialLoadDoneRef.current = true;
          }
          prevPendingIdsRef.current = currentPendingIds;
        }
      } catch {
        if (!isBackground) toast.error("Failed to load tasks");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  // Fetch stakeholders for assignment dropdown
  const fetchStakeholders = useCallback(async () => {
    try {
      const res = await api.get("/chat/group");
      if (res.data?.success && Array.isArray(res.data.members)) {
        setStakeholders(
          res.data.members.map((m: StakeholderUser) => ({
            userId: m.userId,
            name: m.name,
            role: m.role,
            department: m.department,
            email: m.email,
          }))
        );
      }
    } catch {
      // Non-fatal fallback
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void fetchTasks();
      void fetchStakeholders();
    });

    // Auto-poll every 8 seconds for real-time task board surveillance
    const pollInterval = setInterval(() => {
      fetchTasks(true);
    }, 8000);

    return () => clearInterval(pollInterval);
  }, [fetchTasks, fetchStakeholders]);

  // Status counters
  const metrics = useMemo(() => {
    return {
      total: tasks.length,
      pending: tasks.filter((t) => t.status === "PENDING").length,
      inProgress: tasks.filter((t) => t.status === "IN_PROGRESS").length,
      completed: tasks.filter((t) => t.status === "COMPLETED").length,
      byType: tasks.reduce((acc, t) => {
        const type = t.typeOfWork || "otherJobs";
        acc[type] = (acc[type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }, [tasks]);

  // Filtered task items
  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      // 1. Type of work filter
      if (selectedTypeOfWork !== "ALL" && task.typeOfWork !== selectedTypeOfWork) {
        return false;
      }

      // 2. Assignee filter
      if (filterAssignee === "ME") {
        if (String(task.assignedTo?.userId) !== String(currentUserId)) {
          return false;
        }
      } else if (filterAssignee !== "ALL") {
        if (String(task.assignedTo?.userId) !== String(filterAssignee)) {
          return false;
        }
      }

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const inTitle = task.title.toLowerCase().includes(q);
        const inDesc = task.description.toLowerCase().includes(q);
        const inAssignee = task.assignedTo?.name?.toLowerCase().includes(q);
        const inType = (TYPE_OF_WORK_STYLES[task.typeOfWork]?.label || task.typeOfWork)
          .toLowerCase()
          .includes(q);
        if (!inTitle && !inDesc && !inAssignee && !inType) return false;
      }

      return true;
    });
  }, [tasks, selectedTypeOfWork, filterAssignee, searchQuery, currentUserId]);

  // Update task status (for drag-and-drop or button clicks)
  const handleMoveTaskStatus = async (
    taskId: string,
    newStatus: "PENDING" | "IN_PROGRESS" | "COMPLETED"
  ) => {
    const targetTask = tasks.find((t) => t._id === taskId);
    if (!targetTask || targetTask.status === newStatus) return;

    // Optimistic UI update
    const previousTasks = [...tasks];
    setTasks((prev) =>
      prev.map((t) => (t._id === taskId ? { ...t, status: newStatus } : t))
    );

    try {
      const res = await api.patch(`/tasks/${taskId}/status`, { status: newStatus });
      if (res.data?.success) {
        toast.success(`Task moved to ${newStatus.replace("_", " ")}`);
        // If moved to completed, play soft confirmation
        if (newStatus === "COMPLETED") {
          playAlertSound("NORMAL");
        }
      } else {
        setTasks(previousTasks);
        toast.error("Failed to move task");
      }
    } catch {
      setTasks(previousTasks);
      toast.error("Failed to move task");
    }
  };

  // Drag-and-drop handlers
  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.setData("text/plain", taskId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, statusId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (activeDropZone !== statusId) {
      setActiveDropZone(statusId);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (e: React.DragEvent, targetStatus: "PENDING" | "IN_PROGRESS" | "COMPLETED") => {
    e.preventDefault();
    setActiveDropZone(null);
    const taskId = e.dataTransfer.getData("text/plain") || draggedTaskId;
    setDraggedTaskId(null);

    if (taskId) {
      await handleMoveTaskStatus(taskId, targetStatus);
    }
  };

  // Handle task creation
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) {
      toast.error("Please enter a task title");
      return;
    }

    const assignee = stakeholders.find((s) => s.userId === newTaskAssigneeId);
    if (!assignee) {
      toast.error("Please select an assignee");
      return;
    }

    try {
      setCreatingTask(true);
      const res = await api.post("/tasks", {
        title: newTaskTitle.trim(),
        description: newTaskDescription.trim(),
        typeOfWork: newTaskTypeOfWork,
        status: "PENDING",
        priority: "HIGH",
        assignedTo: {
          userId: assignee.userId,
          name: assignee.name,
          role: assignee.role,
          department: assignee.department || "",
          email: assignee.email || "",
        },
        dueDate: newTaskDueDate || null,
      });

      if (res.data?.success) {
        toast.success("Task created in Pending column with High Priority!");
        setTasks((prev) => [res.data.task, ...prev]);
        setIsCreateModalOpen(false);
        setNewTaskTitle("");
        setNewTaskDescription("");
        setNewTaskDueDate("");
      } else {
        toast.error(res.data?.message || "Failed to create task");
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to create task"));
    } finally {
      setCreatingTask(false);
    }
  };

  // Render an individual Task Card
  const renderTaskCard = (task: TaskItem) => {
    const typeStyle =
      TYPE_OF_WORK_STYLES[task.typeOfWork] || TYPE_OF_WORK_STYLES.otherJobs;
    const isMine = String(task.assignedTo?.userId) === String(currentUserId);
    const isBeingDragged = draggedTaskId === task._id;

    return (
      <div
        key={task._id}
        draggable
        onDragStart={(e) => handleDragStart(e, task._id)}
        onDragEnd={() => setDraggedTaskId(null)}
        className={`bg-white rounded-2xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md transition-all duration-150 cursor-grab active:cursor-grabbing flex flex-col gap-3 group relative select-none ${
          isBeingDragged ? "opacity-40 scale-98 border-dashed border-indigo-400" : ""
        } ${isMine ? "ring-1 ring-indigo-500/20" : ""}`}
      >
        {/* Header: Type of Work Tag + High Priority Badge */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.8 rounded-full text-[11px] font-bold border shadow-2xs ${typeStyle.badgeBg}`}
          >
            <span>{typeStyle.icon}</span>
            <span>{typeStyle.label}</span>
          </span>

          <div className="flex items-center gap-1.5">
            {task.priority === "HIGH" && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 animate-pulse">
                <span>🚨</span> High
              </span>
            )}
            {task.chatMessageId && (
              <button
                type="button"
                onClick={() => navigate("/chat")}
                title="Created from Team Chat message"
                className="p-1 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <MessageSquare className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Task Title & Description */}
        <div>
          <h4 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
            {task.title}
          </h4>
          {task.description && task.description !== task.title && (
            <p className="text-xs text-slate-500 mt-1 line-clamp-3 leading-relaxed">
              {task.description}
            </p>
          )}
        </div>

        {/* Metadata Footer: Assignee & Creation Info */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
          {/* Assignee Avatar & Name */}
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`size-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                isMine
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              {task.assignedTo?.name
                ? task.assignedTo.name.slice(0, 2).toUpperCase()
                : "U"}
            </div>
            <div className="truncate">
              <span className="font-semibold text-slate-800 truncate block">
                {task.assignedTo?.name}
                {isMine && (
                  <span className="text-[10px] text-indigo-600 ml-1 font-bold">
                    (You)
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Due date if provided */}
          {task.dueDate && (
            <div className="flex items-center gap-1 text-[11px] text-slate-400 shrink-0">
              <Calendar className="size-3" />
              <span>{new Date(task.dueDate).toLocaleDateString()}</span>
            </div>
          )}
        </div>

        {/* One-Click Quick Movement Action Bar (100% Mobile & Touch Friendly) */}
        <div className="pt-1.5 flex items-center justify-between gap-1 border-t border-slate-100/80">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
            Quick Move:
          </span>

          <div className="flex items-center gap-1">
            {task.status !== "PENDING" && (
              <button
                type="button"
                onClick={() => handleMoveTaskStatus(task._id, "PENDING")}
                title="Move back to Pending"
                className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="size-2.5" /> Pending
              </button>
            )}

            {task.status !== "IN_PROGRESS" && (
              <button
                type="button"
                onClick={() => handleMoveTaskStatus(task._id, "IN_PROGRESS")}
                title="Move to On Progress"
                className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border border-indigo-200 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <PlayCircle className="size-2.5" /> Start
              </button>
            )}

            {task.status !== "COMPLETED" && (
              <button
                type="button"
                onClick={() => handleMoveTaskStatus(task._id, "COMPLETED")}
                title="Mark as Completed"
                className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Check className="size-2.5" /> Done
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-16 animate-in fade-in duration-200">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="size-11 sm:size-12 rounded-2xl bg-linear-to-tr from-indigo-600 to-indigo-700 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0">
            <KanbanSquare className="size-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Dojo
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                Live Kanban
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Surveillance & execution of team chat work assignments across departments
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate("/chat")}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all flex items-center gap-2 cursor-pointer shadow-2xs"
          >
            <MessageSquare className="size-4 text-emerald-600" />
            <span>Open Team Chat</span>
          </button>

          <button
            type="button"
            onClick={() => fetchTasks(false)}
            disabled={refreshing}
            className="p-2 rounded-xl text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all cursor-pointer shadow-2xs"
            title="Refresh Tasks"
          >
            <RefreshCw className={`size-4 ${refreshing ? "animate-spin text-indigo-600" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm shadow-indigo-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="size-4" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* 2. Top Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Total Tasks
            </span>
            <div className="text-2xl font-black text-slate-900 mt-0.5">
              {metrics.total}
            </div>
          </div>
          <div className="size-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <Layers className="size-5" />
          </div>
        </div>

        {/* Pending Card (Amber) */}
        <div className="bg-white p-4 rounded-2xl border border-amber-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                Pending
              </span>
              <span className="size-2 rounded-full bg-amber-500 animate-ping" />
            </div>
            <div className="text-2xl font-black text-amber-700 mt-0.5">
              {metrics.pending}
            </div>
          </div>
          <div className="size-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
            <Clock className="size-5" />
          </div>
        </div>

        {/* On Progress Card (Indigo) */}
        <div className="bg-white p-4 rounded-2xl border border-indigo-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-indigo-800 uppercase tracking-wider">
                On Progress
              </span>
              <span className="size-2 rounded-full bg-indigo-600" />
            </div>
            <div className="text-2xl font-black text-indigo-700 mt-0.5">
              {metrics.inProgress}
            </div>
          </div>
          <div className="size-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center border border-indigo-200">
            <PlayCircle className="size-5" />
          </div>
        </div>

        {/* Completed Card (Emerald) */}
        <div className="bg-white p-4 rounded-2xl border border-emerald-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
              Completed
            </span>
            <div className="text-2xl font-black text-emerald-700 mt-0.5">
              {metrics.completed}
            </div>
          </div>
          <div className="size-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200">
            <CheckCircle2 className="size-5" />
          </div>
        </div>
      </div>

      {/* 3. TYPE OF WORK SECTION & FILTERS (With distinct color codes) */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Briefcase className="size-4 text-indigo-600" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Type of Work Sections & Color Codes
            </h3>
          </div>

          {/* View Mode Toggle: Classic Columns vs Group by Work Type */}
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl self-start sm:self-auto border border-slate-200/60">
            <button
              type="button"
              onClick={() => setViewMode("COLUMNS")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === "COLUMNS"
                  ? "bg-white text-indigo-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Columns View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("SWIMLANES")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === "SWIMLANES"
                  ? "bg-white text-indigo-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Group by Work Type
            </button>
          </div>
        </div>

        {/* Color-Coded Type of Work Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedTypeOfWork("ALL")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer border ${
              selectedTypeOfWork === "ALL"
                ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/70"
            }`}
          >
            All Works ({metrics.total})
          </button>

          {JOB_CATEGORIES.map((cat) => {
            const style = TYPE_OF_WORK_STYLES[cat.id] || TYPE_OF_WORK_STYLES.otherJobs;
            const count = metrics.byType[cat.id] || 0;
            const isSelected = selectedTypeOfWork === cat.id;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedTypeOfWork(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 border shadow-2xs ${
                  isSelected
                    ? `${style.badgeBg} ring-2 ${style.ringColor} shadow-sm font-black`
                    : `${style.pillBg}`
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-white/70">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Assignee Filters Row */}
        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-center gap-2.5">
          {/* Search Box */}
          <div className="relative w-full sm:flex-1">
            <Search className="size-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, description, or stakeholder name..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 text-slate-800 placeholder-slate-400"
            />
          </div>

          {/* Assignee Filter Dropdown */}
          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <span className="text-xs text-slate-500 font-semibold shrink-0">
              Assignee:
            </span>
            <select
              value={filterAssignee}
              onChange={(e) => setFilterAssignee(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-50 border border-slate-200 text-slate-700 cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 shadow-2xs"
            >
              <option value="ALL">All Stakeholders</option>
              <option value="ME">Assigned to Me</option>
              {stakeholders.map((s) => (
                <option key={s.userId} value={s.userId}>
                  {s.name} ({s.department || s.role})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 4. MAIN KANBAN BOARD VIEW */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-8 text-indigo-600 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">
            Loading Dojo & live assignments...
          </p>
        </div>
      ) : viewMode === "COLUMNS" ? (
        /* Classic 3-Column Kanban Board */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4.5">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            const isDropActive = activeDropZone === col.id;

            return (
              <div
                key={col.id}
                onDragOver={(e) => handleDragOver(e, col.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, col.id)}
                className={`rounded-2xl border p-3.5 flex flex-col gap-3 min-h-[500px] transition-all duration-200 ${
                  col.containerBg
                } ${isDropActive ? col.dropHighlight : ""}`}
              >
                {/* Column Header with Distinct Color Code */}
                <div
                  className={`px-3 py-2.5 rounded-xl border flex items-center justify-between shadow-2xs ${col.headerBg}`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`size-2.5 rounded-full ${col.dotColor}`} />
                    <span className="text-xs font-black uppercase tracking-wider">
                      {col.label}
                    </span>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${col.badgeColor}`}
                  >
                    {colTasks.length}
                  </span>
                </div>

                {/* Task List / Drop Zone */}
                <div className="flex-1 flex flex-col gap-3">
                  {colTasks.length === 0 ? (
                    <div className="h-40 border border-dashed border-slate-300/70 rounded-xl flex flex-col items-center justify-center p-4 text-center">
                      <col.icon className="size-6 text-slate-400 mb-1" />
                      <p className="text-xs font-semibold text-slate-500">
                        No {col.label.toLowerCase()} tasks
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Drag cards here or assign from Team Chat
                      </p>
                    </div>
                  ) : (
                    colTasks.map((task) => renderTaskCard(task))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Group by Type of Work (Swimlanes View) */
        <div className="space-y-6">
          {JOB_CATEGORIES.filter((cat) => {
            if (selectedTypeOfWork !== "ALL") return cat.id === selectedTypeOfWork;
            return true;
          }).map((cat) => {
            const catStyle =
              TYPE_OF_WORK_STYLES[cat.id] || TYPE_OF_WORK_STYLES.otherJobs;
            const catTasks = filteredTasks.filter((t) => t.typeOfWork === cat.id);

            return (
              <div
                key={cat.id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
              >
                {/* Swimlane Section Header with Distinct Color Code */}
                <div
                  className={`p-3.5 border-b flex items-center justify-between ${catStyle.badgeBg}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">{cat.icon}</span>
                    <h3 className="text-sm font-black tracking-tight">
                      {cat.label} Section
                    </h3>
                    <span className="text-xs font-semibold opacity-75">
                      • {cat.description}
                    </span>
                  </div>

                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white/70 shadow-2xs">
                    {catTasks.length} Tasks
                  </span>
                </div>

                {/* 3 Status Sub-Columns for this Type of Work */}
                <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/40">
                  {STATUS_COLUMNS.map((col) => {
                    const subColTasks = catTasks.filter((t) => t.status === col.id);

                    return (
                      <div
                        key={col.id}
                        onDragOver={(e) => handleDragOver(e, col.id)}
                        onDrop={(e) => handleDrop(e, col.id)}
                        className={`rounded-xl border p-3 flex flex-col gap-2.5 min-h-[220px] ${col.containerBg}`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-slate-700 px-1">
                          <span className="flex items-center gap-1.5">
                            <span className={`size-2 rounded-full ${col.dotColor}`} />
                            {col.label}
                          </span>
                          <span className="text-slate-400 font-mono">
                            {subColTasks.length}
                          </span>
                        </div>

                        <div className="flex-1 flex flex-col gap-2.5">
                          {subColTasks.length === 0 ? (
                            <div className="h-24 border border-dashed border-slate-300/60 rounded-lg flex items-center justify-center text-[11px] text-slate-400">
                              Empty
                            </div>
                          ) : (
                            subColTasks.map((task) => renderTaskCard(task))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. CREATE TASK MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  <KanbanSquare className="size-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Create New Task
                  </h3>
                  <p className="text-xs text-slate-500">
                    Will appear in Pending column with High Priority alert
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateTask} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="e.g., Prepare portfolio report for Sharma holdings"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Description / Notes
                </label>
                <textarea
                  rows={3}
                  value={newTaskDescription}
                  onChange={(e) => setNewTaskDescription(e.target.value)}
                  placeholder="Additional task requirements or context..."
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 text-slate-800"
                />
              </div>

              {/* Type of Work Section Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Type of Work Section (Color Coded) *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {JOB_CATEGORIES.map((cat) => {
                    const style =
                      TYPE_OF_WORK_STYLES[cat.id] || TYPE_OF_WORK_STYLES.otherJobs;
                    const isSelected = newTaskTypeOfWork === cat.id;

                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setNewTaskTypeOfWork(cat.id)}
                        className={`p-2 rounded-xl text-left border text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                          isSelected
                            ? `${style.badgeBg} ring-2 ${style.ringColor} shadow-sm font-black`
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        <span className="text-base">{cat.icon}</span>
                        <span className="truncate">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assignee & Due Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Assign To Stakeholder *
                  </label>
                  <select
                    required
                    value={newTaskAssigneeId}
                    onChange={(e) => setNewTaskAssigneeId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 text-slate-800 cursor-pointer"
                  >
                    <option value="">Select stakeholder...</option>
                    {stakeholders.map((s) => (
                      <option key={s.userId} value={s.userId}>
                        {s.name} ({s.department || s.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Due Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={newTaskDueDate}
                    onChange={(e) => setNewTaskDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 text-slate-800"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTask}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm shadow-indigo-600/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {creatingTask ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                  <span>Create & Dispatch Task</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TaskBoard;
