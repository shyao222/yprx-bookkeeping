import { accountTypeLabel } from './accountTypes.ts';
import { bankById } from './banks.ts';
import type { Account, AppData, Category, Txn } from './types.ts';

export { accountTypeLabel };

export const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function monthOf(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function monthLabel(key: string): string {
  const [y, m] = key.split('-');
  return `${y}年${Number(m)}月`;
}

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return monthOf(d);
}

/** 本地日历日 / 月：occurredAt 是 UTC ISO，按本地时区还原成用户记账时选的日期 */
export function dayKeyOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return ymd(d);
}

export function monthKeyOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 7);
  return monthOf(d);
}

export function timeOf(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

export function dayLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const now = new Date();
  const today = ymd(now);
  const yesterday = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  if (key === today) return '今天';
  if (key === yesterday) return '昨天';
  return `${m}月${d}日 周${WEEK[date.getDay()]}`;
}

/** "2026年12月13日" */
export function fullDateLabel(d: Date): string {
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** "周六" */
export function weekdayLabel(d: Date): string {
  return `周${WEEK[d.getDay()]}`;
}

function withComma(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 分 → "1,234.56" */
export function fmtCents(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const yuan = Math.floor(abs / 100);
  const fen = abs % 100;
  return `${neg ? '-' : ''}${withComma(yuan)}.${pad2(fen)}`;
}

/** 分 → "¥1,234.56" */
export function money(cents: number, symbol = '¥'): string {
  return cents < 0 ? `-${symbol}${fmtCents(-cents)}` : `${symbol}${fmtCents(cents)}`;
}

export function centsToText(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** 字节数 → "12.3 KB" / "1.25 MB" */
export function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function parseAmount(text: string): number {
  const t = text.replace(/[^\d.]/g, '');
  if (!t) return 0;
  const value = Number.parseFloat(t);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}

/**
 * 记账金额支持加减乘除表达式（如 "12+3×2"），按先乘除后加减计算，返回「分」。
 * 空串、非法表达式、除以 0 都返回 0，由调用方当作不可保存。
 */
export function evaluateAmount(text: string): number {
  const expr = text.trim();
  if (!expr) return 0;
  const nums: number[] = [];
  const ops: string[] = [];
  let current = '';
  const flush = () => {
    if (!current) return false;
    const value = Number(current);
    if (!Number.isFinite(value)) return false;
    nums.push(value);
    current = '';
    return true;
  };
  for (const ch of expr) {
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      current += ch;
    } else if ('+-×÷*/'.includes(ch)) {
      if (!flush()) return 0;
      ops.push(ch === '×' || ch === '*' ? '*' : ch === '÷' || ch === '/' ? '/' : ch);
    } else {
      return 0;
    }
  }
  if (!flush()) return 0;
  if (ops.length !== nums.length - 1) return 0;
  // 先算乘除，把结果合并成项
  const values: number[] = [];
  const addOps: string[] = [];
  let term = nums[0];
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const next = nums[i + 1];
    if (op === '*') term *= next;
    else if (op === '/') {
      if (next === 0) return 0;
      term /= next;
    } else {
      values.push(term);
      addOps.push(op);
      term = next;
    }
  }
  values.push(term);
  let result = values[0];
  for (let i = 0; i < addOps.length; i += 1) {
    result = addOps[i] === '+' ? result + values[i + 1] : result - values[i + 1];
  }
  if (!Number.isFinite(result)) return 0;
  return Math.round(result * 100);
}

export function balances(data: AppData): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of data.accounts) out[a.id] = a.initialBalance;
  for (const t of data.txns) {
    if (t.type === 'expense') out[t.accountId] = (out[t.accountId] ?? 0) - t.amount;
    else if (t.type === 'income') out[t.accountId] = (out[t.accountId] ?? 0) + t.amount;
    else {
      out[t.accountId] = (out[t.accountId] ?? 0) - t.amount;
      if (t.toAccountId) out[t.toAccountId] = (out[t.toAccountId] ?? 0) + t.amount;
    }
  }
  return out;
}

export function monthTotals(data: AppData, month: string): { expense: number; income: number } {
  let expense = 0;
  let income = 0;
  for (const t of data.txns) {
    if (monthKeyOf(t.occurredAt) !== month) continue;
    if (t.type === 'expense') expense += t.amount;
    else if (t.type === 'income') income += t.amount;
  }
  return { expense, income };
}

/** 按日期范围（含首尾，day key 字符串比较）汇总支出 / 收入 */
export function totalsInRange(
  data: AppData,
  start: string,
  end: string,
): { expense: number; income: number } {
  let expense = 0;
  let income = 0;
  for (const t of data.txns) {
    const day = dayKeyOf(t.occurredAt);
    if (day < start || day > end) continue;
    if (t.type === 'expense') expense += t.amount;
    else if (t.type === 'income') income += t.amount;
  }
  return { expense, income };
}

/* ---------- 分类层级 ---------- */

export function categoryById(data: AppData, id?: string): Category | undefined {
  if (!id) return undefined;
  return data.categories.find((c) => c.id === id);
}

export function childrenOf(data: AppData, parentId: string): Category[] {
  return data.categories
    .filter((c) => c.parentId === parentId && !c.archived)
    .sort((a, b) => a.sort - b.sort);
}

export function hasChildren(data: AppData, id: string): boolean {
  return data.categories.some((c) => c.parentId === id && !c.archived);
}

