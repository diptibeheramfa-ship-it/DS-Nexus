import React from "react";
import logo from "../assets/favicon.png";
import { ShieldCheck, Award, Clock, KanbanSquare, Building2 } from "lucide-react";

const LoginLeftSide: React.FC = () => {
  const pillars = [
    {
      label: "Smart Punches",
      detail: "IST shifts & geo-check",
      icon: Clock,
      bar: "bg-blue-500",
      iconClass: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    },
    {
      label: "Dojo Tasks",
      detail: "Pending to completed",
      icon: KanbanSquare,
      bar: "bg-amber-500",
      iconClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    },
    {
      label: "KPA & Payroll",
      detail: "Incentives & payslips",
      icon: Award,
      bar: "bg-emerald-500",
      iconClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    },
    {
      label: "CBI Portal",
      detail: "Clients & reviews",
      icon: Building2,
      bar: "bg-teal-500",
      iconClass: "bg-teal-500/15 text-teal-300 border-teal-500/30",
    },
  ];

  return (
    <div className="hidden md:flex w-1/2 bg-[#0b1220] relative overflow-hidden border-r border-slate-800 select-none">
      {/* Subtle Blueprint Grid */}
      <div className="absolute inset-0 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:24px_24px] opacity-15 pointer-events-none" />

      <div className="relative z-10 flex flex-col justify-between p-10 lg:p-16 w-full h-full min-h-screen">
        {/* Top Brand Identity */}
        <div className="flex items-center gap-3 bg-white/5 border border-white/10 px-4 py-2.5 rounded-xl max-w-fit">
          <img
            src={logo}
            alt="D&S Investment Logo"
            className="w-10 h-10 rounded-lg object-contain bg-white/10 p-1 border border-white/15 shrink-0"
          />
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold tracking-tight text-white">
              D&S Investment
            </span>
            <span className="text-sm text-slate-500">/</span>
            <span className="text-sm font-medium text-sky-400">
              DS Nexus
            </span>
          </div>
        </div>

        {/* Center Content & Color-Coded Product Preview */}
        <div className="my-auto py-8 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-slate-800/80 border border-slate-700 text-slate-200 text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Internal operations suite
          </div>

          <h1 className="text-4xl lg:text-5xl font-semibold text-white leading-[1.08] tracking-[-0.02em]">
            Workforce, payroll &amp; client intelligence
          </h1>

          <p className="text-slate-300 text-base max-w-md leading-relaxed">
            Track attendance punches, run payroll, review KPA scorecards, assign Dojo tasks, and manage CBI client portfolios in one ledger.
          </p>

          {/* Coded Colorful Workspace Strip */}
          <div className="grid grid-cols-2 gap-3 max-w-lg pt-2">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="relative overflow-hidden rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 flex items-start gap-3"
                >
                  <div className={`absolute left-0 top-0 bottom-0 w-1 ${item.bar}`} />
                  <div className={`p-2 rounded-lg border shrink-0 ${item.iconClass}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{item.label}</p>
                    <p className="text-xs text-slate-400 truncate mt-0.5">{item.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Credits */}
        <div className="text-xs text-slate-400 flex items-center justify-between border-t border-white/10 pt-4">
          <span>
            Developed by{" "}
            <a
              href="https://nitya-devs.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-sky-400 hover:text-sky-300 underline underline-offset-2 transition-colors"
            >
              Nitya Prakash Pattanaik
            </a>
          </span>
          <span className="font-mono text-slate-500 text-xs">v2.4</span>
        </div>
      </div>
    </div>
  );
};

export default LoginLeftSide;