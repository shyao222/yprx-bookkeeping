import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from './AccountIcon';
import { BANKS } from './banks';
import { radius, space } from './theme';
import { Account } from './types';
import { useTheme } from './ui';
import { centsToText, parseAmount } from './utils';

/**
 * 新建 / 编辑账户。账户详情页的「修改账户」和资产页的「+」共用。
 * 删除、归档、隐藏放在账户详情的「更多」菜单里，这里只负责资料本身。
 */
export function AccountEditor({
  visible,
  account,
  onClose,
  onSave,
}: {
  visible: boolean;
  account: Account | null;
  onClose: () => void;
  onSave: (p: { name: string; type: Account['type']; initialBalance: number; bank?: string }) => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [type, setType] = useState<Account['type']>('cash');
  const [initial, setInitial] = useState('0.00');
  const [bank, setBank] = useState<string | undefined>();

  const isCard = type === 'debit' || type === 'credit';
  const canSave = !!name.trim();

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
            maxHeight: '90%',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingHorizontal: 20,
              alignItems: 'center',
              marginBottom: 14,
            }}
          >
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={{ fontSize: 15, color: t.sub }}>取消</Text>
            </Pressable>
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>
              {account ? '修改账户' : '新建账户'}
            </Text>
            <Pressable
              onPress={() => canSave && onSave({ name: name.trim(), type, initialBalance: parseAmount(initial), bank: isCard ? bank : undefined })}
              hitSlop={10}
              disabled={!canSave}
            >
              <Text style={{ fontSize: 15, fontWeight: '600', color: canSave ? t.primary : t.sub }}>
                保存
              </Text>
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={{ paddingHorizontal: 20, gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <AccountAvatar type={type} bankId={isCard ? bank : undefined} size={54} />
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="账户名称"
                  placeholderTextColor={t.sub}
                  maxLength={10}
                  style={{
                    flex: 1,
                    height: 46,
                    borderRadius: 12,
                    backgroundColor: t.card2,
                    paddingHorizontal: 12,
                    color: t.text,
                    fontSize: 15,
                  }}
                />
              </View>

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
                  <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8 }}>银行</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {BANKS.map((b) => {
                      const active = b.id === bank;
                      return (
                        <Pressable
                          key={b.id}
                          onPress={() => setBank(b.id)}
                          style={{ width: '20%', alignItems: 'center', paddingVertical: 6 }}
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
                            <AccountAvatar type={type} bankId={b.id} size={34} />
                          </View>
                          <Text
                            style={{
                              fontSize: 9,
                              marginTop: 4,
                              color: active ? t.text : t.sub,
                            }}
                            numberOfLines={1}
                          >
                            {b.short}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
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

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 6,
                  backgroundColor: t.card2,
                  borderRadius: radius.md,
                  padding: 10,
                  marginTop: 2,
                }}
              >
                <Ionicons name="information-circle-outline" size={15} color={t.sub} style={{ marginTop: 1 }} />
                <Text style={{ flex: 1, fontSize: 11, color: t.sub, lineHeight: 16 }}>
                  有历史记录的账户不能直接删除。可以在账户详情的「更多」里归档或隐藏，历史账单会保留。
                </Text>
              </View>
            </View>
            <View style={{ height: space.md }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
