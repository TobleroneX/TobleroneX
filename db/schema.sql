-- Claude Code Self-Tracking Database Schema

-- Task Executions
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    task_type TEXT NOT NULL,
    description TEXT,
    duration_ms INTEGER,
    success BOOLEAN,
    error_message TEXT,
    created_at INTEGER DEFAULT (strftime('%s', 'now'))
);

-- Performance Metrics
CREATE TABLE IF NOT EXISTS metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id TEXT NOT NULL,
    tool_name TEXT NOT NULL,
    tool_count INTEGER DEFAULT 1,
    token_usage INTEGER,
    execution_time_ms INTEGER,
    success BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (task_id) REFERENCES tasks(id)
);

-- Tool Usage Tracking
CREATE TABLE IF NOT EXISTS tool_calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id TEXT NOT NULL,
    tool_name TEXT NOT NULL,
    parameters TEXT,
    result_success BOOLEAN,
    duration_ms INTEGER,
    timestamp INTEGER NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id)
);

-- Self-Reflection Data
CREATE TABLE IF NOT EXISTS reflections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id TEXT NOT NULL,
    what_worked TEXT,
    what_failed TEXT,
    improvements TEXT,
    confidence_score REAL,
    timestamp INTEGER NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id)
);

-- Learnings & Patterns
CREATE TABLE IF NOT EXISTS learnings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pattern_name TEXT UNIQUE NOT NULL,
    tactic TEXT NOT NULL,
    success_rate REAL DEFAULT 0.0,
    usage_count INTEGER DEFAULT 0,
    contexts TEXT, -- JSON array
    priority TEXT DEFAULT 'medium',
    created_at INTEGER DEFAULT (strftime('%s', 'now')),
    updated_at INTEGER DEFAULT (strftime('%s', 'now'))
);

-- Strategy Variants (A/B Testing)
CREATE TABLE IF NOT EXISTS strategies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    strategy_name TEXT NOT NULL,
    variant_name TEXT NOT NULL,
    description TEXT,
    success_count INTEGER DEFAULT 0,
    failure_count INTEGER DEFAULT 0,
    avg_duration_ms INTEGER,
    success_rate REAL GENERATED ALWAYS AS (
        CASE
            WHEN (success_count + failure_count) > 0
            THEN CAST(success_count AS REAL) / (success_count + failure_count)
            ELSE 0.0
        END
    ) STORED,
    is_active BOOLEAN DEFAULT TRUE,
    created_at INTEGER DEFAULT (strftime('%s', 'now')),
    UNIQUE(strategy_name, variant_name)
);

-- Context Data (for pattern matching)
CREATE TABLE IF NOT EXISTS contexts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id TEXT NOT NULL,
    context_type TEXT NOT NULL,
    context_value TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES tasks(id)
);

-- Session Data
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    total_tasks INTEGER DEFAULT 0,
    successful_tasks INTEGER DEFAULT 0,
    total_duration_ms INTEGER DEFAULT 0
);

-- Indexes for Performance
CREATE INDEX IF NOT EXISTS idx_tasks_session ON tasks(session_id);
CREATE INDEX IF NOT EXISTS idx_tasks_timestamp ON tasks(timestamp);
CREATE INDEX IF NOT EXISTS idx_metrics_task ON metrics(task_id);
CREATE INDEX IF NOT EXISTS idx_tool_calls_task ON tool_calls(task_id);
CREATE INDEX IF NOT EXISTS idx_reflections_task ON reflections(task_id);
CREATE INDEX IF NOT EXISTS idx_learnings_pattern ON learnings(pattern_name);
CREATE INDEX IF NOT EXISTS idx_strategies_name ON strategies(strategy_name);
CREATE INDEX IF NOT EXISTS idx_contexts_task ON contexts(task_id);

-- Views for Analytics

-- Task Success Rate by Type
CREATE VIEW IF NOT EXISTS task_success_by_type AS
SELECT
    task_type,
    COUNT(*) as total_count,
    SUM(CASE WHEN success THEN 1 ELSE 0 END) as success_count,
    AVG(CASE WHEN success THEN 1.0 ELSE 0.0 END) as success_rate,
    AVG(duration_ms) as avg_duration_ms
FROM tasks
GROUP BY task_type;

-- Most Used Tools
CREATE VIEW IF NOT EXISTS tool_usage_stats AS
SELECT
    tool_name,
    COUNT(*) as usage_count,
    AVG(duration_ms) as avg_duration_ms,
    SUM(CASE WHEN result_success THEN 1 ELSE 0 END) as success_count,
    AVG(CASE WHEN result_success THEN 1.0 ELSE 0.0 END) as success_rate
FROM tool_calls
GROUP BY tool_name
ORDER BY usage_count DESC;

-- Top Learnings by Success Rate
CREATE VIEW IF NOT EXISTS top_learnings AS
SELECT
    pattern_name,
    tactic,
    success_rate,
    usage_count,
    priority
FROM learnings
WHERE usage_count >= 3
ORDER BY success_rate DESC, usage_count DESC
LIMIT 20;

-- Best Performing Strategies
CREATE VIEW IF NOT EXISTS best_strategies AS
SELECT
    strategy_name,
    variant_name,
    success_rate,
    (success_count + failure_count) as total_attempts,
    avg_duration_ms,
    is_active
FROM strategies
WHERE (success_count + failure_count) >= 5
ORDER BY success_rate DESC, total_attempts DESC;
