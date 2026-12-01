import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BANKS, bankById } from '../banks';
import {
  BankBadge,
  Button,
  Card,
  Divider,
  Header,
  RoundIcon,
  Screen,
  SettingsButton,
  useTheme,
} from '../ui';
import { useStore } from '../store';
import { Account } from '../types';
import { balances, centsToText, money, parseAmount } from '../utils';

export function AssetsScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, addAccount, updateAccount, removeAccount } = useStore();
  const [editing, setEditing] = useState<Account | null>(null);
  const [creating, setCreating] = useState(false);

  const bal = useMemo(() => balances(data), [data]);
  const active = data.accounts.filter((a) => !a.hidden).sort((a, b) => a.sort - b.sort);
  const hidden = data.accounts.filter((a) => a.hidden);

  const total = active.reduce((s, a) => s + (bal[a.id] ?? 0), 0);
  const assets = active.reduce((s, a) => s + Math.max(0, bal[a.id] ?? 0), 0);
  const debts = active.reduce((s, a) => s + Math.min(0, bal[a.id] ?? 0), 0);

  return (
    <Screen>
      <Header
        title="资产"
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <SettingsButton onPress={onOpenSettings} />
            <Pressable onPress={() => setCreating(true)} hitSlop={12}>
              <Ionicons name="add" size={24} color={t.primary} />
            </Pressable>
          </View>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}>
        <View style={{ paddingHorizontal: 16, marginTop: 4 }}>
          <Card style={{ backgroundColor: t.primary, padding: 20 }}>
            <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.75 }}>净资产</Text>
            <Text style={{ fontSize: 32, fontWeight: '700', color: t.onPrimary, marginTop: 4 }}>
              {money(total)}
            </Text>
            <View style={{ flexDirection: 'row', marginTop: 14, gap: 32 }}>
              <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.85 }}>资产 {money(assets)}</Text>
              <Text style={{ fontSize: 12, color: t.onPrimary, opacity: 0.85 }}>
                负债 {money(Math.abs(debts))}
              </Text>
            </View>
          </Card>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
          <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>账户</Text>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {active.map((a, i) => (
              <View key={a.id}>
                <Pressable
                  onPress={() => setEditing(a)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  {bankById(a.bank) ? (
                    <BankBadge bank={bankById(a.bank)!} size={36} />
                  ) : (
                    <RoundIcon name={accountIcon(a.type)} color={t.primary} size={36} iconSize={18} />
                  )}
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ fontSize: 15, color: t.text }}>{a.name}</Text>
                    <Text style={{ fontSize: 11, color: t.sub, marginTop: 1 }}>
                      {accountSubtitle(a)}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: '600',
                      color: (bal[a.id] ?? 0) < 0 ? t.expense : t.text,
                    }}
                  >
                    {money(bal[a.id] ?? 0)}
                  </Text>
                </Pressable>
                {i < active.length - 1 ? <Divider /> : null}
              </View>
            ))}
            {active.length === 0 ? (
              <Text style={{ textAlign: 'center', color: t.sub, paddingVertical: 24, fontSize: 13 }}>
                还没有账户，点右上角 + 添加
              </Text>
            ) : null}
          </Card>
        </View>

        {hidden.length > 0 ? (
          <View style={{ paddingHorizontal: 16, marginTop: 18 }}>
            <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>已隐藏</Text>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {hidden.map((a, i) => (
                <View key={a.id}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 16,
                      paddingVertical: 12,
                      opacity: 0.6,
                    }}
                  >
                    {bankById(a.bank) ? (
                      <BankBadge bank={bankById(a.bank)!} size={36} />
                    ) : (
                      <RoundIcon name={accountIcon(a.type)} color={t.sub} size={36} iconSize={18} />
                    )}
                    <Text style={{ flex: 1, marginLeft: 12, fontSize: 15, color: t.text }}>{a.name}</Text>
                    <Pressable onPress={() => updateAccount(a.id, { hidden: false })} hitSlop={8}>
                      <Text style={{ fontSize: 13, color: t.primary }}>恢复</Text>
                    </Pressable>
                  </View>
                  {i < hidden.length - 1 ? <Divider /> : null}
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 11, marginTop: 20 }}>
          余额 = 初始余额 + 收入 − 支出
        </Text>
      </ScrollView>

      <AccountEditor
        visible={!!editing || creating}
        account={editing}
        onClose={() => {
          setEditing(null);
          setCreating(false);
        }}
        onSave={(payload) => {
          if (editing) updateAccount(editing.id, payload);
          else addAccount({ ...payload, hidden: false });
          setEditing(null);
          setCreating(false);
        }}
        onDelete={() => {
          if (!editing) return;
          const result = removeAccount(editing.id);
          setEditing(null);
          if (result === 'hidden') Alert.alert('已隐藏', '该账户已有记录，已移到「已隐藏」');
        }}
      />
    </Screen>
  );
}

