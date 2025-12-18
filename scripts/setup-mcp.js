#!/usr/bin/env node

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

const configPath = join(homedir(), '.config', 'claude-code', 'config.json');
const serverPath = join(process.cwd(), 'dist', 'mcp-server', 'index.js');

const mcpConfig = {
  mcpServers: {
    'claude-code-tracker': {
      command: 'node',
      args: [serverPath],
      env: {},
    },
  },
};

try {
  let config = {};

  // Read existing config if it exists
  if (existsSync(configPath)) {
    const existingConfig = readFileSync(configPath, 'utf-8');
    config = JSON.parse(existingConfig);
    console.log('✓ Found existing Claude Code config');
  }

  // Merge MCP server config
  if (!config.mcpServers) {
    config.mcpServers = {};
  }

  config.mcpServers['claude-code-tracker'] = mcpConfig.mcpServers['claude-code-tracker'];

  // Write config
  writeFileSync(configPath, JSON.stringify(config, null, 2));
  console.log('✓ Updated Claude Code config with MCP server');
  console.log('\nMCP Server configured successfully!');
  console.log('\nNext steps:');
  console.log('1. Run: npm run build');
  console.log('2. Restart Claude Code');
  console.log('3. The tracker will be available via MCP tools');
} catch (error) {
  console.error('Error setting up MCP server:', error.message);
  console.log('\nManual setup required:');
  console.log(`Add this to ${configPath}:`);
  console.log(JSON.stringify(mcpConfig, null, 2));
}
