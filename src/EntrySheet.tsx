import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from './AccountIcon';
import { CalendarSheet } from './CalendarSheet';
import { CategoriesScreen } from './screens/Manage';
import { PreferencesPanel } from './screens/Preferences';
import { radius, space } from './theme';
import { useStore } from './store';
import { Account, Category, Txn, TxnType } from './types';
import { RoundIcon, Segmented, useTheme } from './ui';
import {
  accountSubtitle,
  balances,
  centsToText,
  childrenOf,
  fullDateLabel,
  money,
  parseAmount,
  timeOf,
  weekdayLabel,
} from './utils';

type Props = {
  visible: boolean;
  txn?: Txn | null;
  onClose: () => void;
  onDeleted?: (t: Txn) => void;
};

export function EntrySheet({ visible, txn, onClose, onDeleted }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, addTxn, updateTxn, deleteTxn } = useStore();

  const [type, setType] = useState<TxnType>('expense');
  const [amount, setAmount] = useState('');
  const [parentId, setParentId] = useState<string | undefined>();
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [showParents, setShowParents] = useState(true);
  const [accountId, setAccountId] = useState<string | undefined>();
  const [toAccountId, setToAccountId] = useState<string | undefined>();
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const precise = data.settings.timePrecision === 'minute';
  const accounts = useMemo(() => {
    const list = data.accounts
      .filter((a) => !a.hidden && !a.archived)
      .sort((a, b) => a.sort - b.sort);
    // 编辑老账单时，账户可能已经归档 / 隐藏：仍然显示出来，避免变成「选择账户」
    for (const id of [txn?.accountId, txn?.toAccountId]) {
      if (!id || list.some((a) => a.id === id)) continue;
      const extra = data.accounts.find((a) => a.id === id);
      if (extra) list.push(extra);
    }
    return list.sort((a, b) => a.sort - b.sort);
  }, [data.accounts, txn?.accountId, txn?.toAccountId]);
  const bal = useMemo(() => balances(data), [data]);

  const parents = useMemo<Category[]>(() => {
    const kind = type === 'income' ? 'income' : 'expense';
    return data.categories
      .filter((c) => c.type === kind && !c.parentId && !c.archived)
      .sort((a, b) => a.sort - b.sort);
  }, [data.categories, type]);

  const parent = useMemo(
    () => data.categories.find((c) => c.id === parentId),
    [data.categories, parentId],
  );

  const gridItems = useMemo<Category[]>(() => {
    if (!parentId) return [];
    const kids = childrenOf(data, parentId);
    if (kids.length) return kids;
    return parent && !parent.archived ? [parent] : [];
  }, [data, parentId, parent]);

  const pickParent = (p: Category) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const kids = childrenOf(data, p.id);
    setParentId(p.id);
    if (kids.length) {
      // 进入二级图标；上次选的小类如果还在这组里就保留，否则等用户自己选
      setCategoryId((prev) =>
        prev && kids.some((k) => k.id === prev) ? prev : undefined,
      );
      setShowParents(false);
    } else {
      // 没有二级分类的一级分类，自身就是可选项
      setCategoryId(p.id);
      setShowParents(true);
    }
  };

  const backToParents = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setShowParents(true);
  };

  // 分类管理里把选中的分类删掉 / 归档后，回到一级图标重新选
  useEffect(() => {
    if (!visible || type === 'transfer' || !categoryId) return;
    const cat = data.categories.find((c) => c.id === categoryId);
    if (cat && !cat.archived) return;
    setCategoryId(undefined);
    setParentId(undefined);
    setShowParents(true);
  }, [data.categories, categoryId, visible, type]);

  useEffect(() => {
    if (!visible) return;
    const firstAcc = accounts[0]?.id;
    const lastAcc = data.settings.lastAccountId;
    const initialAcc = txn?.accountId ?? (accounts.some((a) => a.id === lastAcc) ? lastAcc : firstAcc);

    const kind = (txn?.type ?? 'expense') === 'income' ? 'income' : 'expense';
    const list = data.categories.filter((c) => c.type === kind && !c.archived);
    const last = data.settings.lastCategoryId;
    const cat: Category | undefined = txn?.categoryId
      ? list.find((c) => c.id === txn.categoryId)
      : last
        ? list.find((c) => c.id === last)
        : undefined;
    // 只允许落在叶子分类：一级分类本身有二级分类时，先不选中，等用户点进去选小类
    const leaf = cat && (!!cat.parentId || childrenOf(data, cat.id).length === 0);

    setType(txn?.type ?? 'expense');
    setAmount(txn ? centsToText(txn.amount) : '');
    setCategoryId(leaf ? cat?.id : undefined);
    setParentId(cat?.parentId ?? cat?.id);
    // 记账界面默认先展示一级图标；上次用的小类仍然保留在 categoryId 里
    setShowParents(true);
    setAccountId(initialAcc);
    setToAccountId(txn?.toAccountId ?? accounts[1]?.id ?? firstAcc);
    setNote(txn?.note ?? '');
    setDate(txn ? new Date(txn.occurredAt) : new Date());
    setCalendarOpen(false);
    setTimeOpen(false);
    setPrefsOpen(false);
    setCatsOpen(false);
    if (!txn) {
      const timer = setTimeout(() => inputRef.current?.focus(), 260);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, txn?.id]);

  const changeType = (next: TxnType) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setType(next);
    if (next === 'transfer') {
      if (!accountId) setAccountId(accounts[0]?.id);
      if (!toAccountId || toAccountId === accountId) {
        setToAccountId(accounts.find((a) => a.id !== accountId)?.id ?? accounts[0]?.id);
      }
      return;
    }
    // 换类型后重新展示一级图标，不沿用上一个类型的分类
    setParentId(undefined);
    setCategoryId(undefined);
    setShowParents(true);
  };

  const cents = parseAmount(amount);
  const selectedCat = categoryId
    ? data.categories.find((c) => c.id === categoryId && !c.archived)
    : undefined;
  const catOk =
    !!selectedCat && (!!selectedCat.parentId || childrenOf(data, selectedCat.id).length === 0);
  const selectedParent = selectedCat?.parentId
    ? data.categories.find((c) => c.id === selectedCat.parentId)
    : undefined;
  const selectedLabel = selectedCat
    ? selectedCat.parentId
      ? `${selectedParent?.name ?? ''}·${selectedCat.name}`
      : selectedCat.name
    : undefined;
  const accountOk = !!accountId && accounts.some((a) => a.id === accountId);
  const toAccountOk = !!toAccountId && accounts.some((a) => a.id === toAccountId);
  const valid =
    cents > 0 &&
    (type === 'transfer'
      ? accountOk && toAccountOk && accountId !== toAccountId
      : catOk && accountOk);

  const submit = () => {
    if (!valid) return;
    const payload = {
      type,
      amount: cents,
      categoryId: type === 'transfer' ? undefined : categoryId,
      accountId: accountId as string,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      note: note.trim(),
      occurredAt: date.toISOString(),
    };
    if (txn) updateTxn(txn.id, payload);
    else addTxn(payload);
    onClose();
  };

  const remove = () => {
    if (!txn) return;
    Alert.alert('删除这笔记录？', '删除后 5 秒内可以撤销', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          const deleted = deleteTxn(txn.id);
          onClose();
          if (deleted) onDeleted?.(deleted);
        },
      },
    ]);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {
        if (catsOpen) {
          setCatsOpen(false);
          return;
        }
        if (prefsOpen) {
          setPrefsOpen(false);
          return;
        }
        onClose();
      }}
    >
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <View style={{ flex: 1, paddingTop: insets.top }}>
          <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12} style={{ width: 70 }}>
            <Text style={{ fontSize: 15, color: t.sub }}>取消</Text>
          </Pressable>
          <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>{txn ? '编辑' : '记一笔'}</Text>
          <View style={styles.headerRight}>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                setPrefsOpen(true);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="记账偏好设置"
            >
              <Ionicons name="settings-outline" size={21} color={t.sub} />
            </Pressable>
            <Pressable onPress={submit} disabled={!valid} hitSlop={12}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: valid ? t.primary : t.sub }}>保存</Text>
            </Pressable>
          </View>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          >
            <View style={{ paddingHorizontal: space.lg, marginTop: 6 }}>
              <Segmented
                value={type}
                onChange={changeType}
                options={[
                  { value: 'expense', label: '支出' },
                  { value: 'income', label: '收入' },
                  { value: 'transfer', label: '转账' },
                ]}
              />
            </View>

            <View style={styles.amountRow}>
              <Text style={{ fontSize: 26, fontWeight: '600', color: t.text, marginRight: 4 }}>¥</Text>
              <TextInput
                ref={inputRef}
                value={amount}
                onChangeText={setAmount}
                placeholder="0.00"
                placeholderTextColor={t.line}
                keyboardType="decimal-pad"
                style={{ flex: 1, fontSize: 34, fontWeight: '600', color: t.text, padding: 0 }}
              />
            </View>

            {type === 'transfer' ? (
              <View style={{ paddingHorizontal: space.lg, marginTop: 16 }}>
                <Text style={styles.label}>从</Text>
                <AccountPicker
                  accounts={accounts}
                  value={accountId}
                  onChange={setAccountId}
                  balanceOf={(id) => bal[id] ?? 0}
                />
                <View style={{ height: 12 }} />
                <Text style={styles.label}>到</Text>
                <AccountPicker
                  accounts={accounts.filter((a) => a.id !== accountId)}
                  value={toAccountId}
                  onChange={setToAccountId}
                  balanceOf={(id) => bal[id] ?? 0}
                />
              </View>
            ) : (
              <View style={{ marginTop: 8 }}>
                <View style={styles.sectionHead}>
                  <Text style={styles.label}>分类</Text>
                  <Text style={styles.hint} numberOfLines={1}>
                    {showParents
                      ? selectedLabel
                        ? `已选 ${selectedLabel}`
                        : parents.length
                          ? '先选一级分类'
                          : '还没有分类'
                      : '再选二级分类'}
                  </Text>
                </View>

                {showParents || !parent ? (
                  parents.length ? (
                    <CategoryGrid
                      items={parents}
                      selectedId={selectedCat ? parentId : undefined}
                      onPress={pickParent}
                    />
                  ) : (
                    <Text
                      style={{
                        color: t.sub,
                        fontSize: 13,
                        textAlign: 'center',
                        paddingVertical: 24,
                        paddingHorizontal: 24,
                      }}
                    >
                      还没有分类，去右上角「记账偏好 → 分类管理」添加
                    </Text>
                  )
                ) : (
                  <View>
                    <Pressable onPress={backToParents} style={styles.crumb}>
                      <Ionicons name="chevron-back" size={15} color={t.sub} />
                      <RoundIcon
                        name={parent.icon as any}
                        color={parent.color}
                        size={22}
                        iconSize={12}
                      />
                      <Text style={{ fontSize: 13, fontWeight: '600', color: t.text, marginLeft: 5 }}>
                        {parent.name}
                      </Text>
                      <Text style={{ fontSize: 11, color: t.sub, marginLeft: 6 }}>切换一级</Text>
                    </Pressable>
                    <CategoryGrid
                      items={gridItems}
                      selectedId={categoryId}
                      onPress={(c) => setCategoryId(c.id)}
                    />
                  </View>
                )}
              </View>
            )}

            {type !== 'transfer' ? (
              <View style={{ marginTop: 10, paddingHorizontal: space.lg }}>
                <Text style={styles.label}>账户</Text>
                <AccountPicker
                  accounts={accounts}
                  value={accountId}
                  onChange={setAccountId}
                  balanceOf={(id) => bal[id] ?? 0}
                />
              </View>
            ) : null}

            <View style={{ marginTop: 16, paddingHorizontal: space.lg }}>
              <Text style={styles.label}>日期</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setCalendarOpen(true);
                  }}
                  style={[styles.dateBtn, { backgroundColor: t.card2, flex: 1 }]}
                >
                  <Ionicons name="calendar-outline" size={18} color={t.primary} />
                  <View style={{ marginLeft: 9 }}>
                    <Text
                      style={{ fontSize: 15, color: t.text, fontWeight: '500' }}
                      numberOfLines={1}
                    >
                      {fullDateLabel(date)}
                    </Text>
                    <Text style={{ fontSize: 11, color: t.sub, marginTop: 1 }}>{weekdayLabel(date)}</Text>
                  </View>
                </Pressable>
                {precise ? (
                  <Pressable
                    onPress={() => {
                      Keyboard.dismiss();
                      setTimeOpen(true);
                    }}
                    style={[styles.timeBtn, { backgroundColor: t.card2 }]}
                  >
                    <Ionicons name="time-outline" size={17} color={t.primary} />
                    <Text style={{ fontSize: 15, fontWeight: '600', color: t.text }}>
                      {timeOf(date.toISOString())}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {timeOpen ? (
                <DateTimePicker
                  value={date}
                  mode="time"
                  display="default"
                  is24Hour
                  onChange={(event, picked) => {
                    setTimeOpen(false);
                    if (event.type === 'set' && picked) {
                      setDate(
                        new Date(
                          date.getFullYear(),
                          date.getMonth(),
                          date.getDate(),
                          picked.getHours(),
                          picked.getMinutes(),
                        ),
                      );
                    }
                  }}
                />
              ) : null}
            </View>

            <View style={{ marginTop: 16, paddingHorizontal: space.lg }}>
              <Text style={styles.label}>备注</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="选填"
                placeholderTextColor={t.sub}
                maxLength={60}
                style={[styles.noteInput, { backgroundColor: t.card2, color: t.text }]}
              />
            </View>

            {txn ? (
              <View style={{ paddingHorizontal: space.lg, marginTop: 24 }}>
                <Pressable onPress={remove} style={styles.deleteBtn}>
                  <Ionicons name="trash-outline" size={17} color={t.danger} />
                  <Text style={{ color: t.danger, fontSize: 15 }}>删除这笔记录</Text>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
        </View>

        <CalendarSheet
          visible={calendarOpen}
          value={date}
          onClose={() => setCalendarOpen(false)}
          onSelect={setDate}
        />

        {/* 偏好设置做成弹层，避免关掉记账界面丢掉已填内容 */}
        {prefsOpen ? (
          <View style={[StyleSheet.absoluteFill, { zIndex: 20, elevation: 20 }]}>
            <Pressable
              style={[StyleSheet.absoluteFill, { backgroundColor: t.overlay }]}
              onPress={() => setPrefsOpen(false)}
            />
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                maxHeight: '82%',
                backgroundColor: t.card,
                borderTopLeftRadius: 22,
                borderTopRightRadius: 22,
                paddingTop: 14,
                paddingBottom: insets.bottom + 14,
              }}
            >
              <View style={styles.prefsHead}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>记账偏好</Text>
                <Pressable onPress={() => setPrefsOpen(false)} hitSlop={10}>
                  <Ionicons name="close" size={22} color={t.sub} />
                </Pressable>
              </View>
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={{ paddingHorizontal: 16 }}>
                  <PreferencesPanel onOpenCategories={() => setCatsOpen(true)} />
                </View>
              </ScrollView>
            </View>
          </View>
        ) : null}

        {catsOpen ? (
          <View style={[StyleSheet.absoluteFill, { zIndex: 30, elevation: 30 }]}>
            <CategoriesScreen onBack={() => setCatsOpen(false)} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function CategoryGrid({
  items,
  selectedId,
  onPress,
}: {
  items: Category[];
  selectedId?: string;
  onPress: (c: Category) => void;
}) {
  const t = useTheme();
  return (
    <View style={styles.grid}>
      {items.map((c) => {
        const active = c.id === selectedId;
        return (
          <Pressable
            key={c.id}
            onPress={() => {
              Keyboard.dismiss();
              onPress(c);
            }}
            style={styles.catCell}
          >
            <View
              style={{
                borderRadius: 999,
                padding: 2,
                borderWidth: 2,
                borderColor: active ? c.color : 'transparent',
              }}
            >
              <RoundIcon name={c.icon as any} color={c.color} size={40} iconSize={20} />
            </View>
            <Text
              style={{
                fontSize: 10.5,
                marginTop: 3,
                color: active ? t.text : t.sub,
                fontWeight: active ? '600' : '400',
              }}
              numberOfLines={1}
            >
              {c.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 账户按钮 + 上下滚动的账户选择弹层 */
function AccountPicker({
  accounts,
  value,
  onChange,
  balanceOf,
}: {
  accounts: Account[];
  value?: string;
  onChange: (id: string) => void;
  balanceOf?: (id: string) => number;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = accounts.find((a) => a.id === value);

  return (
    <>
      <Pressable
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={[styles.accountBtn, { backgroundColor: t.card2 }]}
      >
        {current ? (
          <AccountAvatar type={current.type} bankId={current.bank} size={32} />
        ) : (
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              backgroundColor: t.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="wallet-outline" size={17} color={t.sub} />
          </View>
        )}
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={{ fontSize: 15, color: t.text }} numberOfLines={1}>
            {current?.name ?? '选择账户'}
          </Text>
          {current ? (
            <Text style={{ fontSize: 11, color: t.sub, marginTop: 1 }} numberOfLines={1}>
              {accountSubtitle(current)}
              {current.archived ? ' · 已归档' : current.hidden ? ' · 已隐藏' : ''}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-down" size={16} color={t.sub} />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={() => setOpen(false)} />
          <View
            style={{
              backgroundColor: t.card,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              paddingTop: 16,
              paddingBottom: insets.bottom + 8,
              maxHeight: '64%',
            }}
          >
            <View style={styles.pickerHead}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>选择账户</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={t.sub} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {accounts.map((a) => {
                const active = a.id === value;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => {
                      onChange(a.id);
                      setOpen(false);
                    }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 20,
                      paddingVertical: 10,
                      opacity: pressed ? 0.6 : 1,
                    })}
                  >
                    <AccountAvatar type={a.type} bankId={a.bank} size={36} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={{ fontSize: 15, color: t.text }} numberOfLines={1}>
                        {a.name}
                      </Text>
                      <Text style={{ fontSize: 11, color: t.sub, marginTop: 1 }}>
                        {accountSubtitle(a)}
                        {a.archived ? ' · 已归档' : a.hidden ? ' · 已隐藏' : ''}
                      </Text>
                    </View>
                    {balanceOf ? (
                      <Text style={{ fontSize: 13, color: t.sub, marginRight: 8 }}>
                        {money(balanceOf(a.id))}
                      </Text>
                    ) : null}
                    {active ? <Ionicons name="checkmark" size={18} color={t.primary} /> : null}
                  </Pressable>
                );
              })}
              {accounts.length === 0 ? (
                <Text style={{ textAlign: 'center', color: t.sub, paddingVertical: 28, fontSize: 13 }}>
                  没有可用账户，先在资产页添加
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
  },
  headerRight: {
    width: 70,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 14,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingTop: 12,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#00000012',
    marginHorizontal: space.lg,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    marginBottom: 2,
    marginTop: 4,
  },
  hint: { fontSize: 11, color: '#8A8F98' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: space.sm,
    marginTop: 4,
  },
  catCell: {
    width: '16.66%',
    alignItems: 'center',
    paddingVertical: 5,
  },
  crumb: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginLeft: space.lg,
    marginTop: 2,
    marginBottom: 4,
    paddingVertical: 4,
    paddingRight: 8,
  },
  accountBtn: {
    height: 52,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    fontSize: 12,
    color: '#8A8F98',
    marginBottom: 8,
  },
  dateBtn: {
    height: 54,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeBtn: {
    height: 54,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  noteInput: {
    height: 44,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  deleteBtn: {
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#E8504A14',
  },
  prefsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  pickerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 8,
  },
});
