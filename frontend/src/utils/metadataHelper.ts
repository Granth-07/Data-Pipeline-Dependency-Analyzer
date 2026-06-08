import { NodeType, NodeStatus } from '../types';

export interface EnrichedMetadata {
  team: string;
  contact: string;
  runtime: string;
  qualityScore: number;
  freshness: string;
  isCritical: boolean;
  priority: 'P0' | 'P1' | 'P2';
  tableName: string;
  rowCount: string;
  description: string;
  history: { timestamp: string; event: string; status: NodeStatus; duration: string }[];
}

// Simple deterministic hash based on a string to generate mock values
function getStringHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

export function getEnrichedMetadata(nodeId: string, nodeType: NodeType, nodePayload?: any): EnrichedMetadata {
  const hash = getStringHash(nodeId);
  
  // Deterministic values based on hash (as fallback)
  const teamList = ['Data Platform', 'Analytics Engineering', 'MLOps Core', 'Finance BI', 'Risk Analytics'];
  
  // 1. Resolve team and owner
  const team = nodePayload?.team || teamList[hash % teamList.length];
  const contact = nodePayload?.metadata?.owners_contact || `${team.toLowerCase().replace(/\s+/g, '-')}@enterprise.com`;
  
  // 2. Resolve runtime
  let runtime = `${(hash % 45) + 5}m ${hash % 60}s`;
  if (nodePayload?.metadata?.runtime_sec !== undefined) {
    const rsec = nodePayload.metadata.runtime_sec;
    runtime = rsec >= 60 
      ? `${Math.floor(rsec / 60)}m ${Math.round(rsec % 60)}s` 
      : `${Math.round(rsec)}s`;
  }
  
  // 3. Resolve quality score
  let qualityScore = Number((90 + (hash % 15) + (hash % 10) / 10).toFixed(1));
  if (nodePayload?.metadata?.quality_score !== undefined) {
    qualityScore = Number(nodePayload.metadata.quality_score.toFixed(1));
  }
  
  // 4. Resolve freshness
  let freshnessMinutes = (hash % 120) + 2;
  if (nodePayload?.metadata?.freshness_min !== undefined) {
    freshnessMinutes = nodePayload.metadata.freshness_min;
  }
  const freshness = freshnessMinutes < 60 
    ? `${freshnessMinutes}m ago` 
    : `${Math.floor(freshnessMinutes / 60)}h ${freshnessMinutes % 60}m ago`;
    
  // 5. Resolve criticality and priority
  const isCritical = nodePayload?.is_business_critical !== undefined
    ? !!nodePayload.is_business_critical
    : (hash % 3) === 0;
  
  const priorities: ('P0' | 'P1' | 'P2')[] = ['P0', 'P1', 'P2'];
  const priority = (nodePayload?.priority as 'P0' | 'P1' | 'P2') || (isCritical ? 'P0' : priorities[hash % 3]);
  
  // 6. Resolve table and schema
  const tableSuffix = nodeId.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
  let schema = 'raw';
  if (nodeType === 'staging') schema = 'staging';
  if (nodeType === 'aggregated') schema = 'analytics';
  if (nodeType === 'ml_input') schema = 'ml_features';
  if (nodeType === 'dashboard') schema = 'reporting';
  
  const tableName = nodePayload?.metadata?.table_name 
    ? `${nodePayload.metadata.schema_name || schema}.${nodePayload.metadata.table_name}`
    : `${schema}.${tableSuffix}`;
  
  // 7. Resolve row count
  let rowCount = hash % 2 === 0 
    ? `${(hash % 900) + 100}K` 
    : `${(((hash % 900) + 100) / 100).toFixed(1)}M`;
  if (nodePayload?.metadata?.row_count !== undefined) {
    const rc = nodePayload.metadata.row_count;
    rowCount = rc >= 1000000 
      ? `${(rc / 1000000).toFixed(1)}M` 
      : rc >= 1000 
        ? `${Math.round(rc / 1000)}K` 
        : `${rc}`;
  }
    
  const description = nodePayload?.description || `Processes and encapsulates pipeline dependency stream details for ${nodeId}. Responsible for upstream verification and downstream indexing.`;
  
  // History list
  const history = [
    {
      timestamp: new Date(Date.now() - 3600000 * 2).toISOString().replace('T', ' ').substring(0, 19),
      event: 'Pipeline Scheduled Run',
      status: 'healthy' as NodeStatus,
      duration: runtime
    },
    {
      timestamp: new Date(Date.now() - 3600000 * 6).toISOString().replace('T', ' ').substring(0, 19),
      event: 'Pipeline Scheduled Run',
      status: (hash % 8 === 0 ? 'failed' : 'healthy') as NodeStatus,
      duration: hash % 8 === 0 ? '1m 15s' : runtime
    },
    {
      timestamp: new Date(Date.now() - 3600000 * 12).toISOString().replace('T', ' ').substring(0, 19),
      event: 'Manual Backfill',
      status: 'healthy' as NodeStatus,
      duration: runtime
    }
  ];

  return {
    team,
    contact,
    runtime,
    qualityScore,
    freshness,
    isCritical,
    priority,
    tableName,
    rowCount,
    description,
    history
  };
}

// Helper to determine the layer name based on node type
export function getLayerFromType(nodeType: NodeType): string {
  switch (nodeType) {
    case 'source':
      return 'Sources';
    case 'staging':
      return 'Bronze/Raw';
    case 'aggregated':
      return 'Gold/Aggregated';
    case 'dashboard':
      return 'Dashboards';
    case 'ml_input':
      return 'ML/Features';
    default:
      return 'Silver/Cleaned'; // fallback/staging/other
  }
}
