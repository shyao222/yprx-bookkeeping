import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal, Pressable, ScrollView, SectionList, TextInput, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from '../AccountIcon';
import { CategoryGrid, IconCell } from '../CategoryGrid';
import { Card, Empty, MonthSwitcher, RoundIcon, Screen, SettingsButton, TxnRow, useTheme } from '../ui';
import { useStore } from '../store';
import { tapHaptic } from '../haptics';
import { Account, Category, Txn } from '../types';
import { dayKeyOf, dayLabel, money, monthKeyOf, monthOf, sortTxns, subtreeIds } from '../utils';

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
  /** true：不再限制月份，按当前搜索 / 类型 / 账户 / 分类查全部记录 */
  const [allTime, setAllTime] = useState(false);
  const [type, setType] = useState<Filter>('all');
  const [accountId, setAccountId] = useState<string | undefined>();
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [query, setQuery] = useState('');
  const [picker, setPicker] = useState<null | 'account' | 'category'>(null);

  const archivedIds = useMemo(
    () => new Set(data.accounts.filter((a) => a.archived).map((a) => a.id)),
    [data.accounts],
  );

  const scopedTxns = useMemo(() => {
    const inRange = allTime
      ? data.txns
      : data.txns.filter((txn) => monthKeyOf(txn.occurredAt) === month);
    // 「全部账户」默认不看已归档账户的记录；显式筛了某个账户时按用户选择展示
    if (data.settings.showArchivedAccounts || accountId) return inRange;
    return inRange.filter(
      (txn) =>
        !archivedIds.has(txn.accountId) &&
        !(txn.toAccountId && archivedIds.has(txn.toAccountId)),
    );
  }, [data.txns, data.settings.showArchivedAccounts, month, allTime, archivedIds, accountId]);

  const totalExpense = scopedTxns.reduce((s, x) => s + (x.type === 'expense' ? x.amount : 0), 0);
  const totalIncome = scopedTxns.reduce((s, x) => s + (x.type === 'income' ? x.amount : 0), 0);
  const net = totalIncome - totalExpense;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const allowed = categoryId ? new Set(subtreeIds(data, categoryId)) : null;
    return sortTxns(
      scopedTxns.filter((txn) => {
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
  }, [scopedTxns, type, accountId, categoryId, query, data]);

  const sections = useMemo<Section[]>(() => {
    const map = new Map<string, Txn[]>();
    for (const txn of filtered) {
      const key = dayKeyOf(txn.occurredAt);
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

  const header = (
    <View>
      <View
        style={{
          marginTop: 6,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        {allTime ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="calendar-outline" size={16} color={t.sub} />
            <Text style={{ fontSize: 15, fontWeight: '600', color: t.text }}>全部时间</Text>
          </View>
        ) : (
          <MonthSwitcher month={month} onChange={setMonth} />
        )}
        <Pressable
          onPress={() => {
            tapHaptic();
            setAllTime((v) => !v);
          }}
          accessibilityRole="button"
          accessibilityLabel={allTime ? '只看本月' : '查看全部时间'}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: allTime ? t.primarySoft : t.card,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Ionicons
            name={allTime ? 'calendar-outline' : 'time-outline'}
            size={13}
            color={allTime ? t.primary : t.sub}
          />
          <Text style={{ fontSize: 13, color: allTime ? t.primary : t.sub }}>
            {allTime ? '按月查看' : '全部时间'}
          </Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
        <Card style={{ backgroundColor: t.primary, paddingHorizontal: 18, paddingVertical: 16 }}>
          <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.75 }}>
            {allTime ? '累计支出' : '本月支出'}
          </Text>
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
            <Pressable
              onPress={() => {
                tapHaptic();
                setQuery('');
              }}
              hitSlop={8}
            >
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
            onPress={() => {
              tapHaptic();
              setType(o.v);
            }}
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
          onPress={() => {
            tapHaptic();
            setPicker('account');
          }}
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
          onPress={() => {
            tapHaptic();
            setPicker('category');
          }}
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
              tapHaptic();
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
            {allTime ? '全部' : '本月'} {scopedTxns.length} 笔 · 支出 {money(totalExpense)}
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
        ListEmptyComponent={
          <Empty
            text={
              allTime
                ? '还没有符合条件的记录'
                : '这个月还没有记录，点右下角 + 记一笔'
            }
          />
        }
      />

      <AccountFilterModal
        visible={picker === 'account'}
        accounts={data.accounts}
        value={accountId}
        onSelect={setAccountId}
        onClose={() => setPicker(null)}
      />
      <CategoryFilterModal
        visible={picker === 'category'}
        categories={data.categories}
        value={categoryId}
        onSelect={setCategoryId}
        onClose={() => setPicker(null)}
      />
    </Screen>
  );
}

/** 底部筛选弹层：不加暗色遮罩，只从下方滑入 */
function FilterSheet({
  visible,
  title,
  onClose,
  onRequestClose,
  right,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onRequestClose?: () => void;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onRequestClose ?? onClose}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: t.card,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            paddingTop: 16,
            paddingBottom: insets.bottom + 16,
            maxHeight: '76%',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 20,
              marginBottom: 10,
            }}
          >
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>{title}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              {right}
              <Pressable
                onPress={() => {
                  tapHaptic();
                  onClose();
                }}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color={t.sub} />
              </Pressable>
            </View>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

/** 筛选账户：带账户图标，不是纯文字列表 */
function AccountFilterModal({
  visible,
  accounts,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  accounts: Account[];
  value?: string;
  onSelect: (id?: string) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const sorted = useMemo(() => [...accounts].sort((a, b) => a.sort - b.sort), [accounts]);

  return (
    <FilterSheet visible={visible} title="选择账户" onClose={onClose}>
      <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
        <FilterRow
          label="全部账户"
          active={!value}
          onPress={() => {
            onSelect(undefined);
            onClose();
          }}
          icon={
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: t.card2,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="wallet-outline" size={18} color={t.sub} />
            </View>
          }
        />
        {sorted.map((a) => (
          <FilterRow
            key={a.id}
            label={a.name}
            note={a.archived ? '已归档' : a.hidden ? '已隐藏' : undefined}
            active={a.id === value}
            onPress={() => {
              onSelect(a.id);
              onClose();
            }}
            icon={<AccountAvatar type={a.type} bankId={a.bank} size={36} />}
          />
        ))}
      </ScrollView>
    </FilterSheet>
  );
}

function FilterRow({
  label,
  note,
  active,
  icon,
  onPress,
}: {
  label: string;
  note?: string;
  active?: boolean;
  icon: React.ReactNode;
  onPress: () => void;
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
        paddingHorizontal: 20,
        paddingVertical: 9,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {icon}
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={{ fontSize: 15, color: active ? t.primary : t.text }} numberOfLines={1}>
          {label}
        </Text>
        {note ? <Text style={{ fontSize: 11, color: t.sub, marginTop: 1 }}>{note}</Text> : null}
      </View>
      {active ? <Ionicons name="checkmark" size={18} color={t.primary} /> : null}
    </Pressable>
  );
}

/** 筛选分类：一级图标网格 → 二级图标网格，和记账页一致 */
function CategoryFilterModal({
  visible,
  categories,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  categories: Category[];
  value?: string;
  onSelect: (id?: string) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const [rootId, setRootId] = useState<string | undefined>();

  const roots = useMemo(
    () =>
      categories
        .filter((c) => !c.parentId && !c.archived)
        .sort((a, b) => {
          if (a.type !== b.type) return a.type === 'expense' ? -1 : 1;
          return a.sort - b.sort;
        }),
    [categories],
  );

  const root = rootId ? categories.find((c) => c.id === rootId && !c.archived) : undefined;
  const kids = useMemo(
    () =>
      root
        ? categories
            .filter((c) => c.parentId === root.id && !c.archived)
            .sort((a, b) => a.sort - b.sort)
        : [],
    [categories, root],
  );

  useEffect(() => {
    if (!visible) return;
    const selected = value ? categories.find((c) => c.id === value) : undefined;
    const parent = selected?.parentId
      ? categories.find((c) => c.id === selected.parentId && !c.archived)
      : undefined;
    setRootId(parent?.id);
  }, [visible, value, categories]);

  const choose = (id?: string) => {
    onSelect(id);
    onClose();
  };

  return (
    <FilterSheet
      visible={visible}
      title="选择分类"
      onClose={onClose}
      onRequestClose={() => {
        if (root) setRootId(undefined);
        else onClose();
      }}
      right={
        <Pressable
          onPress={() => {
            tapHaptic();
            choose(undefined);
          }}
          hitSlop={8}
        >
          <Text style={{ fontSize: 14, color: t.primary }}>全部分类</Text>
        </Pressable>
      }
    >
      <ScrollView
        style={{ flexShrink: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 4 }}
      >
        {root ? (
          <>
            <Pressable
              onPress={() => {
                tapHaptic();
                setRootId(undefined);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'flex-start',
                paddingHorizontal: 20,
                paddingVertical: 6,
                marginBottom: 2,
              }}
            >
              <Ionicons name="chevron-back" size={15} color={t.sub} />
              <View style={{ marginLeft: 4 }}>
                <RoundIcon
                  name={root.icon as any}
                  color={root.color}
                  size={22}
                  iconSize={12}
                />
              </View>
              <Text style={{ fontSize: 13, fontWeight: '600', color: t.text, marginLeft: 6 }}>
                {root.name}
              </Text>
              <Text style={{ fontSize: 11, color: t.sub, marginLeft: 6 }}>切换一级</Text>
            </Pressable>
            <CategoryGrid
              items={kids}
              selectedId={value}
              onPress={(c) => choose(c.id)}
              leading={
                <IconCell
                  icon={root.icon as any}
                  color={root.color}
                  label="全部"
                  active={value === root.id}
                  onPress={() => choose(root.id)}
                />
              }
            />
          </>
        ) : (
          <>
            {(
              [
                { type: 'expense', title: '支出分类' },
                { type: 'income', title: '收入分类' },
              ] as const
            ).map((g) => {
              const group = roots.filter((c) => c.type === g.type);
              if (!group.length) return null;
              return (
                <View key={g.type}>
                  <Text
                    style={{
                      fontSize: 12,
                      color: t.sub,
                      marginLeft: 12,
                      marginTop: 6,
                      marginBottom: 2,
                    }}
                  >
                    {g.title}
                  </Text>
                  <CategoryGrid
                    items={group}
                    selectedId={value}
                    onPress={(c) => {
                      if (categories.some((x) => x.parentId === c.id && !x.archived)) {
                        setRootId(c.id);
                      } else {
                        choose(c.id);
                      }
                    }}
                  />
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </FilterSheet>
  );
}
