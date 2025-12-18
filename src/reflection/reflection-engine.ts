import { getDB } from '../db/database.js';
import { TaskTracker } from '../tracker/task-tracker.js';
import type { Reflection, Task, ToolCall } from '../types.js';

interface ReflectionAnalysis {
  whatWorked: string[];
  whatFailed: string[];
  improvements: string[];
  confidenceScore: number;
}

export class ReflectionEngine {
  private taskTracker: TaskTracker;

  constructor(taskTracker: TaskTracker) {
    this.taskTracker = taskTracker;
  }

  /**
   * Analyze a completed task and generate reflection
   */
  async reflect(taskId: string): Promise<Reflection> {
    const task = this.taskTracker.getTask(taskId);
    if (!task) {
      throw new Error(`Task ${taskId} not found`);
    }

    const toolCalls = this.taskTracker.getToolCalls(taskId);
    const contexts = this.taskTracker.getTaskContexts(taskId);

    // Perform analysis
    const analysis = this.analyzeTask(task, toolCalls);

    const reflection: Reflection = {
      taskId,
      whatWorked: analysis.whatWorked,
      whatFailed: analysis.whatFailed,
      improvements: analysis.improvements,
      confidenceScore: analysis.confidenceScore,
      timestamp: Date.now(),
    };

    // Store reflection
    this.storeReflection(reflection);

    return reflection;
  }

  /**
   * Analyze task execution and identify patterns
   */
  private analyzeTask(task: Task, toolCalls: ToolCall[]): ReflectionAnalysis {
    const whatWorked: string[] = [];
    const whatFailed: string[] = [];
    const improvements: string[] = [];
    let confidenceScore = 0.5;

    // Success analysis
    if (task.success) {
      confidenceScore += 0.3;

      // Check for efficient tool usage
      if (this.usedParallelToolCalls(toolCalls)) {
        whatWorked.push('Used parallel tool calls for efficiency');
      }

      // Check for good search patterns
      const searchPattern = this.analyzeSearchPattern(toolCalls);
      if (searchPattern.efficient) {
        whatWorked.push(searchPattern.reason);
      }

      // Check duration efficiency
      if (task.durationMs && task.durationMs < 10000) {
        whatWorked.push('Task completed quickly (< 10s)');
        confidenceScore += 0.1;
      }
    } else {
      confidenceScore -= 0.2;

      // Failure analysis
      if (task.errorMessage) {
        whatFailed.push(`Error: ${task.errorMessage}`);
      }

      // Check for inefficient patterns
      const toolFailures = toolCalls.filter((c) => !c.resultSuccess);
      if (toolFailures.length > 0) {
        whatFailed.push(`${toolFailures.length} tool call(s) failed`);
        improvements.push('Add error handling or validation before tool calls');
      }

      // Check for missing context
      const contexts = this.taskTracker.getTaskContexts(task.id);
      if (contexts.length === 0 && task.taskType.includes('search')) {
        improvements.push('Consider using Explore agent for broad searches');
      }
    }

    // General improvements
    const redundantCalls = this.findRedundantToolCalls(toolCalls);
    if (redundantCalls.length > 0) {
      whatFailed.push(`Redundant tool calls: ${redundantCalls.join(', ')}`);
      improvements.push('Cache results to avoid redundant tool calls');
    }

    // Check tool selection
    const toolSuggestions = this.suggestBetterTools(toolCalls);
    if (toolSuggestions.length > 0) {
      improvements.push(...toolSuggestions);
    }

    // Normalize confidence score
    confidenceScore = Math.max(0, Math.min(1, confidenceScore));

    return {
      whatWorked,
      whatFailed,
      improvements,
      confidenceScore,
    };
  }

  /**
   * Check if tool calls were made in parallel
   */
  private usedParallelToolCalls(toolCalls: ToolCall[]): boolean {
    if (toolCalls.length < 2) return false;

    // Check if multiple calls happened within 100ms window
    for (let i = 0; i < toolCalls.length - 1; i++) {
      const timeDiff = Math.abs(toolCalls[i + 1].timestamp - toolCalls[i].timestamp);
      if (timeDiff < 100) {
        return true;
      }
    }
    return false;
  }

  /**
   * Analyze search patterns
   */
  private analyzeSearchPattern(toolCalls: ToolCall[]): { efficient: boolean; reason: string } {
    const toolSequence = toolCalls.map((c) => c.toolName);

    // Pattern: Grep before Read (good)
    if (toolSequence.includes('Grep') && toolSequence.includes('Read')) {
      const grepIndex = toolSequence.indexOf('Grep');
      const readIndex = toolSequence.indexOf('Read');
      if (grepIndex < readIndex) {
        return { efficient: true, reason: 'Used Grep before Read for targeted file access' };
      }
    }

    // Pattern: Used Explore agent (good)
    if (toolSequence.some((t) => t === 'Task' && toolCalls.find((c) => c.parameters?.includes('Explore')))) {
      return { efficient: true, reason: 'Used Explore agent for codebase exploration' };
    }

    // Pattern: Direct Read without search (could improve)
    if (toolSequence.includes('Read') && !toolSequence.includes('Grep') && !toolSequence.includes('Glob')) {
      return { efficient: false, reason: 'Used Read without prior search - consider using Grep/Glob first' };
    }

    return { efficient: true, reason: 'Standard tool usage pattern' };
  }

