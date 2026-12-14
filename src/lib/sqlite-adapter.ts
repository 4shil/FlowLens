import {
  type ColumnType,
  ColumnTypeEnum,
  DriverAdapterError,
  type SqlDriverAdapter,
  type SqlMigrationAwareDriverAdapterFactory,
  type SqlQuery,
  type SqlResultSet,
  type Transaction,
} from '@prisma/driver-adapter-utils';
import Database from 'better-sqlite3';

// Minimal Prisma driver adapter for better-sqlite3 with Postgres-compat
// functions registered on the connection we own. The upstream
// @prisma/adapter-better-sqlite3 factory creates its own Database
// internally, which gives no hook to register the extra SQL functions the
// query layer relies on (regexp, regexp_replace, bool_or, percentile_cont_*,
// mode). Conversion/error semantics mirror the upstream adapter.

function registerSqliteCompatFunctions(db: any) {
  if (db.__umamiCompatFunctions) {
    return;
  }
  db.__umamiCompatFunctions = true;

  db.function('regexp', { deterministic: true }, (pattern: any, value: any) => {
    if (pattern == null || value == null) {
      return 0;
    }
    try {
      return new RegExp(String(pattern), 'i').test(String(value)) ? 1 : 0;
    } catch {
      return 0;
    }
  });

  db.function('regexp_replace', { deterministic: true }, (str: any, pattern: any, repl: any) => {
    if (str == null || pattern == null) {
      return str;
    }
    try {
      return String(str).replace(new RegExp(String(pattern)), String(repl ?? ''));
    } catch {
      return str;
    }
  });

  db.aggregate('bool_or', {
    start: () => 0,
    step: (acc: number, value: any) => (acc || value ? 1 : 0),
    result: (acc: number) => acc,
  });

  const percentile = (p: number) => ({
    start: () => [] as number[],
    step: (acc: number[], value: any) => {
      if (value != null) {
        acc.push(Number(value));
      }
    },
    result: (acc: number[]) => {
      if (!acc.length) {
        return null;
      }
      const sorted = [...acc].sort((a, b) => a - b);
      const rank = p * (sorted.length - 1);
      const lo = Math.floor(rank);
      const hi = Math.ceil(rank);
      return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (rank - lo);
    },
  });

  db.aggregate('percentile_cont_05', percentile(0.5));
  db.aggregate('percentile_cont_075', percentile(0.75));
  db.aggregate('percentile_cont_095', percentile(0.95));

  db.aggregate('mode', {
    start: () => new Map<any, number>(),
    step: (counts: Map<any, number>, value: any) => {
      if (value != null) {
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    },
    result: (counts: Map<any, number>) => {
      let best: any = null;
      let bestCount = -1;
      for (const [value, count] of counts) {
        if (count > bestCount) {
          best = value;
          bestCount = count;
        }
      }
      return best;
    },
  });
}

// --- Declared-type / value conversion (mirrors upstream adapter) ---

function mapDeclType(declType: string | null): ColumnType | null {
  if (declType === null) {
    return null;
  }
  switch (declType.toUpperCase()) {
    case '':
      return null;
    case 'DECIMAL':
      return ColumnTypeEnum.Numeric;
    case 'FLOAT':
      return ColumnTypeEnum.Float;
    case 'DOUBLE':
    case 'DOUBLE PRECISION':
    case 'NUMERIC':
    case 'REAL':
      return ColumnTypeEnum.Double;
    case 'TINYINT':
    case 'SMALLINT':
    case 'MEDIUMINT':
    case 'INT':
    case 'INTEGER':
    case 'SERIAL':
    case 'INT2':
      return ColumnTypeEnum.Int32;
    case 'BIGINT':
    case 'UNSIGNED BIG INT':
    case 'INT8':
      return ColumnTypeEnum.Int64;
    case 'DATETIME':
    case 'TIMESTAMP':
      return ColumnTypeEnum.DateTime;
    case 'TIME':
      return ColumnTypeEnum.Time;
    case 'DATE':
      return ColumnTypeEnum.Date;
    case 'TEXT':
    case 'CLOB':
    case 'CHARACTER':
    case 'VARCHAR':
    case 'VARYING CHARACTER':
    case 'NCHAR':
    case 'NATIVE CHARACTER':
    case 'NVARCHAR':
      return ColumnTypeEnum.Text;
    case 'BLOB':
      return ColumnTypeEnum.Bytes;
    case 'BOOLEAN':
      return ColumnTypeEnum.Boolean;
    case 'JSONB':
      return ColumnTypeEnum.Json;
    default:
      return null;
  }
}

function inferColumnType(value: unknown) {
  switch (typeof value) {
    case 'string':
      return ColumnTypeEnum.Text;
    case 'bigint':
      return ColumnTypeEnum.Int64;
    case 'boolean':
      return ColumnTypeEnum.Boolean;
    case 'number':
      return ColumnTypeEnum.UnknownNumber;
    case 'object':
      if (value instanceof ArrayBuffer) {
        return ColumnTypeEnum.Bytes;
      }
      throw new Error(`Unexpected object value: ${JSON.stringify(value)}`);
    default:
      throw new Error(`Unexpected value type: ${typeof value}`);
  }
}

function getColumnTypes(declaredTypes: (string | null)[], rows: unknown[][]) {
  const emptyIndices = new Set<number>();
  const columnTypes = declaredTypes.map((typeName, index) => {
    const mappedType = mapDeclType(typeName);
    if (mappedType === null) {
      emptyIndices.add(index);
    }
    return mappedType;
  }) as (ColumnType | null)[];

  for (const columnIndex of emptyIndices) {
    let inferred: ColumnType | null = null;
    for (const row of rows) {
      const candidateValue = row[columnIndex];
      if (candidateValue !== null) {
        inferred = inferColumnType(candidateValue);
        break;
      }
    }
    columnTypes[columnIndex] = inferred ?? ColumnTypeEnum.Int32;
  }

  return columnTypes as ColumnType[];
}

function mapRow(row: unknown[], columnTypes: ColumnType[]) {
  const result: unknown[] = [];
  for (let i = 0; i < row.length; i++) {
    const value = row[i];
    if (
      typeof value === 'number' &&
      (columnTypes[i] === ColumnTypeEnum.Int32 || columnTypes[i] === ColumnTypeEnum.Int64) &&
      !Number.isInteger(value)
    ) {
      result[i] = Math.trunc(value);
      continue;
    }
    if (['number', 'bigint'].includes(typeof value) && columnTypes[i] === ColumnTypeEnum.DateTime) {
      result[i] = new Date(Number(value)).toISOString();
      continue;
    }
    if (typeof value === 'bigint') {
      const asNumber = Number(value);
      result[i] = Number.isSafeInteger(asNumber) ? asNumber : value.toString();
      continue;
    }
    result[i] = value;
  }
  return result;
}

function mapArg(arg: unknown, argType: any) {
  if (arg === null) {
    return null;
  }
  if (typeof arg === 'string' && argType.scalarType === 'int') {
    return Number.parseInt(arg, 10);
  }
  if (typeof arg === 'string' && argType.scalarType === 'float') {
    return Number.parseFloat(arg);
  }
  if (typeof arg === 'string' && argType.scalarType === 'decimal') {
    return Number.parseFloat(arg);
  }
  if (typeof arg === 'string' && argType.scalarType === 'bigint') {
    return BigInt(arg);
  }
  if (typeof arg === 'boolean') {
    return arg ? 1 : 0;
  }
  if (typeof arg === 'string' && argType.scalarType === 'datetime') {
    arg = new Date(arg);
  }
  if (arg instanceof Date) {
    return arg.toISOString().replace('Z', '+00:00');
  }
  if (typeof arg === 'string' && argType.scalarType === 'bytes') {
    return Buffer.from(arg, 'base64');
  }
  return arg;
}

// --- Error mapping (mirrors upstream adapter) ---

const SQLITE_BUSY = 5;
const PRIMARY_ERROR_CODE_MASK = 255;
const UNKNOWN_ERROR_CODE_PREFIX = 'UNKNOWN_SQLITE_ERROR_';

function extendedCodeFromName(code: string) {
  if (!code.startsWith(UNKNOWN_ERROR_CODE_PREFIX)) {
    return undefined;
  }
  const extendedCode = Number(code.slice(UNKNOWN_ERROR_CODE_PREFIX.length));
  return Number.isInteger(extendedCode) ? extendedCode : undefined;
}

function isDriverError(error: any): error is { code: string; message: string } {
  return typeof error?.code === 'string' && typeof error?.message === 'string';
}

function convertDriverError(error: any): any {
  if (!isDriverError(error)) {
    throw error;
  }

  const base = { originalCode: error.code, originalMessage: error.message };

  switch (error.code) {
    case 'SQLITE_CONSTRAINT_UNIQUE':
    case 'SQLITE_CONSTRAINT_PRIMARYKEY': {
      const columns = error.message.split('constraint failed: ').at(1)?.split(', ');
      const fields = columns?.map(field => field.split('.').pop());
      const table = columns?.at(0)?.split('.').slice(0, -1).join('.') || undefined;
      return {
        ...base,
        kind: 'UniqueConstraintViolation',
        constraint: fields !== undefined ? { fields } : undefined,
        table,
      };
    }
    case 'SQLITE_CONSTRAINT_NOTNULL': {
      const fields = error.message
        .split('constraint failed: ')
        .at(1)
        ?.split(', ')
        .map(field => field.split('.').pop());
      return {
        ...base,
        kind: 'NullConstraintViolation',
        constraint: fields !== undefined ? { fields } : undefined,
      };
    }
    case 'SQLITE_CONSTRAINT_FOREIGNKEY':
    case 'SQLITE_CONSTRAINT_TRIGGER':
      return { ...base, kind: 'ForeignKeyConstraintViolation', constraint: { foreignKey: {} } };
    default: {
      const extendedCode = extendedCodeFromName(error.code);
      if (
        error.code.startsWith('SQLITE_BUSY') ||
        (extendedCode !== undefined && (extendedCode & PRIMARY_ERROR_CODE_MASK) === SQLITE_BUSY)
      ) {
        return { ...base, kind: 'SocketTimeout' };
      } else if (error.message.startsWith('no such table')) {
        return { ...base, kind: 'TableDoesNotExist', table: error.message.split(': ').at(1) };
      } else if (error.message.startsWith('no such column')) {
        return { ...base, kind: 'ColumnNotFound', column: error.message.split(': ').at(1) };
      } else if (error.message.includes('has no column named ')) {
        return {
          ...base,
          kind: 'ColumnNotFound',
          column: error.message.split('has no column named ').at(1),
        };
      }
      return { ...base, kind: 'sqlite', extendedCode: extendedCode ?? 1, message: error.message };
    }
  }
}

// --- Mutex (serialized transactions on the single connection) ---

class Mutex {
  private tail: Promise<unknown> = Promise.resolve();

  acquire(): Promise<() => void> {
    let release!: () => void;
    const next = new Promise<void>(resolveRelease => {
      release = resolveRelease;
    });
    const acquired = this.tail.then(() => release);
    this.tail = this.tail.then(() => next);
    return acquired;
  }
}

// --- Queryable / transaction / adapter ---

class SqliteQueryable {
  readonly provider = 'sqlite';
  readonly adapterName = 'umami-sqlite-adapter';

  constructor(protected client: any) {}

  async queryRaw(query: SqlQuery): Promise<SqlResultSet> {
    try {
      const args = query.args.map((arg, i) => mapArg(arg, query.argTypes[i]));
      const stmt = this.client.prepare(query.sql).bind(args);
      if (!stmt.reader) {
        stmt.run();
        return { columnNames: [], columnTypes: [], rows: [] };
      }
      const columns = stmt.columns();
      const declaredTypes = columns.map((column: any) => column.type);
      const columnNames = columns.map((column: any) => column.name);
      const values = stmt.raw().all() as unknown[][];
      const columnTypes = getColumnTypes(declaredTypes, values);
      return {
        columnNames,
        columnTypes,
        rows: values.map(row => mapRow(row, columnTypes)),
      };
    } catch (e) {
      this.onError(e);
    }
  }

  async executeRaw(query: SqlQuery): Promise<number> {
    try {
      const args = query.args.map((arg, i) => mapArg(arg, query.argTypes[i]));
      const stmt = this.client.prepare(query.sql).bind(args);
      const result = stmt.run();
      return result.changes;
    } catch (e) {
      this.onError(e);
    }
  }

  protected onError(error: unknown): never {
    throw new DriverAdapterError(convertDriverError(error));
  }
}

class SqliteTransaction extends SqliteQueryable implements Transaction {
  readonly options = { usePhantomQuery: false };

  constructor(
    client: any,
    private unlockParent: () => void,
  ) {
    super(client);
  }

  async commit(): Promise<void> {
    this.unlockParent();
  }

  async rollback(): Promise<void> {
    try {
      this.client.prepare('ROLLBACK').run();
    } catch {
      // Mirror upstream: rollback only releases the lock.
    }
    this.unlockParent();
  }

  async createSavepoint(name: string): Promise<void> {
    await this.executeRaw({ sql: `SAVEPOINT ${name}`, args: [], argTypes: [] });
  }

  async rollbackToSavepoint(name: string): Promise<void> {
    await this.executeRaw({ sql: `ROLLBACK TO ${name}`, args: [], argTypes: [] });
  }

  async releaseSavepoint(name: string): Promise<void> {
    await this.executeRaw({ sql: `RELEASE SAVEPOINT ${name}`, args: [], argTypes: [] });
  }
}

class SqliteAdapter extends SqliteQueryable implements SqlDriverAdapter {
  private mutex = new Mutex();

  async executeScript(script: string): Promise<void> {
    try {
      this.client.exec(script);
    } catch (e) {
      this.onError(e);
    }
  }

  async startTransaction(isolationLevel?: string): Promise<Transaction> {
    if (isolationLevel && isolationLevel !== 'SERIALIZABLE') {
      throw new DriverAdapterError({
        kind: 'InvalidIsolationLevel',
        level: isolationLevel,
      } as any);
    }
    try {
      const release = await this.mutex.acquire();
      this.client.prepare('BEGIN').run();
      return new SqliteTransaction(this.client, release);
    } catch (e) {
      this.onError(e);
    }
  }

  async dispose(): Promise<void> {
    this.client.close();
  }
}

export class UmamiSqliteAdapterFactory implements SqlMigrationAwareDriverAdapterFactory {
  readonly provider = 'sqlite';
  readonly adapterName = 'umami-sqlite-adapter';

  constructor(private dbPath: string) {}

  private createClient(path: string) {
    const db = new Database(path);
    db.defaultSafeIntegers(true);
    registerSqliteCompatFunctions(db);
    return db;
  }

  async connect(): Promise<SqlDriverAdapter> {
    return new SqliteAdapter(this.createClient(this.dbPath));
  }

  async connectToShadowDb(): Promise<SqlDriverAdapter> {
    return new SqliteAdapter(this.createClient(':memory:'));
  }
}
