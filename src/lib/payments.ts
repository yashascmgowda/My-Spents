import type { Ionicons } from '@expo/vector-icons';
import type { PaymentMethod } from './types';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export const PAYMENT_ICON_MAP: Record<PaymentMethod, IoniconName> = {
  Cash: 'cash-outline',
  UPI: 'phone-portrait-outline',
  'Credit Card': 'card-outline',
  'Debit Card': 'card-outline',
  'Net Banking': 'globe-outline',
  'Bank Transfer': 'swap-horizontal-outline',
  Other: 'ellipsis-horizontal-outline',
};

export const PAYMENT_METHOD_OPTIONS: { value: PaymentMethod; label: string; icon: IoniconName; caption: string }[] = [
  { value: 'Cash', label: 'Cash', icon: 'cash-outline', caption: 'Notes and coins' },
  { value: 'UPI', label: 'UPI', icon: 'phone-portrait-outline', caption: 'UPI apps' },
  { value: 'Credit Card', label: 'Credit Card', icon: 'card-outline', caption: 'Credit' },
  { value: 'Debit Card', label: 'Debit Card', icon: 'card-outline', caption: 'Debit' },
  { value: 'Net Banking', label: 'Net Banking', icon: 'globe-outline', caption: 'Online banking' },
  { value: 'Bank Transfer', label: 'Bank Transfer', icon: 'swap-horizontal-outline', caption: 'NEFT, IMPS, wire' },
  { value: 'Other', label: 'Other', icon: 'ellipsis-horizontal-outline', caption: 'Any other method' },
];

export function paymentMethodIcon(method: PaymentMethod | string | null | undefined): IoniconName {
  if (method && method in PAYMENT_ICON_MAP) {
    return PAYMENT_ICON_MAP[method as PaymentMethod];
  }
  return 'card-outline';
}
