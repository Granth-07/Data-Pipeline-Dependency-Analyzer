import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import { 
  Database, 
  Brain, 
  BarChart3, 
  Cog, 
  Star,
  Clock,
  Sparkles,
  User
} from 'lucide-react';
import { getEnrichedMetadata } from '../utils/metadataHelper';
import { NodeType, NodeStatus } from '../types';
import clsx from 'clsx';

interface CustomNodeCardProps {
  data: {
    id: string;
    label: string;
    type: NodeType;
    status: NodeStatus;
    owner: string;
    sla: string;
    isHighlighted?: boolean;
    isImpactPath?: boolean;
    node?: any;
    onClick?: () => void;
  };
}

function CustomNodeCard({ data }: CustomNodeCardProps) {
  const { id, label, type, status, sla, isHighlighted, node } = data;
  const meta = getEnrichedMetadata(id, type, node);

  // Pick icon based on type
  const getIcon = () => {
    switch (type) {
      case 'source':
        return <Database className="w-4 h-4 text-emerald-400 animate-pulse" />;
      case 'ml_input':
        return <Brain className="w-4 h-4 text-pink-400" />;
      case 'dashboard':
        return <BarChart3 className="w-4 h-4 text-sky-400" />;
      case 'staging':
        return <Cog className="w-4 h-4 text-violet-400 animate-spin-slow" />;
      default:
        return <Sparkles className="w-4 h-4 text-amber-400" />;
    }
  };

  // Border and glow styles depending on status and active analysis highlighting
  const statusStyles = {
    failed: "border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.5)] bg-red-950/20 text-red-100",
    root_cause: "border-red-700 border-2 shadow-[0_0_20px_rgba(185,28,28,0.7)] bg-red-950/40 text-red-50",
    affected: "border-orange-500 shadow-[0_0_12px_rgba(249,115,22,0.4)] bg-orange-950/20 text-orange-100",
    healthy: "border-emerald-500/50 bg-[#12111d]/90 hover:border-emerald-500",
    idle: "border-white/[0.08] bg-[#12111d]/95 hover:border-violet-500/50"
  };

  const currentStatus = status || 'idle';

  return (
    <div 
      className={clsx(
        "w-[240px] rounded-xl border p-3.5 transition-all text-left relative",
        statusStyles[currentStatus],
        isHighlighted && "ring-2 ring-violet-500 shadow-[0_0_15px_rgba(139,92,246,0.3)]",
        "backdrop-blur-sm shadow-xl"
      )}
    >
      {/* Handles */}
      <Handle 
        type="target" 
        position={Position.Left} 
        style={{ background: '#7c3aed', width: 6, height: 6, border: 'none' }} 
      />
      
      {/* Node Header */}
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-white/[0.03] border border-white/[0.05] shrink-0">
            {getIcon()}
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-white truncate leading-tight" title={label || id}>
              {label || id}
            </h4>
            <span className="text-[9px] text-slate-500 font-semibold uppercase tracking-wider block mt-0.5">
              {type}
            </span>
          </div>
        </div>

        {/* Critical badge or priority */}
        <div className="flex items-center gap-1">
          {meta.isCritical && (
            <div className="p-1 rounded bg-amber-500/10 border border-amber-500/20" title="Business Critical">
              <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
            </div>
          )}
          <span className={clsx(
            "text-[8px] font-extrabold px-1 py-0.5 rounded border leading-none",
            meta.priority === 'P0' 
              ? "bg-red-500/10 text-red-400 border-red-500/20" 
              : meta.priority === 'P1'
                ? "bg-orange-500/10 text-orange-400 border-orange-500/20"
                : "bg-slate-500/10 text-slate-400 border-slate-500/20"
          )}>
            {meta.priority}
          </span>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 gap-1.5 py-1.5 my-2 border-y border-white/[0.04] text-[10px]">
        <div>
          <span className="text-slate-500 block text-[9px] leading-none mb-0.5">Quality</span>
          <span className={clsx(
            "font-bold font-mono",
            meta.qualityScore >= 98 
              ? "text-emerald-400" 
              : meta.qualityScore >= 94 
                ? "text-amber-400" 
                : "text-red-400"
          )}>
            {meta.qualityScore}%
          </span>
        </div>
        <div>
          <span className="text-slate-500 block text-[9px] leading-none mb-0.5">Freshness</span>
          <span className="text-slate-300 font-medium truncate block" title={meta.freshness}>
            {meta.freshness}
          </span>
        </div>
      </div>

      {/* Footer details */}
      <div className="flex items-center justify-between text-[9px] text-slate-400 mt-1">
        <div className="flex items-center gap-1 min-w-0">
          <User className="w-2.5 h-2.5 text-slate-500 shrink-0" />
          <span className="truncate max-w-[80px]" title={meta.team}>
            {meta.team}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0 font-medium font-mono">
          <Clock className="w-2.5 h-2.5 text-slate-500" />
          <span>{sla || '99.9%'}</span>
        </div>
      </div>

      <Handle 
        type="source" 
        position={Position.Right} 
        style={{ background: '#7c3aed', width: 6, height: 6, border: 'none' }} 
      />
    </div>
  );
}

export default memo(CustomNodeCard);
