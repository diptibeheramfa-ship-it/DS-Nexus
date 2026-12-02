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
      description: "Active workforce"
    },
    {
      icon: Building2Icon,
      value: data.totalDepartments,
      label: "Departments",
      description: "Organization units"
    },
    {
      icon: CalendarIcon,
      value: data.todayAttendance,
      label: "Today's Attendance",
      description: "Checked in today"
    },
    {
      icon: CalendarClock,
      value: totalHolidays,
      label: `Market Holidays (${fyLabel})`,
      description: "Official non-trading days"
    },
    {
      icon: FileTextIcon,
      value: data.pendingLeaves,
      label: "Pending Leaves",
      description: "Awaiting approval"
    }
  ];
  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="page-title">Dashboard</h1>
          <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
            {fyLabel} (Apr - Mar)
          </span>
        </div>
        <p className="page-subtitle">Welcome back, Admin - here's your overview for {fyLabel}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5 mb-8">
        {stats.map((s) => (
          <div key={s.label} className="card card-hover p-5 sm:p-6 relative overflow-hidden group flex items-center justify-between">
            <div>
              <div className="absolute left-0 top-0 bottom-0 w-1 rounded-r-full bg-slate-500/70 group-hover:bg-indigo-500/70" />
              <p className="text-sm font-medium text-slate-700">{s.label}</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{s.value}</p>
            </div>
            <s.icon className="size-10 p-2.5 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors duration-200" />
          </div>
        ))}
      </div>

      {/* Staff Attendance & Tasks Calendar directly on dashboard */}
      <AttendanceCalendar isAdmin={true} className="mt-0" />
    </div>
  );
};

export default AdminDashboard;