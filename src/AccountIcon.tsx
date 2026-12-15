import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { BANK_MARKS } from './bankMarks';
import { bankById } from './banks';
import { AccountType } from './types';

/**
 * 账户头像：尽量用「真正的 App / 银行图标」的感觉。
 * - 支付宝 / 微信：品牌色圆角方块 + 官方标识的白色版
 * - 储蓄卡 / 信用卡：品牌色 + 银行标识（没有标识的银行用银行大楼图形）
 * - 现金 / 其他：对应图形
 */
export function AccountAvatar({
  type,
  bankId,
  size = 36,
}: {
  type: AccountType;
  bankId?: string;
  size?: number;
}) {
  const bank = bankById(bankId);
  let bg = '#6C7A89';
  let icon: React.ReactNode;

  if (type === 'alipay') {
    bg = '#1677FF';
    icon = <Ionicons name="logo-alipay" size={size * 0.6} color="#FFFFFF" />;
  } else if (type === 'wechat') {
    bg = '#07C160';
    icon = <Ionicons name="logo-wechat" size={size * 0.6} color="#FFFFFF" />;
  } else if (type === 'cash') {
    bg = '#21B573';
    icon = <Ionicons name="cash" size={size * 0.56} color="#FFFFFF" />;
  } else if (type === 'debit' || type === 'credit') {
    bg = bank?.color ?? '#475569';
    const mark = bankId ? BANK_MARKS[bankId] : undefined;
    icon = mark ? (
      <Svg width={size * 0.64} height={size * 0.64} viewBox="0 0 1024 1024">
        <G transform="matrix(1,0,0,-1,0,896)">
          <Path d={mark} fill="#FFFFFF" />
        </G>
      </Svg>
    ) : (
      <MaterialCommunityIcons name="bank" size={size * 0.56} color="#FFFFFF" />
    );
  } else {
    bg = '#6C7A89';
    icon = <Ionicons name="wallet" size={size * 0.54} color="#FFFFFF" />;
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {icon}
    </View>
  );
}
