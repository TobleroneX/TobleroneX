# Claude Code Self-Tracker - Quick Start Guide

## Installation

```bash
# 1. Install dependencies
npm install

# 2. Initialize database
npm run db:init

# 3. Build TypeScript
npm run build

# 4. Setup MCP server (integrates with Claude Code)
npm run setup-mcp
```

## How It Works

### Automatic Tracking

Once installed, the system automatically tracks Claude Code's performance:

1. **Task Execution** → Every task is tracked with timing and tool usage
2. **Self-Reflection** → After each task, analyzes what worked/failed
3. **Learning Extraction** → Successful patterns are stored
4. **Strategy Adaptation** → Best approaches are selected over time

### Manual Commands

Use these slash commands in Claude Code:

```bash
/reflect    # Self-reflect on recent tasks
/analyze    # View comprehensive analytics
/learnings  # Show stored learnings
/optimize   # Get optimization suggestions
```

## Example Workflow

### 1. Normal Claude Code Usage

Just use Claude Code normally! The tracker works in the background:

```
You: "Fix the authentication bug in auth.ts"

Claude: [Internally tracked]
- Task started: type="debug", description="Fix auth bug"
- Tools used: Grep → Read → Edit
- Duration: 1.2s
- Result: Success ✓

[Auto-reflection happens]
What worked:
- Used Grep before Read for targeted search
- Single Edit call (efficient)

Learning stored:
- Pattern: "grep-before-read"
- Success rate: 92%
- Priority: HIGH
```

### 2. View Performance

```bash
/analyze
```

Output:
```
📊 Session Analytics

Tasks: 12 completed (11 successful, 1 failed)
Success Rate: 91.7%
Avg Duration: 1.8s

Top Tools:
- Read: 25 calls (avg 145ms)
- Edit: 12 calls (avg 234ms)
- Grep: 8 calls (avg 112ms)

Top Learnings:
✓ Use Grep before Read [92% success]
✓ Parallel tool calls [88% success]
✓ Use Explore agent for large searches [85% success]
```

### 3. Get Recommendations

```bash
/optimize
```

Output:
```
💡 Optimization Recommendations

Tool Usage:
- Continue using "Grep before Read" pattern (92% success)
- Use Explore agent when searching >5 files
- Avoid redundant Read calls (detected 3 times)

Strategies:
- Use 'parallel-tools' variant for file operations
- 'grep-first' strategy outperforms 'direct-read' by 15%

Quick Wins:
- Apply "check-tests-early" pattern (saves 30% debugging time)
- Use parallel Read calls for independent files
```

## Real-World Example

Let's say Claude Code has learned over multiple sessions:

**Pattern Discovered**: "When debugging, use Grep to find all error-related files first"

**Stats**:
- Used 23 times
- Success rate: 89%
- Avg time saved: 2.3s per task

**Result**: Next time you ask "Debug this error", Claude Code automatically:
1. Uses Grep to find related files (learned pattern)
2. Reads them in parallel (learned optimization)
3. Applies fix efficiently

**The agent literally learned from experience and adapted its strategy!**

## A/B Testing in Action

The system tests different approaches:

**Strategy**: File Search
- **Variant A**: "grep-first" → Success: 92%
- **Variant B**: "direct-read" → Success: 78%
- **Variant C**: "explore-agent" → Success: 85%

**Decision**: System uses "grep-first" 80% of time (exploitation), but still tries others 20% (exploration) to discover if context changes.

## Reflection Example

After a task, you might see (via `/reflect`):

```
🤔 Self-Reflection: Task #42

Task: "Add user authentication endpoint"
Duration: 3.2s
Result: ✓ Success

What Worked:
✓ Used Explore agent to understand auth flow first
✓ Read multiple files in parallel
✓ Applied consistent error handling pattern

What Could Improve:
⚠ Missed checking test files initially
⚠ Redundant Read call for types.ts

Improvements for Next Time:
💡 Always check test files for auth changes
💡 Cache type definitions to avoid redundant reads

Confidence: 85%

Learning Update:
- Pattern "explore-before-implement" → 87% success (↑3%)
- New pattern "check-tests-for-auth" → Added to memory
```

