import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Alert, Modal, Pressable, SectionList, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from '../AccountIcon';
import { AccountEditor } from '../AccountEditor';
import { Card, CircleButton, Divider, Empty, Screen, TxnRow, useTheme } from '../ui';
import { useStore } from '../store';
import { tapHaptic } from '../haptics';
import { Txn } from '../types';
import {
  accountSubtitle,
  balances,
  dayKeyOf,
  dayLabel,
  money,
  monthKeyOf,
  monthOf,
  sortTxns,
} from '../utils';

type Section = { key: string; total: number; data: Txn[] };

/**
 * 账户详情：余额 + 本月收支 + 这个账户的全部记账记录。
 * 顶部账户名右边的「更多」提供修改 / 归档 / 隐藏 / 删除。
 */
export function AccountDetailScreen({
  accountId,
  onBack,
  onOpenEntry,
}: {
  accountId: string;
  onBack: () => void;
  onOpenEntry: (txn?: Txn) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, updateAccount, removeAccount } = useStore();
  const [actionsOpen, setActionsOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  const account = data.accounts.find((a) => a.id === accountId);
  const bal = useMemo(() => balances(data), [data]);

  const mine = useMemo(
    () =>
      sortTxns(
        data.txns.filter((txn) => txn.accountId === accountId || txn.toAccountId === accountId),
      ),
    [data.txns, accountId],
  );

  const month = monthOf(new Date());
  const monthTxns = mine.filter((txn) => monthKeyOf(txn.occurredAt) === month);
  const monthIncome = monthTxns.reduce((s, x) => s + (x.type === 'income' ? x.amount : 0), 0);
  const monthExpense = monthTxns.reduce((s, x) => s + (x.type === 'expense' ? x.amount : 0), 0);

  const sections = useMemo<Section[]>(() => {
    const map = new Map<string, Txn[]>();
    for (const txn of mine) {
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
  }, [mine]);

  if (!account) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Text style={{ color: t.sub, fontSize: 14 }}>账户不存在或已删除</Text>
          <Pressable
            onPress={() => {
              tapHaptic();
              onBack();
            }}
            hitSlop={10}
          >
            <Text style={{ color: t.primary, fontSize: 14 }}>返回资产</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  const closeActions = () => setActionsOpen(false);

  const toggleArchive = () => {
    closeActions();
    if (account.archived) {
      updateAccount(account.id, { archived: false, hidden: false });
      onBack();
      return;
    }
    Alert.alert('归档账户？', '归档后不再出现在记账选择和资产汇总里，可在「已归档」里找回。', [
      { text: '取消', style: 'cancel' },
      {
        text: '归档',
        onPress: () => {
          updateAccount(account.id, { archived: true, hidden: false });
          onBack();
        },
      },
    ]);
  };

  const toggleHidden = () => {
    closeActions();
    if (account.hidden) {
      updateAccount(account.id, { hidden: false });
      onBack();
      return;
    }
    Alert.alert('隐藏账户？', '隐藏后不出现在资产列表和记账选择里，可在「已隐藏」里恢复。', [
      { text: '取消', style: 'cancel' },
      {
        text: '隐藏',
        onPress: () => {
          updateAccount(account.id, { hidden: true, archived: false });
          onBack();
        },
      },
    ]);
  };

  const remove = () => {
    closeActions();
    Alert.alert('删除账户？', '没有记账记录的账户会直接删除；有记录的账户会改为归档，历史保留。', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          const result = removeAccount(account.id);
          onBack();
          if (result === 'archived') {
            setTimeout(
              () => Alert.alert('已归档', '这个账户有记账记录，已改为归档，历史记录仍然保留。'),
              260,
            );
          }
        },
      },
    ]);
  };

  const precise = data.settings.timePrecision === 'minute';

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            tapHaptic();
            onBack();
          }}
          hitSlop={12}
          style={{ width: 34 }}
        >
          <Ionicons name="chevron-back" size={26} color={t.text} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>
            {account.name}
          </Text>
          <View style={{ marginLeft: 6 }}>
            <CircleButton
              icon="ellipsis-horizontal"
              size={40}
              iconSize={22}
              label="账户更多操作"
              onPress={() => setActionsOpen(true)}
            />
          </View>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <SectionList<Txn, Section>
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        ListHeaderComponent={
          <View>
            <View style={{ paddingHorizontal: 16, marginTop: 6 }}>
              <Card style={{ backgroundColor: t.primary, padding: 18 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <AccountAvatar type={account.type} bankId={account.bank} size={44} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.8 }}>
                        {account.archived ? '已归档' : account.hidden ? '已隐藏' : '账户余额'}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 11, color: t.onPrimary, opacity: 0.7, marginTop: 2 }}>
                      {accountSubtitle(account)}
                    </Text>
                  </View>
                </View>
                <Text
                  style={{
                    fontSize: 32,
                    fontWeight: '700',
                    color: t.onPrimary,
                    marginTop: 12,
                    letterSpacing: -0.5,
                  }}
                >
                  {money(bal[account.id] ?? 0)}
                </Text>
                <View style={{ flexDirection: 'row', marginTop: 10, gap: 16 }}>
                  <Text
                    style={{ flex: 1, fontSize: 12, color: t.onPrimary, opacity: 0.85 }}
                    numberOfLines={1}
                  >
                    本月收入 {money(monthIncome)}
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 12,
                      color: t.onPrimary,
                      opacity: 0.85,
                      textAlign: 'right',
                    }}
                    numberOfLines={1}
                  >
                    本月支出 {money(monthExpense)}
                  </Text>
                </View>
              </Card>
            </View>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: 20,
                marginTop: 18,
                marginBottom: 2,
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: '600', color: t.text }}>记账记录</Text>
              <Text style={{ fontSize: 11, color: t.sub }}>共 {mine.length} 笔</Text>
            </View>
          </View>
        }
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
          <TxnRow txn={item} showTime={precise} onPress={() => onOpenEntry(item)} />
        )}
        ListEmptyComponent={
          <Empty text="这个账户还没有记账记录" icon="receipt-outline" />
        }
      />

      <Modal
        visible={actionsOpen}
        transparent
        animationType="slide"
        onRequestClose={closeActions}
        statusBarTranslucent
      >
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={closeActions} />
          <View
            style={{
              backgroundColor: t.card,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              paddingTop: 16,
              paddingBottom: insets.bottom + 14,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 20,
                marginBottom: 8,
              }}
            >
              <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>{account.name}</Text>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  closeActions();
                }}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color={t.sub} />
              </Pressable>
            </View>
            <ActionRow
              icon="create-outline"
              label="修改账户"
              onPress={() => {
                closeActions();
                setEditorOpen(true);
              }}
            />
            <Divider />
            <ActionRow
              icon="archive-outline"
              label={account.archived ? '取消归档' : '归档账户'}
              onPress={toggleArchive}
            />
            <Divider />
            <ActionRow
              icon={account.hidden ? 'eye-outline' : 'eye-off-outline'}
              label={account.hidden ? '取消隐藏' : '隐藏账户'}
              onPress={toggleHidden}
            />
            <Divider />
            <ActionRow icon="trash-outline" label="删除账户" danger onPress={remove} />
          </View>
        </View>
      </Modal>

      <AccountEditor
        visible={editorOpen}
        account={account}
        onClose={() => setEditorOpen(false)}
        onSave={(payload) => {
          updateAccount(account.id, payload);
          setEditorOpen(false);
        }}
      />
    </Screen>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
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
        minHeight: 52,
        opacity: pressed ? 0.55 : 1,
      })}
    >
      <View style={{ width: 30 }}>
        <Ionicons name={icon} size={19} color={danger ? t.danger : t.sub} />
      </View>
      <Text style={{ fontSize: 15, color: danger ? t.danger : t.text }}>{label}</Text>
    </Pressable>
  );
}

const styles = {
  header: {
    height: 56,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: 16,
  },
  name: {
    fontSize: 22,
    fontWeight: '700' as const,
    flexShrink: 1,
  },
};
