import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * 记账用的日期 / 时间选择器：白色日历面板，避开系统日期选择器的深色 / 大标题样式。
 * 固定白色（浅色）配色，深色主题下也是一张白纸。点日期只改选中态，按「确定」才生效。
 * showTime 为 true 时下面多一行时间，可再打开系统时间选择器。
 */
const C = {
  sheet: '#FFFFFF',
  text: '#14161A',
  sub: '#8A8F98',
  line: '#F0F1F4',
  accent: '#3B6EF5',
  soft: '#E9EFFE',
  muted: '#C9CDD4',
  cancel: '#F0F1F4',
};

const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

export function CalendarSheet({
  visible,
  value,
  onSelect,
  onClose,
  maxDate,
  showTime,
}: {
  visible: boolean;
  value: Date;
  onSelect: (d: Date) => void;
  onClose: () => void;
  /** 最晚可选日期，默认今天 */
  maxDate?: Date;
  /** 是否在日历下面显示时间（记账偏好开启「精确到分钟」时） */
  showTime?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [cursor, setCursor] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));
  const [pending, setPending] = useState(() => new Date(value));
  const [timeOpen, setTimeOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setCursor(new Date(value.getFullYear(), value.getMonth(), 1));
    setPending(new Date(value));
    setTimeOpen(false);
    // 只在打开时对齐到当前选中时间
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

  const selectedKey = ymd(pending);
  const todayKey = ymd(today);

  const pick = (day: number) => {
    setPending((prev) => {
      const next = new Date(prev);
      next.setFullYear(year, month, day);
      return next;
    });
  };

  const confirm = () => {
    onSelect(new Date(pending));
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* 只负责点空白取消，不加暗色遮罩 */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.handle} />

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

          {showTime ? (
            <View style={styles.timeRow}>
              <Text style={styles.timeLabel}>时间</Text>
              <Pressable onPress={() => setTimeOpen(true)} style={styles.timePill}>
                <Text style={styles.timeText}>
                  {pad2(pending.getHours())}:{pad2(pending.getMinutes())}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {timeOpen ? (
            <DateTimePicker
              value={pending}
              mode="time"
              display="default"
              is24Hour
              onChange={(event, picked) => {
                if (Platform.OS !== 'ios') setTimeOpen(false);
                if (event.type === 'set' && picked) {
                  setPending((prev) => {
                    const next = new Date(prev);
                    next.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
                    return next;
                  });
                }
              }}
            />
          ) : null}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={[styles.actionBtn, { backgroundColor: C.cancel }]}>
              <Text style={styles.cancelText}>取消</Text>
            </Pressable>
            <Pressable onPress={confirm} style={[styles.actionBtn, { backgroundColor: C.accent }]}>
              <Text style={styles.confirmText}>确定</Text>
            </Pressable>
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
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: C.sheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 18,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.line,
    marginBottom: 6,
  },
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
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 4,
  },
  timeLabel: { fontSize: 15, color: C.text },
  timePill: {
    minWidth: 94,
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 19,
    backgroundColor: C.cancel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: { fontSize: 15, fontWeight: '600', color: C.accent },
  actions: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
    paddingHorizontal: 4,
  },
  actionBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '600', color: C.text },
  confirmText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
});
