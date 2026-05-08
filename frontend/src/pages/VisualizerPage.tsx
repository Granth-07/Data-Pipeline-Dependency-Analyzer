import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '../api/client';
import DAGCanvas from '../components/DAGCanvas';
import ImpactReport from '../components/ImpactReport';
import { NodeStatus } from '../types';
import { ArrowLeft, RefreshCw } from 'lucide-react';

export default function VisualizerPage() {
  const [searchParams] = useSearchParams();
  const pipelineId = searchParams.get('pipeline_id');
  const navigate = useNavigate();

  const [nodeStatuses, setNodeStatuses] = useState<Record<string, NodeStatus>>({});

  useEffect(() => {
    if (!pipelineId) {
      navigate('/');
    }
  }, [pipelineId, navigate]);

  const { data: graph, isLoading: isGraphLoading, error: graphError } = useQuery({
    queryKey: ['graph', pipelineId],
    queryFn: () => api.getGraph(pipelineId!),
    enabled: !!pipelineId,
  });

  const { mutate: analyzeNode, data: analysis, isPending: isAnalyzing } = useMutation({
    mutationFn: (nodeId: string) => api.analyzeNode(pipelineId!, nodeId),
    onSuccess: (data) => {
      setNodeStatuses(data.node_statuses);
    },
  });

  const handleNodeClick = (nodeId: string) => {
    analyzeNode(nodeId);
  };

  const handleReset = () => {
    setNodeStatuses({});
  };

  if (!pipelineId) return null;

  if (isGraphLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
        <h2 className="text-xl font-semibold text-slate-700 animate-pulse">Loading Pipeline Graph...</h2>
      </div>
    );
  }

  if (graphError || !graph) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-red-100 max-w-md text-center">
          <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <RefreshCw className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">Failed to load graph</h2>
          <p className="text-slate-500 mb-6">We couldn't retrieve the pipeline configuration. Please try uploading again.</p>
          <button 
            onClick={() => navigate('/')}
            className="px-4 py-2 bg-slate-900 text-white rounded-lg font-medium hover:bg-slate-800 transition-colors"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col h-screen overflow-hidden">
      <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 flex-shrink-0 z-20 shadow-sm">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate('/')}
            className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors"
            title="Upload new pipeline"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-bold text-slate-800">
            Pipeline: <span className="text-blue-600 font-mono text-sm ml-1 bg-blue-50 px-2 py-1 rounded">{pipelineId}</span>
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {Object.keys(nodeStatuses).length > 0 && (
            <button 
              onClick={handleReset}
              className="px-4 py-1.5 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Reset View
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden">
        <div className="flex-1 p-4 relative">
          <DAGCanvas 
            graph={graph} 
            nodeStatuses={nodeStatuses} 
            onNodeClick={handleNodeClick} 
          />
        </div>
        <ImpactReport 
          graph={graph}
          analysis={analysis || null}
          isLoading={isAnalyzing}
        />
      </main>
    </div>
  );
}
