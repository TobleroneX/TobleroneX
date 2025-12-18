import { getDB } from '../db/database.js';
import { MemorySystem } from '../memory/memory-system.js';
import type { Strategy, Learning } from '../types.js';

export class StrategyOptimizer {
  private memorySystem: MemorySystem;

  constructor(memorySystem: MemorySystem) {
    this.memorySystem = memorySystem;
  }

  /**
   * Register a strategy variant
   */
  registerStrategy(
    strategyName: string,
    variantName: string,
    description?: string
  ): void {
    const db = getDB();

    db.run(
      `INSERT OR IGNORE INTO strategies (strategy_name, variant_name, description, is_active)
       VALUES (?, ?, ?, ?)`,
      [strategyName, variantName, description || null, true]
    );
  }

  /**
   * Record strategy execution result
   */
  recordStrategyResult(
    strategyName: string,
    variantName: string,
    success: boolean,
    durationMs: number
  ): void {
    const db = getDB();

    // Ensure strategy exists
    this.registerStrategy(strategyName, variantName);

    // Update statistics
    if (success) {
      db.run(
        `UPDATE strategies
         SET success_count = success_count + 1,
             avg_duration_ms = COALESCE(
               (avg_duration_ms * success_count + ?) / (success_count + 1),
               ?
             )
         WHERE strategy_name = ? AND variant_name = ?`,
        [durationMs, durationMs, strategyName, variantName]
      );
    } else {
      db.run(
        `UPDATE strategies
         SET failure_count = failure_count + 1
         WHERE strategy_name = ? AND variant_name = ?`,
        [strategyName, variantName]
      );
    }
  }

  /**
   * Select best variant for a strategy (A/B testing)
   */
  selectBestVariant(strategyName: string): Strategy | undefined {
    const db = getDB();

    // Get all variants for this strategy
    const variants = db.all<Strategy>(
      `SELECT id, strategy_name, variant_name, description,
              success_count, failure_count, avg_duration_ms,
              success_rate, is_active
       FROM strategies
       WHERE strategy_name = ? AND is_active = 1
       ORDER BY success_rate DESC, (success_count + failure_count) DESC`,
      [strategyName]
    );

    if (variants.length === 0) return undefined;

    // Multi-armed bandit approach: epsilon-greedy
    const epsilon = 0.2; // 20% exploration

    if (Math.random() < epsilon) {
      // Explore: choose random variant
      return variants[Math.floor(Math.random() * variants.length)];
    } else {
      // Exploit: choose best performing variant
      return variants[0];
    }
  }

  /**
   * Get all strategies
   */
  getAllStrategies(): Map<string, Strategy[]> {
    const db = getDB();
    const rows = db.all<any>(
      `SELECT id, strategy_name, variant_name, description,
              success_count, failure_count, avg_duration_ms,
              success_rate, is_active, created_at
       FROM strategies
       ORDER BY strategy_name, success_rate DESC`
    );

    const strategiesMap = new Map<string, Strategy[]>();

    for (const row of rows) {
      const strategy: Strategy = {
        id: row.id,
        strategyName: row.strategy_name,
        variantName: row.variant_name,
        description: row.description,
        successCount: row.success_count,
        failureCount: row.failure_count,
        avgDurationMs: row.avg_duration_ms,
        successRate: row.success_rate,
        isActive: row.is_active === 1,
      };

      const existing = strategiesMap.get(row.strategy_name) || [];
      existing.push(strategy);
      strategiesMap.set(row.strategy_name, existing);
    }

    return strategiesMap;
  }

  /**
   * Get strategy performance comparison
   */
  compareStrategyVariants(strategyName: string): {
    strategyName: string;
    variants: Array<{
      variantName: string;
      successRate: number;
      totalAttempts: number;
      avgDuration: number;
      recommendation: 'use' | 'test-more' | 'avoid';
    }>;
    recommendation: string;
  } {
    const db = getDB();
    const variants = db.all<any>(
      `SELECT variant_name, success_count, failure_count,
              success_rate, avg_duration_ms
       FROM strategies
       WHERE strategy_name = ?
       ORDER BY success_rate DESC`,
      [strategyName]
    );

    const variantAnalysis = variants.map((v) => {
      const totalAttempts = v.success_count + v.failure_count;
      let recommendation: 'use' | 'test-more' | 'avoid' = 'test-more';

      if (totalAttempts >= 10) {
        if (v.success_rate >= 0.7) {
          recommendation = 'use';
        } else if (v.success_rate < 0.4) {
          recommendation = 'avoid';
        }
      }

      return {
        variantName: v.variant_name,
        successRate: v.success_rate,
        totalAttempts,
        avgDuration: v.avg_duration_ms,
        recommendation,
      };
    });

    let recommendation = 'Continue testing all variants';
    const bestVariant = variantAnalysis[0];

    if (bestVariant && bestVariant.totalAttempts >= 10) {
      if (bestVariant.successRate >= 0.8) {
        recommendation = `Use '${bestVariant.variantName}' variant (${(bestVariant.successRate * 100).toFixed(1)}% success rate)`;
      } else if (bestVariant.successRate >= 0.6) {
        recommendation = `'${bestVariant.variantName}' is performing well, but continue monitoring`;
      }
    }

    return {
      strategyName,
      variants: variantAnalysis,
      recommendation,
    };
  }

