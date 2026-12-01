import type { AppData, Category, Txn } from '../types';

/**
 * 通用 CSV 账单解析：不绑定某个 App 的导出格式。
 * 通过表头同义词识别列，再用统一的字段映射生成待导入记录。
 * 纯函数，不依赖 React / RN，方便直接用 node 跑测试。
 */

export type Cell = string;
export type Row = Cell[];

export type ImportField =
  | 'date'
  | 'type'
  | 'amount'
  | 'category'
  | 'subcategory'
  | 'account'
  | 'toAccount'
  | 'note'
  | 'counterparty'
  | 'sourceId'
  | 'status';

export type Mapping = Partial<Record<ImportField, number>>;

export const FIELD_DEFS: { key: ImportField; label: string; required?: boolean }[] = [
  { key: 'date', label: '日期', required: true },
  { key: 'type', label: '类型（收/支）' },
  { key: 'amount', label: '金额', required: true },
  { key: 'category', label: '分类' },
  { key: 'subcategory', label: '二级分类' },
  { key: 'account', label: '账户' },
  { key: 'toAccount', label: '转入账户' },
  { key: 'note', label: '备注' },
  { key: 'counterparty', label: '对方/商户' },
  { key: 'sourceId', label: '单号' },
  { key: 'status', label: '状态' },
];

/** 表头同义词，越靠前优先级越高 */
const ALIASES: Record<ImportField, string[]> = {
  date: ['日期', '交易时间', '交易日期', '记账时间', '发生时间', '创建时间', '时间'],
  type: ['类型', '收/支', '收支', '收支类型', '收支方向', '借贷标志'],
  amount: ['金额', '金额(元)', '收支金额(元)', '收支金额', '交易金额', '发生金额', '付款金额'],
  category: ['分类', '交易分类', '类别', '一级分类', '账单分类'],
  subcategory: ['二级分类', '子分类', '小类'],
  account: ['账户', '账户1', '支付方式', '收/付款方式', '付款方式', '账户名称', '银行卡', '转出账户'],
  toAccount: ['账户2', '转入账户', '收款账户', '对方账户', '入账账户', '到账账户'],
  note: ['备注', '商品', '商品说明', '说明', '摘要', '交易说明'],
  counterparty: ['交易对方', '对方', '商户', '商家', '交易对象'],
  sourceId: ['交易单号', '交易订单号', '订单号', '商户单号', '交易号', '流水号', '交易流水号'],
  status: ['当前状态', '交易状态', '状态'],
};

