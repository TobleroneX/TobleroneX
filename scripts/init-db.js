#!/usr/bin/env node

import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { mkdirSync, existsSync } from 'fs';
import Database from 'better-sqlite3';
import { readFileSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const dbDir = join(process.cwd(), 'db');
const dbPath = join(dbDir, 'tracking.db');

// Create db directory if it doesn't exist
if (!existsSync(dbDir)) {
  mkdirSync(dbDir, { recursive: true });
  console.log('✓ Created db directory');
}

// Initialize database
const db = new Database(dbPath);
console.log('✓ Connected to database');

// Enable WAL mode
db.pragma('journal_mode = WAL');
console.log('✓ Enabled WAL mode');

// Load and execute schema
const schemaPath = join(process.cwd(), 'db', 'schema.sql');
const schema = readFileSync(schemaPath, 'utf-8');
db.exec(schema);
console.log('✓ Executed schema');

// Close database
db.close();
console.log('✓ Database initialized successfully');
console.log(`\nDatabase location: ${dbPath}`);
