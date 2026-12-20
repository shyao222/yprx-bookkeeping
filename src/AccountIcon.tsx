import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, ImageSourcePropType, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { BANK_MARKS } from './bankMarks';
import { bankById } from './banks';
import { AccountType } from './types';

/**
 * 余额宝 / 余利宝 / 小荷包 / 蚂蚁财富 / 微信零钱通 / 腾讯理财通 / QQ钱包 /
 * 抖音钱包 / 多多钱包：从参考图里裁出的品牌图标（圆形透明底）。
 */
const PRODUCT_ICONS: Partial<Record<AccountType, ImageSourcePropType>> = {
  yuebao: require('../assets/account-icons/yuebao.png'),
  yulibao: require('../assets/account-icons/yulibao.png'),
  xiaohebao: require('../assets/account-icons/xiaohebao.png'),
  mayi: require('../assets/account-icons/mayi.png'),
  wechat_lqt: require('../assets/account-icons/wechat_lqt.png'),
  tencent_lct: require('../assets/account-icons/tencent_lct.png'),
  qq: require('../assets/account-icons/qq.png'),
  douyin: require('../assets/account-icons/douyin.png'),
  pdd: require('../assets/account-icons/pdd.png'),
};

/**
 * 账户头像：
 * - 余额宝等理财 / 钱包产品：真实产品标识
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
  const product = PRODUCT_ICONS[type];
  if (product) {
    return (
      <Image
        source={product}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        resizeMode="cover"
      />
    );
  }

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
    const mark = bankId ? BANK_MARKS[bankId] : undefined;
    if (mark && bank) {
      bg = bank.color;
      icon = (
        <Svg width={size * 0.64} height={size * 0.64} viewBox="0 0 1024 1024">
          <G transform="matrix(1,0,0,-1,0,896)">
            <Path d={mark} fill="#FFFFFF" />
          </G>
        </Svg>
      );
    } else {
      // 还没选银行时用一张通用卡片图标（银行图标网格里选中银行后会换成该行标识）
      bg = bank?.color ?? (type === 'debit' ? '#F0B429' : '#8B6CFF');
      icon = <Ionicons name="card" size={size * 0.56} color="#FFFFFF" />;
    }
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
