#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { TaskTracker } from '../tracker/task-tracker.js';
import { ReflectionEngine } from '../reflection/reflection-engine.js';
import { MemorySystem } from '../memory/memory-system.js';
import { StrategyOptimizer } from '../strategy/strategy-optimizer.js';
import { getDB, closeDB } from '../db/database.js';

// Initialize components
const taskTracker = new TaskTracker();
const reflectionEngine = new ReflectionEngine(taskTracker);
const memorySystem = new MemorySystem(reflectionEngine);
const strategyOptimizer = new StrategyOptimizer(memorySystem);

// Create MCP server
const server = new Server(
  {
    name: 'claude-code-tracker',
    version: '0.1.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'track_task_start',
        description: 'Start tracking a new task execution',
        inputSchema: {
          type: 'object',
          properties: {
            taskType: {
              type: 'string',
              description: 'Type of task (e.g., file-edit, search, debug)',
            },
            description: {
              type: 'string',
              description: 'Brief description of the task',
            },
            contexts: {
              type: 'array',
              description: 'Context information',
              items: {
                type: 'object',
                properties: {
                  contextType: { type: 'string' },
                  contextValue: { type: 'string' },
                },
              },
            },
          },
          required: ['taskType'],
        },
      },
      {
        name: 'track_task_complete',
        description: 'Complete task tracking and record results',
        inputSchema: {
          type: 'object',
          properties: {
            taskId: {
              type: 'string',
              description: 'Task ID from track_task_start',
            },
            success: {
              type: 'boolean',
              description: 'Whether task succeeded',
            },
            durationMs: {
              type: 'number',
              description: 'Task duration in milliseconds',
            },
            errorMessage: {
              type: 'string',
              description: 'Error message if failed',
            },
            toolCalls: {
              type: 'array',
              description: 'Tools used during task',
              items: {
                type: 'object',
                properties: {
                  toolName: { type: 'string' },
                  parameters: { type: 'string' },
                  resultSuccess: { type: 'boolean' },
                  durationMs: { type: 'number' },
                  timestamp: { type: 'number' },
                },
              },
            },
            tokenUsage: {
              type: 'number',
              description: 'Tokens used',
            },
          },
          required: ['taskId', 'success', 'durationMs'],
        },
      },
      {
        name: 'reflect_on_task',
        description: 'Generate self-reflection for a completed task',
        inputSchema: {
          type: 'object',
          properties: {
            taskId: {
              type: 'string',
              description: 'Task ID to reflect on',
            },
          },
          required: ['taskId'],
        },
      },
      {
        name: 'get_learnings',
        description: 'Retrieve stored learnings and patterns',
        inputSchema: {
          type: 'object',
          properties: {
            limit: {
              type: 'number',
              description: 'Maximum number of learnings to return',
              default: 10,
            },
            priority: {
              type: 'string',
              enum: ['high', 'medium', 'low'],
              description: 'Filter by priority',
            },
          },
        },
      },
      {
        name: 'get_recommendations',
        description: 'Get optimization recommendations based on learnings',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'register_strategy',
        description: 'Register a new strategy variant for A/B testing',
        inputSchema: {
          type: 'object',
          properties: {
            strategyName: {
              type: 'string',
              description: 'Name of the strategy',
            },
            variantName: {
              type: 'string',
              description: 'Name of this variant',
            },
            description: {
              type: 'string',
              description: 'Description of the variant',
            },
          },
          required: ['strategyName', 'variantName'],
        },
      },
      {
        name: 'record_strategy_result',
        description: 'Record the result of a strategy execution',
        inputSchema: {
          type: 'object',
          properties: {
            strategyName: { type: 'string' },
            variantName: { type: 'string' },
            success: { type: 'boolean' },
            durationMs: { type: 'number' },
          },
          required: ['strategyName', 'variantName', 'success', 'durationMs'],
        },
      },
      {
        name: 'select_best_strategy',
        description: 'Select best strategy variant based on performance',
        inputSchema: {
          type: 'object',
          properties: {
            strategyName: {
              type: 'string',
              description: 'Strategy to select variant for',
            },
          },
          required: ['strategyName'],
        },
      },
      {
        name: 'get_analytics',
        description: 'Get comprehensive analytics and statistics',
        inputSchema: {
          type: 'object',
          properties: {
            scope: {
              type: 'string',
              enum: ['session', 'all'],
              default: 'session',
            },
          },
        },
      },
      {
        name: 'export_data',
        description: 'Export learnings and analytics data',
        inputSchema: {
          type: 'object',
          properties: {
            format: {
              type: 'string',
              enum: ['json'],
              default: 'json',
            },
          },
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    const { name, arguments: args } = request.params;

    switch (name) {
      case 'track_task_start': {
        const taskId = taskTracker.startTask({
          taskType: args.taskType,
          description: args.description,
          contexts: args.contexts,
        });
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ taskId, message: 'Task tracking started' }),
            },
          ],
        };
      }

      case 'track_task_complete': {
        taskTracker.completeTask(args.taskId, {
          success: args.success,
          durationMs: args.durationMs,
          errorMessage: args.errorMessage,
          toolCalls: args.toolCalls,
          tokenUsage: args.tokenUsage,
        });

        // Auto-reflect if task completed
        const reflection = await reflectionEngine.reflect(args.taskId);

        // Extract learnings
        memorySystem.extractLearnings(reflection);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                message: 'Task completed and analyzed',
                reflection,
              }),
            },
          ],
        };
      }

      case 'reflect_on_task': {
        const reflection = await reflectionEngine.reflect(args.taskId);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(reflection, null, 2),
            },
          ],
        };
      }

      case 'get_learnings': {
        let learnings;
        if (args.priority === 'high') {
          learnings = memorySystem.getHighPriorityLearnings();
        } else {
          learnings = memorySystem.getTopLearnings(args.limit || 10);
        }
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(learnings, null, 2),
            },
          ],
        };
      }

      case 'get_recommendations': {
        const recommendations = strategyOptimizer.generateRecommendations();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(recommendations, null, 2),
            },
          ],
        };
      }

      case 'register_strategy': {
        strategyOptimizer.registerStrategy(
          args.strategyName,
          args.variantName,
          args.description
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ message: 'Strategy registered' }),
            },
          ],
        };
      }

      case 'record_strategy_result': {
        strategyOptimizer.recordStrategyResult(
          args.strategyName,
          args.variantName,
          args.success,
          args.durationMs
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ message: 'Strategy result recorded' }),
            },
          ],
        };
      }

      case 'select_best_strategy': {
        const strategy = strategyOptimizer.selectBestVariant(args.strategyName);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(strategy || { message: 'No strategy found' }),
            },
          ],
        };
      }

      case 'get_analytics': {
        const stats = taskTracker.getSessionStats();
        const reflectionSummary = reflectionEngine.generateReflectionSummary();
        const memorySummary = memorySystem.getSummary();
        const strategySummary = strategyOptimizer.getSummary();

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  session: stats,
                  reflections: reflectionSummary,
                  learnings: memorySummary,
                  strategies: strategySummary,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case 'export_data': {
        const learnings = memorySystem.exportLearnings();
        return {
          content: [
            {
              type: 'text',
              text: learnings,
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            error: error instanceof Error ? error.message : 'Unknown error',
          }),
        },
      ],
      isError: true,
    };
  }
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Claude Code Self-Tracker MCP Server running on stdio');
}

main().catch((error) => {
  console.error('Server error:', error);
  process.exit(1);
});

// Cleanup on exit
process.on('SIGINT', () => {
  taskTracker.endSession();
  closeDB();
  process.exit(0);
});

process.on('SIGTERM', () => {
  taskTracker.endSession();
  closeDB();
  process.exit(0);
});
