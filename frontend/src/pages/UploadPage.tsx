import { useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { UploadCloud, File, AlertCircle } from 'lucide-react';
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
    <>
      <nav className="fixed top-0 right-0 p-4 z-50">
        <Link
          to="/stats"
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium text-sm hover:bg-slate-50 shadow-sm transition-colors"
        >
          📊 Spark Stats
        </Link>
      </nav>
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="max-w-xl w-full">
        <div className="text-center mb-10">
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 mb-4">
            Data Pipeline Analyzer
          </h1>
          <p className="text-lg text-slate-600">
            Upload your pipeline configuration (JSON or YAML) to visualize dependencies and analyze impact.
          </p>
        </div>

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
            id="file-upload" 
            className="hidden" 
            accept=".json,.yaml,.yml"
            onChange={handleChange}
            disabled={isPending}
          />
          <label 
            htmlFor="file-upload"
            className="flex flex-col items-center justify-center w-full h-full cursor-pointer p-6"
          >
            {isPending ? (
              <div className="animate-pulse flex flex-col items-center">
                <File className="w-16 h-16 text-blue-500 mb-4 animate-bounce" />
                <p className="text-xl font-semibold text-blue-600">Uploading...</p>
              </div>
            ) : (
              <>
                <UploadCloud className={clsx("w-20 h-20 mb-6 transition-colors duration-300", dragActive ? "text-blue-500" : "text-slate-400")} />
                <p className="mb-2 text-xl font-semibold text-slate-700">
                  <span className="text-blue-600 hover:text-blue-700 underline decoration-2 underline-offset-4">Click to upload</span> or drag and drop
                </p>
                <p className="text-sm text-slate-500 font-medium">JSON or YAML formats supported</p>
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
    </div>
    </>
  );
}
