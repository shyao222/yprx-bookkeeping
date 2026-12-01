export type TxnType = 'expense' | 'income' | 'transfer';
export type AccountType = 'cash' | 'debit' | 'credit' | 'alipay' | 'wechat' | 'other';
/** 自动备份间隔 */
export type BackupEvery = 'day' | 'week' | 'month';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initialBalance: number; // 单位：分
  hidden: boolean;
  sort: number;
  /** 银行 id（见 src/banks.ts），储蓄卡 / 信用卡用来显示对应银行图标 */
  bank?: string;
}

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  icon: string; // Ionicons 名称
  color: string;
  sort: number;
  parentId?: string;
  archived?: boolean;
}

export interface Txn {
  id: string;
  type: TxnType;
  amount: number; // 单位：分，正数
  categoryId?: string;
  accountId: string;
  toAccountId?: string;
  note: string;
  occurredAt: string; // ISO
  createdAt: string;
  updatedAt: string;
  /** 来源单据号（微信交易单号、支付宝订单号等），用于导入去重 */
  sourceId?: string;
  /** 导入批次 id，用于整批撤销 */
  importId?: string;
}

/** 一次账单文件导入的记录，可按批次撤销 */
export interface ImportBatch {
  id: string;
  at: string; // ISO
  source: string;
  fileName?: string;
  count: number;
  skipped: number;
  txnIds: string[];
  /** 这次导入自动新建的分类 / 账户数量 */
  newCategories?: number;
  newAccounts?: number;
  /** 这次导入自动新建的分类 / 账户 id，撤销时清掉没被用到的 */
  createdCategoryIds?: string[];
  createdAccountIds?: string[];
}

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  currency: string;
  lastCategoryId?: string;
  lastAccountId?: string;
  /** 自动备份：是否开启 + 间隔（每天 / 每周 / 每月） */
  backup: { auto: boolean; every: BackupEvery };
}

export interface AppData {
  version: 6;
  settings: Settings;
  categories: Category[];
  accounts: Account[];
  txns: Txn[];
  imports: ImportBatch[];
}
