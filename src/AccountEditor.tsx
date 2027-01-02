import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountAvatar } from './AccountIcon';
import { ACCOUNT_TYPE_GROUPS, accountTypeLabel } from './accountTypes';
import { BANKS } from './banks';
import { tapHaptic } from './haptics';
import { radius, space } from './theme';
import { Account } from './types';
import { useTheme } from './ui';
import { centsToText, parseAmount } from './utils';

/**
 * 新建 / 编辑账户。账户详情页的「修改账户」和资产页的「+」共用。
 * 类型用参考图那样的「选择类型」列表展示（现金 / 储蓄卡 / 支付宝 / 余额宝 /
 * 微信零钱通 / QQ钱包 …），带对应图标。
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
  const [pickingType, setPickingType] = useState(false);

  const isCard = type === 'debit' || type === 'credit';
  const canSave = !!name.trim();

  useEffect(() => {
    if (!visible) return;
    setName(account?.name ?? '');
    setType(account?.type ?? 'cash');
    setInitial(centsToText(account?.initialBalance ?? 0));
    setBank(account?.bank);
    setPickingType(false);
  }, [visible, account?.id]);

  const save = () => {
    if (!canSave) return;
    tapHaptic();
    onSave({
      name: name.trim(),
      type,
      initialBalance: parseAmount(initial),
      bank: isCard ? bank : undefined,
    });
  };

  const chooseType = (next: Account['type']) => {
    tapHaptic();
    setType(next);
    if (next !== 'debit' && next !== 'credit') setBank(undefined);
    setPickingType(false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (pickingType) {
          setPickingType(false);
          return;
        }
        onClose();
      }}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* 空出来的区域只负责点空白关闭，不加暗色遮罩 */}
        <Pressable
          style={{ flex: 1 }}
          onPress={() => (pickingType ? setPickingType(false) : onClose())}
        />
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
          {pickingType ? (
            <>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 20,
                  marginBottom: 8,
                }}
              >
                <Pressable
                  onPress={() => {
                    tapHaptic();
                    setPickingType(false);
                  }}
                  hitSlop={12}
                  style={{ width: 34 }}
                >
                  <Ionicons name="chevron-back" size={24} color={t.text} />
                </Pressable>
                <Text style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600', color: t.text }}>
                  选择类型
                </Text>
                <View style={{ width: 34 }} />
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                {ACCOUNT_TYPE_GROUPS.map((group) => (
                  <View key={group.title} style={{ marginTop: 10 }}>
                    <Text
                      style={{
                        fontSize: 12,
                        color: t.sub,
                        paddingHorizontal: 20,
                        marginBottom: 6,
                      }}
                    >
                      {group.title}
                    </Text>
                    <View style={{ marginHorizontal: 12 }}>
                      {group.types.map((v, i) => {
                        const active = v === type;
                        return (
                          <Pressable
                            key={v}
                            onPress={() => chooseType(v)}
                            style={({ pressed }) => ({
                              flexDirection: 'row',
                              alignItems: 'center',
                              minHeight: 56,
                              paddingHorizontal: 10,
                              borderTopWidth: i === 0 ? 0 : 1,
                              borderTopColor: t.line,
                              backgroundColor: t.card,
                              opacity: pressed ? 0.55 : 1,
                            })}
                          >
                            <AccountAvatar
                              type={v}
                              bankId={v === 'debit' || v === 'credit' ? bank : undefined}
                              size={40}
                            />
                            <Text style={{ flex: 1, marginLeft: 12, fontSize: 16, color: t.text }}>
                              {accountTypeLabel(v)}
                            </Text>
                            {active ? (
                              <Ionicons name="checkmark" size={19} color={t.primary} />
                            ) : (
                              <Ionicons name="chevron-forward" size={17} color={t.line} />
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
                <View style={{ height: space.md }} />
              </ScrollView>
            </>
          ) : (
            <>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingHorizontal: 20,
                  alignItems: 'center',
                  marginBottom: 14,
                }}
              >
                <Pressable
                  onPress={() => {
                    tapHaptic();
                    onClose();
                  }}
                  hitSlop={10}
                >
                  <Text style={{ fontSize: 15, color: t.sub }}>取消</Text>
                </Pressable>
                <Text style={{ fontSize: 16, fontWeight: '600', color: t.text }}>
                  {account ? '修改账户' : '新建账户'}
                </Text>
                <Pressable onPress={save} hitSlop={10} disabled={!canSave}>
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
                      maxLength={14}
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

                  <View>
                    <Text style={{ fontSize: 12, color: t.sub, marginBottom: 6 }}>账户类型</Text>
                    <Pressable
                      onPress={() => {
                        tapHaptic();
                        setPickingType(true);
                      }}
                      style={({ pressed }) => ({
                        height: 54,
                        borderRadius: radius.md,
                        backgroundColor: t.card2,
                        paddingHorizontal: 12,
                        flexDirection: 'row',
                        alignItems: 'center',
                        opacity: pressed ? 0.65 : 1,
                      })}
                    >
                      <AccountAvatar type={type} bankId={isCard ? bank : undefined} size={32} />
                      <Text style={{ flex: 1, marginLeft: 10, fontSize: 15, color: t.text }}>
                        {accountTypeLabel(type)}
                      </Text>
                      <Ionicons name="chevron-forward" size={17} color={t.sub} />
                    </Pressable>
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
                              onPress={() => {
                                tapHaptic();
                                setBank(b.id);
                              }}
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
                    <Ionicons
                      name="information-circle-outline"
                      size={15}
                      color={t.sub}
                      style={{ marginTop: 1 }}
                    />
                    <Text style={{ flex: 1, fontSize: 11, color: t.sub, lineHeight: 16 }}>
                      有历史记录的账户不能直接删除。可以在账户详情的「更多」里归档或隐藏，历史账单会保留。
                    </Text>
                  </View>
                </View>
                <View style={{ height: space.md }} />
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
