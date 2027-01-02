import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import Svg, { Circle } from 'react-native-svg';
import { CalendarSheet } from '../CalendarSheet';
import { Card, CircleButton, Empty, Screen, Segmented, SettingsButton, useTheme } from '../ui';
import { useStore } from '../store';
import { tapHaptic } from '../haptics';
import { AppData } from '../types';
import {
  categoryTotalsInRange,
  fmtCents,
  money,
  totalsInRange,
  ymd,
} from '../utils';

type Mode = 'week' | 'month' | 'year' | 'all' | 'range';
type Kind = 'expense' | 'income';
type DateSpan = { start: Date; end: Date };
type Bar = { key: string; label: string; total: number; active: boolean };

const MODES: { value: Mode; label: string }[] = [
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
  { value: 'year', label: '年' },
  { value: 'all', label: '全部' },
  { value: 'range', label: '范围' },
];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** 周一为一周的开始 */
function weekStart(d: Date): Date {
  const s = startOfDay(d);
  return addDays(s, -((s.getDay() + 6) % 7));
}

function monthStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function monthEnd(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

function yearStart(d: Date): Date {
  return new Date(d.getFullYear(), 0, 1);
}

function yearEnd(d: Date): Date {
  return new Date(d.getFullYear(), 11, 31);
}

function dateKey(d: Date): string {
  return ymd(d);
}

function mdLabel(d: Date): string {
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function boundsOf(mode: Mode, anchor: Date, range: DateSpan): DateSpan {
  if (mode === 'week') {
    const start = weekStart(anchor);
    return { start, end: addDays(start, 6) };
  }
  if (mode === 'month') return { start: monthStart(anchor), end: monthEnd(anchor) };
  if (mode === 'year') return { start: yearStart(anchor), end: yearEnd(anchor) };
  if (mode === 'all') return { start: new Date(1970, 0, 1), end: new Date(9999, 11, 31) };
  return { start: startOfDay(range.start), end: startOfDay(range.end) };
}

function shiftAnchor(mode: Mode, anchor: Date, dir: -1 | 1): Date {
  if (mode === 'week') return addDays(anchor, dir * 7);
  if (mode === 'month') return new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1);
  if (mode === 'year') return new Date(anchor.getFullYear() + dir, 0, 1);
  return anchor;
}

function labelOf(mode: Mode, span: DateSpan): string {
  const { start, end } = span;
  if (mode === 'week') {
    return start.getFullYear() === end.getFullYear()
      ? `${start.getFullYear()}年${mdLabel(start)} - ${mdLabel(end)}`
      : `${start.getFullYear()}年${mdLabel(start)} - ${end.getFullYear()}年${mdLabel(end)}`;
  }
  if (mode === 'month') return `${start.getFullYear()}年${start.getMonth() + 1}月`;
  if (mode === 'year') return `${start.getFullYear()}年`;
  if (mode === 'all') return '全部时间';
  if (dateKey(start) === dateKey(end)) {
    return `${start.getFullYear()}年${mdLabel(start)}`;
  }
  return start.getFullYear() === end.getFullYear()
    ? `${start.getFullYear()}年${mdLabel(start)} - ${mdLabel(end)}`
    : `${start.getFullYear()}年${mdLabel(start)} - ${end.getFullYear()}年${mdLabel(end)}`;
}

function sumFor(data: AppData, kind: Kind, start: Date, end: Date): number {
  const totals = totalsInRange(data, dateKey(start), dateKey(end));
  return kind === 'expense' ? totals.expense : totals.income;
}

/** 趋势图：周 / 月 / 年看最近 6 段，全部按年度，范围按区间长度自适应日 / 月 / 年 */
function buildTrend(
  data: AppData,
  kind: Kind,
  mode: Mode,
  anchor: Date,
  range: DateSpan,
): { title: string; bars: Bar[] } {
  if (mode === 'week') {
    const base = weekStart(anchor);
    const bars: Bar[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const start = addDays(base, -7 * i);
      const end = addDays(start, 6);
      bars.push({
        key: dateKey(start),
        label: `${start.getMonth() + 1}/${start.getDate()}`,
        total: sumFor(data, kind, start, end),
        active: i === 0,
      });
    }
    return { title: '近 6 周', bars };
  }
  if (mode === 'month') {
    const bars: Bar[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const start = new Date(anchor.getFullYear(), anchor.getMonth() - i, 1);
      bars.push({
        key: dateKey(start),
        label: `${start.getMonth() + 1}月`,
        total: sumFor(data, kind, start, monthEnd(start)),
        active: i === 0,
      });
    }
    return { title: '近 6 个月', bars };
  }
  if (mode === 'year') {
    const bars: Bar[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const start = new Date(anchor.getFullYear() - i, 0, 1);
      bars.push({
        key: dateKey(start),
        label: `${start.getFullYear()}`,
        total: sumFor(data, kind, start, yearEnd(start)),
        active: i === 0,
      });
    }
    return { title: '近 6 年', bars };
  }
  if (mode === 'all') {
    const years = new Set<number>();
    for (const t of data.txns) {
      const year = new Date(t.occurredAt).getFullYear();
      if (Number.isFinite(year)) years.add(year);
    }
    if (years.size === 0) years.add(new Date().getFullYear());
    const all = [...years].sort((a, b) => a - b);
    const list = all.length > 12 ? all.slice(-12) : all;
    const bars = list.map((year, i) => {
      const start = new Date(year, 0, 1);
      return {
        key: dateKey(start),
        label: `${year}`,
        total: sumFor(data, kind, start, yearEnd(start)),
        active: i === list.length - 1,
      };
    });
    return { title: all.length > 12 ? '近 12 年' : '按年', bars };
  }

  const start = startOfDay(range.start);
  const end = startOfDay(range.end);
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (days <= 31) {
    const bars: Bar[] = [];
    for (let i = 0; i < days; i += 1) {
      const d = addDays(start, i);
      bars.push({
        key: dateKey(d),
        label: `${d.getDate()}`,
        total: sumFor(data, kind, d, d),
        active: i === days - 1,
      });
    }
    return { title: '按日', bars };
  }

  const months =
    (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()) + 1;
  if (months <= 12) {
    const bars: Bar[] = [];
    for (let i = 0; i < months; i += 1) {
      const m = new Date(start.getFullYear(), start.getMonth() + i, 1);
      const s = m < start ? start : m;
      const e = monthEnd(m) > end ? end : monthEnd(m);
      bars.push({
        key: dateKey(m),
        label: `${m.getMonth() + 1}月`,
        total: sumFor(data, kind, s, e),
        active: i === months - 1,
      });
    }
    return { title: '按月', bars };
  }

  const allYears = end.getFullYear() - start.getFullYear() + 1;
  const firstYear = Math.max(start.getFullYear(), end.getFullYear() - 11);
  const bars: Bar[] = [];
  for (let y = firstYear; y <= end.getFullYear(); y += 1) {
    const s = yearStart(new Date(y, 0, 1));
    const e = yearEnd(new Date(y, 0, 1));
    bars.push({
      key: dateKey(s),
      label: `${y}`,
      total: sumFor(data, kind, s < start ? start : s, e > end ? end : e),
      active: y === end.getFullYear(),
    });
  }
  return { title: allYears > 12 ? '近 12 年' : '按年', bars };
}

export function StatsScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const t = useTheme();
  const { data } = useStore();
  const [mode, setMode] = useState<Mode>('month');
  const [anchor, setAnchor] = useState(() => new Date());
  const [range, setRange] = useState<DateSpan>(() => {
    const now = new Date();
    return { start: monthStart(now), end: startOfDay(now) };
  });
  const [kind, setKind] = useState<Kind>('expense');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [picker, setPicker] = useState<null | 'start' | 'end'>(null);
  /** 第一次进入「范围」时用当前周期初始化；之后在时间维度间切换时保留用户选的范围 */
  const [rangeVisited, setRangeVisited] = useState(false);

  const today = startOfDay(new Date());
  const span = useMemo(() => boundsOf(mode, anchor, range), [mode, anchor, range]);
  const startKey = dateKey(span.start);
  const endKey = dateKey(span.end);

  const totals = useMemo(() => totalsInRange(data, startKey, endKey), [data, startKey, endKey]);
  const rows = useMemo(
    () => categoryTotalsInRange(data, startKey, endKey, kind),
    [data, startKey, endKey, kind],
  );
  const total = kind === 'expense' ? totals.expense : totals.income;
  const trend = useMemo(
    () => buildTrend(data, kind, mode, anchor, range),
    [data, kind, mode, anchor, range],
  );
  const max = Math.max(1, ...trend.bars.map((b) => b.total));
  const barCount = trend.bars.length;
  const barWidth = barCount > 16 ? 6 : barCount > 9 ? 10 : 20;
  const barGap = barCount > 16 ? 2 : barCount > 9 ? 3 : 6;
  const barLabelSize = barCount > 16 ? 7 : barCount > 9 ? 8 : 10;

  const periodMode = mode === 'week' || mode === 'month' || mode === 'year';
  const nextSpan = boundsOf(mode, shiftAnchor(mode, anchor, 1), range);
  const canNext = periodMode && nextSpan.start <= today;
  const label = labelOf(mode, span);

  const changeMode = (next: Mode) => {
    if (next === mode) return;
    if (next === 'range') {
      if (!rangeVisited) {
        if (mode === 'all') {
          setRange({ start: monthStart(new Date()), end: today });
        } else {
          const start = startOfDay(span.start);
          const end = startOfDay(span.end);
          setRange({ start, end: end > today ? today : end });
        }
        setRangeVisited(true);
      }
    } else if (mode === 'range') {
      // 从范围切回周期维度时，以范围的结束日期为准
      setAnchor(range.end);
    } else if (mode === 'all') {
      setAnchor(new Date());
    }
    setMode(next);
    setExpanded({});
  };

  const step = (dir: -1 | 1) => setAnchor(shiftAnchor(mode, anchor, dir));

  const pickDate = (d: Date) => {
    const day = startOfDay(d);
    if (picker === 'start') {
      setRange((prev) => ({ start: day, end: prev.end < day ? day : prev.end }));
    } else if (picker === 'end') {
      setRange((prev) => ({ start: prev.start > day ? day : prev.start, end: day }));
    }
  };

  return (
    <Screen>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 20,
          paddingTop: 10,
          paddingBottom: 2,
        }}
      >
        <Text style={{ flex: 1, fontSize: 24, fontWeight: '700', color: t.text }}>统计</Text>
        <SettingsButton onPress={onOpenSettings} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 150 }}>
        <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
          <Segmented value={mode} onChange={changeMode} options={MODES} />
        </View>

        <View style={{ marginTop: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 }}>
            {periodMode ? (
              <CircleButton
                icon="chevron-back"
                size={34}
                iconSize={18}
                label="上一段时间"
                bg={t.primary}
                color={t.onPrimary}
                onPress={() => step(-1)}
              />
            ) : null}
            <Text style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600', color: t.text }}>
              {label}
            </Text>
            {periodMode ? (
              <CircleButton
                icon="chevron-forward"
                size={34}
                iconSize={18}
                label="下一段时间"
                bg={t.primary}
                color={t.onPrimary}
                disabled={!canNext}
                onPress={() => step(1)}
              />
            ) : null}
          </View>

          {mode === 'range' ? (
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, marginTop: 10 }}>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  setPicker('start');
                }}
                style={[styles.datePill, { backgroundColor: t.card }]}
              >
                <Ionicons name="calendar-outline" size={14} color={t.sub} />
                <Text style={{ fontSize: 12, color: t.text }}>开始 {dateKey(range.start)}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  setPicker('end');
                }}
                style={[styles.datePill, { backgroundColor: t.card }]}
              >
                <Ionicons name="calendar-outline" size={14} color={t.sub} />
                <Text style={{ fontSize: 12, color: t.text }}>结束 {dateKey(range.end)}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
            ]}
          />
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          <Card style={{ alignItems: 'center', paddingVertical: 20 }}>
            {total > 0 ? (
              <View style={{ width: 190, height: 190, alignItems: 'center', justifyContent: 'center' }}>
                <Donut
                  size={190}
                  stroke={20}
                  segments={rows.map((r) => ({ value: r.total, color: r.category.color }))}
                  track={t.card2}
                />
                <View style={{ position: 'absolute', alignItems: 'center' }}>
                  <Text style={{ fontSize: 12, color: t.sub }}>{kind === 'expense' ? '总支出' : '总收入'}</Text>
                  <Text style={{ fontSize: 24, fontWeight: '700', color: t.text, marginTop: 2 }}>
                    ¥{fmtCents(total)}
                  </Text>
                </View>
              </View>
            ) : (
              <Empty text={`这段时间还没有${kind === 'expense' ? '支出' : '收入'}记录`} />
            )}
          </Card>
        </View>

        {rows.length > 0 ? (
          <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
            <Card style={{ paddingVertical: 4, paddingHorizontal: 0 }}>
              {rows.map((r, i) => {
                const pct = total > 0 ? (r.total / total) * 100 : 0;
                const hasKids = r.children.length > 0;
                const open = !!expanded[r.category.id];
                return (
                  <View key={r.category.id}>
                    <Pressable
                      onPress={() => {
                        if (!hasKids) return;
                        tapHaptic();
                        setExpanded((prev) => ({
                          ...prev,
                          [r.category.id]: !prev[r.category.id],
                        }));
                      }}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: 16,
                        paddingVertical: 11,
                        opacity: pressed && hasKids ? 0.6 : 1,
                      })}
                    >
                      <View
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 3,
                          backgroundColor: r.category.color,
                          marginRight: 10,
                        }}
                      />
                      <Text style={{ flex: 1, fontSize: 14, color: t.text }}>
                        {r.category.name}
                      </Text>
                      <Text style={{ fontSize: 13, color: t.sub, marginRight: 10 }}>{pct.toFixed(1)}%</Text>
                      <Text style={{ fontSize: 14, fontWeight: '600', color: t.text }}>{money(r.total)}</Text>
                      {hasKids ? (
                        <Ionicons
                          name={open ? 'chevron-up' : 'chevron-down'}
                          size={14}
                          color={t.sub}
                          style={{ marginLeft: 6 }}
                        />
                      ) : (
                        <View style={{ width: 20 }} />
                      )}
                    </Pressable>

                    {open
                      ? r.children.map((c) => (
                          <View
                            key={c.category.id}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingLeft: 46,
                              paddingRight: 16,
                              paddingVertical: 6,
                            }}
                          >
                            <Text style={{ flex: 1, fontSize: 13, color: t.sub }}>{c.category.name}</Text>
                            <Text style={{ fontSize: 13, color: t.sub }}>{money(c.total)}</Text>
                          </View>
                        ))
                      : null}

                    {i < rows.length - 1 ? (
                      <View style={{ height: 0.5, backgroundColor: t.line, marginLeft: 35 }} />
                    ) : null}
                  </View>
                );
              })}
            </Card>
          </View>
        ) : null}

        <View style={{ paddingHorizontal: 16, marginTop: 18 }}>
          <Card>
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.text, marginBottom: 16 }}>
              {trend.title}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                height: 132,
                gap: barGap,
              }}
            >
              {trend.bars.map((b) => {
                const h = Math.max(3, (b.total / max) * 96);
                return (
                  <View key={b.key} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                    {barCount <= 12 ? (
                      <Text style={{ fontSize: Math.max(7, barLabelSize - 1), color: t.sub, marginBottom: 4 }}>
                        {b.total > 0 ? compact(b.total) : ''}
                      </Text>
                    ) : null}
                    <View
                      style={{
                        width: barWidth,
                        height: h,
                        borderRadius: 6,
                        backgroundColor: b.active
                          ? kind === 'expense'
                            ? t.expense
                            : t.income
                          : t.card2,
                      }}
                    />
                    <Text
                      style={{
                        fontSize: barLabelSize,
                        color: b.active ? t.text : t.sub,
                        marginTop: 6,
                      }}
                      numberOfLines={1}
                    >
                      {b.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </Card>
        </View>
      </ScrollView>

      <CalendarSheet
        visible={picker !== null}
        value={picker === 'start' ? range.start : range.end}
        minDate={picker === 'end' ? range.start : undefined}
        maxDate={picker === 'start' ? range.end : undefined}
        onSelect={pickDate}
        onClose={() => setPicker(null)}
      />
    </Screen>
  );
}

function compact(cents: number): string {
  const v = cents / 100;
  if (v >= 10000) return `${(v / 10000).toFixed(1)}w`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return `${Math.round(v)}`;
}

function Donut({
  size,
  stroke,
  segments,
  track,
}: {
  size: number;
  stroke: number;
  segments: { value: number; color: string }[];
  track: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((s, x) => s + x.value, 0);
  let acc = 0;
  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
      {total > 0
        ? segments.map((s, i) => {
            const frac = s.value / total;
            const len = Math.max(0.5, frac * c - 3);
            const offset = -acc * c;
            acc += frac;
            return (
              <Circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={s.color}
                strokeWidth={stroke}
                fill="none"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={offset}
                rotation={-90}
                origin={`${size / 2}, ${size / 2}`}
                strokeLinecap="round"
              />
            );
          })
        : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  datePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
});
