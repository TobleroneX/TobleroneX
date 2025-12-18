/**
 * Example: How to use the Claude Code Self-Tracker
 */

import { TaskTracker } from '../src/tracker/task-tracker.js';
import { ReflectionEngine } from '../src/reflection/reflection-engine.js';
import { MemorySystem } from '../src/memory/memory-system.js';
import { StrategyOptimizer } from '../src/strategy/strategy-optimizer.js';

async function exampleUsage() {
  // Initialize components
  const taskTracker = new TaskTracker();
  const reflectionEngine = new ReflectionEngine(taskTracker);
  const memorySystem = new MemorySystem(reflectionEngine);
  const strategyOptimizer = new StrategyOptimizer(memorySystem);

  // Example 1: Track a simple task
  console.log('\n=== Example 1: Track a Simple Task ===');

  const taskId = taskTracker.startTask({
    taskType: 'file-edit',
    description: 'Fix authentication bug in user service',
    contexts: [
      { taskId: '', contextType: 'codebase', contextValue: 'medium' },
      { taskId: '', contextType: 'language', contextValue: 'typescript' },
    ],
  });

  // Simulate task execution
  await new Promise((resolve) => setTimeout(resolve, 1000));

  // Complete task
  taskTracker.completeTask(taskId, {
    success: true,
    durationMs: 1234,
    toolCalls: [
      {
        taskId,
        toolName: 'Grep',
        parameters: 'pattern="authentication"',
        resultSuccess: true,
        durationMs: 234,
        timestamp: Date.now() - 1000,
      },
      {
        taskId,
        toolName: 'Read',
        parameters: 'file="src/services/auth.ts"',
        resultSuccess: true,
        durationMs: 156,
        timestamp: Date.now() - 766,
      },
      {
        taskId,
        toolName: 'Edit',
        parameters: 'file="src/services/auth.ts"',
        resultSuccess: true,
        durationMs: 844,
        timestamp: Date.now() - 610,
      },
    ],
    tokenUsage: 2500,
  });

  console.log('✓ Task completed and tracked');

  // Example 2: Generate reflection
  console.log('\n=== Example 2: Self-Reflection ===');

  const reflection = await reflectionEngine.reflect(taskId);
  console.log('\nReflection:');
  console.log('What worked:', reflection.whatWorked);
  console.log('What failed:', reflection.whatFailed);
  console.log('Improvements:', reflection.improvements);
  console.log('Confidence:', (reflection.confidenceScore * 100).toFixed(1) + '%');

  // Example 3: Extract and store learnings
  console.log('\n=== Example 3: Extract Learnings ===');

  memorySystem.extractLearnings(reflection);
  const topLearnings = memorySystem.getTopLearnings(5);
  console.log('\nTop Learnings:');
  topLearnings.forEach((learning) => {
    console.log(`- [${learning.priority.toUpperCase()}] ${learning.tactic}`);
    console.log(`  Success Rate: ${(learning.successRate * 100).toFixed(1)}%`);
    console.log(`  Used: ${learning.usageCount} times\n`);
  });

  // Example 4: Strategy A/B Testing
  console.log('\n=== Example 4: Strategy A/B Testing ===');

  // Register strategies
  strategyOptimizer.registerStrategy(
    'file-search',
    'grep-first',
    'Use Grep before Read for targeted search'
  );
  strategyOptimizer.registerStrategy(
    'file-search',
    'explore-agent',
    'Use Explore agent for broad codebase search'
  );

  // Record results
  strategyOptimizer.recordStrategyResult('file-search', 'grep-first', true, 500);
  strategyOptimizer.recordStrategyResult('file-search', 'grep-first', true, 450);
  strategyOptimizer.recordStrategyResult('file-search', 'explore-agent', true, 1200);

  // Select best variant
  const bestStrategy = strategyOptimizer.selectBestVariant('file-search');
  console.log('\nBest Strategy for file-search:');
  console.log(`Variant: ${bestStrategy?.variantName}`);
  console.log(`Success Rate: ${((bestStrategy?.successRate || 0) * 100).toFixed(1)}%`);

  // Example 5: Get Recommendations
  console.log('\n=== Example 5: Optimization Recommendations ===');

  const recommendations = strategyOptimizer.generateRecommendations();
  console.log('\nTool Usage Recommendations:');
  recommendations.toolUsage.forEach((rec) => console.log(`- ${rec}`));

  console.log('\nStrategy Recommendations:');
  recommendations.strategies.forEach((rec) => console.log(`- ${rec}`));

  console.log('\nLearning-Based Recommendations:');
  recommendations.learnings.forEach((rec) => console.log(`- ${rec}`));

  // Example 6: Session Analytics
  console.log('\n=== Example 6: Session Analytics ===');

  const stats = taskTracker.getSessionStats();
  console.log('\nSession Statistics:');
  console.log(`Total Tasks: ${stats.session.total_tasks}`);
  console.log(`Successful: ${stats.session.successful_tasks}`);
  console.log(
    `Success Rate: ${((stats.session.successful_tasks / stats.session.total_tasks) * 100).toFixed(1)}%`
  );
  console.log(`Total Duration: ${(stats.session.total_duration_ms / 1000).toFixed(2)}s`);

  console.log('\nTool Usage:');
  stats.toolUsage.forEach((tool: any) => {
    console.log(`- ${tool.tool_name}: ${tool.count} calls, ${tool.avgDuration.toFixed(0)}ms avg`);
  });

  // Cleanup
  taskTracker.endSession();
}

// Run example
exampleUsage().catch(console.error);
