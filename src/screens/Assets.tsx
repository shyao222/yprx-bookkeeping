import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from '../AccountIcon';
import { AccountEditor } from '../AccountEditor';
import { Card, Divider, Header, Screen, SettingsButton, useTheme } from '../ui';
import { useStore } from '../store';
import { Account } from '../types';
import { accountSubtitle, balances, money } from '../utils';

export function AssetsScreen({
  onOpenSettings,
  onOpenAccount,
}: {
  onOpenSettings: () => void;
  onOpenAccount: (id: string) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, addAccount, updateAccount } = useStore();
  const [creating, setCreating] = useState(false);

  const bal = useMemo(() => balances(data), [data]);
  const active = data.accounts
    .filter((a) => !a.hidden && !a.archived)
    .sort((a, b) => a.sort - b.sort);
  const hidden = data.accounts.filter((a) => a.hidden && !a.archived);
  const archived = data.accounts.filter((a) => a.archived);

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
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
      >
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
                <AccountRow account={a} balance={bal[a.id] ?? 0} onPress={() => onOpenAccount(a.id)} />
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
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1, opacity: 0.62 }}>
                      <AccountRow
                        account={a}
                        balance={bal[a.id] ?? 0}
                        onPress={() => onOpenAccount(a.id)}
                      />
                    </View>
                    <Pressable
                      onPress={() => updateAccount(a.id, { hidden: false })}
                      hitSlop={10}
                      style={{ paddingHorizontal: 16, paddingVertical: 10 }}
                    >
                      <Text style={{ fontSize: 13, color: t.primary }}>恢复</Text>
                    </Pressable>
                  </View>
                  {i < hidden.length - 1 ? <Divider /> : null}
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        {archived.length > 0 ? (
          <View style={{ paddingHorizontal: 16, marginTop: 18 }}>
            <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>已归档</Text>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {archived.map((a, i) => (
                <View key={a.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1, opacity: 0.48 }}>
                      <AccountRow
                        account={a}
                        balance={bal[a.id] ?? 0}
                        onPress={() => onOpenAccount(a.id)}
                      />
                    </View>
                    <Pressable
                      onPress={() => updateAccount(a.id, { archived: false, hidden: false })}
                      hitSlop={10}
                      style={{ paddingHorizontal: 16, paddingVertical: 10 }}
                    >
                      <Text style={{ fontSize: 13, color: t.primary }}>恢复</Text>
                    </Pressable>
                  </View>
                  {i < archived.length - 1 ? <Divider /> : null}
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
        visible={creating}
        account={null}
        onClose={() => setCreating(false)}
        onSave={(payload) => {
          addAccount({ ...payload, hidden: false });
          setCreating(false);
        }}
      />
    </Screen>
  );
}

function AccountRow({
  account,
  balance,
  onPress,
}: {
  account: Account;
  balance: number;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <AccountAvatar type={account.type} bankId={account.bank} size={36} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 15, color: t.text }} numberOfLines={1}>
            {account.name}
          </Text>
          {account.archived ? <Tag text="已归档" /> : account.hidden ? <Tag text="已隐藏" /> : null}
        </View>
        <Text style={{ fontSize: 11, color: t.sub, marginTop: 1 }}>{accountSubtitle(account)}</Text>
      </View>
      <Text
        style={{
          fontSize: 15,
          fontWeight: '600',
          color: balance < 0 ? t.expense : t.text,
        }}
      >
        {money(balance)}
      </Text>
      <Ionicons name="chevron-forward" size={15} color={t.line} style={{ marginLeft: 4 }} />
    </Pressable>
  );
}

function Tag({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.card2, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 }}>
      <Text style={{ fontSize: 9, color: t.sub }}>{text}</Text>
    </View>
  );
}
