import type { Account, AppData, Category } from './types';

let counter = 0;
export function newId(prefix = 'id'): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

type Seeded = {
  name: string;
  icon: string;
  color: string;
  children?: string[];
};

const EXPENSE: Seeded[] = [
  { name: '餐饮', icon: 'restaurant-outline', color: '#FF7A45', children: ['早餐', '午餐', '晚餐', '外卖'] },
  { name: '交通', icon: 'car-outline', color: '#4C8DFF', children: ['公交地铁', '打车', '加油'] },
  { name: '购物', icon: 'cart-outline', color: '#FF5C8A', children: ['日用', '服饰'] },
  { name: '居住', icon: 'home-outline', color: '#8B6CFF', children: ['房租', '物业'] },
  { name: '水电煤', icon: 'water-outline', color: '#2FB8C6', children: ['水费', '电费', '燃气'] },
  { name: '通讯', icon: 'phone-portrait-outline', color: '#5AC8FA', children: ['话费', '网费'] },
  { name: '娱乐', icon: 'game-controller-outline', color: '#FFB020', children: ['电影', '游戏'] },
  { name: '医疗', icon: 'medkit-outline', color: '#FF5C5C', children: ['门诊', '药品'] },
  { name: '教育', icon: 'book-outline', color: '#34A853', children: ['书籍', '课程'] },
  { name: '人情', icon: 'gift-outline', color: '#E85D9E', children: ['红包', '礼物'] },
  { name: '宠物', icon: 'paw-outline', color: '#B07C3E' },
  { name: '旅行', icon: 'airplane-outline', color: '#2E7DFF', children: ['机票', '酒店'] },
  { name: '运动', icon: 'fitness-outline', color: '#21B573', children: ['健身', '装备'] },
  { name: '美容', icon: 'cut-outline', color: '#D96BFF', children: ['理发', '护肤'] },
  { name: '数码', icon: 'laptop-outline', color: '#6C7A89', children: ['配件'] },
  { name: '订阅', icon: 'repeat-outline', color: '#00A3A3', children: ['影音', '云服务'] },
  { name: '其他', icon: 'ellipsis-horizontal', color: '#9AA0A6' },
];

const INCOME: Seeded[] = [
  { name: '工资', icon: 'cash-outline', color: '#1F9D6B' },
  { name: '奖金', icon: 'trophy-outline', color: '#FFB020' },
  { name: '红包', icon: 'gift-outline', color: '#E8504A' },
  { name: '理财', icon: 'trending-up-outline', color: '#2E7DFF', children: ['利息', '分红'] },
  { name: '退款', icon: 'return-down-back-outline', color: '#8B6CFF' },
  { name: '其他', icon: 'ellipsis-horizontal', color: '#9AA0A6' },
];

/** 常见子分类的专属图标（没有就用父分类的） */
const CHILD_ICONS: Record<string, string> = {
  早餐: 'cafe-outline',
  午餐: 'restaurant-outline',
  晚餐: 'fast-food-outline',
  外卖: 'pizza-outline',
  公交地铁: 'subway-outline',
  打车: 'car-outline',
  加油: 'speedometer-outline',
  日用: 'cart-outline',
  服饰: 'shirt-outline',
  房租: 'home-outline',
  物业: 'business-outline',
  水费: 'water-outline',
  电费: 'flash-outline',
  燃气: 'flame-outline',
  话费: 'phone-portrait-outline',
  网费: 'wifi-outline',
  电影: 'film-outline',
  游戏: 'game-controller-outline',
  门诊: 'medkit-outline',
  药品: 'bandage-outline',
  书籍: 'book-outline',
  课程: 'school-outline',
  红包: 'gift-outline',
  礼物: 'gift-outline',
  机票: 'airplane-outline',
  酒店: 'bed-outline',
  健身: 'fitness-outline',
  装备: 'barbell-outline',
  理发: 'cut-outline',
  护肤: 'sparkles-outline',
  配件: 'hardware-chip-outline',
  影音: 'film-outline',
  云服务: 'cloud-outline',
  利息: 'trending-up-outline',
  分红: 'cash-outline',
};

export function childIcon(name: string, fallback: string): string {
  return CHILD_ICONS[name] ?? fallback;
}

export function seedChildrenFor(type: 'expense' | 'income', name: string): string[] {
  const list = type === 'expense' ? EXPENSE : INCOME;
  return list.find((c) => c.name === name)?.children ?? [];
}

