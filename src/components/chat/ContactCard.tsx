import React, { useState } from "react";
import { Phone, Mail, Copy, Check } from "lucide-react";
import toast from "react-hot-toast";

interface ContactCardProps {
  contactData: {
    name: string;
    phone?: string;
    email?: string;
    role?: string;
    department?: string;
  };
  isMe?: boolean;
}

export const ContactCard: React.FC<ContactCardProps> = ({ contactData, isMe = false }) => {
  const [copied, setCopied] = useState(false);

  const getInitials = (name: string) => {
    const parts = name.split(" ").filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return (name[0] || "C").toUpperCase();
  };

  const handleCopy = () => {
    const details = [
      `Name: ${contactData.name}`,
      contactData.phone ? `Phone: ${contactData.phone}` : "",
      contactData.email ? `Email: ${contactData.email}` : "",
      contactData.department ? `Department: ${contactData.department}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    navigator.clipboard.writeText(details);
    setCopied(true);
    toast.success("Contact details copied");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={`rounded-2xl p-3 border transition-all ${
        isMe
          ? "bg-white/80 text-slate-800 border-purple-200"
          : "bg-white/80 text-slate-800 border-slate-300/70"
      }`}
      style={{ minWidth: "240px", maxWidth: "320px" }}
    >
      <div className={`flex items-center gap-2.5 pb-2 border-b ${isMe ? "border-purple-200/70" : "border-slate-200"}`}>
        <div
          className={`size-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
            isMe ? "bg-purple-600 text-white" : "bg-indigo-600 text-white"
          }`}
        >
          {getInitials(contactData.name)}
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-xs font-bold truncate leading-tight">{contactData.name}</h4>
          <p className="text-[10px] opacity-80 truncate mt-0.5">
            {contactData.department || contactData.role || "Contact"}
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
            isMe ? "hover:bg-purple-100 text-purple-700" : "hover:bg-slate-200 text-slate-600"
          }`}
          title="Copy contact info"
        >
          {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
        </button>
      </div>

      <div className="pt-2 space-y-1.5 text-[11px]">
        {contactData.phone && (
          <a
            href={`tel:${contactData.phone}`}
            className={`flex items-center gap-2 hover:underline truncate ${
              isMe ? "text-slate-700 hover:text-purple-700" : "text-slate-700 hover:text-indigo-600"
            }`}
          >
            <Phone className="size-3 shrink-0" />
            <span className="truncate">{contactData.phone}</span>
          </a>
        )}

        {contactData.email && (
          <a
            href={`mailto:${contactData.email}`}
            className={`flex items-center gap-2 hover:underline truncate ${
              isMe ? "text-slate-700 hover:text-purple-700" : "text-slate-700 hover:text-indigo-600"
            }`}
          >
            <Mail className="size-3 shrink-0" />
            <span className="truncate">{contactData.email}</span>
          </a>
        )}
      </div>
    </div>
  );
};
