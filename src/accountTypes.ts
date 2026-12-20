import type { AccountType } from './types.ts';

/**
 * 账户类型的展示名称和分组。
 * 余额宝 / 余利宝 / 小荷包 / 蚂蚁财富 / 微信零钱通 / 腾讯理财通 / QQ钱包 /
 * 抖音钱包 / 多多钱包 这些都按「资金账户」处理，图标见 AccountIcon.tsx。
 */
export const ACCOUNT_TYPE_GROUPS: { title: string; types: AccountType[] }[] = [
  {
    title: '资金账户',
    types: [
      'cash',
      'debit',
      'alipay',
      'yuebao',
      'yulibao',
      'xiaohebao',
      'mayi',
      'wechat',
      'wechat_lqt',
      'tencent_lct',
      'qq',
      'douyin',
      'pdd',
    ],
  },
  { title: '信用账户', types: ['credit'] },
  { title: '其他', types: ['other'] },
];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: '现金',
  debit: '储蓄卡',
  credit: '信用卡',
  alipay: '支付宝',
  wechat: '微信钱包',
  yuebao: '余额宝',
  yulibao: '余利宝',
  xiaohebao: '小荷包',
  mayi: '蚂蚁财富',
  wechat_lqt: '微信零钱通',
  tencent_lct: '腾讯理财通',
  qq: 'QQ钱包',
  douyin: '抖音钱包',
  pdd: '多多钱包',
  other: '其他',
};

export function accountTypeLabel(type: AccountType): string {
  return ACCOUNT_TYPE_LABELS[type] ?? '其他';
}

/** 账户名 → 账户类型。名里出现更具体的产品名时优先，例如「微信零钱通」不能算成「微信」。 */
const ACCOUNT_RULES: [RegExp, AccountType][] = [
  [/零钱通/, 'wechat_lqt'],
  [/余额宝/, 'yuebao'],
  [/余利宝/, 'yulibao'],
  [/小荷包/, 'xiaohebao'],
  [/蚂蚁财富/, 'mayi'],
  [/理财通/, 'tencent_lct'],
  [/qq/i, 'qq'],
  [/抖音/, 'douyin'],
  [/多多钱包|拼多多/, 'pdd'],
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
