import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Card, Empty, MonthSwitcher, Screen, SettingsButton, TxnRow, useTheme } from '../ui';
import { useStore } from '../store';
import { Txn } from '../types';
import { dayLabel, money, monthKeyOf, monthOf, sortTxns, subtreeIds } from '../utils';

type Section = { key: string; total: number; data: Txn[] };
type Filter = 'all' | 'expense' | 'income' | 'transfer';

export function LedgerScreen({
  onOpenEntry,
  onOpenSettings,
}: {
  onOpenEntry: (txn?: Txn) => void;
  onOpenSettings: () => void;
}) {
  const t = useTheme();
  const { data } = useStore();
  const [month, setMonth] = useState(monthOf(new Date()));
  const [type, setType] = useState<Filter>('all');
  const [accountId, setAccountId] = useState<string | undefined>();
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [query, setQuery] = useState('');
  const [picker, setPicker] = useState<null | 'account' | 'category'>(null);

  const monthTxns = useMemo(
    () => data.txns.filter((txn) => monthKeyOf(txn.occurredAt) === month),
    [data.txns, month],
  );

  const totalExpense = monthTxns.reduce((s, x) => s + (x.type === 'expense' ? x.amount : 0), 0);
  const totalIncome = monthTxns.reduce((s, x) => s + (x.type === 'income' ? x.amount : 0), 0);
  const net = totalIncome - totalExpense;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const allowed = categoryId ? new Set(subtreeIds(data, categoryId)) : null;
    return sortTxns(
      monthTxns.filter((txn) => {
        if (type !== 'all' && txn.type !== type) return false;
        if (accountId && txn.accountId !== accountId && txn.toAccountId !== accountId) return false;
        if (allowed && (!txn.categoryId || !allowed.has(txn.categoryId))) return false;
        if (q) {
          const cat = data.categories.find((c) => c.id === txn.categoryId);
          const parent = cat?.parentId ? data.categories.find((c) => c.id === cat.parentId) : undefined;
          const text = `${txn.note} ${cat?.name ?? ''} ${parent?.name ?? ''}`.toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      }),
    );
  }, [monthTxns, type, accountId, categoryId, query, data]);

  const sections = useMemo<Section[]>(() => {
    const map = new Map<string, Txn[]>();
    for (const txn of filtered) {
      const key = txn.occurredAt.slice(0, 10);
      const arr = map.get(key);
      if (arr) arr.push(txn);
      else map.set(key, [txn]);
    }
    return [...map.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([key, items]) => ({
        key,
        total: items.reduce((s, x) => s + (x.type === 'expense' ? x.amount : 0), 0),
        data: items,
      }));
  }, [filtered]);

  const hasFilter = type !== 'all' || !!accountId || !!categoryId || !!query;
  const visibleExpense = filtered.reduce((s, x) => s + (x.type === 'expense' ? x.amount : 0), 0);
  const visibleIncome = filtered.reduce((s, x) => s + (x.type === 'income' ? x.amount : 0), 0);

  const categoryOptions = useMemo(() => {
    const opts: { label: string; value: string }[] = [{ label: '全部分类', value: '' }];
    for (const root of data.categories
      .filter((c) => !c.parentId && !c.archived)
      .sort((a, b) => a.sort - b.sort)) {
      opts.push({ label: root.name, value: root.id });
      for (const child of data.categories
        .filter((c) => c.parentId === root.id && !c.archived)
        .sort((a, b) => a.sort - b.sort)) {
        opts.push({ label: `　${child.name}`, value: child.id });
      }
    }
    return opts;
  }, [data.categories]);

  const header = (
    <View>
      <View style={{ marginTop: 6 }}>
        <MonthSwitcher month={month} onChange={setMonth} />
      </View>

      <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
        <Card style={{ backgroundColor: t.primary, paddingHorizontal: 18, paddingVertical: 16 }}>
          <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.75 }}>本月支出</Text>
          <Text style={{ fontSize: 32, fontWeight: '700', color: t.onPrimary, marginTop: 2, letterSpacing: -0.5 }}>
            {money(totalExpense)}
          </Text>
          <View style={{ flexDirection: 'row', marginTop: 10, gap: 32 }}>
            <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.85 }}>
              收入 {money(totalIncome)}
            </Text>
            <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.85 }}>
              结余 {net < 0 ? '-' : ''}
              {money(Math.abs(net))}
            </Text>
          </View>
        </Card>
      </View>

      <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: t.card,
            borderRadius: 14,
            paddingHorizontal: 12,
            height: 40,
          }}
        >
          <Ionicons name="search" size={16} color={t.sub} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="搜索备注或分类"
            placeholderTextColor={t.sub}
            style={{ flex: 1, marginLeft: 8, fontSize: 14, color: t.text, padding: 0 }}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={t.sub} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingVertical: 10, alignItems: 'center' }}
      >
        {(
          [
            { v: 'all', label: '全部' },
            { v: 'expense', label: '支出' },
            { v: 'income', label: '收入' },
            { v: 'transfer', label: '转账' },
          ] as { v: Filter; label: string }[]
        ).map((o) => (
          <Pressable
            key={o.v}
            onPress={() => setType(o.v)}
            style={{
              paddingHorizontal: 13,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: type === o.v ? t.primarySoft : t.card,
            }}
          >
            <Text style={{ fontSize: 13, color: type === o.v ? t.primary : t.sub }}>{o.label}</Text>
          </Pressable>
        ))}

        <Pressable
          onPress={() => setPicker('account')}
          style={{
            paddingHorizontal: 13,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: accountId ? t.primarySoft : t.card,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
          }}
        >
          <Text style={{ fontSize: 13, color: accountId ? t.primary : t.sub }}>
            {accountId ? data.accounts.find((a) => a.id === accountId)?.name ?? '账户' : '账户'}
          </Text>
          <Ionicons name="chevron-down" size={12} color={accountId ? t.primary : t.sub} />
        </Pressable>

        <Pressable
          onPress={() => setPicker('category')}
          style={{
            paddingHorizontal: 13,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: categoryId ? t.primarySoft : t.card,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
          }}
        >
          <Text style={{ fontSize: 13, color: categoryId ? t.primary : t.sub }}>
            {categoryId ? data.categories.find((c) => c.id === categoryId)?.name ?? '分类' : '分类'}
          </Text>
          <Ionicons name="chevron-down" size={12} color={categoryId ? t.primary : t.sub} />
        </Pressable>

        {hasFilter ? (
          <Pressable
            onPress={() => {
              setType('all');
              setAccountId(undefined);
              setCategoryId(undefined);
              setQuery('');
            }}
            style={{
              paddingHorizontal: 13,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: t.card,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
            }}
          >
            <Ionicons name="refresh" size={12} color={t.sub} />
            <Text style={{ fontSize: 13, color: t.sub }}>重置</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingHorizontal: 20,
          marginBottom: 4,
        }}
      >
        <Text style={{ fontSize: 12, color: t.sub }}>支出 {money(visibleExpense)}</Text>
        <Text style={{ fontSize: 12, color: t.sub }}>收入 {money(visibleIncome)}</Text>
      </View>
    </View>
  );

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
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 24, fontWeight: '700', color: t.text }}>账本</Text>
          <Text style={{ fontSize: 12, color: t.sub, marginTop: 2 }}>
            本月 {monthTxns.length} 笔 · 支出 {money(totalExpense)}
          </Text>
        </View>
        <SettingsButton onPress={onOpenSettings} />
      </View>

      <SectionList<Txn, Section>
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 150 }}
        ListHeaderComponent={header}
        renderSectionHeader={({ section }) => (
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingHorizontal: 20,
              paddingVertical: 6,
              backgroundColor: t.bg,
            }}
          >
            <Text style={{ fontSize: 12, color: t.sub }}>{dayLabel(section.key)}</Text>
            <Text style={{ fontSize: 12, color: t.sub }}>
              {section.total > 0 ? `支出 ${money(section.total)}` : ''}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <TxnRow
            txn={item}
            onPress={() => onOpenEntry(item)}
            showTime={data.settings.timePrecision === 'minute'}
          />
        )}
        ListEmptyComponent={<Empty text="这个月还没有记录，点右下角 + 记一笔" />}
      />

      <PickerModal
        visible={picker !== null}
        title={picker === 'account' ? '选择账户' : '选择分类'}
        options={
          picker === 'account'
            ? [
                { label: '全部账户', value: '' },
                ...data.accounts.map((a) => ({ label: a.name, value: a.id })),
              ]
            : categoryOptions
        }
        value={(picker === 'account' ? accountId : categoryId) ?? ''}
        onSelect={(v) => {
          if (picker === 'account') setAccountId(v || undefined);
          else setCategoryId(v || undefined);
        }}
        onClose={() => setPicker(null)}
      />
    </Screen>
  );
}

function PickerModal({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: { label: string; value: string }[];
  value: string;
  onSelect: (v: string) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: t.overlay }} onPress={onClose} />
        <View
          style={{
            backgroundColor: t.card,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            paddingTop: 16,
            paddingBottom: 32,
            maxHeight: '62%',
          }}
        >
          <Text
            style={{ textAlign: 'center', fontSize: 15, fontWeight: '600', color: t.text, marginBottom: 8 }}
          >
            {title}
          </Text>
          <ScrollView>
            {options.map((o, i) => (
              <Pressable
                key={`${o.value}-${i}`}
                onPress={() => {
                  onSelect(o.value);
                  onClose();
                }}
                style={{
                  height: 48,
                  paddingHorizontal: 22,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Text style={{ fontSize: 15, color: o.value === value ? t.primary : t.text }}>
                  {o.label}
                </Text>
                {o.value === value ? <Ionicons name="checkmark" size={18} color={t.primary} /> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
