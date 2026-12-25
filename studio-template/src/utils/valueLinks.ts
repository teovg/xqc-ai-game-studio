export type DesignValueType = 'ms' | 'number' | 'colour' | 'text';
export type TargetEngineId = 'three' | 'godot' | 'unity' | 'unreal' | 'custom';

export interface DesignValueRecord {
  id: string;
  key: string;
  label: string;
  owner: string;
  type: DesignValueType;
  unit?: string;
  rawValue: string;
  /** Optional formula referencing other value IDs, e.g. "A - B" with inputs { A: id1, B: id2 }. */
  formula?: string;
  formulaInputs?: Record<string, string>;
  humanOnly?: boolean;
}

export interface StudioValuesExport {
  format: 'studio-values-1';
  project: string;
  engine: TargetEngineId;
  plugin: string;
  version: number;
  values: Record<string, number | string>;
}

export interface ValueDriftRow {
  key: string;
  label: string;
  designValue: number | string;
  checkedValue: number | string | null;
  status: 'match' | 'drift' | 'missing';
}

export interface ValueDriftReport {
  sourceName: string;
  checkedAt: string;
  matches: number;
  total: number;
  rows: ValueDriftRow[];
}

export function parseNumericDesignValue(raw: string, type: DesignValueType): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (type === 'ms') {
    const sec = /^(-?\d+(?:\.\d+)?)\s*s$/i.exec(trimmed);
    if (sec) return Math.round(parseFloat(sec[1]) * 1000);
    const ms = /^(-?\d+(?:\.\d+)?)\s*(?:ms)?$/i.exec(trimmed);
    if (ms) return Math.round(parseFloat(ms[1]));
    return null;
  }
  const num = /^(-?\d+(?:\.\d+)?)/.exec(trimmed);
  if (!num) return null;
  const val = parseFloat(num[1]);
  return Number.isFinite(val) ? val : null;
}

/**
 * Safe, zero-eval arithmetic formula evaluator supporting A..F, +, -, *, /, parentheses, min(), max(), round().
 */
function evaluateSafeFormula(expr: string, vars: Record<string, number>): number | null {
  const cleaned = expr.trim();
  if (!cleaned || cleaned.length > 120) return null;
  if (!/^[A-Za-z0-9_+\-*/().,\s]+$/.test(cleaned)) return null;

  const tokens: string[] = [];
  const re = /\s*(max|min|round|[A-F]|\d+(?:\.\d+)?|[+\-*/(),])\s*/g;
  let idx = 0;
  while (idx < cleaned.length) {
    re.lastIndex = idx;
    const m = re.exec(cleaned);
    if (!m || m.index !== idx) return null;
    tokens.push(m[1]);
    idx = re.lastIndex;
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      if (op === '/' && right === 0) throw new Error('div0');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number {
    const tok = peek();
    if (!tok) throw new Error('eof');
    if (tok === '-') {
      consume();
      return -parseFactor();
    }
    if (tok === '(') {
      consume();
      const v = parseExpr();
      if (consume() !== ')') throw new Error('rparen');
      return v;
    }
    if (tok === 'min' || tok === 'max' || tok === 'round') {
      const fn = consume();
      if (consume() !== '(') throw new Error('lparen');
      const args: number[] = [parseExpr()];
      while (peek() === ',') {
        consume();
        args.push(parseExpr());
      }
      if (consume() !== ')') throw new Error('rparen');
      if (fn === 'round') return Math.round(args[0]);
      if (fn === 'min') return Math.min(...args);
      return Math.max(...args);
    }
    if (/^[A-F]$/.test(tok)) {
      consume();
      if (!(tok in vars)) throw new Error('missing');
      return vars[tok];
    }
    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      consume();
      return parseFloat(tok);
    }
    throw new Error('unexpected');
  }

  try {
    const result = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(result)) return null;
    return Number(result.toFixed(4));
  } catch {
    return null;
  }
}

