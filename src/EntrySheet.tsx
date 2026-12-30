import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Keyboard, KeyboardAvoidingView, LayoutAnimation, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, Vibration, View } from 'react-native';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from './AccountIcon';
import { CalendarSheet } from './CalendarSheet';
import { CategoryGrid, IconCell } from './CategoryGrid';
import { CategoriesScreen } from './screens/Manage';
import { PreferencesScreen } from './screens/Preferences';
import { radius, space } from './theme';
import { useStore } from './store';
import { Account, Category, Txn, TxnType } from './types';
import { RoundIcon, Segmented, SlideOver, useTheme } from './ui';
import {
  accountSubtitle,
  balances,
  centsToText,
  childrenOf,
  evaluateAmount,
  money,
  timeOf,
} from './utils';

type Props = {
  visible: boolean;
  txn?: Txn | null;
  onClose: () => void;
  onDeleted?: (t: Txn) => void;
};

/**
 * 记一笔 / 编辑。布局参考 iCost：
 * 顶部类型切换 → 一级分类图标网格 → 点开某一级分类后显示二级图标网格 →
 * 账户 → 金额 + 日期/备注 → 数字键盘。
 */
export function EntrySheet({ visible, txn, onClose, onDeleted }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, addTxn, updateTxn, deleteTxn } = useStore();

  const [type, setType] = useState<TxnType>('expense');
  /** 金额输入框里既可以是一个数，也可以是 "12+3×2" 这样的算式 */
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<string | undefined>();
  /** 当前展开、在下方显示二级分类的一级分类；undefined 表示只显示全部一级分类 */
  const [expandedParentId, setExpandedParentId] = useState<string | undefined>();
  const [accountId, setAccountId] = useState<string | undefined>();
  const [toAccountId, setToAccountId] = useState<string | undefined>();
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);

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

  const selectedCat = categoryId
    ? data.categories.find((c) => c.id === categoryId && !c.archived)
    : undefined;
  /** 选中的分类属于哪个一级分类（选中一级分类时就是它自己） */
  const selectedRootId = selectedCat ? selectedCat.parentId ?? selectedCat.id : undefined;

  const expandedParent = useMemo(
    () =>
      expandedParentId
        ? data.categories.find((c) => c.id === expandedParentId && !c.archived && !c.parentId)
        : undefined,
    [data.categories, expandedParentId],
  );
  const expandedKids = useMemo<Category[]>(
    () => (expandedParent ? childrenOf(data, expandedParent.id) : []),
    [data, expandedParent],
  );

  /** 点一级分类：有二级分类就展开 / 收起（下方出现或收起二级网格）；没有二级就选中它自己 */
  const pickParent = (p: Category) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const kids = childrenOf(data, p.id);
    if (!kids.length) {
      setExpandedParentId(undefined);
      setCategoryId(p.id);
      return;
    }
    if (expandedParentId === p.id) {
      // 再点一次同一个一级分类：收起二级分类，回到全部一级分类
      setExpandedParentId(undefined);
      return;
    }
    setExpandedParentId(p.id);
    // 换了一级分类时，只保留属于它自己 / 它二级分类的选中项
    setCategoryId((prev) => {
      if (!prev) return prev;
      if (prev === p.id) return prev;
      const current = data.categories.find((c) => c.id === prev);
      return current?.parentId === p.id ? prev : undefined;
    });
  };

  // 分类管理里把选中的分类删掉 / 归档后，回到一级图标重新选
  useEffect(() => {
    if (!visible || type === 'transfer') return;
    if (categoryId) {
      const cat = data.categories.find((c) => c.id === categoryId);
      if (!cat || cat.archived) setCategoryId(undefined);
    }
    if (expandedParentId) {
      const p = data.categories.find((c) => c.id === expandedParentId);
      if (!p || p.archived || p.parentId || !childrenOf(data, p.id).length) {
        setExpandedParentId(undefined);
      }
    }
  }, [data.categories, categoryId, visible, type, expandedParentId]);

  // Android 用返回键收起键盘时不一定触发 onBlur：监听键盘收起，确保数字键盘和分类区回来
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => setNoteFocused(false));
    return () => sub.remove();
  }, []);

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
    setType(txn?.type ?? 'expense');
    setAmount(txn ? centsToText(txn.amount) : '');
    // 一级分类本身也可以选中（不想用二级分类时直接选它）
    setCategoryId(cat ? cat.id : undefined);
    // 打开时先显示全部一级分类；已有选中项时高亮它所属的一级分类
    setExpandedParentId(undefined);
    setAccountId(initialAcc);
    setToAccountId(txn?.toAccountId ?? accounts[1]?.id ?? firstAcc);
    setNote(txn?.note ?? '');
    const initialDate = txn ? new Date(txn.occurredAt) : new Date();
    setDate(Number.isNaN(initialDate.getTime()) ? new Date() : initialDate);
    setCalendarOpen(false);
    setPrefsOpen(false);
    setCatsOpen(false);
    setNoteFocused(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, txn?.id]);

  const changeType = (next: TxnType) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setType(next);
    if (next === 'transfer') {
      setCategoryId(undefined);
      setExpandedParentId(undefined);
      if (!accountId) setAccountId(accounts[0]?.id);
      if (!toAccountId || toAccountId === accountId) {
        setToAccountId(accounts.find((a) => a.id !== accountId)?.id ?? accounts[0]?.id);
      }
      return;
    }
    // 换类型后回到一级分类网格，不沿用上一个类型的分类
    setExpandedParentId(undefined);
    setCategoryId(undefined);
  };

  const swapAccounts = () => {
    if (!accountId || !toAccountId || accountId === toAccountId) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setAccountId(toAccountId);
    setToAccountId(accountId);
  };

  const cents = evaluateAmount(amount);
  // 一级分类本身也可以选中，不再只允许叶子分类
  const catOk = !!selectedCat;
  const accountOk = !!accountId && accounts.some((a) => a.id === accountId);
  const toAccountOk = !!toAccountId && accounts.some((a) => a.id === toAccountId);
  const valid =
    cents > 0 &&
    (type === 'transfer' ? accountOk && toAccountOk && accountId !== toAccountId : catOk && accountOk);

  const submit = (keepOpen = false) => {
    if (!valid) return;
    tapFeedback();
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
    if (keepOpen && !txn) {
      // 保存再记：保留类型、分类、账户、日期，只清空金额和备注
      setAmount('');
      setNote('');
      Keyboard.dismiss();
      setNoteFocused(false);
      return;
    }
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

  const isOperator = (ch: string) => ch === '+' || ch === '-' || ch === '×' || ch === '÷';
  /** 当前正在输入的数字段（最后一个运算符之后的部分） */
  const lastNumberSegment = (expr: string) => {
    for (let i = expr.length - 1; i >= 0; i -= 1) {
      if (isOperator(expr[i])) return expr.slice(i + 1);
    }
    return expr;
  };
  /** 和 iCost 一样，按键给一点轻微振动（触感反馈） */
  const tapFeedback = () => {
    try {
      Vibration.vibrate(8);
    } catch {
      // 设备没有振动马达时忽略
    }
  };

  const pressKey = (key: string) => {
    tapFeedback();
    Keyboard.dismiss();
    setNoteFocused(false);
    setAmount((prev) => {
      if (isOperator(key)) {
        if (!prev) return prev;
        // 去掉末尾还没输完的小数点，连续按运算符时替换上一个运算符
        let next = prev;
        while (next.endsWith('.')) next = next.slice(0, -1);
        if (!next) return '';
        if (isOperator(next[next.length - 1])) return next.slice(0, -1) + key;
        return next + key;
      }
      if (key === '.') {
        const seg = lastNumberSegment(prev);
        if (seg.includes('.') || prev.length >= 30) return prev;
        return seg === '' ? `${prev}0.` : `${prev}.`;
      }
      if (prev.length >= 30) return prev;
      const seg = lastNumberSegment(prev);
      if (seg === '0') return prev.slice(0, -1) + key;
      if (seg.includes('.')) {
        const dec = seg.split('.')[1] ?? '';
        if (dec.length >= 2) return prev;
        return prev + key;
      }
      if (seg.length >= 9) return prev;
      return prev + key;
    });
  };

  const backspace = () => {
    tapFeedback();
    Keyboard.dismiss();
    setNoteFocused(false);
    setAmount((prev) => prev.slice(0, -1));
  };

  const clearAmount = () => {
    tapFeedback();
    Keyboard.dismiss();
    setNoteFocused(false);
    setAmount('');
  };

  const shownAmount = amount || '0.00';
  const hasOperator = /[+\-×÷]/.test(amount);
  const trailingOperator = amount.length > 0 && isOperator(amount[amount.length - 1]);
  /** 算式输入到一半（末尾还是数字）时，在金额右边预览结果 */
  const showPreview = hasOperator && !trailingOperator;
  const activeOperator = trailingOperator ? amount[amount.length - 1] : undefined;
  const accent =
    type === 'expense' ? t.expense : type === 'income' ? t.income : t.primary;
  const dateText = `${date.getMonth() + 1}月${date.getDate()}日`;
  // 日期后面直接带小时分钟（不换行），不必再点进日历才能看到时间
  const dateLabel = `${dateText}\u00A0${timeOf(date.toISOString())}`;
  const settingsCell = () => (
    <IconCell
      icon="settings-outline"
      color={t.primary}
      label="设置"
      onPress={() => {
        Keyboard.dismiss();
        setNoteFocused(false);
        setCatsOpen(true);
      }}
    />
  );
  // 一级分类按每行 5 个分组，展开二级分类时直接插到该一级分类所在行的下方，避免被挤到屏幕外
  const parentCells: React.ReactNode[] = parents.map((p) => (
    <IconCell
      key={p.id}
      icon={p.icon as any}
      color={p.color}
      label={p.name}
      active={p.id === selectedRootId || p.id === expandedParentId}
      onPress={() => pickParent(p)}
    />
  ));
  parentCells.push(<React.Fragment key="settings">{settingsCell()}</React.Fragment>);
  const parentRows: React.ReactNode[][] = [];
  for (let i = 0; i < parentCells.length; i += 5) parentRows.push(parentCells.slice(i, i + 5));
  const expandedRowIndex = expandedParent
    ? Math.floor(parents.findIndex((p) => p.id === expandedParent.id) / 5)
    : -1;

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
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="关闭记账"
              style={[styles.headerBtn, { backgroundColor: t.card2 }]}
            >
              <Ionicons name="close" size={23} color={t.text} />
            </Pressable>
            <Segmented
              value={type}
              onChange={changeType}
              style={{ flex: 1, marginHorizontal: 10 }}
              options={[
                { value: 'expense', label: '支出' },
                { value: 'income', label: '收入' },
                { value: 'transfer', label: '转账' },
              ]}
            />
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                setNoteFocused(false);
                setPrefsOpen(true);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="记账偏好设置"
              style={[styles.headerBtn, { backgroundColor: t.card2 }]}
            >
              <Ionicons name="settings-outline" size={21} color={t.text} />
            </Pressable>
          </View>

          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {noteFocused ? null : type === 'transfer' ? (
              <ScrollView
                style={{ flex: 1 }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 8 }}
              >
                <View style={{ paddingHorizontal: space.lg, marginTop: 8 }}>
                  <Text style={styles.label}>转出账户</Text>
                  <AccountPicker
                    accounts={accounts}
                    value={accountId}
                    onChange={setAccountId}
                    balanceOf={(id) => bal[id] ?? 0}
                  />
                  <View style={{ alignItems: 'center', marginVertical: 6 }}>
                    <Pressable
                      onPress={swapAccounts}
                      disabled={!accountOk || !toAccountOk || accountId === toAccountId}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="交换转出和转入账户"
                      style={({ pressed }) => ({
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: t.card,
                        borderWidth: 1,
                        borderColor: t.line,
                        opacity:
                          !accountOk || !toAccountOk || accountId === toAccountId
                            ? 0.35
                            : pressed
                              ? 0.6
                              : 1,
                      })}
                    >
                      <Ionicons name="swap-vertical" size={20} color={t.primary} />
                    </Pressable>
                  </View>
                  <Text style={styles.label}>转入账户</Text>
                  <AccountPicker
                    accounts={accounts.filter((a) => a.id !== accountId)}
                    value={toAccountId}
                    onChange={setToAccountId}
                    balanceOf={(id) => bal[id] ?? 0}
                  />
                </View>
              </ScrollView>
            ) : (
              <View style={{ flex: 1 }}>
                <View style={[styles.secondaryCard, { flex: 1, backgroundColor: t.card }]}>
                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingBottom: 6 }}
                  >
                    {parents.length ? null : (
                      <Text style={styles.noCategory}>还没有分类，点下方的设置添加</Text>
                    )}
                    {parentRows.map((row, rowIndex) => (
                      <React.Fragment key={`parent-row-${rowIndex}`}>
                        <View style={styles.gridRow}>{row}</View>
                        {expandedParent && rowIndex === expandedRowIndex ? (
                          <View style={[styles.childPanel, { borderTopColor: t.line }]}>
                            <View style={styles.childHead}>
                              <RoundIcon
                                name={expandedParent.icon as any}
                                color={expandedParent.color}
                                size={22}
                                iconSize={12}
                              />
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '600',
                                  color: t.text,
                                  marginLeft: 6,
                                }}
                              >
                                {expandedParent.name}
                              </Text>
                              <Text style={{ fontSize: 11, color: t.sub, marginLeft: 6 }}>
                                二级分类
                              </Text>
                            </View>
                            <CategoryGrid
                              items={expandedKids}
                              selectedId={categoryId}
                              onPress={(c) => {
                                Keyboard.dismiss();
                                setNoteFocused(false);
                                setCategoryId(c.id);
                              }}
                              leading={
                                // 不想用二级分类时，直接选这个一级分类本身
                                <IconCell
                                  icon={expandedParent.icon as any}
                                  color={expandedParent.color}
                                  label="一级分类"
                                  active={categoryId === expandedParent.id}
                                  onPress={() => {
                                    Keyboard.dismiss();
                                    setNoteFocused(false);
                                    setCategoryId(expandedParent.id);
                                  }}
                                />
                              }
                              trailing={settingsCell()}
                            />
                          </View>
                        ) : null}
                      </React.Fragment>
                    ))}
                  </ScrollView>
                </View>

                <View style={{ paddingHorizontal: space.lg, marginTop: 10 }}>
                  <Text style={styles.label}>账户</Text>
                  <AccountPicker
                    accounts={accounts}
                    value={accountId}
                    onChange={setAccountId}
                    balanceOf={(id) => bal[id] ?? 0}
                  />
                </View>
              </View>
            )}

            <View style={[styles.amountCard, { backgroundColor: t.card }]}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                {/* ￥ 和数字放在同一个 Text 里，基线由系统自然对齐 */}
                <Text
                  style={{
                    flexShrink: 1,
                    fontSize: 38,
                    fontWeight: '700',
                    color: accent,
                    letterSpacing: -0.5,
                  }}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.4}
                >
                  <Text style={{ fontSize: 22 }}>¥</Text>
                  {shownAmount}
                </Text>
                {showPreview ? (
                  <Text style={{ fontSize: 14, color: t.sub, marginBottom: 6 }}>
                    = {money(cents)}
                  </Text>
                ) : null}
              </View>
              <View style={styles.amountMeta}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setNoteFocused(false);
                    setCalendarOpen(true);
                  }}
                  style={styles.dateBtn}
                >
                  <Ionicons name="time-outline" size={16} color={t.sub} />
                  <Text style={{ fontSize: 13, color: t.sub, marginLeft: 5 }}>{dateLabel}</Text>
                </Pressable>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="点击填写备注"
                  placeholderTextColor={t.sub}
                  maxLength={60}
                  returnKeyType="done"
                  blurOnSubmit
                  onFocus={() => setNoteFocused(true)}
                  onBlur={() => setNoteFocused(false)}
                  onSubmitEditing={() => {
                    Keyboard.dismiss();
                    setNoteFocused(false);
                  }}
                  style={{ flex: 1, marginLeft: 12, fontSize: 14, color: t.text, paddingVertical: 0 }}
                />
              </View>
            </View>

            {!noteFocused ? (
              <Keypad
                editing={!!txn}
                accent={accent}
                canSave={valid}
                bottomInset={insets.bottom}
                activeOperator={activeOperator}
                onKey={pressKey}
                onBackspace={backspace}
                onClear={clearAmount}
                onSaveNext={() => submit(true)}
                onDone={() => submit(false)}
                onDelete={remove}
              />
            ) : null}
          </KeyboardAvoidingView>
        </View>

        <CalendarSheet
          visible={calendarOpen}
          value={date}
          showTime={precise}
          onClose={() => setCalendarOpen(false)}
          onSelect={setDate}
        />

        {/* 整页滑入，避免关掉记账界面丢掉已填内容 */}
        <SlideOver visible={prefsOpen} zIndex={20}>
          <PreferencesScreen
            onBack={() => setPrefsOpen(false)}
            onOpenCategories={() => setCatsOpen(true)}
          />
        </SlideOver>
        <SlideOver visible={catsOpen} zIndex={30}>
          <CategoriesScreen onBack={() => setCatsOpen(false)} />
        </SlideOver>
      </View>
    </Modal>
  );
}

