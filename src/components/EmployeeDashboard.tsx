import { ArrowRightIcon, CalendarIcon, FileTextIcon, IndianRupee, PalmtreeIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import AttendanceCalendar from "./attendance/AttendanceCalendar";
import { getCurrentFiscalYear } from "../utils/cbiFormatters";

interface EmployeeDashboardProps {
  data: {
    employee: {
      firstName?: string;
      lastName?: string;
      position?: string;
      department?: string;
      employeeCode?: string;
    };
    currentMonthAttendance: number;
    pendingLeaves: number;
    remainingLeaves?: number;
    leaveSummary?: {
      totalQuota: number;
      consumed: number;
      remaining: number;
      allLeavesConsumed?: boolean;
      financialYear?: string;
      breakdown?: {
        casual: { consumed: number; total: number; remaining: number };
        annual: { consumed: number; total: number; remaining: number };
        sick: { consumed: number; total: number; remaining: number };
      };
    };
    monthAttendance?: {
      month?: number;
      year?: number;
      monthName?: string;
      label?: string;
      presentDays?: number;
    };
    financialYear?: {
      label?: string;
      fullLabel?: string;
      presentDays?: number;
      totalHolidays?: number;
    };
    latestPayslip?: {
      netSalary?: number;
    };
  };
}

const EmployeeDashboard = ({ data }: EmployeeDashboardProps) => {
  const navigate = useNavigate();
  const emp = data.employee;
  const fyLabel = data.financialYear?.label || getCurrentFiscalYear();
  const currentMonthName = new Date().toLocaleString("en-US", { month: "long" });
  const currentMonthYear = `${currentMonthName} ${new Date().getFullYear()}`;
  const monthLabel = data.monthAttendance?.label || currentMonthYear;
  const monthPresentDays = data.monthAttendance?.presentDays ?? data.currentMonthAttendance ?? data.financialYear?.presentDays ?? 0;

  const totalLeaveQuota = data.leaveSummary?.totalQuota ?? 35;
  const consumedLeaves = data.leaveSummary?.consumed ?? 0;
  const remainingLeaves = data.leaveSummary?.remaining ?? (data.remainingLeaves ?? Math.max(0, totalLeaveQuota - consumedLeaves));
  const allLeavesConsumed = Boolean(data.leaveSummary?.allLeavesConsumed) || remainingLeaves <= 0;

  const cards = [
    {
      icon: CalendarIcon,
      value: monthPresentDays,
      title: `Days Present (${monthLabel})`,
      subtitle: `${data.monthAttendance?.monthName || currentMonthName} attendance records`,
      accent: "bg-blue-600",
      iconBg: "bg-blue-50 text-blue-600 border-blue-200",
      link: "/attendance"
    },
    {
      icon: PalmtreeIcon,
      value: remainingLeaves,
      total: totalLeaveQuota,
      title: `Remaining Leaves (${fyLabel})`,
      subtitle: consumedLeaves > 0
        ? `${consumedLeaves} taken • ${remainingLeaves} of ${totalLeaveQuota} left`
        : `All ${totalLeaveQuota} leaves available`,
      accent: "bg-emerald-600",
      iconBg: "bg-emerald-50 text-emerald-600 border-emerald-200",
      link: "/leave"
    },
    {
      icon: FileTextIcon,
      value: data.pendingLeaves,
      title: "Pending Leaves",
      subtitle: data.pendingLeaves > 0 ? "Awaiting review" : "No pending requests",
      accent: "bg-amber-500",
      iconBg: "bg-amber-50 text-amber-600 border-amber-200",
      link: "/leave"
    },
    {
      icon: IndianRupee,
      value: data.latestPayslip ? `₹${data.latestPayslip.netSalary?.toLocaleString()}` : "N/A",
      title: "Latest Payslip",
      subtitle: data.latestPayslip ? "Most recent payout" : "No payslips issued",
      accent: "bg-violet-600",
      iconBg: "bg-violet-50 text-violet-600 border-violet-200",
      link: "/payslips"
    }
  ];

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="page-title">
              {[emp?.firstName, emp?.lastName].filter(Boolean).join(" ") || "Employee Overview"}
            </h1>
            {emp?.employeeCode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-mono font-medium bg-teal-50 text-teal-700 border border-teal-200">
                #{emp.employeeCode}
              </span>
            )}
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-mono font-medium bg-blue-50 text-blue-700 border border-blue-200">
              {fyLabel} (Apr - Mar)
            </span>
          </div>
          <p className="page-subtitle flex items-center gap-2 flex-wrap">
            <span>{emp?.position}</span>
            <span>•</span>
            <span>{emp?.department || "Not assigned"}</span>
          </p>
        </div>
        <div className="grid grid-cols-2 md:flex items-center gap-2.5 md:gap-3">
          <Link to="/attendance" className="btn-primary text-center inline-flex items-center justify-center gap-2 text-xs sm:text-sm py-2 px-3 md:px-4">
            Mark Attendance <ArrowRightIcon className="w-4 h-4 shrink-0" />
          </Link>
          {allLeavesConsumed ? (
            <div className="flex flex-col sm:items-end gap-1">
              <button
                type="button"
                disabled
                title="All leaves have been consumed already"
                className="w-full md:w-auto bg-slate-200 text-slate-400 border border-slate-300 text-center text-xs sm:text-sm py-2 px-3 md:px-4 max-md:min-h-[44px] rounded-xl font-medium cursor-not-allowed shadow-none"
              >
                Apply for Leave
              </button>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                All leaves has been consumed already
              </span>
            </div>
          ) : (
            <Link to="/leave" className="btn-secondary text-center inline-flex items-center justify-center text-xs sm:text-sm py-2 px-3 md:px-4">
              Apply for Leave
            </Link>
          )}
        </div>
      </div>

      {/* Top Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {cards.map((card, index) => {
          const CardWrapper = card.link ? Link : 'div';
          return (
            <CardWrapper
              key={index}
              to={card.link || ""}
              className="card card-hover p-3.5 md:p-5 relative overflow-hidden group flex flex-col-reverse md:flex-row items-start md:items-center justify-between gap-2.5 md:gap-0"
            >
              <div className="min-w-0 w-full md:w-auto md:flex-1 md:pr-3 pl-0 md:pl-1">
                <div className={`hidden md:block absolute left-0 top-0 bottom-0 w-1 ${card.accent}`} />
                <p className="text-[11px] md:text-xs font-medium text-slate-600 truncate" title={card.title}>
                  {card.title}
                </p>
                <div className="flex items-baseline gap-1 mt-1 md:mt-2 flex-wrap">
                  <span className="text-[22px] md:text-[28px] leading-none font-semibold text-slate-900 font-mono tabular-nums">
                    {card.value}
                  </span>
                  {card.total !== undefined && (
                    <span className="text-xs md:text-sm font-medium text-slate-400 font-mono tabular-nums">
                      / {card.total}
                    </span>
                  )}
                  {card.total !== undefined && (
                    <span className="hidden md:inline text-xs text-slate-400 ml-0.5">
                      leaves
                    </span>
                  )}
                </div>
                {card.subtitle && (
                  <p className="text-[11px] md:text-xs text-slate-500 mt-1 md:mt-1.5 truncate" title={card.subtitle}>
                    {card.subtitle}
                  </p>
                )}
              </div>
              <div className={`p-2 md:p-2.5 rounded-xl border shrink-0 ${card.iconBg}`}>
                <card.icon className="size-4 md:size-5" />
              </div>
            </CardWrapper>
          );
        })}
      </div>

      {/* Attendance Calendar */}
      <AttendanceCalendar
        isAdmin={false}
        onApplyCorrection={(dateStr) => navigate("/attendance", { state: { prefillDate: dateStr, openModal: "correction" } })}
        onApplyLeave={(dateStr) => navigate("/attendance", { state: { prefillDate: dateStr, openModal: "leave" } })}
      />
    </div>
  );
};

export default EmployeeDashboard;