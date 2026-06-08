import axios from 'axios';
import { PipelineGraph, AnalysisResult, NodeStats } from '../types';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const api = {
  uploadPipeline: async (file: File): Promise<{ pipeline_id: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await apiClient.post('/pipeline/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  getGraph: async (pipelineId: string): Promise<PipelineGraph> => {
    const { data } = await apiClient.get(`/pipeline/${pipelineId}/graph`);
    return data;
  },

  analyzeNode: async (pipelineId: string, nodeId: string): Promise<AnalysisResult> => {
    const { data } = await apiClient.post(`/pipeline/${pipelineId}/analyze`, { node_id: nodeId });
    return data;
  },

  analyzeLogs: async (file: File): Promise<NodeStats[]> => {
    const formData = new FormData();
    
    formData.append('file', file);
    const { data } = await apiClient.post('/spark/analyze-logs', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  }
};