  /**
   * Find redundant tool calls
   */
  private findRedundantToolCalls(toolCalls: ToolCall[]): string[] {
    const redundant: string[] = [];
    const seen = new Map<string, number>();

    for (const call of toolCalls) {
      const key = `${call.toolName}:${call.parameters || ''}`;
      const count = seen.get(key) || 0;
      seen.set(key, count + 1);

      if (count >= 2) {
        redundant.push(call.toolName);
      }
    }

    return [...new Set(redundant)];
  }

  /**
   * Suggest better tool choices
   */
  private suggestBetterTools(toolCalls: ToolCall[]): string[] {
    const suggestions: string[] = [];
    const tools = toolCalls.map((c) => c.toolName);

    // Bash for file operations
    if (tools.includes('Bash')) {
      const bashCalls = toolCalls.filter((c) => c.toolName === 'Bash');
      for (const call of bashCalls) {
        const params = call.parameters?.toLowerCase() || '';
        if (params.includes('cat ') || params.includes('head ') || params.includes('tail ')) {
          suggestions.push('Use Read tool instead of Bash cat/head/tail');
        }
        if (params.includes('grep ')) {
          suggestions.push('Use Grep tool instead of Bash grep');
        }
        if (params.includes('find ')) {
          suggestions.push('Use Glob tool instead of Bash find');
        }
      }
    }

    // Multiple Read calls - consider Explore
    if (tools.filter((t) => t === 'Read').length > 5) {
      suggestions.push('Consider using Explore agent for reading multiple files');
    }

    return suggestions;
  }

  /**
   * Store reflection in database
   */
  private storeReflection(reflection: Reflection): void {
    const db = getDB();
    db.run(
      `INSERT INTO reflections (task_id, what_worked, what_failed, improvements, confidence_score, timestamp)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        reflection.taskId,
        JSON.stringify(reflection.whatWorked),
        JSON.stringify(reflection.whatFailed),
        JSON.stringify(reflection.improvements),
        reflection.confidenceScore,
        reflection.timestamp,
      ]
    );
  }

  /**
   * Get reflection for a task
   */
  getReflection(taskId: string): Reflection | undefined {
    const db = getDB();
    const row = db.get<any>(
      `SELECT task_id as taskId, what_worked, what_failed, improvements, confidence_score, timestamp
       FROM reflections WHERE task_id = ?`,
      [taskId]
    );

    if (!row) return undefined;

    return {
      taskId: row.taskId,
      whatWorked: JSON.parse(row.what_worked),
      whatFailed: JSON.parse(row.what_failed),
      improvements: JSON.parse(row.improvements),
      confidenceScore: row.confidence_score,
      timestamp: row.timestamp,
    };
  }

  /**
   * Get all reflections for current session
   */
  getSessionReflections(): Reflection[] {
    const db = getDB();
    const tasks = this.taskTracker.getSessionTasks();
    const reflections: Reflection[] = [];

    for (const task of tasks) {
      const reflection = this.getReflection(task.id);
      if (reflection) {
        reflections.push(reflection);
      }
    }

    return reflections;
  }

  /**
   * Generate summary of reflections
   */
  generateReflectionSummary(): {
    totalReflections: number;
    avgConfidence: number;
    topPatterns: string[];
    commonImprovements: string[];
  } {
    const reflections = this.getSessionReflections();

    if (reflections.length === 0) {
      return {
        totalReflections: 0,
        avgConfidence: 0,
        topPatterns: [],
        commonImprovements: [],
      };
    }

    const avgConfidence =
      reflections.reduce((sum, r) => sum + r.confidenceScore, 0) / reflections.length;

    // Count patterns
    const patternCounts = new Map<string, number>();
    const improvementCounts = new Map<string, number>();

    for (const reflection of reflections) {
      for (const pattern of reflection.whatWorked) {
        patternCounts.set(pattern, (patternCounts.get(pattern) || 0) + 1);
      }
      for (const improvement of reflection.improvements) {
        improvementCounts.set(improvement, (improvementCounts.get(improvement) || 0) + 1);
      }
    }

    const topPatterns = Array.from(patternCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map((e) => e[0]);

    const commonImprovements = Array.from(improvementCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map((e) => e[0]);

    return {
      totalReflections: reflections.length,
      avgConfidence,
      topPatterns,
      commonImprovements,
    };
  }
}
