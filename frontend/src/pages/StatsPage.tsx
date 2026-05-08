import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, UploadCloud, AlertCircle } from 'lucide-react';
import * as d3 from 'd3';
import { api } from '../api/client';
import { NodeStats } from '../types';
import clsx from 'clsx';

export default function StatsPage() {
  const navigate = useNavigate();
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<NodeStats[] | null>(null);
  
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { mutate: uploadLogs, isPending } = useMutation({
    mutationFn: api.analyzeLogs,
    onSuccess: (data) => {
      setStats(data.sort((a, b) => b.failure_count - a.failure_count));
    },
    onError: (err: any) => {
      setError(err?.response?.data?.detail || 'Failed to analyze logs');
    },
  });

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    setError(null);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (!file.name.endsWith('.csv')) {
        setError('Only .csv files are supported');
        return;
      }
      uploadLogs(file);
    }
  }, [uploadLogs]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    setError(null);
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.name.endsWith('.csv')) {
        setError('Only .csv files are supported');
        return;
      }
      uploadLogs(file);
    }
  };

  // D3 Chart Rendering
  useEffect(() => {
    if (!stats || stats.length === 0 || !svgRef.current || !containerRef.current) return;

    const margin = { top: 30, right: 30, bottom: 40, left: 150 };
    const width = containerRef.current.clientWidth - margin.left - margin.right;
    const height = stats.length * 50;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const chartSvg = svg
      .attr('width', width + margin.left + margin.right)
      .attr('height', height + margin.top + margin.bottom)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Define gradient
    const defs = chartSvg.append('defs');
    const gradient = defs.append('linearGradient')
      .attr('id', 'bar-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '100%')
      .attr('y2', '0%');
    gradient.append('stop').attr('offset', '0%').attr('stop-color', '#f97316'); // orange
    gradient.append('stop').attr('offset', '100%').attr('stop-color', '#ef4444'); // red

    const x = d3.scaleLinear()
      .domain([0, d3.max(stats, d => d.failure_count) || 0])
      .range([0, width]);

    const y = d3.scaleBand()
      .domain(stats.map(d => d.node_id))
      .range([0, height])
      .padding(0.2);

    // Add X-axis gridlines
    chartSvg.append('g')
      .attr('class', 'grid')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).tickSize(-height).tickFormat(() => ''))
      .attr('color', '#f1f5f9');

    // Add X axis
    chartSvg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(5))
      .attr('color', '#64748b');

    // Add Y axis
    chartSvg.append('g')
      .call(d3.axisLeft(y))
      .attr('color', '#64748b')
      .selectAll('text')
      .attr('class', 'font-medium text-slate-700 text-xs');

    // Add bars with animation
    chartSvg.selectAll('.bar')
      .data(stats)
      .enter()
      .append('rect')
      .attr('class', 'bar')
      .attr('y', d => y(d.node_id) || 0)
      .attr('height', y.bandwidth())
      .attr('x', 0)
      .attr('width', 0)
      .attr('fill', 'url(#bar-gradient)')
      .attr('rx', 4)
      .transition()
      .duration(800)
      .attr('width', d => x(d.failure_count));

    // Add labels at the end of bars
    chartSvg.selectAll('.label')
      .data(stats)
      .enter()
      .append('text')
      .attr('class', 'label')
      .attr('y', d => (y(d.node_id) || 0) + y.bandwidth() / 2)
      .attr('x', d => x(d.failure_count) + 5)
      .attr('alignment-baseline', 'middle')
      .attr('fill', '#475569')
      .attr('font-size', '12px')
      .attr('font-weight', '500')
      .attr('opacity', 0)
      .text(d => d.failure_count)
      .transition()
      .duration(800)
      .attr('opacity', 1);

  }, [stats]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="h-16 bg-white border-b border-slate-200 flex items-center px-6 flex-shrink-0 z-20 shadow-sm">
        <button 
          onClick={() => navigate('/')}
          className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors mr-4"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-bold text-slate-800">Spark Log Analytics</h1>
      </header>

      <main className="flex-1 p-6 overflow-auto">
        {!stats ? (
          <div className="max-w-xl mx-auto mt-10">
            <form 
              className={clsx(
                "relative flex flex-col items-center justify-center w-full h-80 rounded-2xl border-4 border-dashed transition-all duration-300 bg-white",
                dragActive 
                  ? "border-blue-500 bg-blue-50 scale-105 shadow-xl" 
                  : "border-slate-300 hover:border-blue-400 hover:bg-slate-50"
              )}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <input 
                type="file" 
                id="log-upload" 
                className="hidden" 
                accept=".csv"
                onChange={handleChange}
                disabled={isPending}
              />
              <label 
                htmlFor="log-upload"
                className="flex flex-col items-center justify-center w-full h-full cursor-pointer p-6"
              >
                {isPending ? (
                  <div className="animate-pulse flex flex-col items-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
                    <p className="text-xl font-semibold text-blue-600">Analyzing Logs...</p>
                  </div>
                ) : (
                  <>
                    <UploadCloud className={clsx("w-20 h-20 mb-6 transition-colors duration-300", dragActive ? "text-blue-500" : "text-slate-400")} />
                    <p className="mb-2 text-xl font-semibold text-slate-700">
                      <span className="text-blue-600 hover:text-blue-700 underline decoration-2 underline-offset-4">Click to upload</span> or drag and drop
                    </p>
                    <p className="text-sm text-slate-500 font-medium">Only .csv files are supported</p>
                  </>
                )}
              </label>
            </form>

            {error && (
              <div className="mt-6 p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-3 text-red-700 shadow-sm animate-in fade-in slide-in-from-bottom-2">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <p className="font-medium">{error}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Section 1: D3 Horizontal Bar Chart */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <h2 className="text-lg font-bold text-slate-800 mb-6">Failure Count per Node</h2>
              <div ref={containerRef} className="w-full overflow-x-auto">
                <svg ref={svgRef}></svg>
              </div>
            </div>

            {/* Section 2: Stats Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-800">
                    <tr>
                      <th className="px-6 py-4 font-bold">Node ID</th>
                      <th className="px-6 py-4 font-bold">Failure Count</th>
                      <th className="px-6 py-4 font-bold">Total Runs</th>
                      <th className="px-6 py-4 font-bold">Success Rate</th>
                      <th className="px-6 py-4 font-bold">Avg Duration (ms)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.map((stat, idx) => (
                      <tr key={stat.node_id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                        <td className="px-6 py-4 font-medium text-slate-900">{stat.node_id}</td>
                        <td className="px-6 py-4 text-red-600 font-semibold">{stat.failure_count}</td>
                        <td className="px-6 py-4">{stat.total_runs}</td>
                        <td className="px-6 py-4">
                          <span className={clsx(
                            "px-2.5 py-1 rounded-full text-xs font-semibold",
                            stat.success_rate >= 0.9 ? "bg-green-100 text-green-700" : 
                            stat.success_rate >= 0.7 ? "bg-orange-100 text-orange-700" : "bg-red-100 text-red-700"
                          )}>
                            {(stat.success_rate * 100).toFixed(1)}%
                          </span>
                        </td>
                        <td className="px-6 py-4 font-mono text-slate-500">{Math.round(stat.avg_duration_ms)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
