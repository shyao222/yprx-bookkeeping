import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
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
import { radius, space } from './theme';
import { useStore } from './store';
import { Category, Txn, TxnType } from './types';
import { RoundIcon, Segmented, useTheme } from './ui';
import { centsToText, childrenOf, parseAmount, ymd } from './utils';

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
  const [accountId, setAccountId] = useState<string | undefined>();
  const [toAccountId, setToAccountId] = useState<string | undefined>();
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const accounts = useMemo(() => data.accounts.filter((a) => !a.hidden), [data.accounts]);

  const parents = useMemo<Category[]>(() => {
    const kind = type === 'income' ? 'income' : 'expense';
    return data.categories
      .filter((c) => c.type === kind && !c.parentId && !c.archived)
      .sort((a, b) => a.sort - b.sort);
  }, [data.categories, type]);

  const gridItems = useMemo<Category[]>(() => {
    if (!parentId) return [];
    const kids = childrenOf(data, parentId);
    if (kids.length) return kids;
    const parent = parents.find((p) => p.id === parentId);
    return parent ? [parent] : [];
  }, [data, parentId, parents]);

  const pickParent = (p: Category) => {
    setParentId(p.id);
    const kids = childrenOf(data, p.id);
    setCategoryId(kids[0]?.id ?? p.id);
  };

  useEffect(() => {
    if (!visible) return;
    const firstAcc = accounts[0]?.id;
    const lastAcc = data.settings.lastAccountId;
    const initialAcc = txn?.accountId ?? (accounts.some((a) => a.id === lastAcc) ? lastAcc : firstAcc);

    const kind = (txn?.type ?? 'expense') === 'income' ? 'income' : 'expense';
    const list = data.categories.filter((c) => c.type === kind && !c.archived);
    const roots = list.filter((c) => !c.parentId).sort((a, b) => a.sort - b.sort);
    const last = data.settings.lastCategoryId;
    let cat: Category | undefined = txn?.categoryId
      ? list.find((c) => c.id === txn.categoryId)
      : last
        ? list.find((c) => c.id === last)
        : undefined;
    if (!cat) cat = roots[0];

    setType(txn?.type ?? 'expense');
    setAmount(txn ? centsToText(txn.amount) : '');
    setCategoryId(cat?.id);
    setParentId(cat?.parentId ?? cat?.id);
    setAccountId(initialAcc);
    setToAccountId(txn?.toAccountId ?? accounts[1]?.id ?? firstAcc);
    setNote(txn?.note ?? '');
    setDate(txn ? new Date(txn.occurredAt) : new Date());
    setShowPicker(false);
    if (!txn) {
      const timer = setTimeout(() => inputRef.current?.focus(), 260);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, txn?.id]);

  const changeType = (next: TxnType) => {
    setType(next);
    if (next === 'transfer') return;
    const kind = next === 'income' ? 'income' : 'expense';
    const roots = data.categories
      .filter((c) => c.type === kind && !c.parentId && !c.archived)
      .sort((a, b) => a.sort - b.sort);
    const p = roots[0];
    if (p) pickParent(p);
  };

  const cents = parseAmount(amount);
  const valid =
    cents > 0 &&
    (type === 'transfer'
      ? !!accountId && !!toAccountId && accountId !== toAccountId
      : !!categoryId && !!accountId);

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

  const today = new Date();
  const dayOptions = [
    { label: '今天', value: ymd(today) },
    { label: '昨天', value: ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)) },
    { label: '前天', value: ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 2)) },
  ];
  const dateKey = ymd(date);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={{ fontSize: 15, color: t.sub }}>取消</Text>
          </Pressable>
          <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>{txn ? '编辑' : '记一笔'}</Text>
          <Pressable onPress={submit} disabled={!valid} hitSlop={12}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: valid ? t.primary : t.sub }}>保存</Text>
          </Pressable>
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
                <AccountChips accounts={accounts} value={accountId} onChange={setAccountId} />
                <View style={{ height: 14 }} />
                <Text style={styles.label}>到</Text>
                <AccountChips
                  accounts={accounts.filter((a) => a.id !== accountId)}
                  value={toAccountId}
                  onChange={setToAccountId}
                />
              </View>
            ) : (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ flexGrow: 0, marginTop: 10 }}
                  contentContainerStyle={{ paddingHorizontal: space.md, gap: 6, alignItems: 'center' }}
                >
                  {parents.map((p) => {
                    const active = p.id === parentId;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => pickParent(p)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: active ? `${p.color}26` : t.card2,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            color: active ? p.color : t.sub,
                            fontWeight: active ? '600' : '400',
                          }}
                        >
                          {p.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.grid}>
                  {gridItems.map((c) => {
                    const active = c.id === categoryId;
                    return (
                      <Pressable key={c.id} onPress={() => setCategoryId(c.id)} style={styles.catCell}>
                        <View
                          style={{
                            borderRadius: 999,
                            padding: 2,
                            borderWidth: 2,
                            borderColor: active ? c.color : 'transparent',
                          }}
                        >
                          <RoundIcon name={c.icon as any} color={c.color} size={38} iconSize={19} />
                        </View>
                        <Text
                          style={{
                            fontSize: 10,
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
              </>
            )}

            {type !== 'transfer' ? (
              <View style={{ marginTop: 8 }}>
                <Text style={[styles.label, { paddingHorizontal: space.lg }]}>账户</Text>
                <View style={{ paddingHorizontal: space.lg }}>
                  <AccountChips accounts={accounts} value={accountId} onChange={setAccountId} />
                </View>
              </View>
            ) : null}

            <View style={{ marginTop: 16, paddingHorizontal: space.lg }}>
              <Text style={styles.label}>日期</Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {dayOptions.map((opt) => {
                  const active = dateKey === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => {
                        const [y, m, d] = opt.value.split('-').map(Number);
                        setDate(new Date(y, m - 1, d, date.getHours(), date.getMinutes()));
                      }}
                      style={[styles.dayChip, { backgroundColor: active ? t.primarySoft : t.card2 }]}
                    >
                      <Text style={{ fontSize: 13, color: active ? t.primary : t.sub }}>{opt.label}</Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={() => setShowPicker(true)}
                  style={[styles.dayChip, { backgroundColor: t.card2, flexDirection: 'row', gap: 4 }]}
                >
                  <Ionicons name="calendar-outline" size={13} color={t.sub} />
                  <Text style={{ fontSize: 13, color: t.sub }}>
                    {`${date.getMonth() + 1}月${date.getDate()}日`}
                  </Text>
                </Pressable>
              </View>
              {showPicker ? (
                <DateTimePicker
                  value={date}
                  mode="date"
                  display="default"
                  maximumDate={new Date()}
                  onChange={(event, picked) => {
                    setShowPicker(false);
                    if (picked) setDate(picked);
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
    </Modal>
  );
}

function AccountChips({
  accounts,
  value,
  onChange,
}: {
  accounts: { id: string; name: string }[];
  value?: string;
  onChange: (id: string) => void;
}) {
  const t = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, alignItems: 'center' }}
    >
      {accounts.map((a) => {
        const active = a.id === value;
        return (
          <Pressable
            key={a.id}
            onPress={() => onChange(a.id)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: radius.pill,
              backgroundColor: active ? t.primarySoft : t.card2,
              borderWidth: 1,
              borderColor: active ? t.primary : 'transparent',
            }}
          >
            <Text
              style={{ fontSize: 13, color: active ? t.primary : t.sub, fontWeight: active ? '600' : '400' }}
            >
              {a.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: space.md,
    marginTop: 4,
  },
  catCell: {
    width: '16.66%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  label: {
    fontSize: 12,
    color: '#8A8F98',
    marginBottom: 8,
  },
  dayChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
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
});