/** 数字键盘：5 列布局，和 iCost 的记账键盘一致，支持加减乘除 */
function Keypad({
  editing,
  accent,
  canSave,
  bottomInset,
  activeOperator,
  onKey,
  onBackspace,
  onClear,
  onSaveNext,
  onDone,
  onDelete,
}: {
  editing: boolean;
  accent: string;
  canSave: boolean;
  bottomInset: number;
  activeOperator?: string;
  onKey: (key: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onSaveNext: () => void;
  onDone: () => void;
  onDelete: () => void;
}) {
  const t = useTheme();
  const bottom = Math.max(bottomInset, 10);
  const op = (key: string) => (
    <KeyButton
      key={key}
      label={key}
      operator
      active={activeOperator === key}
      onPress={() => onKey(key)}
    />
  );
  return (
    <View style={{ paddingHorizontal: 10, paddingTop: 6, paddingBottom: bottom, gap: 8 }}>
      <View style={styles.keyRow}>
        {['1', '2', '3'].map((k) => (
          <KeyButton key={k} label={k} onPress={() => onKey(k)} />
        ))}
        <KeyButton icon="backspace-outline" onPress={onBackspace} />
        {op('+')}
      </View>
      <View style={styles.keyRow}>
        {['4', '5', '6'].map((k) => (
          <KeyButton key={k} label={k} onPress={() => onKey(k)} />
        ))}
        <KeyButton label="清空" small onPress={onClear} />
        {op('-')}
      </View>
      <View style={styles.keyRow}>
        {['7', '8', '9'].map((k) => (
          <KeyButton key={k} label={k} onPress={() => onKey(k)} />
        ))}
        {editing ? (
          <KeyButton label="删除" small danger onPress={onDelete} />
        ) : (
          <KeyButton label="保存再记" small onPress={onSaveNext} />
        )}
        {op('×')}
      </View>
      <View style={styles.keyRow}>
        <KeyButton label="." onPress={() => onKey('.')} />
        <KeyButton label="0" onPress={() => onKey('0')} />
        <Pressable
          onPress={onDone}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityLabel={editing ? '保存' : '完成'}
          style={({ pressed }) => [
            styles.key,
            {
              flex: 2,
              backgroundColor: accent,
              opacity: !canSave ? 0.45 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Text style={{ fontSize: 17, fontWeight: '700', color: '#FFFFFF' }}>
            {editing ? '保存' : '完成'}
          </Text>
        </Pressable>
        {op('÷')}
      </View>
    </View>
  );
}

function KeyButton({
  label,
  icon,
  small,
  danger,
  operator,
  active,
  onPress,
}: {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  small?: boolean;
  danger?: boolean;
  operator?: boolean;
  active?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        {
          backgroundColor: active ? t.primarySoft : operator ? t.card2 : t.card,
          opacity: pressed ? 0.65 : 1,
        },
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={22} color={t.text} />
      ) : (
        <Text
          style={{
            fontSize: small ? 13 : operator ? 26 : 24,
            fontWeight: small ? '500' : '600',
            color: danger ? t.danger : operator ? t.primary : t.text,
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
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
        style={[styles.accountBtn, { backgroundColor: t.card }]}
      >
        {current ? (
          <AccountAvatar type={current.type} bankId={current.bank} size={30} />
        ) : (
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              backgroundColor: t.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="wallet-outline" size={16} color={t.sub} />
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
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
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
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginBottom: 2,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    color: '#8A8F98',
    marginBottom: 6,
  },
  noCategory: {
    color: '#8A8F98',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
    paddingHorizontal: 24,
  },
  gridRow: {
    flexDirection: 'row',
    paddingHorizontal: 4,
  },
  childPanel: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 2,
    paddingTop: 2,
  },
  childHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 2,
  },
  secondaryCard: {
    marginHorizontal: 12,
    marginTop: 2,
    borderRadius: radius.lg,
    paddingVertical: 4,
  },
  accountBtn: {
    height: 52,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  amountCard: {
    marginHorizontal: 12,
    marginTop: 6,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  amountMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  key: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 8,
  },
});