export const ICON_CHOICES: { name: string; label: string }[] = [
  { name: 'restaurant-outline', label: '餐饮' },
  { name: 'cafe-outline', label: '咖啡' },
  { name: 'fast-food-outline', label: '快餐' },
  { name: 'pizza-outline', label: '外卖' },
  { name: 'beer-outline', label: '酒水' },
  { name: 'car-outline', label: '汽车' },
  { name: 'bus-outline', label: '公交' },
  { name: 'subway-outline', label: '地铁' },
  { name: 'bicycle-outline', label: '单车' },
  { name: 'airplane-outline', label: '飞机' },
  { name: 'cart-outline', label: '购物' },
  { name: 'bag-handle-outline', label: '包包' },
  { name: 'shirt-outline', label: '衣服' },
  { name: 'home-outline', label: '住房' },
  { name: 'bed-outline', label: '家具' },
  { name: 'water-outline', label: '水费' },
  { name: 'flash-outline', label: '电费' },
  { name: 'flame-outline', label: '燃气' },
  { name: 'wifi-outline', label: '网费' },
  { name: 'phone-portrait-outline', label: '话费' },
  { name: 'game-controller-outline', label: '游戏' },
  { name: 'film-outline', label: '电影' },
  { name: 'musical-notes-outline', label: '音乐' },
  { name: 'book-outline', label: '书籍' },
  { name: 'school-outline', label: '学费' },
  { name: 'medkit-outline', label: '医疗' },
  { name: 'fitness-outline', label: '健身' },
  { name: 'paw-outline', label: '宠物' },
  { name: 'gift-outline', label: '礼物' },
  { name: 'heart-outline', label: '人情' },
  { name: 'cut-outline', label: '理发' },
  { name: 'laptop-outline', label: '数码' },
  { name: 'camera-outline', label: '摄影' },
  { name: 'repeat-outline', label: '订阅' },
  { name: 'cash-outline', label: '现金' },
  { name: 'card-outline', label: '银行卡' },
  { name: 'wallet-outline', label: '钱包' },
  { name: 'trending-up-outline', label: '理财' },
  { name: 'trophy-outline', label: '奖金' },
  { name: 'return-down-back-outline', label: '退款' },
  { name: 'umbrella-outline', label: '保险' },
  { name: 'ellipsis-horizontal', label: '其他' },
];

export const COLOR_CHOICES = [
  '#FF7A45', '#FF5C5C', '#E8504A', '#FF5C8A', '#E85D9E',
  '#D96BFF', '#8B6CFF', '#3B6EF5', '#2E7DFF', '#4C8DFF',
  '#5AC8FA', '#2FB8C6', '#00A3A3', '#21B573', '#34A853',
  '#1F9D6B', '#FFB020', '#B07C3E', '#6C7A89', '#9AA0A6',
];

const SEED_META = new Map<string, { icon: string; color: string }>();
for (const c of [...EXPENSE, ...INCOME]) SEED_META.set(c.name, { icon: c.icon, color: c.color });

/** 预置分类的图标 / 颜色，导入时自动建同名分类可以沿用 */
export function seedCategoryMeta(name: string): { icon: string; color: string } | undefined {
  const hit = SEED_META.get(name);
  return hit ? { ...hit } : undefined;
}

export function seedData(): AppData {
  const categories: Category[] = [];

  const build = (list: Seeded[], type: 'expense' | 'income') => {
    list.forEach((c, i) => {
      const parentId = newId('cat');
      categories.push({ id: parentId, name: c.name, type, icon: c.icon, color: c.color, sort: i });
      (c.children ?? []).forEach((name, j) => {
        categories.push({
          id: newId('cat'),
          name,
          type,
          icon: childIcon(name, c.icon),
          color: c.color,
          sort: j,
          parentId,
        });
      });
    });
  };
  build(EXPENSE, 'expense');
  build(INCOME, 'income');

  const accounts: Account[] = [
    { id: newId('acc'), name: '现金', type: 'cash', initialBalance: 0, hidden: false, sort: 0 },
    { id: newId('acc'), name: '微信', type: 'wechat', initialBalance: 0, hidden: false, sort: 1 },
    { id: newId('acc'), name: '支付宝', type: 'alipay', initialBalance: 0, hidden: false, sort: 2 },
    { id: newId('acc'), name: '银行卡', type: 'debit', initialBalance: 0, hidden: false, sort: 3 },
  ];

  return {
    version: 9,
    settings: {
      theme: 'system',
      currency: 'CNY',
      timePrecision: 'day',
      backup: { auto: true, every: 'day' },
      showArchivedAccounts: false,
    },
    categories,
    accounts,
    txns: [],
    imports: [],
  };
}