export function normalizeHeader(text: string): string {
  return text
    .replace(/\uFEFF/g, '')
    .replace(/\s+/g, '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[：:]/g, '')
    .toLowerCase();
}

/** CSV 文本 → 二维数组。支持 BOM、CRLF、双引号包裹和 "" 转义。 */
export function parseCSV(text: string): Row[] {
  const src = text.replace(/^\uFEFF/, '');
  const rows: Row[] = [];
  let row: Cell[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

function scoreHeader(row: Row): number {
  return Object.keys(detectMapping(row)).length;
}

/** 在前 30 行里找最像表头的一行，找不到返回 -1（无表头，按列号映射） */
export function findHeader(rows: Row[]): number {
  const limit = Math.min(rows.length, 30);
  let best = -1;
  let bestScore = 0;
  for (let i = 0; i < limit; i += 1) {
    const score = scoreHeader(rows[i]);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (bestScore >= 2) return best;
  if (bestScore === 1 && best === 0) return 0;
  return -1;
}

export function detectMapping(headers: string[]): Mapping {
  const norm = headers.map(normalizeHeader);
  const used = new Set<number>();
  const out: Mapping = {};
  for (const field of Object.keys(ALIASES) as ImportField[]) {
    for (const alias of ALIASES[field]) {
      const target = normalizeHeader(alias);
      const idx = norm.findIndex((h, i) => h === target && !used.has(i));
      if (idx >= 0) {
        out[field] = idx;
        used.add(idx);
        break;
      }
    }
  }
  return out;
}

export function headerLabels(rows: Row[], headerIndex: number): string[] {
  if (headerIndex >= 0) {
    return rows[headerIndex].map((h, i) => h.trim() || `第${i + 1}列`);
  }
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  return Array.from({ length: width }, (_, i) => `第${i + 1}列`);
}

/** 根据表头猜一个来源名，仅用于展示 */
export function detectSource(headers: string[]): string {
  const norm = headers.map(normalizeHeader);
  const has = (s: string) => norm.includes(normalizeHeader(s));
  if (has('交易单号') && (has('交易对方') || has('商品'))) return '微信账单';
  if (has('交易订单号') && has('收/支')) return '支付宝账单';
  if (has('一级分类') || has('二级分类')) return 'iCost 模板';
  if (has('日期') && has('类型') && has('分类') && has('账户')) return '本 App 导出';
  return '通用 CSV';
}

/* ---------- 单元格解析 ---------- */

export function parseAmountCell(raw: string): number | null {
  let s = raw.replace(/[¥￥$,，\s]/g, '').replace(/元$/, '');
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s) || /^（.*）$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-') || s.endsWith('-')) {
    negative = true;
    s = s.replace(/-/g, '');
  }
  if (s.startsWith('+')) s = s.slice(1);
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const cents = Math.round(Number.parseFloat(s) * 100);
  return negative ? -cents : cents;
}

export function parseDateTime(raw: string): string | null {
  const s = raw.replace(/\u00A0/g, ' ').trim();
  if (!s) return null;

  const m = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/.exec(s);
  let date: Date | null = null;
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const day = Number(m[3]);
    const hh = m[4] ? Number(m[4]) : 0;
    const mi = m[5] ? Number(m[5]) : 0;
    const ss = m[6] ? Number(m[6]) : 0;
    const d = new Date(y, mo - 1, day, hh, mi, ss, 0);
    if (
      d.getFullYear() === y &&
      d.getMonth() === mo - 1 &&
      d.getDate() === day &&
      d.getHours() === hh &&
      d.getMinutes() === mi
    ) {
      date = d;
    }
  }
  if (!date) {
    const t = Date.parse(s);
    if (!Number.isNaN(t)) date = new Date(t);
  }
  if (!date) return null;
  const year = date.getFullYear();
  if (year < 2000 || year > new Date().getFullYear() + 1) return null;
  return date.toISOString();
}

type Direction = 'expense' | 'income' | 'transfer' | 'neutral' | null;

function directionOf(text: string): Direction {
  const s = text.replace(/\s/g, '');
  if (!s) return null;
  if (s.includes('不计收支') || s.includes('中性')) return 'neutral';
  if (s.includes('转账')) return 'transfer';
  if (s.includes('支出') || s === '付款' || s === '付') return 'expense';
  if (s.includes('收入') || s === '收款' || s === '收') return 'income';
  return null;
}

/* ---------- 映射到 App 数据 ---------- */

export type DraftTxn = {
  type: 'expense' | 'income' | 'transfer';
  amount: number;
  occurredAt: string;
  /** 已匹配到的分类 id；需要新建时留空 */
  categoryId?: string;
  /** 账单里的分类名（"父·子" 或 "分类"），导入时按需自动创建 */
  categoryName?: string;
  /** 已匹配到的账户 id；需要新建时为空串 */
  accountId: string;
  /** 账单里的账户名，导入时按需自动创建 */
  accountName?: string;
  /** 转账：已匹配到的转入账户 id */
  toAccountId?: string;
  /** 转账：需要新建的转入账户名 */
  toAccountName?: string;
  note: string;
  sourceId?: string;
};

export type ImportIssue = { row: number; reason: string };

export type BuildResult = {
  total: number;
  drafts: DraftTxn[];
  duplicates: number;
  issues: ImportIssue[];
  /** 账单里出现、本地没有，导入时会自动创建的分类名 */
  newCategories: string[];
  /** 账单里出现、本地没有，导入时会自动创建的账户名 */
  newAccounts: string[];
  /** 可导入的转账笔数 */
  transfers: number;
};

export type BuildOptions = {
  data: AppData;
  defaultAccountId: string;
  defaultCategoryId?: string;
};

function leafCategory(data: AppData): Category[] {
  return data.categories.filter(
    (c) => !c.archived && !data.categories.some((x) => x.parentId === c.id && !x.archived),
  );
}

function categoryIndex(data: AppData): Map<string, string> {
  const map = new Map<string, string>();
  const leaves = leafCategory(data);
  for (const c of leaves) {
    if (c.parentId) {
      const parent = data.categories.find((p) => p.id === c.parentId);
      if (parent) map.set(`${parent.name}·${c.name}`, c.id);
    }
  }
  for (const c of leaves) {
    const same = leaves.filter((x) => x.name === c.name);
    if (same.length === 1 && !map.has(c.name)) map.set(c.name, c.id);
  }
  return map;
}

function accountIndex(data: AppData): Map<string, string> {
  const map = new Map<string, string>();
  // 隐藏账户也参与匹配，避免导入时为一个已有账户再建一个同名账户
  for (const a of data.accounts) map.set(a.name, a.id);
  return map;
}

/** 去重键：有单号用单号，否则用「时间到分钟 + 类型 + 金额 + 账户（+ 转入账户）+ 备注」 */
export function txnKey(t: {
  sourceId?: string;
  occurredAt: string;
  type: string;
  amount: number;
  accountId: string;
  toAccountId?: string;
  note: string;
}): string {
  if (t.sourceId) return `id:${t.sourceId}`;
  const note = t.note.replace(/\s+/g, '').slice(0, 40);
  return `h:${t.occurredAt.slice(0, 16)}|${t.type}|${t.amount}|${t.accountId}|${
    t.toAccountId ?? ''
  }|${note}`;
}

function existingKeys(txns: Txn[]): Set<string> {
  const keys = new Set<string>();
  for (const t of txns) {
    keys.add(
      txnKey({
        sourceId: t.sourceId,
        occurredAt: t.occurredAt,
        type: t.type,
        amount: t.amount,
        accountId: t.accountId,
        toAccountId: t.toAccountId,
        note: t.note,
      }),
    );
  }
  return keys;
}

export function buildDrafts(
  rows: Row[],
  headerIndex: number,
  mapping: Mapping,
  opts: BuildOptions,
): BuildResult {
  const { data, defaultAccountId, defaultCategoryId } = opts;
  const cats = categoryIndex(data);
  const accs = accountIndex(data);
  const keys = existingKeys(data.txns);
  const drafts: DraftTxn[] = [];
  const issues: ImportIssue[] = [];
  const newCategories: string[] = [];
  const newAccounts: string[] = [];
  let duplicates = 0;
  let transfers = 0;

  const start = headerIndex >= 0 ? headerIndex + 1 : 0;
  const total = Math.max(0, rows.length - start);

  if (mapping.date === undefined || mapping.amount === undefined) {
    issues.push({
      row: start + 1,
      reason: mapping.date === undefined ? '未选择日期列' : '未选择金额列',
    });
    return { total, drafts, duplicates, issues, newCategories, newAccounts, transfers };
  }

  const cell = (row: Row, field: ImportField): string => {
    const idx = mapping[field];
    if (idx === undefined) return '';
    return (row[idx] ?? '').trim();
  };

  for (let r = start; r < rows.length; r += 1) {
    const row = rows[r];
    const line = r + 1;
    if (row.every((c) => !c.trim())) continue;

    const dateText = cell(row, 'date');
    const amountText = cell(row, 'amount');
    const occurredAt = parseDateTime(dateText);
    if (!occurredAt) {
      issues.push({ row: line, reason: `日期无法识别：${dateText || '空'}` });
      continue;
    }

    const signedAmount = parseAmountCell(amountText);
    if (signedAmount === null) {
      issues.push({ row: line, reason: `金额无法识别：${amountText || '空'}` });
      continue;
    }
    if (signedAmount === 0) {
      issues.push({ row: line, reason: '金额为 0' });
      continue;
    }

    const status = cell(row, 'status');
    if (status.includes('关闭')) {
      issues.push({ row: line, reason: '交易已关闭' });
      continue;
    }

    const dir = directionOf(cell(row, 'type'));
    if (dir === 'neutral') {
      issues.push({ row: line, reason: '不计收支' });
      continue;
    }
    const type: DraftTxn['type'] =
      dir === 'transfer' ? 'transfer' : dir ?? (signedAmount < 0 ? 'expense' : 'income');
    const amount = Math.abs(signedAmount);
    const note = cell(row, 'note') || cell(row, 'counterparty');
    const sourceId = cell(row, 'sourceId') || undefined;

    // 转账：需要「转出账户 → 转入账户」两个账户（iCost 的账户1 / 账户2）
    if (type === 'transfer') {
      const fromText = cell(row, 'account');
      const toText = cell(row, 'toAccount');
      if (!toText) {
        issues.push({
          row: line,
          reason: '转账缺少转入账户（没有「账户2 / 转入账户」列），请手动补记',
        });
        continue;
      }
      if (!fromText) {
        issues.push({ row: line, reason: '转账缺少转出账户，请手动补记' });
        continue;
      }
      const fromId = accs.get(fromText) ?? '';
      const toId = accs.get(toText) ?? '';
      if (fromId && toId && fromId === toId) {
        issues.push({ row: line, reason: '转出和转入是同一个账户' });
        continue;
      }
      const fromName = fromId ? undefined : fromText;
      const toName = toId ? undefined : toText;
      if (fromName && !newAccounts.includes(fromName)) newAccounts.push(fromName);
      if (toName && !newAccounts.includes(toName)) newAccounts.push(toName);
      const key = txnKey({
        sourceId,
        occurredAt,
        type,
        amount,
        accountId: fromId || `new:${fromName}`,
        toAccountId: toId || `new:${toName}`,
        note,
      });
      if (keys.has(key)) {
        duplicates += 1;
        continue;
      }
      keys.add(key);
      drafts.push({
        type,
        amount,
        occurredAt,
        accountId: fromId,
        accountName: fromName,
        toAccountId: toId,
        toAccountName: toName,
        note,
        sourceId,
      });
      transfers += 1;
      continue;
    }

    const categoryText = [cell(row, 'category'), cell(row, 'subcategory')]
      .filter(Boolean)
      .join('·');
    let categoryId: string | undefined;
    let categoryName: string | undefined;
    if (categoryText) {
      categoryId = cats.get(categoryText);
      if (!categoryId) {
        // 本地没有这个分类：记下名字，导入时自动创建
        categoryName = categoryText;
        if (!newCategories.includes(categoryText)) newCategories.push(categoryText);
      }
    } else {
      categoryId = defaultCategoryId;
    }

    const accountText = cell(row, 'account');
    let accountId = (accountText ? accs.get(accountText) : undefined) ?? '';
    let accountName: string | undefined;
    if (accountText && !accountId) {
      // 本地没有这个账户：记下名字，导入时自动创建
      accountName = accountText;
      if (!newAccounts.includes(accountText)) newAccounts.push(accountText);
    }
    if (!accountId && !accountName) accountId = defaultAccountId;
    if (!accountId && !accountName) {
      issues.push({ row: line, reason: '没有可用账户' });
      continue;
    }

    const key = txnKey({
      sourceId,
      occurredAt,
      type,
      amount,
      accountId: accountId || `new:${accountName}`,
      note,
    });
    if (keys.has(key)) {
      duplicates += 1;
      continue;
    }
    keys.add(key);
    drafts.push({
      type,
      amount,
      occurredAt,
      categoryId,
      categoryName,
      accountId,
      accountName,
      note,
      sourceId,
    });
  }

  return { total, drafts, duplicates, issues, newCategories, newAccounts, transfers };
}
