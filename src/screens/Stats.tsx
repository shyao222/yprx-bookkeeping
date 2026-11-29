import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Card, Empty, MonthSwitcher, Screen, Segmented, SettingsButton, useTheme } from '../ui';
import { useStore } from '../store';
import { categoryTotals, fmtCents, lastMonths, money, monthOf, monthTotals } from '../utils';

export function StatsScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const t = useTheme();
  const { data } = useStore();
  const [month, setMonth] = useState(monthOf(new Date()));
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const totals = useMemo(() => monthTotals(data, month), [data, month]);
  const rows = useMemo(() => categoryTotals(data, month, kind), [data, month, kind]);
  const total = kind === 'expense' ? totals.expense : totals.income;
  const months = useMemo(() => lastMonths(data, month, 6, kind), [data, month, kind]);
  const max = Math.max(1, ...months.map((m) => m.total));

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
        <View style={{ marginTop: 6 }}>
          <MonthSwitcher month={month} onChange={setMonth} />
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
              <Empty text={kind === 'expense' ? '这个月还没有支出' : '这个月还没有收入'} />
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
                      onPress={() =>
                        hasKids &&
                        setExpanded((prev) => ({ ...prev, [r.category.id]: !prev[r.category.id] }))
                      }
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
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.text, marginBottom: 16 }}>近 6 个月</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 132, gap: 6 }}>
              {months.map((m) => {
                const h = Math.max(3, (m.total / max) * 96);
                const active = m.month === month;
                return (
                  <View key={m.month} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                    <Text style={{ fontSize: 9, color: t.sub, marginBottom: 4 }}>
                      {m.total > 0 ? compact(m.total) : ''}
                    </Text>
                    <View
                      style={{
                        width: 20,
                        height: h,
                        borderRadius: 6,
                        backgroundColor: active ? (kind === 'expense' ? t.expense : t.income) : t.card2,
                      }}
                    />
                    <Text style={{ fontSize: 10, color: active ? t.text : t.sub, marginTop: 6 }}>
                      {m.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </Card>
        </View>
      </ScrollView>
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
