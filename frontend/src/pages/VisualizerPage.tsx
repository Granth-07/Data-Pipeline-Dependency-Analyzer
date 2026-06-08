import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '../api/client';
import DAGCanvas from '../components/DAGCanvas';
import ImpactReport from '../components/ImpactReport';
import LineageToolbar from '../components/LineageToolbar';
import KPIDashboard from '../components/KPIDashboard';
import { NodeStatus, PipelineGraph, AnalysisResult } from '../types';
import { ArrowLeft, RefreshCw, Bell, Settings, AlertOctagon } from 'lucide-react';
import { getEnrichedMetadata } from '../utils/metadataHelper';

export default function VisualizerPage() {
  const [searchParams] = useSearchParams();
  const pipelineId = searchParams.get('pipeline_id');
  const navigate = useNavigate();

  // Active state
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeStatuses, setNodeStatuses] = useState<Record<string, NodeStatus>>({});
  const [simulationAnalysis, setSimulationAnalysis] = useState<AnalysisResult | null>(null);

  // Filters state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLayer, setSelectedLayer] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [showCriticalOnly, setShowCriticalOnly] = useState(false);
  const [showImpactedOnly, setShowImpactedOnly] = useState(false);
  const [isImpactPathOnly, setIsImpactPathOnly] = useState(false);

  useEffect(() => {
    if (!pipelineId) {
      navigate('/');
    }
  }, [pipelineId, navigate]);

  // Fetch Graph
  const { data: graph, isLoading: isGraphLoading, error: graphError } = useQuery({
    queryKey: ['graph', pipelineId],
    queryFn: () => api.getGraph(pipelineId!),
    enabled: !!pipelineId,
  });

  // Analyze Node Mutation (API-based)
  const { mutate: analyzeNode, data: apiAnalysis, isPending: isAnalyzing } = useMutation({
    mutationFn: (nodeId: string) => api.analyzeNode(pipelineId!, nodeId),
    onSuccess: (data) => {
      setNodeStatuses(data.node_statuses);
      setSimulationAnalysis(null); // Clear manual simulation overrides
    },
  });

  // Handle Node Selection
  const handleNodeClick = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    analyzeNode(nodeId);
  };

  // Reset View
  const handleReset = () => {
    setNodeStatuses({});
    setSimulationAnalysis(null);
    setSelectedNodeId(null);
    setSearchQuery('');
    setSelectedLayer('');
    setSelectedType('');
    setSelectedStatus('');
    setShowCriticalOnly(false);
    setShowImpactedOnly(false);
    setIsImpactPathOnly(false);
  };

  // Helper to determine lane index and name
  function getLaneInfo(nodeId: string, nodeType: string) {
    const idLower = nodeId.toLowerCase();
    if (nodeType === 'source') {
      return { index: 0, name: 'Sources' };
    }
    if (idLower.includes('quality') || idLower.includes('check') || idLower.includes('assert')) {
      return { index: 6, name: 'Quality Checks' };
    }
    if (nodeType === 'ml_input' || idLower.includes('feature') || idLower.includes('ml_')) {
      return { index: 5, name: 'ML/Features' };
    }
    if (nodeType === 'dashboard' || idLower.includes('report') || idLower.includes('db_') || idLower.includes('dash')) {
      return { index: 4, name: 'Dashboards' };
    }
    if (idLower.includes('gold') || idLower.includes('agg') || idLower.includes('sum')) {
      return { index: 3, name: 'Gold/Aggregated' };
    }
    if (idLower.includes('bronze') || idLower.includes('raw') || idLower.includes('stg_raw')) {
      return { index: 1, name: 'Bronze/Raw' };
    }
    return { index: 2, name: 'Silver/Cleaned' };
  }

  // Frontend Simulated Outage Propagation
  const handleSimulateFailure = (nodeId: string) => {
    if (!graph) return;
    
    const newStatuses: Record<string, NodeStatus> = {};
    graph.nodes.forEach(n => {
      newStatuses[n.id] = 'healthy';
    });

    newStatuses[nodeId] = 'root_cause';

    const queue = [nodeId];
    const visited = new Set<string>([nodeId]);
    const downstream: string[] = [];

    while (queue.length > 0) {
      const current = queue.shift()!;
      graph.edges.forEach(edge => {
        if (edge.source === current) {
          if (!visited.has(edge.target)) {
            visited.add(edge.target);
            newStatuses[edge.target] = 'affected';
            downstream.push(edge.target);
            queue.push(edge.target);
          }
        }
      });
    }

    const upstreamQueue = [nodeId];
    const upstreamVisited = new Set<string>([nodeId]);
    const upstream: string[] = [];

    while (upstreamQueue.length > 0) {
      const current = upstreamQueue.shift()!;
      graph.edges.forEach(edge => {
        if (edge.target === current) {
          if (!upstreamVisited.has(edge.source)) {
            upstreamVisited.add(edge.source);
            upstream.push(edge.source);
            upstreamQueue.push(edge.source);
          }
        }
      });
    }

    const mockAnalysis: AnalysisResult = {
      failed_node: nodeId,
      upstream,
      downstream,
      node_statuses: newStatuses,
      summary: {
        total_nodes: graph.nodes.length,
        affected_nodes: downstream.length + 1,
        upstream_nodes: upstream.length,
        downstream_nodes: downstream.length
      },
      is_root_source: upstream.length === 0
    };

    setNodeStatuses(newStatuses);
    setSimulationAnalysis(mockAnalysis);
  };

  const handleSimulateDelay = (nodeId: string) => {
    if (!graph) return;
    
    const newStatuses: Record<string, NodeStatus> = {};
    graph.nodes.forEach(n => {
      newStatuses[n.id] = 'healthy';
    });

    // Mark root delay as affected
    newStatuses[nodeId] = 'affected';

    const queue = [nodeId];
    const visited = new Set<string>([nodeId]);
    const downstream: string[] = [];

    while (queue.length > 0) {
      const current = queue.shift()!;
      graph.edges.forEach(edge => {
        if (edge.source === current) {
          if (!visited.has(edge.target)) {
            visited.add(edge.target);
            newStatuses[edge.target] = 'affected'; // delay cascades
            downstream.push(edge.target);
            queue.push(edge.target);
          }
        }
      });
    }

    const upstreamQueue = [nodeId];
    const upstreamVisited = new Set<string>([nodeId]);
    const upstream: string[] = [];

    while (upstreamQueue.length > 0) {
      const current = upstreamQueue.shift()!;
      graph.edges.forEach(edge => {
        if (edge.target === current) {
          if (!upstreamVisited.has(edge.source)) {
            upstreamVisited.add(edge.source);
            upstream.push(edge.source);
            upstreamQueue.push(edge.source);
          }
        }
      });
    }

    const mockAnalysis: AnalysisResult = {
      failed_node: nodeId,
      upstream,
      downstream,
      node_statuses: newStatuses,
      summary: {
        total_nodes: graph.nodes.length,
        affected_nodes: downstream.length,
        upstream_nodes: upstream.length,
        downstream_nodes: downstream.length
      },
      is_root_source: upstream.length === 0
    };

    setNodeStatuses(newStatuses);
    setSimulationAnalysis(mockAnalysis);
  };

  if (!pipelineId) return null;

  // Loading indicator
  if (isGraphLoading) {
    return (
      <div className="min-h-screen bg-[#07060a] flex flex-col items-center justify-center relative overflow-hidden">
        <div className="absolute w-[400px] h-[400px] bg-violet-600/10 rounded-full blur-[100px] animate-pulse" />
        <div className="flex flex-col items-center space-y-4 z-10">
          <div className="w-16 h-16 rounded-2xl bg-[#12111d] border border-white/[0.05] flex items-center justify-center shadow-lg shadow-violet-500/10">
            <div className="w-8 h-8 rounded-full border-2 border-violet-500/20 border-t-violet-500 animate-spin" />
          </div>
          <h2 className="text-sm font-semibold tracking-wider uppercase text-slate-300 animate-pulse">
            Analyzing graph structure...
          </h2>
          <p className="text-xs text-slate-500">Resolving topological dependencies</p>
        </div>
      </div>
    );
  }

  // Error boundary
  if (graphError || !graph) {
    return (
      <div className="min-h-screen bg-[#07060a] flex flex-col items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute w-[300px] h-[300px] bg-red-600/5 rounded-full blur-[100px]" />
        
        <div className="bg-[#12111d]/90 backdrop-blur-xl p-8 rounded-2xl shadow-2xl border border-red-500/10 max-w-md w-full text-center z-10">
          <div className="w-14 h-14 bg-red-500/10 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-red-500/20">
            <AlertOctagon className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-white mb-2">Graph Resolution Failed</h2>
          <p className="text-xs text-slate-400 mb-6 leading-relaxed">
            We couldn't retrieve or parse the pipeline dependency structure. Ensure the uploaded configuration contains valid JSON/YAML syntax.
          </p>
          <button 
            onClick={() => navigate('/')}
            className="w-full py-2.5 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white rounded-xl text-xs font-semibold shadow-lg shadow-red-900/25 transition-all"
          >
            Return to Upload
          </button>
        </div>
      </div>
    );
  }

  // Apply filters on nodes for presentation layer
  const filteredNodes = graph.nodes.filter(node => {
    // 1. Search Query Filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const meta = getEnrichedMetadata(node.id, node.type);
      const matches = node.id.toLowerCase().includes(q) ||
                      (node.label && node.label.toLowerCase().includes(q)) ||
                      (node.owner && node.owner.toLowerCase().includes(q)) ||
                      (meta.team && meta.team.toLowerCase().includes(q)) ||
                      (meta.tableName && meta.tableName.toLowerCase().includes(q));
      if (!matches) return false;
    }

    // 2. Layer Filter
    if (selectedLayer) {
      const laneInfo = getLaneInfo(node.id, node.type);
      if (laneInfo.name !== selectedLayer) return false;
    }

    // 3. Type Filter
    if (selectedType) {
      if (node.type !== selectedType) return false;
    }

    // 4. Status Filter
    if (selectedStatus) {
      const status = nodeStatuses[node.id] || node.status || 'idle';
      if (status !== selectedStatus) return false;
    }

    // 5. Criticality Filter
    if (showCriticalOnly) {
      const meta = getEnrichedMetadata(node.id, node.type);
      if (!meta.isCritical) return false;
    }

    // 6. Impacted Only Filter
    if (showImpactedOnly) {
      const status = nodeStatuses[node.id] || node.status || 'idle';
      if (status !== 'failed' && status !== 'root_cause' && status !== 'affected') return false;
    }

    return true;
  });

  const filteredNodeIds = new Set(filteredNodes.map(n => n.id));
  const filteredEdges = graph.edges.filter(edge => {
    return filteredNodeIds.has(edge.source) && filteredNodeIds.has(edge.target);
  });

  const filteredGraph: PipelineGraph = {
    ...graph,
    nodes: filteredNodes,
    edges: filteredEdges
  };

  // Determine active analysis payload
  const currentAnalysis = simulationAnalysis || apiAnalysis || null;

  return (
    <div className="min-h-screen bg-[#07060a] text-slate-100 flex flex-col h-screen overflow-hidden relative">
      {/* Background Decorators */}
      <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-purple-600/5 rounded-full blur-[130px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[20%] w-[500px] h-[500px] bg-indigo-600/5 rounded-full blur-[130px] pointer-events-none" />

      {/* Header */}
      <header className="h-16 bg-[#0a0a0f]/60 backdrop-blur-xl border-b border-white/[0.04] flex items-center justify-between px-6 flex-shrink-0 z-20 shadow-sm">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate('/')}
            className="p-2 hover:bg-white/[0.04] rounded-xl text-slate-400 hover:text-slate-200 transition-colors"
            title="Upload new pipeline"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          
          <div className="h-4 w-[1px] bg-white/[0.08]" />

          <h1 className="text-sm font-bold text-white flex items-center gap-2">
            <span>Observability Lineage:</span>
            <span className="font-mono text-xs font-semibold bg-violet-500/10 text-violet-300 border border-violet-500/20 px-2.5 py-1 rounded-full shadow-inner">
              {pipelineId}
            </span>
          </h1>
        </div>

        {/* Tab Pills */}
        <div className="hidden md:flex items-center gap-1.5 bg-[#12111a]/85 p-1 rounded-full border border-white/[0.04]">
          <Link
            to={`/visualizer?pipeline_id=${pipelineId}`}
            className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#201e2b] text-white shadow-sm transition-all"
          >
            Visualizer Canvas
          </Link>
          <Link
            to="/stats"
            className="px-4 py-1.5 rounded-full text-xs font-medium text-slate-400 hover:text-slate-200 transition-all"
          >
            Log Analytics
          </Link>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <button 
              onClick={handleReset}
              className="px-3 py-1.5 text-xs font-semibold text-slate-300 bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.05] rounded-xl transition-all flex items-center gap-1.5"
            >
              <RefreshCw className="w-3 h-3" /> Reset View
            </button>
            <button className="p-2 hover:bg-white/[0.04] rounded-full text-slate-400 hover:text-slate-200 transition-all">
              <Bell className="w-4 h-4" />
            </button>
            <button className="p-2 hover:bg-white/[0.04] rounded-full text-slate-400 hover:text-slate-200 transition-all">
              <Settings className="w-4 h-4" />
            </button>
          </div>

          <div className="h-4 w-[1px] bg-white/[0.08]" />

          <div className="flex items-center gap-2 bg-[#12111a] pl-2 pr-3.5 py-1 rounded-full border border-white/[0.04]">
            <div className="w-6 h-6 rounded-full bg-violet-500/20 border border-violet-500/30 flex items-center justify-center">
              <span className="text-[10px] font-bold text-violet-300">OP</span>
            </div>
            <span className="text-[10px] font-bold text-slate-300">Operator</span>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <main className="flex-1 flex flex-col md:flex-row overflow-hidden z-10">
        
        {/* Left Area: KPIs + Toolbar + Canvas */}
        <div className="flex-1 p-5 flex flex-col gap-4 overflow-hidden h-full">
          {/* KPI Dashboard */}
          <KPIDashboard 
            graph={graph} 
            nodeStatuses={nodeStatuses} 
            analysisSummary={currentAnalysis?.summary} 
          />

          {/* Filtering Toolbar */}
          <LineageToolbar 
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedLayer={selectedLayer}
            onLayerChange={setSelectedLayer}
            selectedType={selectedType}
            onTypeChange={setSelectedType}
            selectedStatus={selectedStatus}
            onStatusChange={setSelectedStatus}
            showCriticalOnly={showCriticalOnly}
            onCriticalOnlyChange={setShowCriticalOnly}
            showImpactedOnly={showImpactedOnly}
            onImpactedOnlyChange={setShowImpactedOnly}
            onReset={handleReset}
          />

          {/* React Flow Canvas */}
          <div className="flex-1 rounded-2xl border border-white/[0.05] bg-[#0d0c13]/55 overflow-hidden shadow-2xl relative">
            <DAGCanvas 
              graph={filteredGraph} 
              nodeStatuses={nodeStatuses} 
              onNodeClick={handleNodeClick}
              selectedNodeId={selectedNodeId}
              isImpactPathOnly={isImpactPathOnly}
              onReset={handleReset}
            />
          </div>
        </div>

        {/* Right Area: Observability Detail Drawer */}
        <ImpactReport 
          graph={graph}
          analysis={currentAnalysis}
          isLoading={isAnalyzing}
          selectedNodeId={selectedNodeId}
          onClose={() => setSelectedNodeId(null)}
          onSimulateFailure={handleSimulateFailure}
          onSimulateDelay={handleSimulateDelay}
          onToggleImpactPathOnly={() => setIsImpactPathOnly(!isImpactPathOnly)}
          isImpactPathOnly={isImpactPathOnly}
        />
      </main>
    </div>
  );
}