## Continuous Learning Loop

```
┌─────────────────────────────────────────────────┐
│  Execute Task                                   │
│  ↓                                              │
│  Track Performance (tools, time, success)       │
│  ↓                                              │
│  Self-Reflect (what worked? what failed?)       │
│  ↓                                              │
│  Extract Learnings (patterns, tactics)          │
│  ↓                                              │
│  Store in Memory (with success rate)            │
│  ↓                                              │
│  Adapt Strategy (choose better approaches)      │
│  ↓                                              │
│  Apply Learnings → Execute Next Task ←┐         │
│                                       │         │
└───────────────────────────────────────┘         │
```

## Key Concepts

### 1. Task Tracking
Every task Claude Code executes is tracked:
- Type (edit, search, debug, etc.)
- Duration
- Tools used
- Success/failure
- Context (codebase size, language, etc.)

### 2. Self-Reflection
After each task, the system analyzes:
- What patterns led to success?
- What tools were used inefficiently?
- What could be improved?
- Confidence in the result

### 3. Memory System
Successful patterns are stored:
- Pattern name
- Tactic description
- Success rate (updated continuously)
- Usage count
- Priority (high/medium/low)

### 4. Strategy Optimization
Different approaches are tested:
- A/B testing of variants
- Multi-armed bandit selection
- Context-aware strategy choice
- Automatic pruning of poor performers

### 5. Adaptive Behavior
The agent literally gets better over time:
- Learns from mistakes
- Reinforces successful patterns
- Adapts to your codebase
- Optimizes tool usage

## Exporting/Importing Learnings

Share learnings across projects:

```bash
# Export learnings to JSON
npm run export-learnings > my-learnings.json

# Import learnings from another project
npm run import-learnings < other-learnings.json
```

## Advanced Usage

### Programmatic Access

```typescript
import { TaskTracker, ReflectionEngine, MemorySystem } from './src';

const tracker = new TaskTracker();
const reflection = new ReflectionEngine(tracker);
const memory = new MemorySystem(reflection);

// Use in your own agents!
```

### Custom Contexts

Add domain-specific contexts:

```typescript
contexts: [
  { contextType: "framework", contextValue: "nextjs" },
  { contextType: "api-style", contextValue: "rest" },
  { contextType: "state-mgmt", contextValue: "redux" }
]
```

## FAQ

**Q: Does this slow down Claude Code?**
A: No! Tracking adds <5ms overhead. Reflection happens async after tasks.

**Q: Where is data stored?**
A: Locally in `./db/tracking.db` (SQLite). Nothing leaves your machine.

**Q: Can I disable tracking?**
A: Yes, just remove the MCP server from Claude Code config.

**Q: How much data does it collect?**
A: ~1KB per task. 1000 tasks ≈ 1MB. Very lightweight.

**Q: Does it really learn and adapt?**
A: Yes! Success rates are calculated and strategies are selected based on actual performance data.

**Q: Can multiple projects share learnings?**
A: Yes! Export/import learnings as JSON files.

## Tips for Best Results

1. **Be Consistent**: Use similar task descriptions for similar work
2. **Provide Context**: Add contexts about your codebase/framework
3. **Review Regularly**: Run `/analyze` weekly to see trends
4. **Apply Recommendations**: Act on `/optimize` suggestions
5. **Share Learnings**: Export and share with your team

## What Makes This Unique?

This isn't just tracking - it's **meta-learning**:

- 🧠 **Self-Aware**: Agent knows what works and what doesn't
- 🔄 **Self-Improving**: Gets better with every task
- 🎯 **Context-Aware**: Adapts strategy to situation
- 📊 **Data-Driven**: Decisions based on actual performance
- 🚀 **Automatic**: Works in background, no manual tuning

**Your AI agent is literally learning from experience and optimizing itself!**

---

Built with ❤️ for the Claude Code community