  /**
   * Generate optimization recommendations
   */
  generateRecommendations(): {
    toolUsage: string[];
    strategies: string[];
    learnings: string[];
  } {
    const recommendations = {
      toolUsage: [] as string[],
      strategies: [] as string[],
      learnings: [] as string[],
    };

    // Get top learnings
    const topLearnings = this.memorySystem.getTopLearnings(5);
    for (const learning of topLearnings) {
      if (learning.successRate >= 0.8) {
        recommendations.learnings.push(
          `Apply "${learning.tactic}" (${(learning.successRate * 100).toFixed(1)}% success rate)`
        );
      }
    }

    // Get strategy recommendations
    const strategies = this.getAllStrategies();
    for (const [strategyName, variants] of strategies) {
      const comparison = this.compareStrategyVariants(strategyName);
      if (comparison.recommendation !== 'Continue testing all variants') {
        recommendations.strategies.push(comparison.recommendation);
      }
    }

    // Tool usage recommendations from high-priority learnings
    const highPriorityLearnings = this.memorySystem.getHighPriorityLearnings();
    for (const learning of highPriorityLearnings) {
      if (learning.tactic.includes('tool') || learning.tactic.includes('Tool')) {
        recommendations.toolUsage.push(learning.tactic);
      }
    }

    return recommendations;
  }

  /**
   * Adaptive strategy selection with context
   */
  adaptiveSelect(
    strategyName: string,
    context?: { taskType?: string; codebaseSize?: 'small' | 'medium' | 'large' }
  ): Strategy | undefined {
    // First, try context-aware selection
    if (context) {
      const contextualLearnings = this.memorySystem.getLearningsByContext(
        'taskType',
        context.taskType || ''
      );

      // Find strategy that matches successful patterns
      for (const learning of contextualLearnings) {
        if (learning.successRate >= 0.7) {
          const matchingStrategy = this.findStrategyByTactic(strategyName, learning.tactic);
          if (matchingStrategy) {
            return matchingStrategy;
          }
        }
      }
    }

    // Fallback to best variant selection
    return this.selectBestVariant(strategyName);
  }

  /**
   * Find strategy variant that matches a tactic
   */
  private findStrategyByTactic(strategyName: string, tactic: string): Strategy | undefined {
    const db = getDB();
    const normalizedTactic = tactic.toLowerCase();

    return db.get<Strategy>(
      `SELECT id, strategy_name, variant_name, description,
              success_count, failure_count, avg_duration_ms,
              success_rate, is_active
       FROM strategies
       WHERE strategy_name = ? AND LOWER(description) LIKE ?
       ORDER BY success_rate DESC
       LIMIT 1`,
      [strategyName, `%${normalizedTactic}%`]
    );
  }

  /**
   * Deactivate poorly performing variants
   */
  pruneStrategies(minAttempts: number = 20, maxFailureRate: number = 0.6): number {
    const db = getDB();

    const result = db.run(
      `UPDATE strategies
       SET is_active = 0
       WHERE (success_count + failure_count) >= ?
         AND success_rate < ?
         AND is_active = 1`,
      [minAttempts, 1 - maxFailureRate]
    );

    return result.changes || 0;
  }

  /**
   * Get performance summary
   */
  getSummary(): {
    totalStrategies: number;
    activeStrategies: number;
    avgSuccessRate: number;
    topStrategies: Array<{ name: string; variant: string; successRate: number }>;
  } {
    const db = getDB();

    const totalStrategies = db.get<{ count: number }>(
      `SELECT COUNT(DISTINCT strategy_name) as count FROM strategies`
    )?.count || 0;

    const activeStrategies = db.get<{ count: number }>(
      `SELECT COUNT(*) as count FROM strategies WHERE is_active = 1`
    )?.count || 0;

    const avgSuccessRate = db.get<{ avg: number }>(
      `SELECT AVG(success_rate) as avg FROM strategies
       WHERE (success_count + failure_count) >= 5`
    )?.avg || 0;

    const topStrategies = db.all<any>(
      `SELECT strategy_name, variant_name, success_rate
       FROM strategies
       WHERE (success_count + failure_count) >= 5
       ORDER BY success_rate DESC
       LIMIT 5`
    );

    return {
      totalStrategies,
      activeStrategies,
      avgSuccessRate,
      topStrategies: topStrategies.map((s) => ({
        name: s.strategy_name,
        variant: s.variant_name,
        successRate: s.success_rate,
      })),
    };
  }
}