function AccountEditor({
  visible,
  account,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  account: Account | null;
  onClose: () => void;
  onSave: (p: { name: string; type: Account['type']; initialBalance: number; bank?: string }) => void;
  onDelete: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [type, setType] = useState<Account['type']>('cash');
  const [initial, setInitial] = useState('0.00');
  const [bank, setBank] = useState<string | undefined>();

  const isCard = type === 'debit' || type === 'credit';

  useEffect(() => {
    if (!visible) return;
    setName(account?.name ?? '');
    setType(account?.type ?? 'cash');
    setInitial(centsToText(account?.initialBalance ?? 0));
    setBank(account?.bank);
  }, [visible, account?.id]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: t.card,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            paddingTop: 16,
            paddingBottom: insets.bottom + 16,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingHorizontal: 20,
              alignItems: 'center',
              marginBottom: 16,
            }}
          >
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={{ fontSize: 15, color: t.sub }}>取消</Text>
            </Pressable>
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>
              {account ? '编辑账户' : '新建账户'}
            </Text>
            <Pressable
              onPress={() =>
                name.trim() &&
                onSave({
                  name: name.trim(),
                  type,
                  initialBalance: parseAmount(initial),
                  bank: isCard ? bank : undefined,
                })
              }
              hitSlop={10}
              disabled={!name.trim()}
            >
              <Text style={{ fontSize: 15, fontWeight: '600', color: name.trim() ? t.primary : t.sub }}>
                保存
              </Text>
            </Pressable>
          </View>

          <View style={{ paddingHorizontal: 20, gap: 10 }}>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="账户名称"
              placeholderTextColor={t.sub}
              maxLength={10}
              style={{
                height: 44,
                borderRadius: 12,
                backgroundColor: t.card2,
                paddingHorizontal: 12,
                color: t.text,
                fontSize: 15,
              }}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(
                [
                  ['cash', '现金'],
                  ['wechat', '微信'],
                  ['alipay', '支付宝'],
                  ['debit', '储蓄卡'],
                  ['credit', '信用卡'],
                  ['other', '其他'],
                ] as [Account['type'], string][]
              ).map(([v, label]) => (
                <Pressable
                  key={v}
                  onPress={() => setType(v)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: type === v ? t.primarySoft : t.card2,
                  }}
                >
                  <Text style={{ fontSize: 13, color: type === v ? t.primary : t.sub }}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {isCard ? (
              <View>
                <Text style={{ fontSize: 12, color: t.sub, marginBottom: 6 }}>银行</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10, paddingRight: 8 }}
                >
                  {BANKS.map((b) => {
                    const active = b.id === bank;
                    return (
                      <Pressable
                        key={b.id}
                        onPress={() => setBank(b.id)}
                        style={{ alignItems: 'center', width: 56 }}
                      >
                        <View
                          style={{
                            padding: 2,
                            borderRadius: 12,
                            borderWidth: 2,
                            borderColor: active ? b.color : 'transparent',
                            opacity: active || !bank ? 1 : 0.55,
                          }}
                        >
                          <BankBadge bank={b} size={36} />
                        </View>
                        <Text
                          style={{
                            fontSize: 9,
                            marginTop: 4,
                            color: active ? t.text : t.sub,
                          }}
                          numberOfLines={1}
                        >
                          {b.name.replace('银行', '')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
            <View>
              <Text style={{ fontSize: 12, color: t.sub, marginBottom: 6 }}>初始余额</Text>
              <TextInput
                value={initial}
                onChangeText={setInitial}
                keyboardType="numeric"
                style={{
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: t.card2,
                  paddingHorizontal: 12,
                  color: t.text,
                  fontSize: 15,
                }}
              />
            </View>
            {account ? (
              <Button
                title="删除账户"
                kind="danger"
                icon="trash-outline"
                style={{ height: 42, marginTop: 6 }}
                onPress={() =>
                  Alert.alert('删除账户？', '已有记录的账户会被隐藏', [
                    { text: '取消', style: 'cancel' },
                    { text: '删除', style: 'destructive', onPress: onDelete },
                  ])
                }
              />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function accountSubtitle(a: Account): string {
  const bank = bankById(a.bank);
  const label = accountTypeLabel(a.type);
  return bank ? `${bank.name} · ${label}` : label;
}

function accountIcon(type: Account['type']): keyof typeof Ionicons.glyphMap {
  switch (type) {
    case 'cash':
      return 'cash-outline';
    case 'credit':
      return 'card';
    case 'debit':
      return 'card-outline';
    case 'alipay':
      return 'wallet-outline';
    case 'wechat':
      return 'chatbubble-ellipses-outline';
    default:
      return 'ellipse-outline';
  }
}

function accountTypeLabel(type: Account['type']): string {
  switch (type) {
    case 'cash':
      return '现金';
    case 'credit':
      return '信用卡';
    case 'debit':
      return '储蓄卡';
    case 'alipay':
      return '支付宝';
    case 'wechat':
      return '微信';
    default:
      return '其他';
  }
}
