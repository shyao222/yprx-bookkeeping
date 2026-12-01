// 这里用带扩展名的相对导入：scripts/test-import.ts 由 node 直接跑，
// node 的 ESM 解析不会像 Metro 那样自动补 .ts。
import { bankMatch } from '../banks.ts';
import { COLOR_CHOICES, childIcon, newId, seedCategoryMeta } from '../seed.ts';
import type { Account, AccountType, AppData, Category } from '../types';
import type { DraftTxn } from './csv';

/**
 * 导入时的实体补全：账单里出现、本地没有的账户和分类，按名字自动创建。
 * 纯函数，不依赖 React，可直接用 node 跑测试。
 */

const norm = (s: string): string => s.replace(/\s+/g, '').toLowerCase();

/** 分类文字 → 层级名。支持 "餐饮·午餐"、"餐饮/午餐"、"餐饮>午餐" */
export function splitCategoryPath(text: string): string[] {
  const parts = text
    .split(/[·・/>＞|\\]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts : [text.trim()];
}

const ACCOUNT_RULES: [RegExp, AccountType][] = [
  [/微信|wechat|零钱/i, 'wechat'],
  [/支付宝|alipay/i, 'alipay'],
  [/信用卡|贷记卡|花呗|白条|credit/i, 'credit'],
  [/银行|储蓄|借记卡|工资卡|debit|卡$/i, 'debit'],
  [/现金|钱包|cash/i, 'cash'],
];

/** 从账户名猜一个账户类型，猜不到就算「其他」 */
export function suggestAccountType(name: string): AccountType {
  for (const [re, type] of ACCOUNT_RULES) if (re.test(name)) return type;
  return 'other';
}

export type EntityPlan = {
  /** 需要新建的分类 */
  categories: Category[];
  /** 需要新建的账户 */
  accounts: Account[];
  /** 被重新启用（取消归档）的分类 */
  revived: Category[];
  /** 与传入的草稿一一对应的最终 id */
  resolved: { accountId: string; categoryId?: string; toAccountId?: string }[];
};

export function planEntities(data: AppData, drafts: DraftTxn[]): EntityPlan {
  const categories = [...data.categories];
  const accounts = [...data.accounts];
  const newCategories: Category[] = [];
  const newAccounts: Account[] = [];
  const revived: Category[] = [];

  const rootIndex = new Map<string, Category>();
  const childIndex = new Map<string, Category>();
  const archivedRoot = new Map<string, Category>();
  const archivedChild = new Map<string, Category>();
  for (const c of categories) {
    const key = c.parentId ? `${c.parentId}|${norm(c.name)}` : `${c.type}|${norm(c.name)}`;
    if (c.archived) {
      if (c.parentId) archivedChild.set(key, c);
      else archivedRoot.set(key, c);
    } else if (c.parentId) {
      childIndex.set(key, c);
    } else {
      rootIndex.set(key, c);
    }
  }
  const accountIndex = new Map<string, Account>();
  for (const a of accounts) accountIndex.set(norm(a.name), a);

  let colorSeq = categories.length;

  // 归档分类沿用原名再次出现时，重新启用而不是再建一个重名的
  function reviveCategory(cat: Category): Category {
    const patched: Category = { ...cat, archived: false };
    const i = categories.findIndex((c) => c.id === cat.id);
    if (i >= 0) categories[i] = patched;
    revived.push(patched);
    return patched;
  }

  // 只在内部使用，按需创建并登记
  function createCategory(name: string, type: Category['type'], parent?: Category): Category {
    const siblings = parent
      ? categories.filter((c) => c.parentId === parent.id)
      : categories.filter((c) => c.type === type && !c.parentId);
    const meta = seedCategoryMeta(name);
    const color =
      meta?.color ?? parent?.color ?? COLOR_CHOICES[colorSeq++ % COLOR_CHOICES.length];
    const icon = childIcon(name, meta?.icon ?? parent?.icon ?? 'pricetag-outline');
    const cat: Category = {
      id: newId('cat'),
      name,
      type,
      icon,
      color,
      sort: siblings.length,
      ...(parent ? { parentId: parent.id } : {}),
    };
    categories.push(cat);
    newCategories.push(cat);
    return cat;
  }

  function categoryIdOf(text: string, type: Category['type']): string {
    const parts = splitCategoryPath(text);
    const rootName = parts[0];
    const rootKey = `${type}|${norm(rootName)}`;
    let root = rootIndex.get(rootKey);
    if (!root) {
      const dead = archivedRoot.get(rootKey);
      if (dead) {
        root = reviveCategory(dead);
        archivedRoot.delete(rootKey);
        rootIndex.set(rootKey, root);
      }
    }
    if (!root) {
      root = createCategory(rootName, type);
      rootIndex.set(rootKey, root);
    }
    if (parts.length < 2) return root.id;
    // 只支持两级：多余层级并进子分类名
    const childName = parts.slice(1).join('·');
    const childKey = `${root.id}|${norm(childName)}`;
    let child = childIndex.get(childKey);
    if (!child) {
      const dead = archivedChild.get(childKey);
      if (dead) {
        child = reviveCategory(dead);
        archivedChild.delete(childKey);
        childIndex.set(childKey, child);
      }
    }
    if (!child) {
      child = createCategory(childName, type, root);
      childIndex.set(childKey, child);
    }
    return child.id;
  }

  function accountIdOf(text: string): string {
    const name = text.trim();
    const key = norm(name);
    let acc = accountIndex.get(key);
    if (!acc) {
      const bank = bankMatch(name);
      acc = {
        id: newId('acc'),
        name,
        type: suggestAccountType(name),
        initialBalance: 0,
        hidden: false,
        sort: accounts.length,
        ...(bank ? { bank: bank.id } : {}),
      };
      accounts.push(acc);
      newAccounts.push(acc);
      accountIndex.set(key, acc);
    }
    return acc.id;
  }

  const resolved = drafts.map((draft) => {
    const accountId =
      draft.accountId || (draft.accountName ? accountIdOf(draft.accountName) : '');
    if (draft.type === 'transfer') {
      const toAccountId =
        draft.toAccountId ||
        (draft.toAccountName ? accountIdOf(draft.toAccountName) : undefined);
      return { accountId, toAccountId };
    }
    const kind: Category['type'] = draft.type === 'income' ? 'income' : 'expense';
    const categoryId =
      draft.categoryId ??
      (draft.categoryName ? categoryIdOf(draft.categoryName, kind) : undefined);
    return { accountId, categoryId };
  });

  return { categories: newCategories, accounts: newAccounts, revived, resolved };
}
