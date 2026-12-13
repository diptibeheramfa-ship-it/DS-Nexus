import { Building2Icon, CalendarIcon, FileTextIcon, UsersIcon, CalendarClock } from "lucide-react";
import AttendanceCalendar from "./attendance/AttendanceCalendar";

interface AdminDashboardData {
  totalEmployees: number;
  totalDepartments: number;
  todayAttendance: number;
  pendingLeaves: number;
  financialYear?: {
    label?: string;
    fullLabel?: string;
    totalHolidays?: number;
  };
}

const AdminDashboard = ({ data }: { data: AdminDashboardData }) => {
  const fyLabel = data.financialYear?.label || "FY 2026-27";
  const totalHolidays = data.financialYear?.totalHolidays ?? 20;

  const stats = [
    {
      icon: UsersIcon,
      value: data.totalEmployees,
      label: "Total Employees",
      description: "Active workforce",
      bar: "bg-blue-600",
      iconWrap: "bg-blue-50 text-blue-600 border-blue-200",
    },
    {
      icon: Building2Icon,
      value: data.totalDepartments,
      label: "Departments",
      description: "Organization units",
      bar: "bg-teal-600",
      iconWrap: "bg-teal-50 text-teal-600 border-teal-200",
    },
    {
      icon: CalendarIcon,
      value: data.todayAttendance,
      label: "Today's Attendance",
      description: "Checked in today",
      bar: "bg-emerald-600",
      iconWrap: "bg-emerald-50 text-emerald-600 border-emerald-200",
    },
    {
      icon: CalendarClock,
      value: totalHolidays,
      label: `Market Holidays (${fyLabel})`,
      description: "Non-trading days",
      bar: "bg-violet-600",
      iconWrap: "bg-violet-50 text-violet-600 border-violet-200",
    },
    {
      icon: FileTextIcon,
      value: data.pendingLeaves,
      label: "Pending Leaves",
      description: "Awaiting review",
      bar: "bg-amber-500",
      iconWrap: "bg-amber-50 text-amber-600 border-amber-200",
    }
  ];
  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="page-title">Dashboard</h1>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-mono font-medium bg-blue-50 text-blue-700 border border-blue-200">
            {fyLabel} (Apr - Mar)
          </span>
        </div>
        <p className="page-subtitle">Organization overview for {fyLabel}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {stats.map((s) => (
          <div key={s.label} className="card card-hover p-5 relative overflow-hidden group flex items-center justify-between gap-3">
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${s.bar}`} />
            <div className="min-w-0 pl-1">
              <p className="text-xs font-medium text-slate-600 truncate">{s.label}</p>
              <p className="text-[28px] leading-none font-semibold text-slate-900 mt-2 font-mono tabular-nums">{s.value}</p>
              <p className="text-xs text-slate-400 mt-1.5 truncate">{s.description}</p>
            </div>
            <div className={`p-2.5 rounded-xl border shrink-0 ${s.iconWrap}`}>
              <s.icon className="size-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Staff Attendance & Tasks Calendar directly on dashboard */}
      <AttendanceCalendar isAdmin={true} className="mt-0" />
    </div>
  );
};

export default AdminDashboard;