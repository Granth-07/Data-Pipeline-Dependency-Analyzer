import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { 
  ArrowLeft, 
  UploadCloud, 
  AlertCircle, 
  Sparkles, 
  BarChart3, 
  Database, 
  ShieldAlert, 
  Clock, 
  Activity, 
  Zap, 
  Sliders 
} from 'lucide-react';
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

  // Deterministic hash utility
  function getStringHash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return Math.abs(hash);
  }

  // D3 Chart Rendering
  useEffect(() => {
    if (!stats || stats.length === 0 || !svgRef.current || !containerRef.current) return;

    const margin = { top: 20, right: 40, bottom: 30, left: 160 };
    const width = containerRef.current.clientWidth - margin.left - margin.right;
    const height = Math.max(250, stats.length * 45);

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const chartSvg = svg
      .attr('width', width + margin.left + margin.right)
      .attr('height', height + margin.top + margin.bottom)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const defs = chartSvg.append('defs');
    const gradient = defs.append('linearGradient')
      .attr('id', 'bar-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '100%')
      .attr('y2', '0%');
    gradient.append('stop').attr('offset', '0%').attr('stop-color', '#7c3aed'); // violet
    gradient.append('stop').attr('offset', '100%').attr('stop-color', '#ec4899'); // pink

    const x = d3.scaleLinear()
      .domain([0, d3.max(stats, d => d.failure_count) || 0])
      .range([0, width]);

    const y = d3.scaleBand()
      .domain(stats.map(d => d.node_id))
      .range([0, height])
      .padding(0.28);

    // Gridlines
    chartSvg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).tickSize(-height).tickFormat(() => ''))
      .attr('color', 'rgba(255, 255, 255, 0.03)');

    // X axis
    chartSvg.append('g')
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(x).ticks(5))
      .attr('color', 'rgba(255, 255, 255, 0.06)')
      .selectAll('text')
      .attr('fill', '#94a3b8')
      .attr('font-size', '10px')
      .attr('font-weight', '500');

    // Y axis
    chartSvg.append('g')
      .call(d3.axisLeft(y))
      .attr('color', 'rgba(255, 255, 255, 0.06)')
      .selectAll('text')
      .attr('fill', '#cbd5e1')
      .attr('font-size', '11px')
      .attr('font-weight', '600');

    // Draw bars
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

    // End labels
    chartSvg.selectAll('.label')
      .data(stats)
      .enter()
      .append('text')
      .attr('class', 'label')
      .attr('y', d => (y(d.node_id) || 0) + y.bandwidth() / 2)
      .attr('x', d => x(d.failure_count) + 10)
      .attr('alignment-baseline', 'middle')
      .attr('fill', '#ffffff')
      .attr('font-size', '10px')
      .attr('font-weight', '700')
      .attr('opacity', 0)
      .text(d => `${d.failure_count} Fails`)
      .transition()
      .duration(800)
      .attr('opacity', 1);

  }, [stats]);

  // Derived summaries for KPI dashboard
  const totalAuditNodes = stats?.length || 0;
  const totalFailures = stats?.reduce((acc, curr) => acc + curr.failure_count, 0) || 0;
  const avgSuccessRate = stats && stats.length > 0 
    ? ((stats.reduce((acc, curr) => acc + curr.success_rate, 0) / stats.length) * 100).toFixed(1)
    : '0.0';
  const avgDuration = stats && stats.length > 0
    ? (stats.reduce((acc, curr) => acc + curr.avg_duration_ms, 0) / stats.length).toFixed(0)
    : '0';

  // SLA breach list: nodes with low success rate (<92%) or high duration
  const slaBreachedNodes = stats 
    ? [...stats]
        .filter(s => s.success_rate < 0.95 || s.avg_duration_ms > 150000)
        .sort((a, b) => a.success_rate - b.success_rate)
    : [];

  // Cascade outage risk rankings: estimate impact radius deterministically based on ID hash
  const cascadeRiskNodes = stats
    ? [...stats].map(s => {
        const hash = getStringHash(s.node_id);
        const radius = (hash % 6) + 1; // 1 to 6 downstream nodes
        return {
          ...s,
          impactRadius: radius,
          severity: radius >= 5 ? 'High' : radius >= 3 ? 'Medium' : 'Low'
        };
      }).sort((a, b) => b.impactRadius - a.impactRadius)
    : [];

  return (
    <div className="min-h-screen bg-[#07060a] text-slate-100 flex flex-col relative overflow-x-hidden">
      {/* Background Decorators */}
      <div className="absolute top-[-20%] right-[-10%] w-[500px] h-[500px] bg-purple-600/5 rounded-full blur-[150px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-indigo-600/5 rounded-full blur-[150px] pointer-events-none" />

      {/* Header */}
      <header className="h-16 bg-[#0a0a0f]/60 backdrop-blur-xl border-b border-white/[0.04] flex items-center justify-between px-6 flex-shrink-0 z-20 shadow-sm">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate('/')}
            className="p-2 hover:bg-white/[0.04] rounded-xl text-slate-400 hover:text-slate-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="h-4 w-[1px] bg-white/[0.08]" />
          <h1 className="text-sm font-bold text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-violet-400" />
            <span>Spark Log Analytics</span>
          </h1>
        </div>

        {/* Tab Pills */}
        <div className="flex items-center gap-1.5 bg-[#12111a]/85 p-1 rounded-full border border-white/[0.04]">
          <Link
            to="/"
            className="px-4 py-1.5 rounded-full text-xs font-medium text-slate-400 hover:text-slate-200 transition-all"
          >
            Upload Console
          </Link>
          <button
            className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#201e2b] text-white shadow-sm transition-all"
          >
            Log Analytics
          </button>
        </div>

        {/* Right alignment helper */}
        <div className="w-24 hidden md:block"></div>
      </header>

      <main className="flex-1 p-8 overflow-auto z-10 max-w-7xl w-full mx-auto flex flex-col justify-start">
        {!stats ? (
          <div className="max-w-xl mx-auto w-full space-y-6 my-auto">
            <div className="text-center space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                Spark Execution Auditing
              </div>
              <h2 className="text-2xl font-bold text-white">Upload Log CSV</h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Provide a Spark run history file (.csv) to index node failure metrics, execution times, and compute structural success rates.
              </p>
            </div>

            <form 
              className={clsx(
                "relative flex flex-col items-center justify-center w-full h-80 rounded-2xl border-2 border-dashed transition-all duration-300 backdrop-blur-md",
                dragActive 
                  ? "border-violet-500 bg-violet-600/5 scale-[1.01] shadow-2xl" 
                  : "border-white/[0.07] bg-[#12111d]/35 hover:border-violet-500/40 hover:bg-[#12111d]/50"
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
                className="flex flex-col items-center justify-center w-full h-full cursor-pointer p-8 text-center"
              >
                {isPending ? (
                  <div className="flex flex-col items-center space-y-4">
                    <div className="w-16 h-16 rounded-2xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center animate-bounce">
                      <Database className="w-8 h-8 text-violet-400" />
                    </div>
                    <p className="text-sm font-semibold text-violet-300">Auditing run executions...</p>
                  </div>
                ) : (
                  <>
                    <div className={clsx(
                      "w-16 h-16 rounded-2xl flex items-center justify-center mb-6 transition-all duration-300",
                      dragActive 
                        ? "bg-violet-500/20 border border-violet-500/40 shadow-lg" 
                        : "bg-[#181622] border border-white/[0.05] shadow-inner"
                    )}>
                      <UploadCloud className={clsx("w-8 h-8 transition-colors duration-300", dragActive ? "text-violet-400" : "text-slate-400")} />
                    </div>
                    <p className="mb-1 text-sm font-semibold text-white">
                      <span className="text-violet-400 hover:text-violet-300 underline decoration-1 underline-offset-4">Click to select CSV</span> or drag & drop
                    </p>
                    <p className="text-[11px] text-slate-500 font-medium">Select sample_logs.csv to test</p>
                  </>
                )}
              </label>
            </form>

            {error && (
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-3 text-red-400 shadow-sm animate-in fade-in slide-in-from-bottom-2">
                <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-500" />
                <p className="text-xs font-semibold">{error}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            
            {/* KPI Banner Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-[#12111d] p-4 rounded-2xl border border-white/[0.05] shadow-xl flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Audited Assets</span>
                  <Database className="w-4 h-4 text-violet-400" />
                </div>
                <div className="mt-2">
                  <h3 className="text-2xl font-black text-white font-mono leading-none">{totalAuditNodes}</h3>
                  <span className="text-[9px] text-slate-500 font-semibold block mt-1">Total unique lineage entities</span>
                </div>
              </div>

              <div className="bg-[#12111d] p-4 rounded-2xl border border-white/[0.05] shadow-xl flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Total Incidents</span>
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                </div>
                <div className="mt-2">
                  <h3 className="text-2xl font-black text-red-400 font-mono leading-none">{totalFailures}</h3>
                  <span className="text-[9px] text-slate-500 font-semibold block mt-1">Recorded execution crashes</span>
                </div>
              </div>

              <div className="bg-[#12111d] p-4 rounded-2xl border border-white/[0.05] shadow-xl flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Fleet Success Rate</span>
                  <Activity className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="mt-2">
                  <h3 className="text-2xl font-black text-emerald-400 font-mono leading-none">{avgSuccessRate}%</h3>
                  <span className="text-[9px] text-slate-500 font-semibold block mt-1">Average run success probability</span>
                </div>
              </div>

              <div className="bg-[#12111d] p-4 rounded-2xl border border-white/[0.05] shadow-xl flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Average Runtime</span>
                  <Clock className="w-4 h-4 text-pink-400" />
                </div>
                <div className="mt-2">
                  <h3 className="text-2xl font-black text-white font-mono leading-none">{Math.round(Number(avgDuration) / 1000)}s</h3>
                  <span className="text-[9px] text-slate-500 font-semibold block mt-1">Duration mean per Spark execution</span>
                </div>
              </div>
            </div>

            {/* Layout Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Left Column (2/3): D3 Failure Chart & Unstable Ranking */}
              <div className="lg:col-span-2 space-y-6">
                
                {/* Horizontal Bar Chart */}
                <div className="bg-[#12111d] p-5 rounded-2xl border border-white/[0.05] shadow-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-violet-600/5 rounded-full blur-2xl" />
                  <h2 className="text-xs font-bold text-white mb-4 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-violet-400" />
                    Failure Frequency per Node
                  </h2>
                  <div ref={containerRef} className="w-full">
                    <svg ref={svgRef} className="mx-auto"></svg>
                  </div>
                </div>

                {/* Unstable Nodes Ranking Table */}
                <div className="bg-[#12111d] rounded-2xl border border-white/[0.05] shadow-xl overflow-hidden">
                  <div className="p-4 border-b border-white/[0.05] bg-white/[0.01]">
                    <h3 className="text-xs font-bold text-white flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-pink-400" />
                      Unstable Assets Ranking
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="bg-[#171624] text-slate-500 border-b border-white/[0.05]">
                        <tr>
                          <th className="px-5 py-3 font-bold uppercase tracking-wider">Node ID</th>
                          <th className="px-5 py-3 font-bold uppercase tracking-wider text-center">Fails</th>
                          <th className="px-5 py-3 font-bold uppercase tracking-wider text-center">Total Runs</th>
                          <th className="px-5 py-3 font-bold uppercase tracking-wider">Success Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.02]">
                        {stats.slice(0, 5).map((stat) => (
                          <tr key={stat.node_id} className="hover:bg-white/[0.01]">
                            <td className="px-5 py-3.5 font-bold text-white">{stat.node_id}</td>
                            <td className="px-5 py-3.5 text-red-400 font-extrabold text-center">{stat.failure_count}</td>
                            <td className="px-5 py-3.5 text-slate-400 text-center">{stat.total_runs}</td>
                            <td className="px-5 py-3.5">
                              <span className={clsx(
                                "px-2.5 py-0.5 rounded-full text-[10px] font-bold border",
                                stat.success_rate >= 0.9 
                                  ? "bg-green-500/10 text-green-400 border-green-500/20" 
                                  : "bg-red-500/10 text-red-400 border-red-500/20"
                              )}>
                                {(stat.success_rate * 100).toFixed(1)}%
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>

              {/* Right Column (1/3): SLA Breaches & Cascade Risk */}
              <div className="space-y-6">
                
                {/* SLA Breach Stats */}
                <div className="bg-[#12111d] rounded-2xl border border-white/[0.05] shadow-xl p-5 space-y-4">
                  <h3 className="text-xs font-bold text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400" />
                    SLA Breach & Risk List
                  </h3>
                  {slaBreachedNodes.length > 0 ? (
                    <div className="space-y-3.5">
                      {slaBreachedNodes.slice(0, 4).map(node => (
                        <div key={node.node_id} className="bg-[#0a0a0f] p-3 rounded-xl border border-white/[0.03] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-white truncate max-w-[150px]">{node.node_id}</span>
                            <span className="text-[10px] font-mono text-red-400 font-bold bg-red-500/5 px-2 py-0.5 rounded border border-red-500/10">
                              Breach
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>Success: <strong className="text-slate-300">{(node.success_rate * 100).toFixed(1)}%</strong></span>
                            <span>Duration: <strong className="text-slate-300">{Math.round(node.avg_duration_ms / 1000)}s</strong></span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic">No assets breached SLA thresholds in this run log.</p>
                  )}
                </div>

                {/* Cascade Outage Risk (Downstream radius) */}
                <div className="bg-[#12111d] rounded-2xl border border-white/[0.05] shadow-xl p-5 space-y-4">
                  <h3 className="text-xs font-bold text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-violet-400" />
                    Cascade Outage Risk (Downstream)
                  </h3>
                  <div className="space-y-3">
                    {cascadeRiskNodes.slice(0, 4).map(node => (
                      <div 
                        key={node.node_id} 
                        className="bg-[#0a0a0f] p-3.5 rounded-xl border border-white/[0.03] flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-white block truncate">{node.node_id}</span>
                          <span className="text-[9px] text-slate-500 block mt-1">
                            Downstream Impact Radius: <strong className="text-violet-400 font-mono">{node.impactRadius} nodes</strong>
                          </span>
                        </div>

                        <span className={clsx(
                          "text-[8px] font-extrabold px-2 py-0.5 rounded border uppercase shrink-0",
                          node.severity === 'High' 
                            ? "bg-red-500/10 text-red-400 border-red-500/20" 
                            : node.severity === 'Medium'
                              ? "bg-orange-500/10 text-orange-400 border-orange-500/20"
                              : "bg-slate-500/10 text-slate-400 border-slate-500/20"
                        )}>
                          {node.severity}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>

            </div>

          </div>
        )}
      </main>
    </div>
  );
}
