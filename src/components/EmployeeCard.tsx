import { PencilIcon, Trash2Icon } from "lucide-react";
import api from "../api/axios";
import toast from "react-hot-toast";
import { useAuth } from "../../context/useAuth";
import { getApiErrorMessage } from "../utils/errorUtils";

export interface EmployeeData {
  id: string;
  _id?: string;
  employeeCode?: string;
  firstName: string;
  firstname?: string;
  lastName: string;
  position?: string;
  department?: string;
  basicSalary?: number;
  allowances?: number;
  email?: string;
  phone?: string;
  joinDate?: string;
  bio?: string;
  panNumber?: string;
  aadharNumber?: string;
  highestQualification?: string;
  passOutYear?: string;
  certification?: string;
  certificationValidity?: string;
  isLocationExempt?: boolean;
  isDeleted?: boolean;
  employmentStatus?: string;
  user?: {
    role?: string;
  };
}

interface EmployeeCardProps {
  employee: EmployeeData;
  onDelete: () => void;
  onEdit: (employee: EmployeeData) => void;
}

const DEPT_PALETTE = [
  { bar: "bg-blue-600", avatar: "bg-blue-50 text-blue-700 border-blue-200", pill: "bg-blue-50 text-blue-700 border-blue-200" },
  { bar: "bg-teal-600", avatar: "bg-teal-50 text-teal-700 border-teal-200", pill: "bg-teal-50 text-teal-700 border-teal-200" },
  { bar: "bg-emerald-600", avatar: "bg-emerald-50 text-emerald-700 border-emerald-200", pill: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { bar: "bg-violet-600", avatar: "bg-violet-50 text-violet-700 border-violet-200", pill: "bg-violet-50 text-violet-700 border-violet-200" },
  { bar: "bg-amber-500", avatar: "bg-amber-50 text-amber-800 border-amber-200", pill: "bg-amber-50 text-amber-800 border-amber-200" },
  { bar: "bg-cyan-600", avatar: "bg-cyan-50 text-cyan-700 border-cyan-200", pill: "bg-cyan-50 text-cyan-700 border-cyan-200" },
];

const getDepartmentPalette = (dept?: string) => {
  const name = dept || "Operations";
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return DEPT_PALETTE[hash % DEPT_PALETTE.length];
};

const EmployeeCard = ({ employee, onDelete, onEdit }: EmployeeCardProps) => {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const tone = getDepartmentPalette(employee.department);

  const handleDelete = async () => {
    if (!confirm(`Are you sure you want to delete ${employee.firstName} ${employee.lastName}?`))
      return;
    try {
      await api.delete(`/employees/${employee.id}`);
      onDelete();
      toast.success("Employee deleted successfully");
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to delete employee"));
    }
  };

  return (
    <div
      className={`group relative card card-hover overflow-hidden p-4 sm:p-5 flex flex-col justify-between gap-4 ${
        employee.isDeleted ? "opacity-65 grayscale bg-slate-100/80 border-slate-300 select-none" : ""
      }`}
    >
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${tone.bar}`} />

      {/* Top Row: Avatar, Name, Position, Code */}
      <div className="flex items-start justify-between gap-3 pl-1">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-12 h-12 rounded-xl border flex items-center justify-center font-semibold text-base shrink-0 ${tone.avatar}`}>
            {employee.firstName ? employee.firstName[0] : ""}
            {employee.lastName ? employee.lastName[0].toUpperCase() : ""}
          </div>
          <div className="min-w-0">
            <h3
              className="text-slate-900 font-semibold text-sm sm:text-base truncate"
              title={`${employee.firstName} ${employee.lastName}`}
            >
              {employee.firstName} {employee.lastName}
            </h3>
            <p className="text-xs text-slate-500 truncate mt-0.5" title={employee.position}>
              {employee.position || "Staff"}
            </p>
          </div>
        </div>

        {employee.employeeCode && (
          <span className="font-mono text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 shrink-0">
            #{employee.employeeCode}
          </span>
        )}
      </div>

      {/* Bottom Row: Department / Flags + Actions */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 pl-1">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <span className={`px-2 py-0.5 text-xs font-medium rounded-md border truncate max-w-[140px] ${tone.pill}`}>
            {employee.department || "Remote"}
          </span>
          {employee.isLocationExempt && (
            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium rounded-md">
              Location exempt
            </span>
          )}
          {employee.isDeleted && (
            <span className="bg-rose-600 text-white px-2 py-0.5 text-[11px] font-medium rounded-md">
              Deactivated
            </span>
          )}
        </div>

        {isAdmin && !employee.isDeleted && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(employee);
              }}
              className="p-2 rounded-lg text-slate-500 hover:text-blue-600 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 transition-colors active:scale-[0.97] cursor-pointer"
              title="Edit Employee"
              aria-label={`Edit ${employee.firstName}`}
            >
              <PencilIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDelete();
              }}
              className="p-2 rounded-lg text-slate-500 hover:text-rose-600 bg-slate-50 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-colors active:scale-[0.97] cursor-pointer"
              title="Delete Employee"
              aria-label={`Delete ${employee.firstName}`}
            >
              <Trash2Icon className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default EmployeeCard;
