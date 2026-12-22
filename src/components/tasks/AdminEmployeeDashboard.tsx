import React, { useMemo, useState } from "react";
import {
  Users,
  Clock,
  PlayCircle,
  Plus,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  Check,
  MessageSquare,
  Calendar,
  UserCheck,
  AlertTriangle,
} from "lucide-react";
import { WorkTypeIcon } from "./WorkTypeIcon";
import {
  type TaskItem,
  type StakeholderUser,
  TYPE_OF_WORK_STYLES,
  STATUS_COLUMNS,
  formatTaskTimeIST,
  getTaskLifecycleTimes,
} from "../../constants/taskConstants";
import TaskLifecycleTimeline from "./TaskLifecycleTimeline";

interface AdminEmployeeDashboardProps {
  tasks: TaskItem[];
  stakeholders: StakeholderUser[];
  currentUserId?: string;
  onMoveTaskStatus: (taskId: string, newStatus: "PENDING" | "IN_PROGRESS" | "COMPLETED") => void;
  onAssignToEmployee: (userId: string) => void;
  onOpenChat: () => void;
}

interface EmployeeGroup {
  userId: string;
  name: string;
  role: string;
  position?: string;
  department?: string;
  employeeCode?: string;
  tasks: TaskItem[];
  pendingTasks: TaskItem[];
  inProgressTasks: TaskItem[];
  completedTasks: TaskItem[];
  latestAssignedAt: string | null;
  latestProgressAt: string | null;
}

