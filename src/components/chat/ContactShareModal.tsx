import React, { useState } from "react";
import { X, User, Search } from "lucide-react";
import type { StakeholderMember } from "./types";
import toast from "react-hot-toast";

interface ContactShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: StakeholderMember[];
  onShareContact: (contact: {
    name: string;
    phone?: string;
    email?: string;
    role?: string;
    department?: string;
  }) => void;
}

export const ContactShareModal: React.FC<ContactShareModalProps> = ({
  isOpen,
  onClose,
  members,
  onShareContact,
}) => {
  const [activeTab, setActiveTab] = useState<"roster" | "custom">("roster");
  const [search, setSearch] = useState("");
  const [customName, setCustomName] = useState("");
  const [customPhone, setCustomPhone] = useState("");
  const [customEmail, setCustomEmail] = useState("");
  const [customRole, setCustomRole] = useState("");

  if (!isOpen) return null;

  const filteredMembers = members.filter((m) =>
    search
      ? m.name.toLowerCase().includes(search.toLowerCase()) ||
        m.email.toLowerCase().includes(search.toLowerCase()) ||
        m.department?.toLowerCase().includes(search.toLowerCase())
      : true
  );

  const handleSelectMember = (m: StakeholderMember) => {
    onShareContact({
      name: m.name,
      email: m.email,
      role: m.role,
      department: m.department || m.position || "General",
    });
    onClose();
    toast.success(`Contact card for ${m.name} attached`);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) {
      toast.error("Contact name is required");
      return;
    }
    onShareContact({
      name: customName.trim(),
      phone: customPhone.trim() || undefined,
      email: customEmail.trim() || undefined,
      role: customRole.trim() || undefined,
      department: customRole.trim() || "External Contact",
    });
    onClose();
    toast.success(`Contact card for ${customName.trim()} attached`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <User className="size-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Share Contact</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="flex border-b border-slate-200 px-5 pt-2 gap-4 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab("roster")}
            className={`pb-2 transition-colors cursor-pointer border-b-2 ${
              activeTab === "roster"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Team Members ({members.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("custom")}
            className={`pb-2 transition-colors cursor-pointer border-b-2 ${
              activeTab === "custom"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Custom Contact
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === "roster" ? (
            <div className="space-y-3">
              <div className="relative flex items-center bg-slate-50 rounded-xl px-3 py-1.5 border border-slate-200 text-xs">
                <Search className="size-3.5 text-slate-400 mr-2 shrink-0" />
                <input
                  type="text"
                  placeholder="Search team members..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-transparent text-xs text-slate-800 focus:outline-none"
                  autoFocus
                />
              </div>

              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
                {filteredMembers.map((m) => (
                  <button
                    key={m.userId}
                    type="button"
                    onClick={() => handleSelectMember(m)}
                    className="w-full py-2 px-2 text-left rounded-xl hover:bg-indigo-50/70 transition-colors flex items-center justify-between text-xs cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
                      <div className="size-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-[10px] shrink-0">
                        {m.name[0]}
                      </div>
                      <div className="truncate">
                        <div className="font-bold text-slate-900 group-hover:text-indigo-600 truncate">
                          {m.name}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {m.department || m.position || m.email}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-100 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      Share
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={handleCustomSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={customPhone}
                  onChange={(e) => setCustomPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  placeholder="contact@company.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Role / Company / Department
                </label>
                <input
                  type="text"
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value)}
                  placeholder="e.g. Operations Manager / Client Lead"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xs cursor-pointer"
                >
                  Attach Contact
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
