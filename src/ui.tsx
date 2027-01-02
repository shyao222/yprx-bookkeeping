import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, ViewStyle, useWindowDimensions } from 'react-native';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from './store';
import { tapHaptic } from './haptics';
import { light, radius, space, Theme } from './theme';
import { Txn } from './types';
import { accountName, categoryLabel, money, monthLabel, shiftMonth, timeOf } from './utils';

const ThemeCtx = createContext<Theme>(light);
export const useTheme = () => useContext(ThemeCtx);
export const ThemeProvider = ThemeCtx.Provider;

/**
 * 页面进入动画：
 * - slide：子页面从右侧滑入（进入下一级）
 * - back：返回上一级时从左侧滑回
 * - fade：Tab 之间淡入上移
 * 用原生 driver，列表滚动时也不掉帧。
 */
export function PageTransition({
  children,
  mode = 'fade',
}: {
  children: React.ReactNode;
  mode?: 'slide' | 'back' | 'fade';
}) {
  const v = useRef(new Animated.Value(0)).current;
  const { width } = useWindowDimensions();
  useEffect(() => {
    v.setValue(0);
    const anim = Animated.timing(v, {
      toValue: 1,
      duration: mode === 'fade' ? 190 : 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [mode, v]);

  return (
    <Animated.View
      // Android 下离屏合成后再整体透明，避免页面淡入淡出时卡片阴影变成一圈黑边
      needsOffscreenAlphaCompositing={mode === 'fade'}
      style={{
        flex: 1,
        opacity: mode === 'fade' ? v : 1,
        transform: [
          {
            translateX: v.interpolate({
              inputRange: [0, 1],
              outputRange: [
                mode === 'slide' ? width : mode === 'back' ? -width * 0.55 : 0,
                0,
              ],
            }),
          },
          {
            translateY: v.interpolate({
              inputRange: [0, 1],
              outputRange: [mode === 'fade' ? 10 : 0, 0],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/**
 * 记账界面里的整页二级界面（记账偏好设置 / 分类管理）：
 * 从右侧整页滑入，关闭时向右滑出，不遮挡成半截底部弹层。
 */
export function SlideOver({
  visible,
  zIndex = 20,
  children,
}: {
  visible: boolean;
  zIndex?: number;
  children: React.ReactNode;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const v = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      const anim = Animated.timing(v, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      anim.start();
      return () => anim.stop();
    }
    if (!mounted) return;
    const anim = Animated.timing(v, {
      toValue: 0,
      duration: 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) setMounted(false);
    });
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, v]);

  if (!mounted) return null;

  return (
    <Animated.View
      accessibilityViewIsModal
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex,
          elevation: zIndex,
          backgroundColor: t.bg,
          transform: [
            {
              translateX: v.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function Screen({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }, style]}>{children}</View>
  );
}

export function Header({
  title,
  left,
  right,
}: {
  title: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={styles.header}>
      <View style={styles.headerSide}>{left}</View>
      <Text style={[styles.headerTitle, { color: t.text }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

export function IconButton({
  name,
  onPress,
  color,
  size = 22,
}: {
  name: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  color?: string;
  size?: number;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => {
        tapHaptic();
        onPress?.();
      }}
      hitSlop={12}
      style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
    >
      <Ionicons name={name} size={size} color={color ?? t.text} />
    </Pressable>
  );
}

/**
 * 圆形图标按钮：加号 / 三个点等操作统一放进和背景有区分的圆圈里。
 * 参考 iCost 的样式，默认 40 的大小保证点击区域足够，不再用孤立的小图标。
 */
export function CircleButton({
  icon,
  onPress,
  size = 40,
  iconSize = 22,
  color,
  bg,
  label,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  size?: number;
  iconSize?: number;
  color?: string;
  bg?: string;
  label: string;
  disabled?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={
        disabled
          ? undefined
          : () => {
              tapHaptic();
              onPress?.();
            }
      }
      hitSlop={6}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg ?? t.card,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={iconSize} color={color ?? t.text} />
    </Pressable>
  );
}

/** 右上角的「我的 / 设置」入口，替代原来的底部 Tab */
export function SettingsButton({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel="设置"
      style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
    >
      <Ionicons name="person-circle-outline" size={30} color={t.text} />
    </Pressable>
  );
}

/** 底部弹层里的一行可选项 */
export function SheetRow({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 22,
        minHeight: 48,
        opacity: pressed ? 0.55 : 1,
      })}
    >
      {icon ? <Ionicons name={icon} size={18} color={t.sub} style={{ marginRight: 10 }} /> : null}
      <Text
        style={{ flex: 1, fontSize: 15, color: active ? t.primary : t.text }}
        numberOfLines={1}
      >
        {label}
      </Text>
      {active ? <Ionicons name="checkmark" size={18} color={t.primary} /> : null}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.card }, style]}>{children}</View>;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  style?: ViewStyle;
}) {
  const t = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: t.card2 }, style]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              tapHaptic();
              onChange(o.value);
            }}
            style={[
              styles.segment,
              { backgroundColor: active ? t.card : 'transparent' },
              active && styles.segmentActive,
            ]}
          >
            <Text style={{ fontSize: 14, fontWeight: active ? '600' : '400', color: active ? t.text : t.sub }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              tapHaptic();
              onPress();
            }
          : undefined
      }
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.pill,
        backgroundColor: active ? t.primarySoft : t.card2,
      }}
    >
      {icon ? <Ionicons name={icon} size={13} color={active ? t.primary : t.sub} /> : null}
      <Text style={{ fontSize: 13, color: active ? t.primary : t.sub, fontWeight: active ? '600' : '400' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function RoundIcon({
  name,
  color,
  size = 40,
  iconSize = 20,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  size?: number;
  iconSize?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: `${color}1F`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={name} size={iconSize} color={color} />
    </View>
  );
}

export function MonthSwitcher({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const t = useTheme();
  return (
    <View style={styles.monthRow}>
      <Pressable
        onPress={() => {
          tapHaptic();
          onChange(shiftMonth(month, -1));
        }}
        hitSlop={14}
      >
        <Ionicons name="chevron-back" size={18} color={t.sub} />
      </Pressable>
      <Text style={{ fontSize: 15, fontWeight: '600', color: t.text, minWidth: 100, textAlign: 'center' }}>
        {monthLabel(month)}
      </Text>
      <Pressable
        onPress={() => {
          tapHaptic();
          onChange(shiftMonth(month, 1));
        }}
        hitSlop={14}
      >
        <Ionicons name="chevron-forward" size={18} color={t.sub} />
      </Pressable>
    </View>
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  style,
  icon,
}: {
  title: string;
  onPress?: () => void;
  kind?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: ViewStyle;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.primary : kind === 'danger' ? `${t.danger}14` : t.card2;
  const fg = kind === 'primary' ? t.onPrimary : kind === 'danger' ? t.danger : t.text;
  return (
    <Pressable
      onPress={
        disabled
          ? undefined
          : () => {
              tapHaptic();
              onPress?.();
            }
      }
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={{ fontSize: 15, fontWeight: '600', color: fg }}>{title}</Text>
    </Pressable>
  );
}

export function Empty({ text, icon = 'file-tray-outline' }: { text: string; icon?: keyof typeof Ionicons.glyphMap }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={38} color={t.line} />
      <Text style={{ color: t.sub, fontSize: 13, marginTop: 10 }}>{text}</Text>
    </View>
  );
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.line }} />;
}

export function TxnRow({
  txn,
  onPress,
  showTime,
}: {
  txn: Txn;
  onPress?: () => void;
  showTime?: boolean;
}) {
  const t = useTheme();
  const { data } = useStore();
  const cat = txn.categoryId ? data.categories.find((c) => c.id === txn.categoryId) : undefined;
  const isTransfer = txn.type === 'transfer';
  const icon = (isTransfer ? 'swap-horizontal' : cat?.icon ?? 'ellipsis-horizontal') as keyof typeof Ionicons.glyphMap;
  const color = isTransfer ? t.sub : cat?.color ?? t.sub;
  const title = isTransfer ? '转账' : categoryLabel(data, txn.categoryId);
  const sub = isTransfer
    ? `${accountName(data, txn.accountId)} → ${accountName(data, txn.toAccountId)}`
    : [accountName(data, txn.accountId), txn.note].filter(Boolean).join(' · ');
  const sign = txn.type === 'expense' ? '-' : txn.type === 'income' ? '+' : '';
  const amountColor = txn.type === 'expense' ? t.text : txn.type === 'income' ? t.income : t.sub;

  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              tapHaptic();
              onPress();
            }
          : undefined
      }
      style={({ pressed }) => [styles.txnRow, pressed && { opacity: 0.55 }]}
    >
      <RoundIcon name={icon} color={color} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={{ fontSize: 15, color: t.text, fontWeight: '500' }} numberOfLines={1}>
          {title}
        </Text>
        <Text style={{ fontSize: 12, color: t.sub, marginTop: 2 }} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: amountColor }}>
          {sign}
          {money(txn.amount)}
        </Text>
        {showTime ? (
          <Text style={{ fontSize: 11, color: t.sub, marginTop: 2 }}>{timeOf(txn.occurredAt)}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function RowItem({
  title,
  value,
  icon,
  onPress,
  danger,
}: {
  title: string;
  value?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  danger?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              tapHaptic();
              onPress();
            }
          : undefined
      }
      style={({ pressed }) => [styles.rowItem, pressed && { opacity: 0.55 }]}
    >
      {icon ? (
        <View style={{ width: 28, alignItems: 'flex-start' }}>
          <Ionicons name={icon} size={19} color={danger ? t.danger : t.sub} />
        </View>
      ) : null}
      <Text style={{ flex: 1, fontSize: 15, color: danger ? t.danger : t.text }}>{title}</Text>
      {value ? <Text style={{ fontSize: 14, color: t.sub, marginRight: 6 }}>{value}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={16} color={t.line} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  headerSide: { width: 88 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600' },
  card: {
    borderRadius: radius.lg,
    padding: space.lg,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: 3,
  },
  segment: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.md - 3,
    alignItems: 'center',
  },
  segmentActive: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    height: 48,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: space.lg,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: 10,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    minHeight: 50,
  },
});
