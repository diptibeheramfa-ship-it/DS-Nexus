import { ArrowRight, ShieldIcon, UserIcon } from "lucide-react"
import { Link, Navigate } from "react-router-dom"
import LoginLeftSide from "../components/LoginLeftSide"
import Loading from "../components/Loading";
import { useAuth } from "../../context/useAuth";
import logo from "../assets/favicon.png";

const LoginLanding = () => {
    const { user, loading } = useAuth();
    if (loading) return <Loading />
    if (user) return <Navigate to="/dashboard" replace />
    const portalOptions = [
        {
            to: "/login/admin",
            title: "Admin Portal",
            description: "Manage employees, KPAs, attendance, and payroll",
            icon: ShieldIcon,
            bar: "bg-blue-600",
            iconWrap: "bg-blue-50 text-blue-600 border-blue-200",
            hoverClass: "hover:border-blue-400 hover:bg-blue-50/40",
            titleHover: "group-hover:text-blue-700",
        },
        {
            to: "/login/employee",
            title: "Employee Portal",
            description: "Track attendance, request leave, check tasks, and view payslips",
            icon: UserIcon,
            bar: "bg-teal-600",
            iconWrap: "bg-teal-50 text-teal-600 border-teal-200",
            hoverClass: "hover:border-teal-400 hover:bg-teal-50/40",
            titleHover: "group-hover:text-teal-700",
        }
    ]
    return (
        <div className="min-h-screen flex flex-col md:flex-row bg-[#f6f7fb]">
            <LoginLeftSide />
            <div className="w-full md:w-1/2 flex flex-col items-center justify-center px-4 py-8 sm:p-12 lg:p-16 relative overflow-y-auto min-h-screen max-md:bg-[#f2f2f7] bg-white">
                <div className="w-full max-w-md animate-fade-in relative z-10">

                    {/* Mobile Brand Header */}
                    <div className="md:hidden mx-auto max-w-fit flex items-center gap-3 mb-7 bg-white border border-black/[0.07] px-3.5 py-2.5 rounded-2xl shadow-xs">
                      <img src={logo} alt="D&S Investment Logo" className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 border border-black/[0.06] shrink-0" />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[14px] font-semibold text-[#1d1d1f]">D&S Investment</span>
                          <span className="text-xs text-[#8e8e93]">/</span>
                          <span className="text-xs font-semibold text-[#007aff]">DS Nexus</span>
                        </div>
                        <p className="text-[12px] text-[#6e6e73]">Enterprise management system</p>
                      </div>
                    </div>

                    {/* Header */}
                    <div className="mb-6 md:mb-8 text-center md:text-left">
                        <h2 className="text-[28px] md:text-3xl font-bold md:font-semibold max-md:text-[#1d1d1f] text-slate-900 tracking-[-0.02em] mb-1.5 md:mb-2">DS Nexus Portal</h2>
                        <p className="max-md:text-[#6e6e73] text-slate-500 text-sm">Select a portal to sign in</p>
                    </div>

                    {/* Portals List */}
                    <div className="max-md:apple-mobile-inset-list max-md:divide-y max-md:divide-black/[0.06] md:space-y-4">
                        {portalOptions.map((portal) => {
                            const Icon = portal.icon;
                            return (
                                <Link
                                    key={portal.to}
                                    to={portal.to}
                                    className={`group relative overflow-hidden block bg-white max-md:p-4 max-md:active:bg-black/[0.04] md:border md:border-slate-200 md:rounded-xl p-5 sm:p-6 transition-[border-color,background-color] duration-150 md:${portal.hoverClass.replace(/ /g, " md:")}`}
                                >
                                    <div className={`hidden md:block absolute left-0 top-0 bottom-0 w-1 ${portal.bar}`} />
                                    <div className="flex items-center justify-between gap-4">
                                        <div className="flex items-center md:items-start gap-3.5 min-w-0">
                                            <div className={`p-2.5 rounded-xl md:rounded-lg border shrink-0 ${portal.iconWrap}`}>
                                                <Icon className="w-5 h-5" />
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className={`text-[16px] md:text-base font-semibold max-md:text-[#1d1d1f] text-slate-900 ${portal.titleHover} transition-colors`}>
                                                    {portal.title}
                                                </h3>
                                                <p className="text-[13px] md:text-xs max-md:text-[#6e6e73] text-slate-500 mt-0.5 md:mt-1 leading-snug md:leading-relaxed">
                                                    {portal.description}
                                                </p>
                                            </div>
                                        </div>
                                        <ArrowRight className="w-4 h-4 max-md:text-[#8e8e93] text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-[transform,color] duration-150 shrink-0" />
                                    </div>
                                </Link>
                            );
                        })}
                    </div>

                    {/* Footer */}
                    <div className="mt-10 text-center md:text-left text-xs text-slate-400 space-y-1.5">
                        <p>© {new Date().getFullYear()} D&S Investment. All rights reserved.</p>
                        <p className="text-slate-500 md:hidden">
                            Developed by{" "}
                            <a
                                href="https://nitya-devs.vercel.app/"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-blue-600 hover:text-blue-700 underline underline-offset-2 transition-colors"
                            >
                                Nitya Prakash Pattanaik
                            </a>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default LoginLanding
