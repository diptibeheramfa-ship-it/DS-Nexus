import React, { useEffect, useRef } from "react";
import { Briefcase } from "lucide-react";
import { JOB_CATEGORIES, type JobCategoryItem } from "./types";

interface JobCategoryDropdownProps {
  query: string;
  onSelect: (category: JobCategoryItem) => void;
  onClose: () => void;
  selectedIndex: number;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
}

export const JobCategoryDropdown: React.FC<JobCategoryDropdownProps> = ({
  query,
  onSelect,
  onClose,
  selectedIndex,
  setSelectedIndex,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);

  const cleanQ = query.toLowerCase().trim().replace(/^\//, "");

  const filteredCategories = JOB_CATEGORIES.filter((cat) => {
    if (!cleanQ) return true;
    return (
      cat.id.toLowerCase().includes(cleanQ) ||
      cat.label.toLowerCase().includes(cleanQ) ||
      cat.tag.toLowerCase().includes(cleanQ)
    );
  });

  useEffect(() => {
    if (selectedIndex >= filteredCategories.length && filteredCategories.length > 0) {
      setSelectedIndex(0);
    }
  }, [filteredCategories.length, selectedIndex, setSelectedIndex]);

  useEffect(() => {
    if (selectedItemRef.current) {
      selectedItemRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [onClose]);

  if (filteredCategories.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="absolute bottom-full left-2 sm:left-4 mb-2 bg-[#111b21] border border-[#222e35] shadow-2xl rounded-xl p-1 z-50 w-52 max-h-72 overflow-y-auto animate-in fade-in slide-in-from-bottom-2 duration-150"
      style={{
        scrollbarWidth: "thin",
        scrollbarColor: "#374248 transparent",
      }}
    >
      <div className="px-2.5 py-1 border-b border-[#222e35] flex items-center justify-between text-[10px] text-[#8696a0] font-medium">
        <div className="flex items-center gap-1 text-indigo-400 font-semibold">
          <Briefcase className="size-3" />
          <span>Categories</span>
        </div>
        <span className="text-[9px] text-[#8696a0]/75">/ to tag</span>
      </div>

      <div className="py-0.5 space-y-0.5">
        {filteredCategories.map((cat, idx) => {
          const isSelected = selectedIndex === idx;
          return (
            <button
              key={cat.id}
              ref={isSelected ? selectedItemRef : null}
              type="button"
              onClick={() => onSelect(cat)}
              onMouseEnter={() => setSelectedIndex(idx)}
              className={`w-full px-2.5 py-1.5 text-left flex items-center rounded-lg transition-colors cursor-pointer ${
                isSelected ? "bg-[#202c33]" : "hover:bg-[#202c33]/70"
              }`}
            >
              <span className="text-xs font-semibold text-[#00a884] font-mono leading-tight">
                {cat.tag}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
