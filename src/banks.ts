/**
 * 银行列表：用于储蓄卡 / 信用卡账户。
 * 图标在 AccountIcon 里按品牌色渲染；17 家常见银行有 bankMarks.ts 里的
 * 真实标识，其余银行用统一的银行大楼图形。
 */
export type Bank = {
  id: string;
  /** 全名，存进 Account.bank */
  name: string;
  /** 图标上的简称（仓库里保留，供导入匹配和无障碍文本使用） */
  short: string;
  /** 品牌色 */
  color: string;
};

export const BANKS: Bank[] = [
  { id: 'icbc', name: '工商银行', short: '工行', color: '#C7000B' },
  { id: 'ccb', name: '建设银行', short: '建行', color: '#0059A8' },
  { id: 'abc', name: '农业银行', short: '农行', color: '#00843D' },
  { id: 'boc', name: '中国银行', short: '中行', color: '#B01F24' },
  { id: 'bocom', name: '交通银行', short: '交行', color: '#0A4C8B' },
  { id: 'cmb', name: '招商银行', short: '招行', color: '#C8102E' },
  { id: 'psbc', name: '邮储银行', short: '邮储', color: '#00733E' },
  { id: 'citic', name: '中信银行', short: '中信', color: '#D6001C' },
  { id: 'spdb', name: '浦发银行', short: '浦发', color: '#00427A' },
  { id: 'cmbc', name: '民生银行', short: '民生', color: '#0B4EA2' },
  { id: 'cib', name: '兴业银行', short: '兴业', color: '#005BAC' },
  { id: 'ceb', name: '光大银行', short: '光大', color: '#7A1F7D' },
  { id: 'pab', name: '平安银行', short: '平安', color: '#F05A28' },
  { id: 'hxb', name: '华夏银行', short: '华夏', color: '#E60012' },
  { id: 'cgb', name: '广发银行', short: '广发', color: '#C8102E' },
  { id: 'bob', name: '北京银行', short: '北京', color: '#004B8D' },
  { id: 'shb', name: '上海银行', short: '上海', color: '#1B4A8B' },
  { id: 'nbcb', name: '宁波银行', short: '宁波', color: '#E4012C' },
  { id: 'jsbank', name: '江苏银行', short: '江苏', color: '#0C4DA2' },
  { id: 'njcb', name: '南京银行', short: '南京', color: '#0066B3' },
  { id: 'other', name: '其他银行', short: '银行', color: '#6C7A89' },
];

const BY_ID = new Map(BANKS.map((b) => [b.id, b]));

export function bankById(id?: string): Bank | undefined {
  return id ? BY_ID.get(id) : undefined;
}

/** 从账户名里认出银行，导入自动建账户时用 */
export function bankMatch(name: string): Bank | undefined {
  const text = name.replace(/\s+/g, '');
  // 先按全名匹配（中国银行 vs 中国工商银行 不会互相误判）
  const exact = BANKS.find((b) => b.name !== '其他银行' && text.includes(b.name));
  if (exact) return exact;
  // 再用简称兜底（工行 / 招行 …）
  return BANKS.find((b) => b.name !== '其他银行' && text.includes(b.short));
}
