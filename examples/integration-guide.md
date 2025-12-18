# Integration Guide: Claude Code Self-Tracker

## How to Integrate with Claude Code

### 1. Automatic Tracking via MCP

Once the MCP server is configured, Claude Code can automatically track tasks:

```typescript
// Claude Code automatically calls these via MCP

// When starting a task:
await mcp.track_task_start({
  taskType: "file-edit",
  description: "Fix bug in authentication",
  contexts: [
    { contextType: "codebase", contextValue: "medium" },
    { contextType: "language", contextValue: "typescript" }
  ]
});

// When completing a task:
await mcp.track_task_complete({
  taskId: "task-uuid",
  success: true,
  durationMs: 1234,
  toolCalls: [...],
  tokenUsage: 2500
});
```

### 2. Manual Reflection via Slash Commands

Use slash commands to trigger analysis:

```bash
# Trigger reflection on recent tasks
/reflect

# View comprehensive analytics
/analyze

# Show stored learnings
/learnings

# Get optimization recommendations
/optimize
```

### 3. Integration in Custom Agents

If you're building custom agents with Claude Agent SDK:

```typescript
import { TaskTracker } from 'claude-code-self-tracker';

class MyAgent {
  private tracker: TaskTracker;

  constructor() {
    this.tracker = new TaskTracker();
  }

  async executeTask(task: Task) {
    // Start tracking
    const taskId = this.tracker.startTask({
      taskType: task.type,
      description: task.description
    });

    const startTime = Date.now();
    const toolCalls = [];

    try {
      // Execute task...
      const result = await this.doWork(task);

      // Track tool calls
      toolCalls.push({
        taskId,
        toolName: "SomeTool",
        resultSuccess: true,
        durationMs: Date.now() - startTime,
        timestamp: Date.now()
      });

      // Complete tracking
      this.tracker.completeTask(taskId, {
        success: true,
        durationMs: Date.now() - startTime,
        toolCalls,
        tokenUsage: result.tokenUsage
      });

      return result;
    } catch (error) {
      // Track failure
      this.tracker.completeTask(taskId, {
        success: false,
        durationMs: Date.now() - startTime,
        errorMessage: error.message,
        toolCalls
      });

      throw error;
    }
  }
}
```

### 4. Session Hooks (Advanced)

Create hooks for automatic tracking at session boundaries:

**.claude/hooks/session-start.sh**
```bash
#!/bin/bash
# Initialize tracking session
echo "🔍 Starting Claude Code self-tracking session..."
# The MCP server will handle session initialization
```

**.claude/hooks/prompt-submit.sh**
```bash
#!/bin/bash
# Optional: Log each prompt for analysis
# Can be used to correlate prompts with task performance
```

### 5. Continuous Learning Loop

The system automatically:

1. **Tracks** every task execution
2. **Reflects** on what worked/failed after each task
3. **Learns** by extracting patterns from reflections
4. **Adapts** by selecting better strategies over time
5. **Optimizes** by pruning poor-performing approaches

This happens transparently in the background!

### 6. Querying Learnings Programmatically

```typescript
import { MemorySystem, ReflectionEngine } from 'claude-code-self-tracker';

// Get high-priority learnings
const learnings = memorySystem.getHighPriorityLearnings();

// Apply learnings to current context
for (const learning of learnings) {
  if (learning.contexts.includes(currentContext)) {
    console.log(`💡 Applying: ${learning.tactic}`);
    // Apply the learned tactic
  }
}
```

### 7. Strategy Selection with Context

```typescript
import { StrategyOptimizer } from 'claude-code-self-tracker';

// Select best strategy variant based on context
const strategy = strategyOptimizer.adaptiveSelect('file-search', {
  taskType: 'debug',
  codebaseSize: 'large'
});

console.log(`Using strategy: ${strategy.variantName}`);
```

## Best Practices

### 1. Define Clear Task Types

Categorize tasks consistently:
- `file-edit` - Editing existing files
- `file-create` - Creating new files
- `search` - Searching codebase
- `debug` - Debugging issues
- `refactor` - Refactoring code
- `test` - Writing tests

### 2. Provide Rich Context

More context = Better learnings:
```typescript
contexts: [
  { contextType: "codebase", contextValue: "large" },
  { contextType: "language", contextValue: "typescript" },
  { contextType: "framework", contextValue: "react" },
  { contextType: "complexity", contextValue: "high" }
]
```

### 3. Regular Reflection

Run `/reflect` after completing significant tasks to:
- Reinforce successful patterns
- Identify improvement areas
- Update learning priorities

### 4. Export/Import Learnings

Share learnings across projects:
```bash
# Export learnings
npm run export-learnings > learnings.json

# Import in another project
npm run import-learnings < learnings.json
```

### 5. Monitor A/B Tests

Check strategy performance regularly:
```bash
/analyze
```

Ensure strategies have enough data (>10 attempts) before trusting results.

### 6. Prune Poor Strategies

Periodically remove underperforming variants:
```typescript
// Deactivate strategies with >60% failure rate after 20+ attempts
const pruned = strategyOptimizer.pruneStrategies(20, 0.6);
console.log(`Pruned ${pruned} poor-performing strategies`);
```

## Troubleshooting

### MCP Server Not Starting

1. Check build: `npm run build`
2. Verify config: `~/.config/claude-code/config.json`
3. Check logs: MCP server logs errors to stderr

### Database Locked

SQLite WAL mode handles concurrency, but if you get "database locked":
1. Ensure only one MCP server instance is running
2. Close any other connections to the database
3. Restart Claude Code

### No Learnings Showing

Learnings require minimum 3 usages to appear in top lists.
Run more tasks to accumulate data!

## Performance Considerations

- **Database Size**: SQLite handles millions of records efficiently
- **Memory Usage**: Minimal, ~10-20MB for typical sessions
- **Overhead**: <5ms per task tracking operation
- **Analysis**: Reflection runs async, doesn't block task execution

## Security & Privacy

- All data stored **locally** in SQLite database
- No external API calls or data transmission
- Database location: `./db/tracking.db`
- Can be excluded from git: Add `db/*.db` to `.gitignore`

## Future Enhancements

- [ ] Web dashboard for visualization
- [ ] Real-time streaming of metrics
- [ ] Multi-project aggregation
- [ ] Collaborative learning (shared learnings)
- [ ] ML-based pattern prediction
- [ ] Integration with CI/CD pipelines
