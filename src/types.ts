export type TxnType = 'expense' | 'income' | 'transfer';
export type AccountType =
  | 'cash'
  | 'debit'
  | 'credit'
  | 'alipay'
  | 'wechat'
  | 'yuebao'
  | 'yulibao'
  | 'xiaohebao'
  | 'mayi'
  | 'wechat_lqt'
  | 'tencent_lct'
  | 'qq'
  | 'douyin'
  | 'pdd'
  | 'other';
/** 自动备份间隔 */
export type BackupEvery = 'day' | 'week' | 'month';
/** 记账时间精度：只记日期 / 精确到分钟 */
export type TimePrecision = 'day' | 'minute';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initialBalance: number; // 单位：分
  hidden: boolean;
  /** 归档后不出现在记账选择、资产汇总里，历史记录仍然保留 */
  archived?: boolean;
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
  /** 记账时间是否显示 / 选择到分钟 */
  timePrecision: TimePrecision;
  /** 自动备份：是否开启 + 间隔（每天 / 每周 / 每月） */
  backup: { auto: boolean; every: BackupEvery };
  /** 账本在「全部账户」范围里是否显示已归档账户的记账记录 */
  showArchivedAccounts: boolean;
}

export interface AppData {
  version: 9;
  settings: Settings;
  categories: Category[];
  accounts: Account[];
  txns: Txn[];
  imports: ImportBatch[];
}
