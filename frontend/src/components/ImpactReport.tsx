import { AnalysisResult, PipelineGraph } from '../types';
import { AlertTriangle, ArrowDown, ArrowUp, Activity } from 'lucide-react';

interface ImpactReportProps {
  graph: PipelineGraph;
  analysis: AnalysisResult | null;
  isLoading: boolean;
}

export default function ImpactReport({ graph, analysis, isLoading }: ImpactReportProps) {
  if (isLoading) {
    return (
      <div className="w-80 border-l border-slate-200 bg-white p-6 flex flex-col items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-4"></div>
        <p className="text-slate-500 font-medium animate-pulse">Analyzing impact...</p>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="w-80 border-l border-slate-200 bg-slate-50 p-6 flex flex-col items-center justify-center min-h-screen text-center">
        <Activity className="w-12 h-12 text-slate-300 mb-4" />
        <h3 className="text-lg font-semibold text-slate-700 mb-2">No Analysis Selected</h3>
        <p className="text-sm text-slate-500">Click on any node in the graph to run an impact analysis.</p>
      </div>
    );
  }

  const getNodeLabel = (id: string) => {
    return graph.nodes.find(n => n.id === id)?.label || id;
  };

  return (
    <div className="w-96 border-l border-slate-200 bg-white overflow-y-auto min-h-screen flex flex-col">
      <div className="p-5 border-b border-slate-100 bg-slate-50/80 sticky top-0 backdrop-blur z-10">
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <AlertTriangle className="text-orange-500 w-5 h-5" />
          Impact Analysis
        </h2>
        <p className="text-sm text-slate-500 mt-1 truncate">
          Target: <span className="font-semibold text-slate-700">{getNodeLabel(analysis.failed_node)}</span>
        </p>
      </div>

      <div className="p-5 flex-1 space-y-6">
        {analysis.is_root_source && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-800 font-medium flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <p>This node is identified as a root cause. It has no upstream dependencies.</p>
          </div>
        )}

        <section>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
            <Activity className="w-4 h-4" /> Summary
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
              <p className="text-xs text-slate-500 mb-1">Total Nodes</p>
              <p className="text-2xl font-bold text-slate-800">{analysis.summary.total_nodes}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
              <p className="text-xs text-slate-500 mb-1">Affected</p>
              <p className="text-2xl font-bold text-slate-800">{analysis.summary.affected_nodes}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
              <p className="text-xs text-slate-500 mb-1">Upstream</p>
              <p className="text-2xl font-bold text-slate-800">{analysis.summary.upstream_nodes}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
              <p className="text-xs text-slate-500 mb-1">Downstream</p>
              <p className="text-2xl font-bold text-slate-800">{analysis.summary.downstream_nodes}</p>
            </div>
          </div>
        </section>

        <section>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
            <ArrowUp className="w-4 h-4" /> Upstream Dependencies ({analysis.upstream.length})
          </h3>
          {analysis.upstream.length > 0 ? (
            <ul className="space-y-2">
              {analysis.upstream.map(id => (
                <li key={id} className="text-sm p-2 rounded bg-slate-50 border border-slate-100 text-slate-700 font-medium">
                  {getNodeLabel(id)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400 italic">No upstream dependencies.</p>
          )}
        </section>

        <section>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
            <ArrowDown className="w-4 h-4" /> Downstream Impact ({analysis.downstream.length})
          </h3>
          {analysis.downstream.length > 0 ? (
            <ul className="space-y-2">
              {analysis.downstream.map(id => (
                <li key={id} className="text-sm p-2 rounded bg-orange-50 border border-orange-100 text-orange-800 font-medium">
                  {getNodeLabel(id)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400 italic">No downstream systems affected.</p>
          )}
        </section>
      </div>
    </div>
  );
}
