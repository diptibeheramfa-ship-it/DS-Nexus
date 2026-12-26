import React, { useState } from "react";
import { Clock, PlayCircle, CheckCircle2, History, ChevronDown, ChevronUp } from "lucide-react";
import {
  type TaskItem,
  formatTaskTimeIST,
  formatTaskDuration,
  getTaskLifecycleTimes,
} from "../../constants/taskConstants";

interface TaskLifecycleTimelineProps {
  task: TaskItem;
  compact?: boolean;
}

export const TaskLifecycleTimeline: React.FC<TaskLifecycleTimelineProps> = ({
  task,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const { pendingAt, reopenedPendingAt, inProgressAt, completedAt } = getTaskLifecycleTimes(task);
  const history = Array.isArray(task.history) ? task.history : [];

  const isStarted = Boolean(inProgressAt) || task.status === "IN_PROGRESS" || task.status === "COMPLETED";
  const isCompleted = task.status === "COMPLETED" && Boolean(completedAt);

  const waitDuration = formatTaskDuration(pendingAt, inProgressAt);
  const workDuration = formatTaskDuration(inProgressAt || pendingAt, completedAt);

  const activeTimeLabel = isCompleted
    ? `Done ${formatTaskTimeIST(completedAt)}`
    : isStarted && inProgressAt
    ? `Started ${formatTaskTimeIST(inProgressAt)}`
    : `Queued ${formatTaskTimeIST(pendingAt)}`;

  return (
    <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 overflow-hidden">
      {/* Compact Interactive 3-Stage Stepper Strip (Click to inspect all stage times) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setExpanded((prev) => !prev);
        }}
        className={`w-full flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 transition-colors cursor-pointer ${
          compact ? "px-2.5 py-1.5" : "px-3 py-2"
        }`}
        title="Click to view Pending, On Progress, and Completed timestamps"
      >
        {/* Minimal 3-Dot Color Progress Track */}
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="size-2 rounded-full bg-amber-500 shrink-0"
            title={`Pending: ${formatTaskTimeIST(pendingAt)}`}
          />
          <span
            className={`h-0.5 w-3.5 rounded-full transition-colors ${
              isStarted ? "bg-blue-500" : "bg-slate-200"
            }`}
          />
          <span
            className={`size-2 rounded-full shrink-0 transition-colors ${
              isStarted ? "bg-blue-600" : "bg-slate-300"
            }`}
            title={`On Progress: ${inProgressAt ? formatTaskTimeIST(inProgressAt) : "Not started"}`}
          />
          <span
            className={`h-0.5 w-3.5 rounded-full transition-colors ${
              isCompleted ? "bg-emerald-500" : "bg-slate-200"
            }`}
          />
          <span
            className={`size-2 rounded-full shrink-0 transition-colors ${
              isCompleted ? "bg-emerald-600" : "bg-slate-300"
            }`}
            title={`Completed: ${isCompleted ? formatTaskTimeIST(completedAt) : "Pending"}`}
          />

          <span className="ml-1 text-[11px] font-mono text-slate-600 truncate">
            {activeTimeLabel}
          </span>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 shrink-0">
          <span>{expanded ? "Hide" : "Times"}</span>
          {expanded ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
        </span>
      </button>

      {/* Expandable Full 3-Stage Timestamps & History Drawer */}
      {expanded && (
        <div className="px-2.5 pb-2.5 pt-2 border-t border-slate-200/80 space-y-2 bg-white/70">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px]">
            {/* Pending */}
            <div className="rounded-md bg-amber-50/80 border border-amber-200 px-2 py-1.5 flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-1">
                <span className="font-medium text-amber-900 flex items-center gap-1">
                  <Clock className="size-3 text-amber-600 shrink-0" />
                  Pending
                </span>
              </div>
              <span className="font-mono text-[10px] text-amber-800 leading-tight">
                {formatTaskTimeIST(pendingAt)}
              </span>
              {reopenedPendingAt && (
                <span className="text-[10px] text-amber-700 truncate">
                  Reopened: {formatTaskTimeIST(reopenedPendingAt)}
                </span>
              )}
            </div>

            {/* On Progress */}
            <div
              className={`rounded-md border px-2 py-1.5 flex flex-col gap-0.5 ${
                isStarted
                  ? "bg-blue-50/80 border-blue-200"
                  : "bg-slate-50 border-slate-200 opacity-75"
              }`}
            >
              <span className={`font-medium flex items-center gap-1 ${isStarted ? "text-blue-900" : "text-slate-500"}`}>
                <PlayCircle className={`size-3 shrink-0 ${isStarted ? "text-blue-600" : "text-slate-400"}`} />
                On Progress
              </span>
              <span className={`font-mono text-[10px] leading-tight ${isStarted ? "text-blue-800" : "text-slate-400"}`}>
                {inProgressAt ? formatTaskTimeIST(inProgressAt) : "Not started"}
              </span>
              {waitDuration && (
                <span className="text-[10px] text-blue-600">
                  +{waitDuration}
                </span>
              )}
            </div>

            {/* Completed */}
            <div
              className={`rounded-md border px-2 py-1.5 flex flex-col gap-0.5 ${
                isCompleted
                  ? "bg-emerald-50/80 border-emerald-200"
                  : "bg-slate-50 border-slate-200 opacity-75"
              }`}
            >
              <span className={`font-medium flex items-center gap-1 ${isCompleted ? "text-emerald-900" : "text-slate-500"}`}>
                <CheckCircle2 className={`size-3 shrink-0 ${isCompleted ? "text-emerald-600" : "text-slate-400"}`} />
                Completed
              </span>
              <span className={`font-mono text-[10px] leading-tight ${isCompleted ? "text-emerald-800" : "text-slate-400"}`}>
                {isCompleted ? formatTaskTimeIST(completedAt) : task.status === "IN_PROGRESS" ? "In progress" : "Awaiting"}
              </span>
              {isCompleted && workDuration && (
                <span className="text-[10px] text-emerald-700">
                  {workDuration}
                </span>
              )}
            </div>
          </div>

          {history.length > 0 && (
            <div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowHistory((prev) => !prev);
                }}
                className="text-[11px] font-medium text-slate-600 hover:text-blue-600 inline-flex items-center gap-1 cursor-pointer"
              >
                <History className="size-3" />
                <span>{showHistory ? "Hide history" : `History (${history.length})`}</span>
              </button>

              {showHistory && (
                <div className="mt-1.5 space-y-1 max-h-32 overflow-y-auto">
                  {[...history].reverse().map((entry, idx) => (
                    <div
                      key={`${entry.timestamp}-${idx}`}
                      className="flex items-start justify-between gap-2 text-[10px] bg-slate-50 px-2 py-1 rounded border border-slate-100"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-700">
                          {entry.fromStatus
                            ? `${entry.fromStatus.replace("_", " ")} -> ${(entry.toStatus || "").replace("_", " ")}`
                            : entry.action.replace(/_/g, " ")}
                        </span>
                        {entry.changedBy?.name && (
                          <span className="text-slate-500"> by {entry.changedBy.name}</span>
                        )}
                      </div>
                      <span className="font-mono text-slate-400 shrink-0">
                        {formatTaskTimeIST(entry.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TaskLifecycleTimeline;
