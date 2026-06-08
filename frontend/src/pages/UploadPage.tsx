import { useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { UploadCloud, File, AlertCircle, Sparkles, Activity, Bell, Settings, Search, Menu, ArrowRight } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../api/client';
import clsx from 'clsx';

export default function UploadPage() {
  const navigate = useNavigate();
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { mutate: uploadPipeline, isPending } = useMutation({
    mutationFn: api.uploadPipeline,
    onSuccess: (data) => {
      navigate(`/visualizer?pipeline_id=${data.pipeline_id}`);
    },
    onError: (err: any) => {
      setError(err?.response?.data?.detail || 'Failed to upload pipeline configuration');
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
      uploadPipeline(file);
    }
  }, [uploadPipeline]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    setError(null);
    if (e.target.files && e.target.files[0]) {
      uploadPipeline(e.target.files[0]);
    }
  };

  return (
    <div className="min-h-screen bg-[#07060a] text-slate-100 flex flex-col relative overflow-x-hidden">
      {/* Decorative Blur Spheres */}
      <div className="absolute top-[-20%] left-[-10%] w-[600px] h-[600px] bg-purple-600/10 rounded-full blur-[150px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-indigo-600/10 rounded-full blur-[150px] pointer-events-none" />
      <div className="absolute top-[30%] right-[10%] w-[300px] h-[300px] bg-pink-600/5 rounded-full blur-[120px] pointer-events-none" />

      {/* Navigation Header */}
      <header className="w-full bg-[#0a0a0f]/60 backdrop-blur-xl border-b border-white/[0.04] sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-violet-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-500/30">
              <Activity className="w-4.5 h-4.5 text-white" />
            </div>
            <span className="font-bold text-lg bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
              Pipeline Analyzer
            </span>
          </div>

          {/* Navigation Pills */}
          <div className="hidden md:flex items-center gap-2 bg-[#12111a]/80 p-1.5 rounded-full border border-white/[0.04]">
            <Link
              to="/"
              className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#201e2b] text-white shadow-sm transition-all"
            >
              Upload Console
            </Link>
            <Link
              to="/stats"
              className="px-4 py-1.5 rounded-full text-xs font-medium text-slate-400 hover:text-slate-200 transition-all"
            >
              Log Analytics
            </Link>
          </div>

          <div className="flex items-center gap-4">
            {/* Search Pill */}
            <div className="hidden lg:flex items-center gap-2 bg-[#12111a] px-3.5 py-1.5 rounded-full border border-white/[0.04]">
              <Search className="w-3.5 h-3.5 text-slate-500" />
              <input
                type="text"
                placeholder="Quick search..."
                className="bg-transparent border-none text-xs text-slate-300 placeholder-slate-500 focus:outline-none w-28"
                disabled
              />
            </div>

            {/* Notification/Settings */}
            <div className="flex items-center gap-1.5">
              <button className="p-2 hover:bg-white/[0.04] rounded-full text-slate-400 hover:text-slate-200 transition-all">
                <Bell className="w-4 h-4" />
              </button>
              <button className="p-2 hover:bg-white/[0.04] rounded-full text-slate-400 hover:text-slate-200 transition-all">
                <Settings className="w-4 h-4" />
              </button>
            </div>

            {/* Profile */}
            <div className="flex items-center gap-2.5 bg-[#12111a] pl-2 pr-3 py-1 rounded-full border border-white/[0.04]">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 border border-violet-500/30 flex items-center justify-center">
                <span className="text-[10px] font-bold text-violet-300">OP</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold leading-tight">Operator</span>
                <span className="text-[8px] text-slate-500 leading-tight">active@node.local</span>
              </div>
            </div>
            
            <button className="md:hidden p-2 hover:bg-white/[0.04] rounded-full text-slate-400">
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-12 flex flex-col justify-center gap-8 z-10">
        
        {/* Hero Banner (Aesthetic match to screen's central banner card) */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#161521] via-[#12111d] to-[#0a0a0f] border border-white/[0.06] p-8 md:p-10 shadow-[0_0_50px_rgba(106,82,253,0.06)] flex flex-col md:flex-row items-center justify-between gap-8 group">
          <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-gradient-to-br from-violet-600/10 to-indigo-600/5 rounded-full blur-[80px] pointer-events-none group-hover:scale-110 transition-transform duration-700" />
          
          <div className="flex-1 space-y-4 max-w-lg">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300 text-xs font-semibold">
              <Sparkles className="w-3 h-3" />
              Automated Dependency Analyzer
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white leading-tight">
              Trade Complex DAGs for Perfect Reliability.
            </h2>
            <p className="text-sm text-slate-400 font-normal leading-relaxed">
              Upload JSON/YAML pipeline definitions to automatically chart nodes, analyze upstream/downstream impacts, and pinpoint the exact source of failures.
            </p>
            <div className="pt-2">
              <label 
                htmlFor="file-upload" 
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-semibold shadow-lg shadow-violet-500/20 hover:from-violet-500 hover:to-indigo-500 cursor-pointer transition-all duration-300"
              >
                Upload File <ArrowRight className="w-3.5 h-3.5" />
              </label>
            </div>
          </div>

          {/* Aesthetic Mock Graphic (Floating glowing nodes) */}
          <div className="w-56 h-48 flex items-center justify-center relative">
            {/* Pulsing ring background */}
            <div className="absolute w-36 h-36 border border-indigo-500/20 rounded-full animate-ping [animation-duration:3s]" />
            <div className="absolute w-24 h-24 border border-violet-500/25 rounded-full animate-pulse" />
            
            {/* Nodes representation */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 bg-[#1b1735]/80 border-2 border-violet-500 rounded-2xl flex items-center justify-center shadow-lg shadow-violet-500/30 backdrop-blur z-20">
              <Activity className="w-8 h-8 text-violet-400" />
            </div>
            
            <div className="absolute top-6 left-6 w-10 h-10 bg-[#0f2e22]/80 border border-green-500/50 rounded-xl flex items-center justify-center shadow-lg shadow-green-500/10 backdrop-blur z-10">
              <div className="w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse" />
            </div>

            <div className="absolute bottom-6 right-6 w-12 h-12 bg-[#3b161b]/80 border border-red-500/50 rounded-xl flex items-center justify-center shadow-lg shadow-red-500/10 backdrop-blur z-10 animate-bounce [animation-duration:4s]">
              <div className="w-3 h-3 rounded-full bg-red-500 animate-ping" />
            </div>
          </div>
        </div>

        {/* Drag and Drop Container (matches high visual card density) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold tracking-wider uppercase text-slate-400">Import Configuration</h3>
            <span className="text-[11px] text-slate-500">Supported types: JSON, YAML, YML</span>
          </div>

          <form 
            className={clsx(
              "relative flex flex-col items-center justify-center w-full h-72 rounded-2xl border-2 border-dashed transition-all duration-300 backdrop-blur-md",
              dragActive 
                ? "border-violet-500 bg-violet-600/5 scale-[1.01] shadow-2xl shadow-violet-500/5" 
                : "border-white/[0.07] bg-[#12111d]/35 hover:border-violet-500/40 hover:bg-[#12111d]/50"
            )}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <input 
              type="file" 
              id="file-upload" 
              className="hidden" 
              accept=".json,.yaml,.yml"
              onChange={handleChange}
              disabled={isPending}
            />
            <label 
              htmlFor="file-upload"
              className="flex flex-col items-center justify-center w-full h-full cursor-pointer p-8 text-center"
            >
              {isPending ? (
                <div className="flex flex-col items-center space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center animate-bounce">
                    <File className="w-8 h-8 text-violet-400" />
                  </div>
                  <p className="text-sm font-semibold text-violet-300">Processing pipeline nodes...</p>
                </div>
              ) : (
                <>
                  <div className={clsx(
                    "w-16 h-16 rounded-2xl flex items-center justify-center mb-6 transition-all duration-300",
                    dragActive 
                      ? "bg-violet-500/20 border border-violet-500/40 shadow-lg shadow-violet-500/20" 
                      : "bg-[#181622] border border-white/[0.05] shadow-inner"
                  )}>
                    <UploadCloud className={clsx("w-8 h-8 transition-colors duration-300", dragActive ? "text-violet-400" : "text-slate-400")} />
                  </div>
                  <p className="mb-1 text-sm font-semibold text-white">
                    <span className="text-violet-400 hover:text-violet-300 underline decoration-1 underline-offset-4">Click to select file</span> or drag & drop
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium">Select sample_pipeline.json or similar YAML file</p>
                </>
              )}
            </label>
          </form>

          {error && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-3 text-red-400 shadow-sm animate-in fade-in slide-in-from-bottom-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <p className="text-xs font-semibold">{error}</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