export function resolveDesignValues(records: DesignValueRecord[]): Record<string, number | string> {
  const byId = new Map(records.map((r) => [r.id, r]));
  const memo = new Map<string, number | string>();
  const visiting = new Set<string>();

  function resolveOne(id: string): number | string {
    if (memo.has(id)) return memo.get(id)!;
    const rec = byId.get(id);
    if (!rec || visiting.has(id)) return rec?.rawValue ?? '';
    visiting.add(id);

    let resolved: number | string = rec.rawValue.trim();

    if (rec.formula && rec.formulaInputs && (rec.type === 'ms' || rec.type === 'number')) {
      const vars: Record<string, number> = {};
      let ok = true;
      for (const [varName, refId] of Object.entries(rec.formulaInputs)) {
        const refVal = resolveOne(refId);
        const refRec = byId.get(refId);
        const num =
          typeof refVal === 'number'
            ? refVal
            : parseNumericDesignValue(String(refVal), refRec?.type ?? 'number');
        if (num === null) {
          ok = false;
          break;
        }
        vars[varName] = num;
      }
      if (ok) {
        const computed = evaluateSafeFormula(rec.formula, vars);
        if (computed !== null) {
          resolved = rec.type === 'ms' ? Math.round(computed) : computed;
        }
      }
    } else if (rec.type === 'ms' || rec.type === 'number') {
      const num = parseNumericDesignValue(rec.rawValue, rec.type);
      if (num !== null) resolved = num;
    } else if (rec.type === 'colour') {
      const hex = rec.rawValue.trim().toUpperCase();
      resolved = /^#[0-9A-F]{6}$/.test(hex) ? hex : rec.rawValue.trim();
    }

    visiting.delete(id);
    memo.set(id, resolved);
    return resolved;
  }

  const out: Record<string, number | string> = {};
  for (const r of records) {
    out[r.id] = resolveOne(r.id);
  }
  return out;
}

export function buildStudioValuesExport(
  projectId: string,
  engine: TargetEngineId,
  pluginId: string,
  records: DesignValueRecord[]
): StudioValuesExport {
  const resolved = resolveDesignValues(records);
  const values: Record<string, number | string> = {};
  for (const rec of records) {
    if (rec.humanOnly) continue;
    values[rec.key] = resolved[rec.id];
  }
  return {
    format: 'studio-values-1',
    project: projectId,
    engine,
    plugin: pluginId,
    version: 1,
    values,
  };
}

/**
 * Checks either a `studio-runtime-1` JSON report OR simple single-line constants from a `.gd/.ts/.js/.cs/.cpp` file.
 */
export function checkValueDrift(
  records: DesignValueRecord[],
  inputText: string,
  sourceName: string
): ValueDriftReport {
  const resolved = resolveDesignValues(records);
  const visible = records.filter((r) => !r.humanOnly);
  const extracted = new Map<string, number | string>();

  try {
    const parsed = JSON.parse(inputText);
    const bag = parsed?.values && typeof parsed.values === 'object' ? parsed.values : parsed;
    if (bag && typeof bag === 'object') {
      for (const [k, v] of Object.entries(bag)) {
        if (typeof v === 'number' || typeof v === 'string') {
          extracted.set(k.toLowerCase(), typeof v === 'string' && v.startsWith('#') ? v.toUpperCase() : v);
        }
      }
    }
  } catch {
    // Parse simple one-line constants: const GUARD_WINDOW = 160; / @export var window_ms := 160
    const lines = inputText.split(/\r?\n/);
    for (const line of lines) {
      const m = /(?:const|let|var|export\s+const|@export\s+var|public\s+(?:const|static|float|int|string))\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?::[^=]+)?=\s*([^;,#/]+)/i.exec(line);
      if (!m) continue;
      const key = m[1].toLowerCase();
      const raw = m[2].trim().replace(/^["']|["']$/g, '');
      const num = Number(raw);
      extracted.set(key, Number.isFinite(num) && raw !== '' ? num : raw.startsWith('#') ? raw.toUpperCase() : raw);
    }
  }

  let matches = 0;
  const rows: ValueDriftRow[] = visible.map((rec) => {
    const designValue = resolved[rec.id];
    const checked = extracted.has(rec.key.toLowerCase()) ? extracted.get(rec.key.toLowerCase())! : null;
    if (checked === null) {
      return { key: rec.key, label: rec.label, designValue, checkedValue: null, status: 'missing' };
    }
    const same =
      typeof designValue === 'number' && typeof checked === 'number'
        ? Math.abs(designValue - checked) < 1e-4
        : String(designValue).trim().toUpperCase() === String(checked).trim().toUpperCase();
    if (same) matches += 1;
    return {
      key: rec.key,
      label: rec.label,
      designValue,
      checkedValue: checked,
      status: same ? 'match' : 'drift',
    };
  });

  return {
    sourceName,
    checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    matches,
    total: rows.length,
    rows,
  };
}