export function rootOf(data: AppData, cat: Category): Category {
  if (!cat.parentId) return cat;
  return categoryById(data, cat.parentId) ?? cat;
}

/** 父分类 + 其子分类的 id */
export function subtreeIds(data: AppData, id: string): string[] {
  return [id, ...data.categories.filter((c) => c.parentId === id).map((c) => c.id)];
}

/** "餐饮·午餐" / "交通" */
export function categoryLabel(data: AppData, id?: string): string {
  const cat = categoryById(data, id);
  if (!cat) return '未分类';
  if (!cat.parentId) return cat.name;
  const parent = categoryById(data, cat.parentId);
  return parent ? `${parent.name}·${cat.name}` : cat.name;
}

export type CategoryStat = {
  category: Category;
  total: number;
  children: { category: Category; total: number }[];
};

/** 按父分类聚合，子分类作为明细 */
export function categoryTotalsInRange(
  data: AppData,
  start: string,
  end: string,
  type: 'expense' | 'income',
): CategoryStat[] {
  const leaf = new Map<string, number>();
  for (const t of data.txns) {
    if (t.type !== type) continue;
    const day = dayKeyOf(t.occurredAt);
    if (day < start || day > end) continue;
    if (!t.categoryId) continue;
    leaf.set(t.categoryId, (leaf.get(t.categoryId) ?? 0) + t.amount);
  }

  const roots = new Map<string, CategoryStat>();
  for (const [catId, total] of leaf) {
    const cat = categoryById(data, catId);
    if (!cat) continue;
    const root = rootOf(data, cat);
    let entry = roots.get(root.id);
    if (!entry) {
      entry = { category: root, total: 0, children: [] };
      roots.set(root.id, entry);
    }
    entry.total += total;
    if (cat.id !== root.id) entry.children.push({ category: cat, total });
  }

  const list = [...roots.values()];
  for (const e of list) e.children.sort((a, b) => b.total - a.total);
  return list.sort((a, b) => b.total - a.total);
}

export function categoryTotals(data: AppData, month: string, type: 'expense' | 'income'): CategoryStat[] {
  const [y, m] = month.split('-').map(Number);
  return categoryTotalsInRange(
    data,
    `${month}-01`,
    ymd(new Date(y, m, 0)),
    type,
  );
}

export function lastMonths(
  data: AppData,
  month: string,
  n: number,
  type: 'expense' | 'income',
): { month: string; label: string; total: number }[] {
  const out: { month: string; label: string; total: number }[] = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const key = shiftMonth(month, -i);
    const totals = monthTotals(data, key);
    out.push({
      month: key,
      label: `${Number(key.split('-')[1])}月`,
      total: type === 'expense' ? totals.expense : totals.income,
    });
  }
  return out;
}

export function categoryName(data: AppData, id?: string): string {
  return categoryById(data, id)?.name ?? '未分类';
}

export function accountName(data: AppData, id?: string): string {
  if (!id) return '';
  return data.accounts.find((a) => a.id === id)?.name ?? '未知账户';
}

/** "招商银行 · 储蓄卡" / "支付宝" */
export function accountSubtitle(a: Account): string {
  const bank = bankById(a.bank);
  const label = accountTypeLabel(a.type);
  return bank ? `${bank.name} · ${label}` : label;
}

export function sortTxns(list: Txn[]): Txn[] {
  return [...list].sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : a.occurredAt > b.occurredAt ? -1 : 0));
}

export function filterByMonth(list: Txn[], month: string): Txn[] {
  return list.filter((t) => monthKeyOf(t.occurredAt) === month);
}

function csvCell(v: string): string {
  return `"${v.replace(/"/g, '""')}"`;
}

/** 导出用的日期："2011年01月11日 12:00:00"（和 iCost 模板一致） */
function csvDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}年${pad2(d.getMonth() + 1)}月${pad2(d.getDate())}日 ${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/**
 * 导出 CSV，列顺序与 iCost 模板一致：
 * 日期,类型,金额,一级分类,二级分类,账户1,账户2,备注,货币,标签
 * 金额一律正数（收支方向由「类型」表达），转账写账户2。
 */
export function toCSV(data: AppData): string {
  const lines = ['日期,类型,金额,一级分类,二级分类,账户1,账户2,备注,货币,标签'];
  const sorted = [...data.txns].sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1));
  for (const t of sorted) {
    const type = t.type === 'expense' ? '支出' : t.type === 'income' ? '收入' : '转账';
    let rootName = '';
    let childName = '';
    if (t.type === 'transfer') {
      // iCost 模板里转账也带一个「其他」一级分类，二级留空
      rootName = '其他';
    } else if (t.categoryId) {
      const cat = categoryById(data, t.categoryId);
      if (cat) {
        if (cat.parentId) {
          rootName = categoryById(data, cat.parentId)?.name ?? '';
          childName = cat.name;
        } else {
          rootName = cat.name;
        }
      }
    }
    lines.push(
      [
        csvCell(csvDate(t.occurredAt)),
        csvCell(type),
        (t.amount / 100).toFixed(2),
        csvCell(rootName),
        csvCell(childName),
        csvCell(accountName(data, t.accountId)),
        csvCell(t.type === 'transfer' ? accountName(data, t.toAccountId) : ''),
        csvCell(t.note),
        csvCell(data.settings.currency || 'CNY'),
        csvCell(''),
      ].join(','),
    );
  }
  return lines.join('\n');
}

export function accountOf(data: AppData, id: string): Account | undefined {
  return data.accounts.find((a) => a.id === id);
}
