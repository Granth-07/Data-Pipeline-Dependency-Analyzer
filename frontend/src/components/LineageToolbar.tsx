import { Search, RotateCcw, Filter, Star, Eye } from 'lucide-react';
import clsx from 'clsx';

interface LineageToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedLayer: string;
  onLayerChange: (layer: string) => void;
  selectedType: string;
  onTypeChange: (type: string) => void;
  selectedStatus: string;
  onStatusChange: (status: string) => void;
  showCriticalOnly: boolean;
  onCriticalOnlyChange: (val: boolean) => void;
  showImpactedOnly: boolean;
  onImpactedOnlyChange: (val: boolean) => void;
  onReset: () => void;
}

export default function LineageToolbar({
  searchQuery,
  onSearchChange,
  selectedLayer,
  onLayerChange,
  selectedType,
  onTypeChange,
  selectedStatus,
  onStatusChange,
  showCriticalOnly,
  onCriticalOnlyChange,
  showImpactedOnly,
  onImpactedOnlyChange,
  onReset
}: LineageToolbarProps) {

  const layers = [
    { value: '', label: 'All Layers' },
    { value: 'Sources', label: 'Sources' },
    { value: 'Bronze/Raw', label: 'Bronze/Raw' },
    { value: 'Silver/Cleaned', label: 'Silver/Cleaned' },
    { value: 'Gold/Aggregated', label: 'Gold/Aggregated' },
    { value: 'Dashboards', label: 'Dashboards' },
    { value: 'ML/Features', label: 'ML/Features' }
  ];

  const types: { value: string; label: string }[] = [
    { value: '', label: 'All Types' },
    { value: 'source', label: 'Source' },
    { value: 'staging', label: 'Staging' },
    { value: 'aggregated', label: 'Aggregated' },
    { value: 'ml_input', label: 'ML Input' },
    { value: 'dashboard', label: 'Dashboard' }
  ];

  const statuses: { value: string; label: string }[] = [
    { value: '', label: 'All Statuses' },
    { value: 'healthy', label: 'Healthy' },
    { value: 'failed', label: 'Failed' },
    { value: 'affected', label: 'Affected' },
    { value: 'idle', label: 'Idle' }
  ];

  return (
    <div className="bg-[#12111d]/90 backdrop-blur-xl p-4 rounded-2xl border border-white/[0.05] shadow-xl flex flex-col gap-4 z-20">
      <div className="flex flex-wrap items-center justify-between gap-4">
        
        {/* Left Side: Search & Core Filters */}
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[300px]">
          {/* Search box */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search by ID, label, owner, domain..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-[#0a0a0f] border border-white/[0.06] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all"
            />
          </div>

          <div className="flex items-center gap-2 text-slate-500 text-xs shrink-0">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          {/* Layer Filter */}
          <select
            value={selectedLayer}
            onChange={(e) => onLayerChange(e.target.value)}
            className="bg-[#0a0a0f] border border-white/[0.06] rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-violet-500 transition-all cursor-pointer"
          >
            {layers.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>

          {/* Type Filter */}
          <select
            value={selectedType}
            onChange={(e) => onTypeChange(e.target.value)}
            className="bg-[#0a0a0f] border border-white/[0.06] rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-violet-500 transition-all cursor-pointer"
          >
            {types.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => onStatusChange(e.target.value)}
            className="bg-[#0a0a0f] border border-white/[0.06] rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-violet-500 transition-all cursor-pointer"
          >
            {statuses.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {/* Right Side: Toggle controls and resets */}
        <div className="flex items-center flex-wrap gap-4 shrink-0">
          
          {/* Critical nodes only */}
          <button
            onClick={() => onCriticalOnlyChange(!showCriticalOnly)}
            className={clsx(
              "flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all",
              showCriticalOnly
                ? "bg-amber-500/10 border-amber-500/30 text-amber-400 shadow-lg shadow-amber-500/5"
                : "bg-transparent border-white/[0.06] text-slate-400 hover:text-white"
            )}
          >
            <Star className={clsx("w-3.5 h-3.5", showCriticalOnly && "fill-amber-400")} />
            <span>Critical Only</span>
          </button>

          {/* Impact Path Switch */}
          <button
            onClick={() => onImpactedOnlyChange(!showImpactedOnly)}
            className={clsx(
              "flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all",
              showImpactedOnly
                ? "bg-red-500/10 border-red-500/30 text-red-400 shadow-lg shadow-red-500/5"
                : "bg-transparent border-white/[0.06] text-slate-400 hover:text-white"
            )}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Show Impacted Only</span>
          </button>

          <div className="h-5 w-[1px] bg-white/[0.08]" />

          {/* Reset button */}
          <button
            onClick={onReset}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] text-slate-300 hover:text-white transition-all"
            title="Reset Filters"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>

      </div>
    </div>
  );
}
