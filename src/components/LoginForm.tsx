import { Link, useNavigate, Navigate } from "react-router-dom";
import axios from "axios";
import LoginLeftSide from "./LoginLeftSide";
import Loading from "./Loading";
import { ArrowLeftIcon, EyeIcon, EyeOffIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../../context/useAuth"
import toast from "react-hot-toast";
import logo from "../assets/favicon.png";

type LoginFormProps = {
  role: "admin" | "employee";
  title: string;
  subtitle: string;
};

const LoginForm = ({ role, title, subtitle }: LoginFormProps) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { user, loading: authLoading, login } = useAuth();
  const navigate = useNavigate();

  if (authLoading) return <Loading />;
  if (user) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password, role);
      navigate("/dashboard");
    } catch (err: unknown) {
      let message = "Login failed. Please check your credentials and try again.";
      const axiosErr = axios.isAxiosError<{ error?: string }>(err) ? err : null;
      const status = axiosErr?.response?.status;

      if (!axiosErr?.response || axiosErr.code === "ECONNABORTED") {
        message = "Cannot connect to DS Nexus server. The system may be temporarily offline or restarting. Please try again shortly.";
      } else if (status === 503 || status === 502 || status === 504) {
        message = "Service temporarily unavailable. The database or server is under maintenance. Please try again in a few moments.";
      } else if (status === 429) {
        message = "Too many login attempts. Please wait 15 minutes before trying again.";
      } else if (status === 401) {
        message = axiosErr.response?.data?.error || "Invalid email or password.";
      } else if (axiosErr.response?.data?.error) {
        message = axiosErr.response.data.error;
      }

      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <LoginLeftSide />
      <div className="flex-1 flex items-center justify-center px-4 py-6 sm:p-12 max-md:bg-[#f2f2f7] bg-white">
        <div className="w-full max-w-md animate-fade-in">
          {/* Mobile Brand Header */}
          <div className="md:hidden mx-auto max-w-fit flex items-center gap-3 mb-6 bg-white border border-black/[0.07] px-3.5 py-2.5 rounded-2xl shadow-xs">
            <img src={logo} alt="D&S Investment Logo" className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 border border-black/[0.06] shrink-0" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#1d1d1f]">D&S Investment</span>
                <span className="text-xs text-[#8e8e93]">/</span>
                <span className="text-xs font-semibold text-[#007aff]">DS Nexus</span>
              </div>
              <p className="text-xs text-[#6e6e73]">Enterprise management</p>
            </div>
          </div>

          <div className="max-md:bg-white max-md:p-5 max-md:rounded-[20px] max-md:border max-md:border-black/[0.07] max-md:shadow-xs">
          <Link to="/login" className="inline-flex items-center gap-1.5 max-md:text-[#007aff] text-slate-500 hover:text-slate-900 text-sm mb-5 md:mb-8 transition-colors font-medium md:font-normal">
            <ArrowLeftIcon size={16} /> Back to portals
          </Link>
          <div className="mb-6 md:mb-8">
            <h1 className="text-[26px] md:text-3xl font-bold md:font-semibold max-md:text-[#1d1d1f] text-slate-900 tracking-tight">{title}</h1>
            <p className="max-md:text-[#6e6e73] text-slate-500 text-sm mt-1.5 md:mt-2">{subtitle}</p>
          </div>
          {error && (
            <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
              {error}
            </div>
          )}
          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label htmlFor={`${role}-email`} className="block text-sm font-medium text-slate-700 mb-2">Email address</label>
              <input
                id={`${role}-email`}
                name="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                placeholder="name@company.com"
                autoComplete="email"
                required
              />
            </div>
            <div>
              <label htmlFor={`${role}-password`} className="block text-sm font-medium text-slate-700 mb-2">Password</label>
              <div className="relative">
                <input
                  id={`${role}-password`}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-11 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className={`w-full py-2.5 max-md:min-h-[46px] text-white max-md:rounded-xl rounded-lg text-[15px] md:text-sm font-semibold md:font-medium disabled:opacity-50 transition-[background-color,transform] duration-150 active:scale-[0.98] flex items-center justify-center cursor-pointer ${
                role === "admin" ? "max-md:bg-[#007aff] bg-blue-600 hover:bg-blue-700" : "bg-teal-600 hover:bg-teal-700"
              }`}
            >
              {loading && <Loader2Icon className="animate-spin h-4 w-4 mr-2" />}
              Sign in
            </button>
          </form>
          </div>

          {/* Footer Credits for Mobile / Right Side */}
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
  );
};

export default LoginForm;
