import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * 记账用的日期选择器：白色日历面板，避开系统日期选择器的深色 / 大标题样式。
 * 固定白色（浅色）配色，深色主题下也是一张白纸，和「记账」弹层的白色表单呼应。
 */
const C = {
  sheet: '#FFFFFF',
  text: '#14161A',
  sub: '#8A8F98',
  line: '#F0F1F4',
  accent: '#3B6EF5',
  soft: '#E9EFFE',
  muted: '#C9CDD4',
};

const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

export function CalendarSheet({
  visible,
  value,
  onSelect,
  onClose,
  maxDate,
}: {
  visible: boolean;
  value: Date;
  onSelect: (d: Date) => void;
  onClose: () => void;
  /** 最晚可选日期，默认今天 */
  maxDate?: Date;
}) {
  const insets = useSafeAreaInsets();
  const [cursor, setCursor] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));

  useEffect(() => {
    if (visible) setCursor(new Date(value.getFullYear(), value.getMonth(), 1));
    // 只在打开时对齐到当前选中月份
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const today = startOfDay(new Date());
  const latest = startOfDay(maxDate ?? today);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const canGoNextMonth =
    new Date(year, month + 1, 1) <= new Date(latest.getFullYear(), latest.getMonth(), 1);
  const canGoNextYear = new Date(year + 1, month, 1) <= new Date(latest.getFullYear(), latest.getMonth(), 1);

  const cells = useMemo(() => {
    const offset = (new Date(year, month, 1).getDay() + 6) % 7; // 周一开头
    const days = new Date(year, month + 1, 0).getDate();
    const list: (number | null)[] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= days; d += 1) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [year, month]);

  const selectedKey = ymd(value);
  const todayKey = ymd(today);

  const pick = (day: number) => {
    const next = new Date(value);
    next.setFullYear(year, month, day);
    onSelect(next);
    onClose();
  };

  const pickToday = () => {
    const next = new Date(value);
    next.setFullYear(today.getFullYear(), today.getMonth(), today.getDate());
    onSelect(next);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.top}>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={styles.cancel}>取消</Text>
            </Pressable>
            <Text style={styles.title}>选择日期</Text>
            <Pressable onPress={pickToday} hitSlop={10}>
              <Text style={styles.today}>今天</Text>
            </Pressable>
          </View>

          <View style={styles.monthRow}>
            <View style={styles.arrows}>
              <Pressable onPress={() => setCursor(new Date(year - 1, month, 1))} hitSlop={8} style={styles.arrow}>
                <Ionicons name="play-back" size={15} color={C.sub} />
              </Pressable>
              <Pressable
                onPress={() => setCursor(new Date(year, month - 1, 1))}
                hitSlop={8}
                style={styles.arrow}
              >
                <Ionicons name="chevron-back" size={19} color={C.text} />
              </Pressable>
            </View>
            <Text style={styles.monthText}>
              {year}年{month + 1}月
            </Text>
            <View style={styles.arrows}>
              <Pressable
                onPress={() => canGoNextMonth && setCursor(new Date(year, month + 1, 1))}
                hitSlop={8}
                style={styles.arrow}
              >
                <Ionicons name="chevron-forward" size={19} color={canGoNextMonth ? C.text : C.muted} />
              </Pressable>
              <Pressable
                onPress={() => canGoNextYear && setCursor(new Date(year + 1, month, 1))}
                hitSlop={8}
                style={styles.arrow}
              >
                <Ionicons name="play-forward" size={15} color={canGoNextYear ? C.sub : C.muted} />
              </Pressable>
            </View>
          </View>

          <View style={styles.weekRow}>
            {WEEK.map((w, i) => (
              <View key={w} style={styles.weekCell}>
                <Text style={[styles.weekText, (i === 5 || i === 6) && { color: '#FF8A65' }]}>{w}</Text>
              </View>
            ))}
          </View>

          <View style={styles.days}>
            {cells.map((day, i) => {
              if (day === null) return <View key={`blank-${i}`} style={styles.dayCell} />;
              const key = `${year}-${pad2(month + 1)}-${pad2(day)}`;
              const selected = key === selectedKey;
              const isToday = key === todayKey;
              const future = new Date(year, month, day) > latest;
              return (
                <Pressable
                  key={key}
                  onPress={() => !future && pick(day)}
                  disabled={future}
                  style={styles.dayCell}
                  accessibilityRole="button"
                  accessibilityLabel={`${year}年${month + 1}月${day}日`}
                >
                  <View
                    style={[
                      styles.dayCircle,
                      selected && { backgroundColor: C.accent },
                      !selected && isToday && { borderWidth: 1, borderColor: C.accent },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: selected || isToday ? '600' : '400',
                        color: future ? C.muted : selected ? '#FFFFFF' : isToday ? C.accent : C.text,
                      }}
                    >
                      {day}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>只能选择今天及以前的日期</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: C.sheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 14,
    paddingHorizontal: 14,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingBottom: 10,
  },
  cancel: { fontSize: 15, color: C.sub },
  title: { fontSize: 16, fontWeight: '600', color: C.text },
  today: { fontSize: 15, fontWeight: '600', color: C.accent },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    paddingVertical: 6,
  },
  arrows: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  arrow: { padding: 6 },
  monthText: { fontSize: 17, fontWeight: '700', color: C.text },
  weekRow: { flexDirection: 'row', marginTop: 4 },
  weekCell: { width: '14.2857%', alignItems: 'center', paddingVertical: 6 },
  weekText: { fontSize: 12, color: C.sub },
  days: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.2857%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.line,
    marginTop: 6,
    paddingTop: 10,
    paddingBottom: 2,
    alignItems: 'center',
  },
  footerText: { fontSize: 11, color: C.muted },
});
