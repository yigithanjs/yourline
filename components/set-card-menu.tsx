"use client";

import { useState, useRef, useEffect } from "react";
import { Trash2, MoreVertical } from "lucide-react";

interface SetCardMenuProps {
  onDelete?: () => void;
}

export function SetCardMenu({ onDelete }: SetCardMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={menuRef} className="relative">
      <button
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className="text-white/40 hover:text-white p-1 transition-colors"
      >
        <MoreVertical size={16} />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1 w-36 bg-[#1a1a1a] border border-white/10 rounded-lg shadow-xl overflow-hidden z-50">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete?.();
              setIsOpen(false);
            }}
            className="w-full flex items-center gap-2 px-4 py-2 text-red-400 hover:bg-white/5 text-sm transition-colors"
          >
            <Trash2 size={14} />
            <span>Delete set</span>
          </button>
        </div>
      )}
    </div>
  );
}
