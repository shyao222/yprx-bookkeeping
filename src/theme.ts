export type Theme = {
  bg: string;
  card: string;
  card2: string;
  text: string;
  sub: string;
  line: string;
  primary: string;
  primarySoft: string;
  expense: string;
  income: string;
  danger: string;
  overlay: string;
  onPrimary: string;
  /** 是否是深色主题（磨砂的 tint 要用） */
  isDark: boolean;
  /** 悬浮导航的半透明底色（配 expo-blur 用） */
  glass: string;
  /** 磨砂玻璃的边缘高光 */
  glassBorder: string;
};

export const light: Theme = {
  bg: '#F4F5F7',
  card: '#FFFFFF',
  card2: '#EFF1F4',
  text: '#14161A',
  sub: '#7B8089',
  line: '#E5E7EB',
  primary: '#3B6EF5',
  primarySoft: '#E8EEFE',
  expense: '#E8504A',
  income: '#1F9D6B',
  danger: '#E8504A',
  overlay: 'rgba(0,0,0,0.35)',
  onPrimary: '#FFFFFF',
  isDark: false,
  glass: 'rgba(255,255,255,0.55)',
  glassBorder: 'rgba(255,255,255,0.85)',
};

export const dark: Theme = {
  bg: '#0C0D10',
  card: '#17191E',
  card2: '#22252B',
  text: '#F3F4F6',
  sub: '#8B9099',
  line: '#272A31',
  primary: '#6C93FF',
  primarySoft: '#1B2340',
  expense: '#FF6B63',
  income: '#3DD68C',
  danger: '#FF6B63',
  overlay: 'rgba(0,0,0,0.6)',
  onPrimary: '#0C0D10',
  isDark: true,
  glass: 'rgba(20,22,27,0.55)',
  glassBorder: 'rgba(255,255,255,0.12)',
};

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
