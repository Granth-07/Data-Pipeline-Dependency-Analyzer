import { useEffect, useRef } from 'react';
import * as d3 from 'd3';
// @ts-ignore - dagre-d3 types might be incomplete
import dagreD3 from 'dagre-d3';
import { PipelineGraph, NodeStatus } from '../types';

interface DAGCanvasProps {
  graph: PipelineGraph;
  nodeStatuses: Record<string, NodeStatus>;
  onNodeClick: (nodeId: string) => void;
}

export default function DAGCanvas({ graph, nodeStatuses, onNodeClick }: DAGCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!svgRef.current || !graph || !containerRef.current) return;

    const svg = d3.select(svgRef.current);
    const inner = svg.select<SVGGElement>('g');
    
    // Clear previous graph
    inner.selectAll('*').remove();

    // Create dagre graph
    const g = new dagreD3.graphlib.Graph()
      .setGraph({
        rankdir: 'LR',
        marginx: 40,
        marginy: 40,
        nodesep: 50,
        ranksep: 80,
      })
      .setDefaultEdgeLabel(() => ({}));

    // Add nodes
    graph.nodes.forEach(node => {
      const status = nodeStatuses[node.id] || node.status;
      const classNames = `node ${status}`;
      
      const label = `
        <div style="padding: 10px; font-family: sans-serif;">
          <div style="font-weight: bold; font-size: 14px; margin-bottom: 4px;">${node.label}</div>
          <div style="font-size: 11px; color: #555;">Type: ${node.type}</div>
          <div style="font-size: 11px; color: #555;">Owner: ${node.owner}</div>
        </div>
      `;

      g.setNode(node.id, {
        labelType: 'html',
        label: label,
        class: classNames,
        rx: 8,
        ry: 8,
        padding: 0
      });
    });

    // Add edges
    graph.edges.forEach(edge => {
      g.setEdge(edge.source, edge.target, {
        curve: d3.curveBasis,
        arrowhead: 'vee'
      });
    });

    // Render
    const render = new dagreD3.render();
    render(inner as any, g as any);

    // Setup zoom
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .on('zoom', (e) => {
        inner.attr('transform', e.transform);
      });
    
    svg.call(zoom);

    // Center the graph
    const containerWidth = containerRef.current.clientWidth;
    const containerHeight = containerRef.current.clientHeight;
    const graphWidth = (g.graph() as any).width || 0;
    const graphHeight = (g.graph() as any).height || 0;

    const initialScale = Math.min(
      (containerWidth - 40) / graphWidth,
      (containerHeight - 40) / graphHeight,
      1
    );

    const xCenterOffset = (containerWidth - graphWidth * initialScale) / 2;
    const yCenterOffset = (containerHeight - graphHeight * initialScale) / 2;

    svg.call(
      zoom.transform, 
      d3.zoomIdentity.translate(xCenterOffset, yCenterOffset).scale(initialScale)
    );

    // Add click handlers
    inner.selectAll('g.node')
      .on('click', (_e, id) => {
        onNodeClick(id as string);
      })
      .style('cursor', 'pointer');

  }, [graph, nodeStatuses, onNodeClick]);

  return (
    <div ref={containerRef} className="w-full h-full bg-slate-50/50 relative overflow-hidden rounded-xl border border-slate-200 shadow-inner">
      <svg ref={svgRef} className="w-full h-full">
        <g />
      </svg>
      <div className="absolute top-4 left-4 bg-white/90 backdrop-blur p-3 rounded-lg shadow-sm border border-slate-200 text-xs font-medium space-y-2">
        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-green-200 border border-green-600"></div> Healthy</div>
        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-red-200 border border-red-600 animate-pulse"></div> Failed</div>
        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-orange-100 border border-orange-600"></div> Affected</div>
        <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-red-500 border border-red-800"></div> Root Cause</div>
      </div>
    </div>
  );
}
