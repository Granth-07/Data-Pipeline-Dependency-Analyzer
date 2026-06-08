import { 
  Database, 
  Share2, 
  Activity, 
  ShieldAlert, 
  Clock, 
  CheckCircle
} from 'lucide-react';
import { PipelineGraph, NodeStatus } from '../types';
import { getEnrichedMetadata } from '../utils/metadataHelper';
import clsx from 'clsx';

interface KPIDashboardProps {
  graph: PipelineGraph;
  nodeStatuses: Record<string, NodeStatus>;
  analysisSummary?: any;
}

export default function KPIDashboard({ graph, nodeStatuses, analysisSummary: _analysisSummary }: KPIDashboardProps) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  
  // Calculate counts based on current status mapping
  let healthyCount = 0;
  let affectedCount = 0;
  let failedCount = 0;
  let idleCount = 0;
  
  nodes.forEach(node => {
    const status = nodeStatuses[node.id] || node.status || 'idle';
    if (status === 'healthy') healthyCount++;
    else if (status === 'failed' || status === 'root_cause') failedCount++;
    else if (status === 'affected') affectedCount++;
    else idleCount++;
  });

  // If no nodeStatuses are applied (first load), simulate healthy/idle balance
  if (Object.keys(nodeStatuses).length === 0) {
    healthyCount = nodes.filter(n => n.status === 'healthy').length;
    failedCount = nodes.filter(n => n.status === 'failed' || n.status === 'root_cause').length;
    affectedCount = nodes.filter(n => n.status === 'affected').length;
    idleCount = nodes.filter(n => !n.status || n.status === 'idle').length;
  }

  // Calculate Average Quality Score based on node types
  let totalQuality = 0;
  let qualityCount = 0;
  nodes.forEach(node => {
    const meta = getEnrichedMetadata(node.id, node.type);
    totalQuality += meta.qualityScore;
    qualityCount++;
  });
  const avgQuality = qualityCount > 0 ? (totalQuality / qualityCount).toFixed(1) : '98.5';

  // Calculate Max DAG Depth (longest path length using a simple topological depth calculation)
  // Let's build a fast topological depth map
  const depthMap: Record<string, number> = {};
  const inDegree: Record<string, number> = {};
  
  nodes.forEach(n => {
    depthMap[n.id] = 1;
    inDegree[n.id] = 0;
  });

  edges.forEach(e => {
    inDegree[e.target] = (inDegree[e.target] || 0) + 1;
  });

  // Propagate depths
  const order = graph?.topological_order || nodes.map(n => n.id);
  order.forEach(sourceId => {
    const currentDepth = depthMap[sourceId] || 1;
    edges.forEach(edge => {
      if (edge.source === sourceId) {
        depthMap[edge.target] = Math.max(depthMap[edge.target] || 1, currentDepth + 1);
      }
    });
  });

  const maxDepth = nodes.length > 0 ? Math.max(...Object.values(depthMap)) : 0;

  // SLA breach rate simulation (e.g. failed/affected nodes, or 4.5% base)
  const slaBreachRate = failedCount > 0 
    ? ((failedCount / nodes.length) * 100).toFixed(1) 
    : nodes.length > 0 ? (2.5 + (getStringHash(graph.pipeline_id) % 3)).toFixed(1) : '0.0';

  function getStringHash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return Math.abs(hash);
  }

  const kpiItems = [
    {
      label: 'Total Nodes',
      value: nodes.length,
      icon: <Database className="w-4 h-4 text-violet-400" />,
      subtext: `${nodes.filter(n => n.type === 'source').length} Sources, ${nodes.filter(n => n.type === 'dashboard').length} Dashboards`
    },
    {
      label: 'Lineage Edges',
      value: edges.length,
      icon: <Share2 className="w-4 h-4 text-sky-400" />,
      subtext: `Max Depth: ${maxDepth} layers`
    },
    {
      label: 'Healthy Assets',
      value: healthyCount + idleCount,
      icon: <CheckCircle className="w-4 h-4 text-emerald-400" />,
      subtext: `${healthyCount} active, ${idleCount} pending`
    },
    {
      label: 'Incidents / Outages',
      value: failedCount + affectedCount,
      icon: <ShieldAlert className="w-4 h-4 text-red-400" />,
      subtext: `${failedCount} Root Cause, ${affectedCount} Impacted`,
      highlight: failedCount > 0
    },
    {
      label: 'Avg Quality Score',
      value: `${avgQuality}%`,
      icon: <Activity className="w-4 h-4 text-amber-400" />,
      subtext: 'Passed data assertions'
    },
    {
      label: 'SLA Breach Rate',
      value: `${slaBreachRate}%`,
      icon: <Clock className="w-4 h-4 text-pink-400" />,
      subtext: 'Delays in last 24h',
      highlight: Number(slaBreachRate) > 5
    }
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
      {kpiItems.map((item, i) => (
        <div 
          key={i} 
          className={clsx(
            "p-4 rounded-2xl border bg-[#12111d]/80 backdrop-blur-md shadow-xl flex flex-col justify-between transition-all",
            item.highlight 
              ? "border-red-500/30 bg-red-950/5 shadow-[0_0_12px_rgba(239,68,68,0.05)]" 
              : "border-white/[0.05]"
          )}
        >
          <div className="flex items-center justify-between gap-2 text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">{item.label}</span>
            <div className="p-1 rounded-lg bg-white/[0.03] border border-white/[0.05]">
              {item.icon}
            </div>
          </div>
          <div className="mt-2.5">
            <h3 className="text-xl font-black text-white font-mono leading-none">
              {item.value}
            </h3>
            <span className="text-[9px] text-slate-500 font-semibold block mt-1 truncate">
              {item.subtext}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
