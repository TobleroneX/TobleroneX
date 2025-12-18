import { v4 as uuidv4 } from 'uuid';
import { getDB } from '../db/database.js';
import type {
  Task,
  TaskStartData,
  TaskCompleteData,
  ToolCall,
  Metric,
  TaskContext,
} from '../types.js';

export class TaskTracker {
  private currentSessionId: string;
  private activeTask: Task | null = null;
  private taskStartTime: number = 0;

  constructor(sessionId?: string) {
    this.currentSessionId = sessionId || uuidv4();
    this.initializeSession();
  }

  private initializeSession(): void {
    const db = getDB();
    db.run(
      `INSERT INTO sessions (id, started_at, total_tasks, successful_tasks, total_duration_ms)
       VALUES (?, ?, 0, 0, 0)`,
      [this.currentSessionId, Date.now()]
    );
  }

  /**
   * Start tracking a new task
   */
  startTask(data: TaskStartData): string {
    const taskId = uuidv4();
    const timestamp = Date.now();
    this.taskStartTime = timestamp;

    const task: Task = {
      id: taskId,
      sessionId: this.currentSessionId,
      timestamp,
      taskType: data.taskType,
      description: data.description,
    };

    this.activeTask = task;

    const db = getDB();
    db.run(
      `INSERT INTO tasks (id, session_id, timestamp, task_type, description)
       VALUES (?, ?, ?, ?, ?)`,
      [task.id, task.sessionId, task.timestamp, task.taskType, task.description || null]
    );

    // Store contexts if provided
    if (data.contexts && data.contexts.length > 0) {
      const stmt = db.prepare(
        `INSERT INTO contexts (task_id, context_type, context_value) VALUES (?, ?, ?)`
      );
      for (const ctx of data.contexts) {
        stmt.run([taskId, ctx.contextType, ctx.contextValue]);
      }
    }

    return taskId;
  }

  /**
   * Complete the current task
   */
  completeTask(taskId: string, data: TaskCompleteData): void {
    if (!this.activeTask || this.activeTask.id !== taskId) {
      throw new Error(`Task ${taskId} is not the active task`);
    }

    const db = getDB();
    const duration = data.durationMs || (Date.now() - this.taskStartTime);

    // Update task
    db.run(
      `UPDATE tasks SET duration_ms = ?, success = ?, error_message = ? WHERE id = ?`,
      [duration, data.success, data.errorMessage || null, taskId]
    );

    // Store tool calls
    if (data.toolCalls && data.toolCalls.length > 0) {
      const stmt = db.prepare(
        `INSERT INTO tool_calls (task_id, tool_name, parameters, result_success, duration_ms, timestamp)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const call of data.toolCalls) {
        stmt.run([
          taskId,
          call.toolName,
          call.parameters || null,
          call.resultSuccess,
          call.durationMs,
          call.timestamp,
        ]);
      }
    }

    // Aggregate metrics
    this.aggregateMetrics(taskId, data);

    // Update session
    db.run(
      `UPDATE sessions
       SET total_tasks = total_tasks + 1,
           successful_tasks = successful_tasks + ?,
           total_duration_ms = total_duration_ms + ?
       WHERE id = ?`,
      [data.success ? 1 : 0, duration, this.currentSessionId]
    );

    this.activeTask = null;
  }

  /**
   * Aggregate metrics from tool calls
   */
  private aggregateMetrics(taskId: string, data: TaskCompleteData): void {
    if (!data.toolCalls || data.toolCalls.length === 0) return;

    const db = getDB();
    const toolStats = new Map<string, { count: number; totalTime: number; success: number }>();

    for (const call of data.toolCalls) {
      const existing = toolStats.get(call.toolName) || { count: 0, totalTime: 0, success: 0 };
      toolStats.set(call.toolName, {
        count: existing.count + 1,
        totalTime: existing.totalTime + call.durationMs,
        success: existing.success + (call.resultSuccess ? 1 : 0),
      });
    }

    const stmt = db.prepare(
      `INSERT INTO metrics (task_id, tool_name, tool_count, execution_time_ms, token_usage, success)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const [toolName, stats] of toolStats) {
      stmt.run([
        taskId,
        toolName,
        stats.count,
        stats.totalTime,
        data.tokenUsage || null,
        stats.success === stats.count,
      ]);
    }
  }

  /**
   * Get task details
   */
  getTask(taskId: string): Task | undefined {
    const db = getDB();
    return db.get<Task>(
      `SELECT id, session_id as sessionId, timestamp, task_type as taskType,
              description, duration_ms as durationMs, success, error_message as errorMessage
       FROM tasks WHERE id = ?`,
      [taskId]
    );
  }

  /**
   * Get all tasks for current session
   */
  getSessionTasks(): Task[] {
    const db = getDB();
    return db.all<Task>(
      `SELECT id, session_id as sessionId, timestamp, task_type as taskType,
              description, duration_ms as durationMs, success, error_message as errorMessage
       FROM tasks WHERE session_id = ? ORDER BY timestamp DESC`,
      [this.currentSessionId]
    );
  }

  /**
   * Get tool calls for a task
   */
  getToolCalls(taskId: string): ToolCall[] {
    const db = getDB();
    return db.all<ToolCall>(
      `SELECT task_id as taskId, tool_name as toolName, parameters,
              result_success as resultSuccess, duration_ms as durationMs, timestamp
       FROM tool_calls WHERE task_id = ? ORDER BY timestamp`,
      [taskId]
    );
  }

  /**
   * Get task contexts
   */
  getTaskContexts(taskId: string): TaskContext[] {
    const db = getDB();
    return db.all<TaskContext>(
      `SELECT task_id as taskId, context_type as contextType, context_value as contextValue
       FROM contexts WHERE task_id = ?`,
      [taskId]
    );
  }

  /**
   * Get session statistics
   */
  getSessionStats() {
    const db = getDB();
    const session = db.get<any>(
      `SELECT * FROM sessions WHERE id = ?`,
      [this.currentSessionId]
    );

    const tasksByType = db.all<any>(
      `SELECT task_type, COUNT(*) as count, AVG(duration_ms) as avgDuration,
              SUM(CASE WHEN success THEN 1 ELSE 0 END) as successCount
       FROM tasks WHERE session_id = ?
       GROUP BY task_type`,
      [this.currentSessionId]
    );

    const toolUsage = db.all<any>(
      `SELECT tc.tool_name, COUNT(*) as count, AVG(tc.duration_ms) as avgDuration,
              SUM(CASE WHEN tc.result_success THEN 1 ELSE 0 END) as successCount
       FROM tool_calls tc
       JOIN tasks t ON tc.task_id = t.id
       WHERE t.session_id = ?
       GROUP BY tc.tool_name
       ORDER BY count DESC`,
      [this.currentSessionId]
    );

    return {
      session,
      tasksByType,
      toolUsage,
    };
  }

  getSessionId(): string {
    return this.currentSessionId;
  }

  endSession(): void {
    const db = getDB();
    db.run(
      `UPDATE sessions SET ended_at = ? WHERE id = ?`,
      [Date.now(), this.currentSessionId]
    );
  }
}
