"use client";

import { Flame, Gem, Trophy } from "lucide-react";

interface StatItemProps {
  icon: React.ReactNode;
  value: string | number;
  color: string;
}

function StatItem({ icon, value, color }: StatItemProps) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors cursor-pointer">
      <span style={{ color }}>{icon}</span>
      <span className="font-bold text-white text-sm">{value}</span>
    </div>
  );
}

export function TopBar() {
  return (
    <header className="sticky top-0 z-30 bg-[#0a0a0a]/80 backdrop-blur-md border-b border-white/5">
      <div className="flex items-center justify-between h-16 px-4 max-w-7xl mx-auto">
        {/* Left - empty space for mobile menu */}
        <div className="w-10 lg:hidden" />

        {/* Center - Unit title (could be dynamic) */}
        <div className="hidden sm:block">
          <h1 className="text-lg font-bold text-white">Unit 1: The Attacking Legends</h1>
        </div>

        {/* Right - Stats */}
        <div className="flex items-center gap-2">
          <StatItem
            icon={<span className="text-lg">🇺🇸</span>}
            value="EN"
            color="#3b82f6"
          />
          <StatItem
            icon={<Flame size={20} fill="#ff9600" strokeWidth={0} />}
            value={5}
            color="#ff9600"
          />
          <StatItem
            icon={<Gem size={18} fill="#1cb0f6" strokeWidth={0} />}
            value={3927}
            color="#1cb0f6"
          />
          <StatItem
            icon={<Trophy size={18} fill="#ffd900" strokeWidth={0} />}
            value={15979}
            color="#ffd900"
          />
          
          {/* Profile avatar */}
          <button className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center text-sm font-bold text-white ml-2">
            Y
          </button>
        </div>
      </div>
    </header>
  );
}
