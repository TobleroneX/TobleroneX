import { getDB } from '../db/database.js';
import { ReflectionEngine } from '../reflection/reflection-engine.js';
import type { Learning, Reflection } from '../types.js';

export class MemorySystem {
  private reflectionEngine: ReflectionEngine;

  constructor(reflectionEngine: ReflectionEngine) {
    this.reflectionEngine = reflectionEngine;
  }

  /**
   * Extract learnings from a reflection
   */
  extractLearnings(reflection: Reflection): void {
    const db = getDB();

    // Extract patterns from what worked
    for (const pattern of reflection.whatWorked) {
      const patternName = this.normalizePattern(pattern);
      this.recordLearning({
        patternName,
        tactic: pattern,
        successRate: reflection.confidenceScore,
        usageCount: 1,
        contexts: [],
        priority: this.calculatePriority(reflection.confidenceScore),
      });
    }

    // Extract improvement opportunities
    for (const improvement of reflection.improvements) {
      const patternName = this.normalizePattern(improvement);
      // Store as low priority initially, will increase with validation
      this.recordLearning({
        patternName,
        tactic: improvement,
        successRate: 0.5,
        usageCount: 0,
        contexts: [],
        priority: 'low',
      });
    }
  }

  /**
   * Record or update a learning
   */
  recordLearning(learning: Learning): void {
    const db = getDB();

    // Check if learning exists
    const existing = db.get<Learning>(
      `SELECT * FROM learnings WHERE pattern_name = ?`,
      [learning.patternName]
    );

    if (existing) {
      // Update existing learning
      const newUsageCount = existing.usageCount + learning.usageCount;
      const newSuccessRate =
        (existing.successRate * existing.usageCount + learning.successRate * learning.usageCount) /
        newUsageCount;

      db.run(
        `UPDATE learnings
         SET success_rate = ?,
             usage_count = ?,
             priority = ?,
             updated_at = ?
         WHERE pattern_name = ?`,
        [
          newSuccessRate,
          newUsageCount,
          this.calculatePriority(newSuccessRate),
          Date.now(),
          learning.patternName,
        ]
      );
    } else {
      // Insert new learning
      db.run(
        `INSERT INTO learnings (pattern_name, tactic, success_rate, usage_count, contexts, priority)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          learning.patternName,
          learning.tactic,
          learning.successRate,
          learning.usageCount,
          JSON.stringify(learning.contexts),
          learning.priority,
        ]
      );
    }
  }

  /**
   * Get a specific learning
   */
  getLearning(patternName: string): Learning | undefined {
    const db = getDB();
    const row = db.get<any>(
      `SELECT id, pattern_name, tactic, success_rate, usage_count, contexts, priority, created_at, updated_at
       FROM learnings WHERE pattern_name = ?`,
      [patternName]
    );

    if (!row) return undefined;

    return {
      id: row.id,
      patternName: row.pattern_name,
      tactic: row.tactic,
      successRate: row.success_rate,
      usageCount: row.usage_count,
      contexts: JSON.parse(row.contexts || '[]'),
      priority: row.priority,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Get top learnings
   */
  getTopLearnings(limit: number = 10): Learning[] {
    const db = getDB();
    const rows = db.all<any>(
      `SELECT id, pattern_name, tactic, success_rate, usage_count, contexts, priority, created_at, updated_at
       FROM learnings
       WHERE usage_count >= 3
       ORDER BY success_rate DESC, usage_count DESC
       LIMIT ?`,
      [limit]
    );

    return rows.map((row) => ({
      id: row.id,
      patternName: row.pattern_name,
      tactic: row.tactic,
      successRate: row.success_rate,
      usageCount: row.usage_count,
      contexts: JSON.parse(row.contexts || '[]'),
      priority: row.priority,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  /**
   * Get learnings by context
   */
  getLearningsByContext(contextType: string, contextValue: string): Learning[] {
    const db = getDB();
    const rows = db.all<any>(
      `SELECT id, pattern_name, tactic, success_rate, usage_count, contexts, priority, created_at, updated_at
       FROM learnings
       WHERE contexts LIKE ?
       ORDER BY success_rate DESC`,
      [`%"${contextType}":"${contextValue}"%`]
    );

    return rows.map((row) => ({
      id: row.id,
      patternName: row.pattern_name,
      tactic: row.tactic,
      successRate: row.success_rate,
      usageCount: row.usage_count,
      contexts: JSON.parse(row.contexts || '[]'),
      priority: row.priority,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  /**
   * Get high-priority learnings
   */
  getHighPriorityLearnings(): Learning[] {
    const db = getDB();
    const rows = db.all<any>(
      `SELECT id, pattern_name, tactic, success_rate, usage_count, contexts, priority, created_at, updated_at
       FROM learnings
       WHERE priority = 'high' AND usage_count >= 3
       ORDER BY success_rate DESC`
    );

    return rows.map((row) => ({
      id: row.id,
      patternName: row.pattern_name,
      tactic: row.tactic,
      successRate: row.success_rate,
      usageCount: row.usage_count,
      contexts: JSON.parse(row.contexts || '[]'),
      priority: row.priority,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  /**
   * Process all reflections and extract learnings
   */
  processReflections(): void {
    const reflections = this.reflectionEngine.getSessionReflections();

    for (const reflection of reflections) {
      this.extractLearnings(reflection);
    }
  }

  /**
   * Get learnings summary
   */
  getSummary(): {
    totalLearnings: number;
    highPriorityCount: number;
    avgSuccessRate: number;
    topTactics: Array<{ tactic: string; successRate: number; usageCount: number }>;
  } {
    const db = getDB();

    const totalLearnings = db.get<{ count: number }>(
      `SELECT COUNT(*) as count FROM learnings WHERE usage_count >= 3`
    )?.count || 0;

    const highPriorityCount = db.get<{ count: number }>(
      `SELECT COUNT(*) as count FROM learnings WHERE priority = 'high' AND usage_count >= 3`
    )?.count || 0;

    const avgSuccessRate = db.get<{ avg: number }>(
      `SELECT AVG(success_rate) as avg FROM learnings WHERE usage_count >= 3`
    )?.avg || 0;

    const topTactics = db.all<any>(
      `SELECT tactic, success_rate, usage_count
       FROM learnings
       WHERE usage_count >= 3
       ORDER BY success_rate DESC, usage_count DESC
       LIMIT 5`
    );

    return {
      totalLearnings,
      highPriorityCount,
      avgSuccessRate,
      topTactics: topTactics.map((row) => ({
        tactic: row.tactic,
        successRate: row.success_rate,
        usageCount: row.usage_count,
      })),
    };
  }

  /**
   * Normalize pattern name for consistent storage
   */
  private normalizePattern(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .substring(0, 100);
  }

  /**
   * Calculate priority based on success rate
   */
  private calculatePriority(successRate: number): 'low' | 'medium' | 'high' {
    if (successRate >= 0.8) return 'high';
    if (successRate >= 0.6) return 'medium';
    return 'low';
  }

  /**
   * Export learnings to JSON
   */
  exportLearnings(): string {
    const learnings = this.getTopLearnings(100);
    return JSON.stringify(learnings, null, 2);
  }

  /**
   * Import learnings from JSON
   */
  importLearnings(json: string): void {
    const learnings = JSON.parse(json) as Learning[];

    for (const learning of learnings) {
      this.recordLearning(learning);
    }
  }

  /**
   * Clear all learnings (use with caution)
   */
  clearLearnings(): void {
    const db = getDB();
    db.run(`DELETE FROM learnings`);
  }
}
