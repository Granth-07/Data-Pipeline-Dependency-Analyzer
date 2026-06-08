import { useState } from 'react';
import { AnalysisResult, PipelineGraph, NodeStatus, NodeType } from '../types';
import { 
  ArrowDown, 
  ArrowUp, 
  Activity, 
  ShieldAlert, 
  User, 
  CheckCircle2, 
  Table2, 
  History, 
  X,
  Play,
  Gauge,
  EyeOff,
  Flame,
  Star
} from 'lucide-react';
import { getEnrichedMetadata } from '../utils/metadataHelper';
import clsx from 'clsx';

interface ImpactReportProps {
  graph: PipelineGraph;
  analysis: AnalysisResult | null;
  isLoading: boolean;
  selectedNodeId: string | null;
  onClose: () => void;
  // Simulation handlers:
  onSimulateFailure?: (nodeId: string) => void;
  onSimulateDelay?: (nodeId: string) => void;
  onToggleImpactPathOnly?: () => void;
  isImpactPathOnly?: boolean;
}

type TabType = 'overview' | 'lineage' | 'schema' | 'incidents';

export default function ImpactReport({
  graph,
  analysis,
  isLoading,
  selectedNodeId,
  onClose,
  onSimulateFailure,
  onSimulateDelay,
  onToggleImpactPathOnly,
  isImpactPathOnly = false
}: ImpactReportProps) {
  const [activeTab, setActiveTab] = useState<TabType>('overview');

  // Slide-out loading state
  if (isLoading) {
    return (
      <div className="w-[420px] shrink-0 border-l border-white/[0.04] bg-[#0a0a0f] p-8 flex flex-col items-center justify-center h-full relative z-30 shadow-2xl">
        <div className="absolute w-[200px] h-[200px] bg-violet-600/5 rounded-full blur-[80px]" />
        <div className="flex flex-col items-center text-center space-y-4 z-10">
          <div className="w-12 h-12 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
            <Activity className="w-6 h-6 text-violet-400 animate-spin" />
          </div>
          <h3 className="text-sm font-semibold tracking-wider uppercase text-slate-300">Calculating System Impact</h3>
          <p className="text-xs text-slate-500">Executing topological traversal algorithms...</p>
        </div>
      </div>
    );
  }

  // Slide-out empty state
  if (!selectedNodeId || !analysis) {
    return (
      <div className="w-[420px] shrink-0 border-l border-white/[0.04] bg-[#0a0a0f] p-8 flex flex-col items-center justify-center h-full text-center relative z-30 shadow-2xl">
        <div className="absolute w-[200px] h-[200px] bg-[#12111d] rounded-full blur-[90px]" />
        <div className="flex flex-col items-center max-w-[280px] z-10">
          <div className="w-16 h-16 rounded-2xl bg-[#12111d] border border-white/[0.05] flex items-center justify-center mb-6 shadow-xl shadow-purple-950/20">
            <Activity className="w-7 h-7 text-slate-600 animate-pulse" />
          </div>
          <h3 className="text-sm font-bold text-white mb-2">No Node Selected</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Select any execution card on the canvas to inspect real-time schemas, run lineage audits, and simulate operational outages.
          </p>
        </div>
      </div>
    );
  }

  const nodeId = selectedNodeId;
  const node = graph.nodes.find(n => n.id === nodeId);
  const nodeType = node?.type || 'staging' as NodeType;
  const meta = getEnrichedMetadata(nodeId, nodeType, node);

  const getNodeLabel = (id: string) => {
    return graph.nodes.find(n => n.id === id)?.label || id;
  };

  const getStatusColorClass = (status: NodeStatus) => {
    switch (status) {
      case 'failed':
      case 'root_cause':
        return 'text-red-400 border-red-500/20 bg-red-500/10';
      case 'affected':
        return 'text-orange-400 border-orange-500/20 bg-orange-500/10';
      case 'healthy':
        return 'text-emerald-400 border-emerald-500/20 bg-emerald-500/10';
      default:
        return 'text-slate-400 border-white/[0.05] bg-white/[0.02]';
    }
  };

  // Mock Schemas
  const mockColumns = [
    { name: 'id', type: 'VARCHAR(64)', checks: 'PK, UNIQUE' },
    { name: 'pipeline_id', type: 'VARCHAR(64)', checks: 'FK' },
    { name: 'updated_at', type: 'TIMESTAMP', checks: 'NOT NULL' },
    { name: 'duration_ms', type: 'DOUBLE', checks: '>= 0' },
    { name: 'records_count', type: 'INTEGER', checks: '> 0' }
  ];

  const mockAssertions = [
    { name: 'Primary Key Uniqueness', status: 'Passed' },
    { name: 'Null Value Threshold (< 1%)', status: 'Passed' },
    { name: 'Column Type Cast Validation', status: 'Passed' }
  ];

  return (
    <div className="w-[420px] shrink-0 border-l border-white/[0.04] bg-[#0a0a0f] flex flex-col h-full relative z-30 shadow-2xl overflow-hidden">
      
      {/* Header Info */}
      <div className="p-5 border-b border-white/[0.04] bg-[#12111d]/20 relative space-y-4 shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-wider uppercase text-violet-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" /> Data Observability Drawer
          </span>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-white/[0.04] rounded-lg text-slate-500 hover:text-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#12111d] border border-white/[0.05] rounded-xl p-4 shadow-lg flex justify-between items-center gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wide shrink-0">
                {nodeType}
              </span>
              {meta.isCritical && (
                <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[8px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 leading-none shrink-0">
                  <Star className="w-2 h-2 fill-amber-400" /> CRITICAL
                </span>
              )}
            </div>
            <h2 className="text-base font-black text-white mt-1 leading-tight truncate">
              {node?.label || nodeId}
            </h2>
            <span className="text-[9px] font-mono text-slate-500 bg-white/[0.02] border border-white/[0.04] px-2 py-0.5 rounded mt-2 inline-block">
              {nodeId}
            </span>
          </div>
          
          <div className={clsx(
            "text-[9px] font-bold border rounded-full px-2.5 py-1 shrink-0 capitalize",
            getStatusColorClass(analysis.node_statuses[nodeId] || 'idle')
          )}>
            {analysis.node_statuses[nodeId] || 'idle'}
          </div>
        </div>

        {/* Tab Pills */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-[#0a0a0f] border border-white/[0.05] rounded-xl text-center text-[10px]">
          {(['overview', 'lineage', 'schema', 'incidents'] as TabType[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={clsx(
                "py-1.5 rounded-lg capitalize font-bold transition-all",
                activeTab === tab 
                  ? "bg-[#1f1d2c] text-white shadow-sm font-black" 
                  : "text-slate-500 hover:text-slate-300"
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Contents */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        
        {activeTab === 'overview' && (
          <div className="space-y-6">
            
            {/* Warning if Root cause */}
            {analysis.failed_node === nodeId && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-xs text-red-400 font-medium flex items-start gap-3 shadow-lg shadow-red-950/20">
                <ShieldAlert className="w-4.5 h-4.5 text-red-500 shrink-0 mt-0.5 animate-pulse" />
                <div>
                  <p className="font-black text-white flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" /> Primary Outage Root Cause
                  </p>
                  <p className="mt-1 leading-normal text-red-400/90">
                    This node is identified as the source incident of this dependency cascade. Downstream assets will remain affected until this node is healthy.
                  </p>
                </div>
              </div>
            )}

            {/* Description & Specs */}
            <div className="space-y-3">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Asset Overview</h3>
              <p className="text-xs text-slate-400 leading-relaxed bg-[#12111d]/40 p-3.5 rounded-xl border border-white/[0.03]">
                {meta.description}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#12111d] p-3 rounded-xl border border-white/[0.04]">
                  <span className="text-[9px] text-slate-500 block leading-none mb-1">Target Table</span>
                  <span className="text-xs font-mono font-bold text-white block truncate">{meta.tableName}</span>
                </div>
                <div className="bg-[#12111d] p-3 rounded-xl border border-white/[0.04]">
                  <span className="text-[9px] text-slate-500 block leading-none mb-1">Row Count</span>
                  <span className="text-xs font-bold text-white block">{meta.rowCount}</span>
                </div>
                <div className="bg-[#12111d] p-3 rounded-xl border border-white/[0.04]">
                  <span className="text-[9px] text-slate-500 block leading-none mb-1">SLA Target</span>
                  <span className="text-xs font-bold text-white block font-mono">{node?.sla || '99.9%'}</span>
                </div>
                <div className="bg-[#12111d] p-3 rounded-xl border border-white/[0.04]">
                  <span className="text-[9px] text-slate-500 block leading-none mb-1">Average Duration</span>
                  <span className="text-xs font-bold text-white block font-mono">{meta.runtime}</span>
                </div>
              </div>
            </div>

            {/* Owner/Team Card */}
            <div className="bg-[#12111d] p-4 rounded-xl border border-white/[0.04] space-y-2.5">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Ownership & Support</h4>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-400">
                  <User className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-white leading-none">{node?.owner || 'Operator'}</h4>
                  <span className="text-[10px] text-slate-400 font-semibold block mt-1">{meta.team}</span>
                </div>
              </div>
              <span className="text-[10px] font-mono text-violet-400 block bg-[#0a0a0f] p-2 rounded-lg border border-white/[0.03] text-center select-all cursor-copy">
                {meta.contact}
              </span>
            </div>

            {/* Quick Actions / Simulations */}
            <div className="space-y-3">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Simulation Controls</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => onSimulateFailure?.(nodeId)}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-950/20 transition-all border border-red-500/30"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>Simulate Failure</span>
                </button>
                <button
                  onClick={() => onSimulateDelay?.(nodeId)}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-950/20 transition-all border border-amber-500/30"
                >
                  <Gauge className="w-3.5 h-3.5 shrink-0" />
                  <span>Simulate Delay</span>
                </button>
              </div>

              {onToggleImpactPathOnly && (
                <button
                  onClick={onToggleImpactPathOnly}
                  className={clsx(
                    "w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold border transition-all",
                    isImpactPathOnly 
                      ? "bg-violet-600 border-violet-500 text-white shadow-lg" 
                      : "bg-[#12111d] border-white/[0.05] text-slate-400 hover:text-white"
                  )}
                >
                  {isImpactPathOnly ? <EyeOff className="w-3.5 h-3.5" /> : <Activity className="w-3.5 h-3.5" />}
                  <span>{isImpactPathOnly ? 'Show Full DAG Canvas' : 'Isolate Lineage Path Only'}</span>
                </button>
              )}
            </div>

          </div>
        )}

        {activeTab === 'lineage' && (
          <div className="space-y-6">
            
            {/* Upstream list */}
            <div className="space-y-3">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <ArrowUp className="w-3.5 h-3.5 text-blue-400" /> Upstream Lineage Dependencies ({analysis.upstream.length})
              </h3>
              {analysis.upstream.length > 0 ? (
                <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1">
                  {analysis.upstream.map(upId => (
                    <div 
                      key={upId}
                      className="p-3 bg-[#12111d] border border-white/[0.04] rounded-xl flex items-center justify-between shadow-inner"
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white block truncate">{getNodeLabel(upId)}</span>
                        <span className="text-[9px] font-mono text-slate-500">{upId}</span>
                      </div>
                      <span className="bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[8px] font-bold px-1.5 py-0.5 rounded">
                        UPSTREAM
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-600 italic">No active upstream lineage. This asset is a system source.</p>
              )}
            </div>

            {/* Downstream list */}
            <div className="space-y-3">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <ArrowDown className="w-3.5 h-3.5 text-orange-400" /> Downstream Outage Impact ({analysis.downstream.length})
              </h3>
              {analysis.downstream.length > 0 ? (
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {analysis.downstream.map(downId => {
                    const downNode = graph.nodes.find(n => n.id === downId);
                    const isDownCritical = getEnrichedMetadata(downId, downNode?.type || 'staging', downNode).isCritical;
                    return (
                      <div 
                        key={downId}
                        className={clsx(
                          "p-3 rounded-xl flex items-center justify-between border shadow-inner",
                          isDownCritical 
                            ? "bg-red-950/15 border-red-500/20 text-red-300"
                            : "bg-[#1d1616]/40 border-red-500/10 text-red-200"
                        )}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold block truncate">{getNodeLabel(downId)}</span>
                          <span className="text-[9px] font-mono text-slate-500">{downId}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {isDownCritical && (
                            <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[7px] font-extrabold px-1.5 py-0.5 rounded tracking-wide leading-none">
                              CRITICAL
                            </span>
                          )}
                          <span className="bg-red-500/10 text-red-400 border border-red-500/20 text-[8px] font-bold px-1.5 py-0.5 rounded shrink-0">
                            AFFECTED
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-600 italic">No downstream assets are affected by this node.</p>
              )}
            </div>

          </div>
        )}

        {activeTab === 'schema' && (
          <div className="space-y-6">
            
            {/* Quality Score Hero Card */}
            <div className="bg-[#12111d] p-4 rounded-xl border border-white/[0.04] flex items-center justify-between shadow-lg">
              <div>
                <span className="text-[9px] text-slate-500 block leading-none mb-1">Asset Quality Score</span>
                <span className={clsx(
                  "text-xl font-bold font-mono",
                  meta.qualityScore >= 98 ? "text-emerald-400" : meta.qualityScore >= 94 ? "text-amber-400" : "text-red-400"
                )}>{meta.qualityScore}%</span>
              </div>
              <div className="w-24 bg-white/[0.03] border border-white/[0.05] rounded-full h-2 overflow-hidden shrink-0">
                <div 
                  className={clsx(
                    "h-full rounded-full",
                    meta.qualityScore >= 98 ? "bg-emerald-400" : meta.qualityScore >= 94 ? "bg-amber-400" : "bg-red-400"
                  )}
                  style={{ width: `${meta.qualityScore}%` }}
                />
              </div>
            </div>

            {/* Columns Table */}
            <div className="space-y-3">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Table2 className="w-3.5 h-3.5 text-violet-400" /> Database Table Schema
              </h3>
              <div className="bg-[#12111d] rounded-xl border border-white/[0.05] overflow-hidden">
                <table className="w-full text-left text-[11px] text-slate-300">
                  <thead className="bg-white/[0.02] border-b border-white/[0.05] text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-bold">Column</th>
                      <th className="px-4 py-2.5 font-bold">Type</th>
                      <th className="px-4 py-2.5 font-bold">Asserts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.03]">
                    {mockColumns.map((col, idx) => (
                      <tr key={idx} className="hover:bg-white/[0.01]">
                        <td className="px-4 py-2.5 font-semibold text-white font-mono">{col.name}</td>
                        <td className="px-4 py-2.5 text-slate-400 font-mono">{col.type}</td>
                        <td className="px-4 py-2.5 text-violet-400 font-bold">{col.checks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Quality checks assertions */}
            <div className="space-y-3">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Data Assertions & Quality
              </h3>
              <div className="space-y-2">
                {mockAssertions.map((assertion, idx) => (
                  <div 
                    key={idx}
                    className="p-3 bg-[#12111d] border border-white/[0.04] rounded-xl flex items-center justify-between"
                  >
                    <span className="text-xs text-slate-300 font-medium">{assertion.name}</span>
                    <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded uppercase">
                      {assertion.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {activeTab === 'incidents' && (
          <div className="space-y-4">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-violet-400" /> Run History Log (Last 3 runs)
            </h3>
            
            <div className="space-y-3.5">
              {meta.history.map((run, idx) => (
                <div 
                  key={idx}
                  className="bg-[#12111d] border border-white/[0.04] p-4 rounded-xl flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-white block leading-tight">
                      {run.event}
                    </span>
                    <span className="text-[9px] text-slate-500 block">
                      {run.timestamp}
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono block mt-1">
                      Duration: {run.duration}
                    </span>
                  </div>

                  <span className={clsx(
                    "text-[8px] font-extrabold px-2 py-0.5 rounded border uppercase",
                    run.status === 'healthy' 
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" 
                      : "bg-red-500/10 text-red-400 border-red-500/20"
                  )}>
                    {run.status === 'healthy' ? 'Success' : 'Failed'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
