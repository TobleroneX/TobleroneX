import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export class DatabaseManager {
  private db: Database.Database;

  constructor(dbPath: string = join(process.cwd(), 'db', 'tracking.db')) {
    this.db = new Database(dbPath);
    this.initialize();
  }

  private initialize(): void {
    // Enable WAL mode for better concurrent access
    this.db.pragma('journal_mode = WAL');

    // Load and execute schema
    const schemaPath = join(process.cwd(), 'db', 'schema.sql');
    const schema = readFileSync(schemaPath, 'utf-8');
    this.db.exec(schema);
  }

  getDatabase(): Database.Database {
    return this.db;
  }

  close(): void {
    this.db.close();
  }

  // Transactions
  transaction<T>(fn: () => T): T {
    const transaction = this.db.transaction(fn);
    return transaction();
  }

  // Helper methods
  run(sql: string, params?: any[]): Database.RunResult {
    return this.db.prepare(sql).run(params || []);
  }

  get<T>(sql: string, params?: any[]): T | undefined {
    return this.db.prepare(sql).get(params || []) as T | undefined;
  }

  all<T>(sql: string, params?: any[]): T[] {
    return this.db.prepare(sql).all(params || []) as T[];
  }

  prepare(sql: string): Database.Statement {
    return this.db.prepare(sql);
  }
}

export let dbInstance: DatabaseManager | null = null;

export function getDB(): DatabaseManager {
  if (!dbInstance) {
    dbInstance = new DatabaseManager();
  }
  return dbInstance;
}

export function closeDB(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
