export interface Task {
  id: string;
  sessionId: string;
  timestamp: number;
  taskType: string;
  description?: string;
  durationMs?: number;
  success?: boolean;
  errorMessage?: string;
}

export interface Metric {
  taskId: string;
  toolName: string;
  toolCount: number;
  tokenUsage?: number;
  executionTimeMs?: number;
  success: boolean;
}

export interface ToolCall {
  taskId: string;
  toolName: string;
  parameters?: string;
  resultSuccess: boolean;
  durationMs: number;
  timestamp: number;
}

export interface Reflection {
  taskId: string;
  whatWorked: string[];
  whatFailed: string[];
  improvements: string[];
  confidenceScore: number;
  timestamp: number;
}

export interface Learning {
  id?: number;
  patternName: string;
  tactic: string;
  successRate: number;
  usageCount: number;
  contexts: string[];
  priority: 'low' | 'medium' | 'high';
  createdAt?: number;
  updatedAt?: number;
}

export interface Strategy {
  id?: number;
  strategyName: string;
  variantName: string;
  description?: string;
  successCount: number;
  failureCount: number;
  avgDurationMs?: number;
  successRate?: number;
  isActive: boolean;
}

export interface SessionData {
  id: string;
  startedAt: number;
  endedAt?: number;
  totalTasks: number;
  successfulTasks: number;
  totalDurationMs: number;
}

export interface TaskContext {
  taskId: string;
  contextType: string;
  contextValue: string;
}

export interface AnalyticsSummary {
  totalTasks: number;
  successRate: number;
  avgDurationMs: number;
  mostUsedTools: Array<{ toolName: string; count: number }>;
  topLearnings: Learning[];
  bestStrategies: Strategy[];
}

export interface TrackingOptions {
  enableReflection?: boolean;
  enableABTesting?: boolean;
  reflectionThreshold?: number;
  autoOptimize?: boolean;
}

export type TaskStatus = 'started' | 'completed' | 'failed';

export interface TaskStartData {
  taskType: string;
  description?: string;
  contexts?: TaskContext[];
}

export interface TaskCompleteData {
  success: boolean;
  durationMs: number;
  errorMessage?: string;
  toolCalls?: ToolCall[];
  tokenUsage?: number;
}
