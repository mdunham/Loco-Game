/** Tiny hand-written validation helpers (no schema library dependency). */
export type Issue = string;

export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export class Checker {
  issues: Issue[] = [];
  constructor(private readonly root: string) {}
  private at(path: string) {
    return path ? `${this.root}.${path}` : this.root;
  }
  num(v: unknown, path: string, opts: { min?: number; max?: number; int?: boolean } = {}): number {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      this.issues.push(`${this.at(path)} must be a finite number`);
      return 0;
    }
    if (opts.int && !Number.isInteger(v)) this.issues.push(`${this.at(path)} must be an integer`);
    if (opts.min !== undefined && v < opts.min) this.issues.push(`${this.at(path)} must be >= ${opts.min}`);
    if (opts.max !== undefined && v > opts.max) this.issues.push(`${this.at(path)} must be <= ${opts.max}`);
    return v;
  }
  str(v: unknown, path: string, allowed?: readonly string[]): string {
    if (typeof v !== 'string') {
      this.issues.push(`${this.at(path)} must be a string`);
      return '';
    }
    if (allowed && !allowed.includes(v)) this.issues.push(`${this.at(path)} has unknown value "${v}"`);
    return v;
  }
  bool(v: unknown, path: string): boolean {
    if (typeof v !== 'boolean') {
      this.issues.push(`${this.at(path)} must be true/false`);
      return false;
    }
    return v;
  }
  obj(v: unknown, path: string): Record<string, unknown> {
    if (!isObj(v)) {
      this.issues.push(`${this.at(path)} must be an object`);
      return {};
    }
    return v;
  }
  arr(v: unknown, path: string): unknown[] {
    if (!Array.isArray(v)) {
      this.issues.push(`${this.at(path)} must be a list`);
      return [];
    }
    return v;
  }
  get ok() {
    return this.issues.length === 0;
  }
}