export const AdminEmployeeDashboard: React.FC<AdminEmployeeDashboardProps> = ({
  tasks,
  stakeholders,
  currentUserId,
  onMoveTaskStatus,
  onAssignToEmployee,
  onOpenChat,
}) => {
  const [employeeScope, setEmployeeScope] = useState<"ALL" | "MY_TASKS" | "WITH_TASKS" | "ACTIVE_WORK">("ALL");
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  // Build unified employee groups (every stakeholder + any historical assignee not in active list)
  const employeeGroups: EmployeeGroup[] = useMemo(() => {
    const groupMap = new Map<string, EmployeeGroup>();

    stakeholders.forEach((s) => {
      const key = String(s.userId);
      groupMap.set(key, {
        userId: key,
        name: s.name,
        role: s.role,
        position: s.position,
        department: s.department,
        employeeCode: s.employeeCode,
        tasks: [],
        pendingTasks: [],
        inProgressTasks: [],
        completedTasks: [],
        latestAssignedAt: null,
        latestProgressAt: null,
      });
    });

    tasks.forEach((task) => {
      const assigneeId = task.assignedTo?.userId
        ? String(task.assignedTo.userId)
        : `name:${task.assignedTo?.name || "Unassigned"}`;

      if (!groupMap.has(assigneeId)) {
        groupMap.set(assigneeId, {
          userId: assigneeId,
          name: task.assignedTo?.name || "Unassigned",
          role: task.assignedTo?.role || "EMPLOYEE",
          department: task.assignedTo?.department || "General",
          tasks: [],
          pendingTasks: [],
          inProgressTasks: [],
          completedTasks: [],
          latestAssignedAt: null,
          latestProgressAt: null,
        });
      }

      const grp = groupMap.get(assigneeId)!;
      grp.tasks.push(task);
      if (task.status === "PENDING") grp.pendingTasks.push(task);
      else if (task.status === "IN_PROGRESS") grp.inProgressTasks.push(task);
      else if (task.status === "COMPLETED") grp.completedTasks.push(task);

      const { assignedAt, inProgressAt, completedAt } = getTaskLifecycleTimes(task);
      if (assignedAt && (!grp.latestAssignedAt || new Date(assignedAt) > new Date(grp.latestAssignedAt))) {
        grp.latestAssignedAt = assignedAt;
      }

      const latestStageTime = completedAt || inProgressAt || task.updatedAt || assignedAt;
      if (
        latestStageTime &&
        (!grp.latestProgressAt || new Date(latestStageTime) > new Date(grp.latestProgressAt))
      ) {
        grp.latestProgressAt = latestStageTime;
      }
    });

    return Array.from(groupMap.values()).sort((a, b) => {
      // Logged-in Admin with assigned tasks surfaces first, then active queues, then task count
      const aIsMeWithWork = Boolean(currentUserId && a.userId === String(currentUserId) && a.tasks.length > 0);
      const bIsMeWithWork = Boolean(currentUserId && b.userId === String(currentUserId) && b.tasks.length > 0);
      if (aIsMeWithWork !== bIsMeWithWork) return aIsMeWithWork ? -1 : 1;

      const aActive = a.pendingTasks.length + a.inProgressTasks.length;
      const bActive = b.pendingTasks.length + b.inProgressTasks.length;
      if (bActive !== aActive) return bActive - aActive;
      if (b.tasks.length !== a.tasks.length) return b.tasks.length - a.tasks.length;
      if (a.role !== b.role) return a.role === "EMPLOYEE" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [stakeholders, tasks, currentUserId]);

  const visibleGroups = useMemo(() => {
    return employeeGroups.filter((g) => {
      if (employeeScope === "MY_TASKS") return Boolean(currentUserId && g.userId === String(currentUserId));
      if (employeeScope === "WITH_TASKS") return g.tasks.length > 0;
      if (employeeScope === "ACTIVE_WORK") return g.pendingTasks.length + g.inProgressTasks.length > 0;
      return true;
    });
  }, [employeeGroups, employeeScope, currentUserId]);

  const toggleCollapse = (userId: string, currentlyCollapsed: boolean) => {
    setCollapsedIds((prev) => ({
      ...prev,
      [userId]: !currentlyCollapsed,
    }));
  };

  const setAllCollapsed = (collapsed: boolean) => {
    const next: Record<string, boolean> = {};
    visibleGroups.forEach((g) => {
      next[g.userId] = collapsed;
    });
    setCollapsedIds(next);
  };

  const myTasksCount = currentUserId
    ? employeeGroups.find((g) => g.userId === String(currentUserId))?.tasks.length || 0
    : 0;
  const employeesWithTasksCount = employeeGroups.filter((g) => g.tasks.length > 0).length;
  const employeesWithActiveWorkCount = employeeGroups.filter(
    (g) => g.pendingTasks.length + g.inProgressTasks.length > 0
  ).length;

  return (
    <div className="space-y-5">
      {/* 1. Admin Stakeholder Overview Header & Summary Table */}
      <div className="card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Users className="size-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                Team &amp; Admin Task Matrix
              </h2>
              <p className="text-xs text-slate-500">
                {employeeGroups.length} stakeholders • live status &amp; timestamps
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scope Filter Pills */}
            <div className="flex flex-wrap items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/70 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setEmployeeScope("ALL")}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  employeeScope === "ALL" ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All ({employeeGroups.length})
              </button>
              {currentUserId && (
                <button
                  type="button"
                  onClick={() => setEmployeeScope("MY_TASKS")}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    employeeScope === "MY_TASKS"
                      ? "bg-white text-purple-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Assigned to Me ({myTasksCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setEmployeeScope("WITH_TASKS")}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  employeeScope === "WITH_TASKS"
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Assigned ({employeesWithTasksCount})
              </button>
              <button
                type="button"
                onClick={() => setEmployeeScope("ACTIVE_WORK")}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  employeeScope === "ACTIVE_WORK"
                    ? "bg-white text-amber-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Active Queue ({employeesWithActiveWorkCount})
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setAllCollapsed(false)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={() => setAllCollapsed(true)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Collapse All
              </button>
            </div>
          </div>
        </div>

        {/* Compact Summary Matrix Across All Employees */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200/80 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Member</th>
                <th className="py-2.5 px-3 text-center">Total</th>
                <th className="py-2.5 px-3 text-center text-amber-700">Pending</th>
                <th className="py-2.5 px-3 text-center text-blue-700">On Progress</th>
                <th className="py-2.5 px-3 text-center text-emerald-700">Completed</th>
                <th className="py-2.5 px-4 min-w-[140px]">Breakdown</th>
                <th className="py-2.5 px-4">Last Update</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleGroups.map((grp) => {
                const total = grp.tasks.length;
                const pct = total > 0 ? Math.round((grp.completedTasks.length / total) * 100) : 0;
                const pendPct = total > 0 ? (grp.pendingTasks.length / total) * 100 : 0;
                const progPct = total > 0 ? (grp.inProgressTasks.length / total) * 100 : 0;
                const donePct = total > 0 ? (grp.completedTasks.length / total) * 100 : 0;
                return (
                  <tr
                    key={grp.userId}
                    onClick={() => {
                      setCollapsedIds((prev) => ({ ...prev, [grp.userId]: false }));
                      document
                        .getElementById(`emp-board-${grp.userId}`)
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="size-7 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-xs flex items-center justify-center shrink-0">
                          {grp.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-medium text-slate-900 truncate">{grp.name}</span>
                            {currentUserId && grp.userId === String(currentUserId) && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200">
                                You
                              </span>
                            )}
                            {grp.role === "ADMIN" && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                ADMIN
                              </span>
                            )}
                            {grp.employeeCode && grp.role !== "ADMIN" && (
                              <span className="font-mono text-[11px] text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                                #{grp.employeeCode}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500">
                            {grp.department || grp.role}
                            {grp.position ? ` • ${grp.position}` : ""}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold font-mono tabular-nums text-slate-800">{total}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-md font-mono font-medium bg-amber-50 text-amber-800 border border-amber-200">
                        {grp.pendingTasks.length}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-md font-mono font-medium bg-blue-50 text-blue-800 border border-blue-200">
                        {grp.inProgressTasks.length}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-md font-mono font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {grp.completedTasks.length}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden flex">
                          {donePct > 0 && <div className="h-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${donePct}%` }} />}
                          {progPct > 0 && <div className="h-full bg-blue-500 transition-[width] duration-300" style={{ width: `${progPct}%` }} />}
                          {pendPct > 0 && <div className="h-full bg-amber-400 transition-[width] duration-300" style={{ width: `${pendPct}%` }} />}
                        </div>
                        <span className="font-mono font-medium text-[11px] text-slate-700 w-9 text-right tabular-nums">
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {grp.latestProgressAt ? formatTaskTimeIST(grp.latestProgressAt) : "—"}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1.5">
                        {!grp.userId.startsWith("name:") && (
                          <button
                            type="button"
                            onClick={() => onAssignToEmployee(grp.userId)}
                            className="px-2.5 py-1 rounded-md text-xs font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 cursor-pointer inline-flex items-center gap-1"
                          >
                            <Plus className="size-3" /> Assign
                          </button>
                        )}
                        <a
                          href={`#emp-board-${grp.userId}`}
                          onClick={(e) => {
                            e.preventDefault();
                            setCollapsedIds((prev) => ({ ...prev, [grp.userId]: false }));
                            document
                              .getElementById(`emp-board-${grp.userId}`)
                              ?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                          className="px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700"
                        >
                          Open
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Per-Member Task Boards — Clean Accordion (auto-expands Admin's own tasks or first board) */}
      <div className="space-y-3">
        {visibleGroups.map((grp, idx) => {
          const isMe = Boolean(currentUserId && grp.userId === String(currentUserId));
          const isCollapsed = collapsedIds[grp.userId] ?? (isMe && grp.tasks.length > 0 ? false : idx > 0);
          const pct = grp.tasks.length > 0 ? Math.round((grp.completedTasks.length / grp.tasks.length) * 100) : 0;

          const sectionsMap = {
            PENDING: grp.pendingTasks,
            IN_PROGRESS: grp.inProgressTasks,
            COMPLETED: grp.completedTasks,
          };

          return (
            <div
              id={`emp-board-${grp.userId}`}
              key={grp.userId}
              className="card overflow-hidden"
            >
              {/* Employee Header Strip */}
              <div
                onClick={() => toggleCollapse(grp.userId, isCollapsed)}
                className="p-4 sm:px-5 bg-slate-50/70 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer hover:bg-slate-100/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-10 rounded-xl bg-blue-600 text-white font-semibold text-xs flex items-center justify-center shrink-0">
                    {grp.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                        {grp.name}
                      </h3>
                      {isMe && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                          Assigned to You
                        </span>
                      )}
                      {grp.role === "ADMIN" && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200">
                          ADMIN
                        </span>
                      )}
                      {grp.employeeCode && grp.role !== "ADMIN" && (
                        <span className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200/70">
                          #{grp.employeeCode}
                        </span>
                      )}
                      <span className="text-[11px] font-semibold text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                        {grp.department || grp.role}
                        {grp.position ? ` • ${grp.position}` : ""}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 mt-1">
                      <span>
                        <strong className="text-slate-800">{grp.tasks.length}</strong> Total Assigned
                      </span>
                      <span>•</span>
                      <span>
                        Last Assigned:{" "}
                        <strong className="font-mono text-slate-700">
                          {grp.latestAssignedAt ? formatTaskTimeIST(grp.latestAssignedAt) : "—"}
                        </strong>
                      </span>
                      <span>•</span>
                      <span>
                        Latest Progress:{" "}
                        <strong className="font-mono text-indigo-700">
                          {grp.latestProgressAt ? formatTaskTimeIST(grp.latestProgressAt) : "—"}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Counters + Progress + Controls */}
                <div
                  className="flex flex-wrap items-center gap-2 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 font-mono">
                    {grp.pendingTasks.length} Pending
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200 font-mono">
                    {grp.inProgressTasks.length} Active
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono">
                    {grp.completedTasks.length} Done
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-xs font-mono font-medium bg-slate-900 text-white tabular-nums">
                    {pct}%
                  </span>

                  {!grp.userId.startsWith("name:") && (
                    <button
                      type="button"
                      onClick={() => onAssignToEmployee(grp.userId)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="size-3" /> Assign
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleCollapse(grp.userId, isCollapsed)}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
                    title={isCollapsed ? "Expand Employee Board" : "Collapse Employee Board"}
                  >
                    {isCollapsed ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
                  </button>
                </div>
              </div>

              {/* 3 Sections Each: Pending | On Progress | Completed */}
              {!isCollapsed && (
                <div className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-3.5 bg-slate-50/30">
                  {STATUS_COLUMNS.map((col) => {
                    const colTasks = sectionsMap[col.id];

                    return (
                      <div
                        key={col.id}
                        className={`rounded-xl border p-3 flex flex-col gap-2.5 min-h-[140px] ${col.containerBg}`}
                      >
                        {/* Section Header */}
                        <div className={`px-2.5 py-2 rounded-lg border flex items-center justify-between ${col.headerBg}`}>
                          <span className="flex items-center gap-1.5 text-xs font-semibold">
                            <span className={`size-2 rounded-full ${col.dotColor}`} />
                            {col.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${col.badgeColor}`}>
                            {colTasks.length}
                          </span>
                        </div>

                        {colTasks.length === 0 ? (
                          <div className="flex-1 min-h-[84px] border border-dashed border-slate-300/60 rounded-lg flex items-center justify-center p-3 text-center text-[11px] text-slate-400">
                            No {col.label.toLowerCase()} tasks for {grp.name.split(" ")[0]}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {colTasks.map((task) => {
                              const typeStyle =
                                TYPE_OF_WORK_STYLES[task.typeOfWork] || TYPE_OF_WORK_STYLES.otherJobs;

                              return (
                                <div
                                  key={task._id}
                                  className="bg-white rounded-xl p-3 border border-slate-200/90 shadow-2xs space-y-2.5"
                                >
                                  {/* Type + Priority + Chat Link */}
                                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${typeStyle.badgeBg}`}
                                    >
                                      <WorkTypeIcon typeOfWork={task.typeOfWork} className="size-3 shrink-0" />
                                      <span>{typeStyle.label}</span>
                                    </span>

                                    <div className="flex items-center gap-1">
                                      {task.priority === "HIGH" && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                                          <AlertTriangle className="size-3 shrink-0" /> High
                                        </span>
                                      )}
                                      {task.chatMessageId && (
                                        <button
                                          type="button"
                                          onClick={onOpenChat}
                                          title="Assigned via Team Chat"
                                          className="p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-slate-100 cursor-pointer"
                                        >
                                          <MessageSquare className="size-3" />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {/* Which Task */}
                                  <div>
                                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug break-words [overflow-wrap:anywhere]">
                                      {task.title}
                                    </h4>
                                    {task.description && task.description !== task.title && (
                                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                                        {task.description}
                                      </p>
                                    )}
                                  </div>

                                  {/* Assigned Whom / By Whom / At Which Time */}
                                  <div className="text-[10.5px] text-slate-500 flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-100">
                                    <span className="inline-flex items-center gap-1">
                                      <UserCheck className="size-3 text-indigo-500 shrink-0" />
                                      <span>
                                        By <strong className="text-slate-700">{task.assignedBy?.name || "Team Member"}</strong>
                                      </span>
                                    </span>
                                    <span className="font-mono text-slate-500 flex items-center gap-1">
                                      <Clock className="size-2.5 text-slate-400" />
                                      {formatTaskTimeIST(task.createdAt)}
                                    </span>
                                    {task.dueDate && (
                                      <span className="font-mono text-slate-500 flex items-center gap-1 w-full">
                                        <Calendar className="size-2.5 text-slate-400" />
                                        Due: {new Date(task.dueDate).toLocaleDateString()}
                                      </span>
                                    )}
                                  </div>

                                  {/* Pending -> On Progress -> Completed Timeline */}
                                  <TaskLifecycleTimeline task={task} compact />

                                  {/* Quick Status Actions */}
                                  <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-1">
                                    <span className="text-[9.5px] uppercase font-bold tracking-wider text-slate-400">
                                      Move Stage:
                                    </span>
                                    <div className="flex items-center gap-1 flex-wrap justify-end">
                                      {task.status !== "PENDING" && (
                                        <button
                                          type="button"
                                          onClick={() => onMoveTaskStatus(task._id, "PENDING")}
                                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 inline-flex items-center gap-0.5 cursor-pointer"
                                        >
                                          <ArrowLeft className="size-2.5" /> Pending
                                        </button>
                                      )}
                                      {task.status !== "IN_PROGRESS" && (
                                        <button
                                          type="button"
                                          onClick={() => onMoveTaskStatus(task._id, "IN_PROGRESS")}
                                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border border-indigo-200 inline-flex items-center gap-0.5 cursor-pointer"
                                        >
                                          <PlayCircle className="size-2.5" /> Start
                                        </button>
                                      )}
                                      {task.status !== "COMPLETED" && (
                                        <button
                                          type="button"
                                          onClick={() => onMoveTaskStatus(task._id, "COMPLETED")}
                                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 inline-flex items-center gap-0.5 cursor-pointer"
                                        >
                                          <Check className="size-2.5" /> Done
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AdminEmployeeDashboard;
