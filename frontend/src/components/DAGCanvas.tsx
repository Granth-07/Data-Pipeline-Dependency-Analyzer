import { useEffect, useState, useMemo } from 'react';
import ReactFlow, {
  MiniMap,
  Background,
  useNodesState,
  useEdgesState,
  useViewport,
  ReactFlowProvider,
  MarkerType,
  useReactFlow
} from 'reactflow';
import { 
  Maximize, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  Lock, 
  Unlock 
} from 'lucide-react';
import dagre from 'dagre';
import { PipelineGraph, NodeStatus } from '../types';
import CustomNodeCard from './CustomNodeCard';
import clsx from 'clsx';

interface DAGCanvasProps {
  graph: PipelineGraph;
  nodeStatuses: Record<string, NodeStatus>;
  onNodeClick: (nodeId: string) => void;
  selectedNodeId: string | null;
  isImpactPathOnly?: boolean;
  onReset?: () => void;
}

// Map custom node types
const nodeTypes = {
  customNode: CustomNodeCard,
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

interface SwimlanesProps {
  activeLanes: number[];
}

// Background Swimlanes drawing component
function Swimlanes({ activeLanes }: SwimlanesProps) {
  const { x, zoom } = useViewport();
  
  const lanes = [
    'Sources',
    'Bronze/Raw',
    'Silver/Cleaned',
    'Gold/Aggregated',
    'Dashboards',
    'ML/Features',
    'Quality Checks'
  ];

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-0 select-none">
      {activeLanes.map((laneIdx, colIdx) => {
        const laneName = lanes[laneIdx];
        const left = colIdx * 300 * zoom + x;
        const width = 300 * zoom;
        return (
          <div 
            key={laneName} 
            className="absolute top-0 bottom-0 border-r border-white/[0.03] flex flex-col pt-4 transition-all"
            style={{ 
              left: `${left}px`, 
              width: `${width}px`,
              background: colIdx % 2 === 0 ? 'rgba(255, 255, 255, 0.003)' : 'transparent'
            }}
          >
            {/* Swimlane lane label */}
            <div 
              className="px-3.5 py-1.5 rounded-full bg-[#12111d]/90 border border-white/[0.04] text-[9px] font-black uppercase text-slate-500 tracking-widest w-fit mx-auto shadow-md"
              style={{ transform: `scale(${Math.min(1.2, Math.max(0.75, zoom))})` }}
            >
              {laneName}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Inner canvas component to use hooks from ReactFlowProvider
function FlowCanvasInner({
  graph,
  nodeStatuses,
  onNodeClick,
  selectedNodeId,
  isImpactPathOnly,
  onReset
}: DAGCanvasProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isPanLocked, setIsPanLocked] = useState(false);
  const { fitView, zoomIn, zoomOut } = useReactFlow();

  // Compute active lanes list dynamically
  const activeLanes = useMemo(() => {
    if (!graph?.nodes) return [];
    
    const activeNodesList = Object.keys(nodeStatuses);
    const nodesToLayout = graph.nodes.filter(node => {
      if (!isImpactPathOnly) return true;
      if (activeNodesList.length === 0) return true;
      return nodeStatuses[node.id] === 'failed' || 
             nodeStatuses[node.id] === 'root_cause' || 
             nodeStatuses[node.id] === 'affected' ||
             node.id === selectedNodeId;
    });

    const uniqueLaneIndexes = Array.from(
      new Set(nodesToLayout.map(n => getLaneInfo(n.id, n.type).index))
    ).sort((a, b) => a - b);

    return uniqueLaneIndexes;
  }, [graph, nodeStatuses, isImpactPathOnly, selectedNodeId]);

  // Map each active lane index to a compacted column index
  const laneColMap = useMemo(() => {
    const map = new Map<number, number>();
    activeLanes.forEach((laneIdx, colIdx) => {
      map.set(laneIdx, colIdx);
    });
    return map;
  }, [activeLanes]);

  useEffect(() => {
    if (!graph) return;

    // Filter nodes and edges if "Isolate Impact Path" is enabled
    // Only keep root_cause, failed, affected, or active path nodes
    const activeNodesList = Object.keys(nodeStatuses);
    const nodesToLayout = graph.nodes.filter(node => {
      if (!isImpactPathOnly) return true;
      if (activeNodesList.length === 0) return true;
      return nodeStatuses[node.id] === 'failed' || 
             nodeStatuses[node.id] === 'root_cause' || 
             nodeStatuses[node.id] === 'affected' ||
             node.id === selectedNodeId;
    });

    const nodeIds = new Set(nodesToLayout.map(n => n.id));
    const edgesToLayout = graph.edges.filter(edge => {
      return nodeIds.has(edge.source) && nodeIds.has(edge.target);
    });

    // Run dagre layout
    const dagreGraph = new dagre.graphlib.Graph();
    dagreGraph.setDefaultEdgeLabel(() => ({}));
    dagreGraph.setGraph({ rankdir: 'LR', nodesep: 60, ranksep: 100 }); // reduced spacing

    nodesToLayout.forEach((node) => {
      dagreGraph.setNode(node.id, { width: 240, height: 110 });
    });

    edgesToLayout.forEach((edge) => {
      dagreGraph.setEdge(edge.source, edge.target);
    });

    dagre.layout(dagreGraph);

    // Build React Flow nodes
    const formattedNodes = nodesToLayout.map((node) => {
      const nodeWithPosition = dagreGraph.node(node.id) || { y: 200 };
      const laneInfo = getLaneInfo(node.id, node.type);
      
      // Determine compacted column coordinate
      const colIdx = laneColMap.get(laneInfo.index) ?? 0;
      const xPos = colIdx * 300 + 40; // reduced column spacing and shifted left
      
      const status = nodeStatuses[node.id] || node.status || 'idle';
      
      return {
        id: node.id,
        type: 'customNode',
        data: {
          id: node.id,
          label: node.label,
          type: node.type,
          status: status,
          owner: node.owner,
          sla: node.sla,
          isHighlighted: selectedNodeId === node.id,
          node: node // pass full node payload
        },
        position: {
          x: xPos,
          y: nodeWithPosition.y - 55 // Center vertically
        }
      };
    });

    // Build React Flow edges
    const formattedEdges = edgesToLayout.map((edge, idx) => {
      const sourceStatus = nodeStatuses[edge.source];
      const targetStatus = nodeStatuses[edge.target];
      
      // Edge is failed/affected if connects failed/affected nodes
      const isFailedPath = (sourceStatus === 'failed' || sourceStatus === 'root_cause') && 
                           (targetStatus === 'failed' || targetStatus === 'affected');
      
      const isAffectedPath = sourceStatus === 'affected' && targetStatus === 'affected';

      const isPathActive = !!(isFailedPath || isAffectedPath || (selectedNodeId && (edge.source === selectedNodeId || edge.target === selectedNodeId)));

      return {
        id: `e-${edge.source}-${edge.target}-${idx}`,
        source: edge.source,
        target: edge.target,
        type: 'smoothstep',
        animated: isPathActive,
        style: {
          stroke: isFailedPath 
            ? '#ef4444' 
            : isAffectedPath 
              ? '#f97316' 
              : isPathActive
                ? '#a78bfa'
                : 'rgba(255, 255, 255, 0.12)',
          strokeWidth: isPathActive ? 2.5 : 1.5,
          transition: 'stroke 0.3s, stroke-width 0.3s'
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 12,
          height: 12,
          color: isFailedPath 
            ? '#ef4444' 
            : isAffectedPath 
              ? '#f97316' 
              : isPathActive
                ? '#a78bfa'
                : 'rgba(255, 255, 255, 0.2)'
        }
      };
    });

    setNodes(formattedNodes);
    setEdges(formattedEdges);
  }, [graph, nodeStatuses, selectedNodeId, isImpactPathOnly, laneColMap, setNodes, setEdges]);

  // Fit View on node count changes automatically
  useEffect(() => {
    if (nodes.length > 0) {
      const timer = setTimeout(() => {
        fitView({ padding: 0.15, duration: 400 });
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [nodes.length, fitView]);

  // Canvas click to select node
  const onNodeClickCallback = (_event: React.MouseEvent, node: any) => {
    onNodeClick(node.id);
  };

  return (
    <div className="w-full h-full relative">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClickCallback}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1.1 }}
        minZoom={0.1}
        maxZoom={1.5}
        panOnDrag={!isPanLocked}
        zoomOnScroll={!isPanLocked}
        zoomOnDoubleClick={!isPanLocked}
        className="z-10"
      >
        <Swimlanes activeLanes={activeLanes} />
        <Background color="rgba(255, 255, 255, 0.01)" gap={16} />
        
        {/* Floating Canvas Controls */}
        <div className="absolute bottom-5 left-5 z-20 flex items-center gap-1.5 p-1.5 bg-[#12111d]/90 backdrop-blur-md border border-white/[0.08] rounded-xl shadow-2xl">
          <button 
            onClick={() => fitView({ padding: 0.15, duration: 400 })}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/[0.04] rounded-lg transition-all"
            title="Fit Graph"
          >
            <Maximize className="w-4 h-4" />
          </button>
          <button 
            onClick={() => zoomIn()}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/[0.04] rounded-lg transition-all"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button 
            onClick={() => zoomOut()}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/[0.04] rounded-lg transition-all"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          {onReset && (
            <button 
              onClick={onReset}
              className="p-2 text-slate-400 hover:text-white hover:bg-white/[0.04] rounded-lg transition-all"
              title="Reset Layout"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <div className="w-[1px] h-5 bg-white/[0.08] mx-0.5" />
          <button 
            onClick={() => setIsPanLocked(!isPanLocked)}
            className={clsx(
              "p-2 rounded-lg transition-all flex items-center gap-1 border",
              isPanLocked 
                ? "text-red-400 bg-red-500/10 border-red-500/20" 
                : "text-slate-400 hover:text-white hover:bg-white/[0.04] border-transparent"
            )}
            title={isPanLocked ? "Unlock Canvas Panning" : "Lock Canvas Panning"}
          >
            {isPanLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            <span className="text-[9px] font-bold tracking-tight uppercase px-0.5">
              {isPanLocked ? "Locked" : "Lock"}
            </span>
          </button>
        </div>

        <MiniMap 
          nodeColor={(node: any) => {
            const status = node.data?.status || 'idle';
            if (status === 'failed' || status === 'root_cause') return '#ef4444';
            if (status === 'affected') return '#f97316';
            if (status === 'healthy') return '#10b981';
            return '#272535';
          }}
          maskColor="rgba(0, 0, 0, 0.6)"
          style={{ width: 180, height: 135 }} // 25% larger than original size
          className="!bg-[#12111d]/90 !border-white/[0.05] !rounded-xl !shadow-xl !overflow-hidden hidden sm:block"
        />
      </ReactFlow>
    </div>
  );
}

export default function DAGCanvas(props: DAGCanvasProps) {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
