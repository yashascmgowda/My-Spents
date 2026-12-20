import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [visible, setVisible] = useState(false);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((nextOptions) => {
    return new Promise<boolean>((resolve) => {
      // If an older dialog is still open, treat it as cancelled.
      resolverRef.current?.(false);
      resolverRef.current = resolve;
      setOptions(nextOptions);
      setVisible(true);
    });
  }, []);

  const close = useCallback((result: boolean) => {
    setVisible(false);
    const resolver = resolverRef.current;
    resolverRef.current = null;
    resolver?.(result);
  }, []);

  const value = useMemo(() => confirm, [confirm]);
  const destructive = options?.destructive !== false;

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => close(false)} statusBarTranslucent>
        <View style={[styles.root, { backgroundColor: colors.overlay }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => close(false)} accessibilityLabel="Close dialog" />
          <View style={[styles.dialog, { backgroundColor: colors.surface, shadowColor: colors.shadow }]}>
            <View
              style={[
                styles.iconWrap,
                { backgroundColor: destructive ? colors.dangerSoft : colors.primarySoft },
              ]}
            >
              <Ionicons
                name={destructive ? 'trash-outline' : 'help-circle-outline'}
                size={24}
                color={destructive ? colors.danger : colors.primary}
              />
            </View>
            <AppText variant="h3" center style={{ marginTop: 14 }}>
              {options?.title ?? ''}
            </AppText>
            {options?.message ? (
              <AppText variant="small" color={colors.textSecondary} center style={{ marginTop: 8, lineHeight: 20 }}>
                {options.message}
              </AppText>
            ) : null}
            <View style={styles.actions}>
              <Button
                label={options?.cancelLabel ?? 'Cancel'}
                onPress={() => close(false)}
                variant="outline"
                size="md"
                style={{ flex: 1 }}
              />
              <Button
                label={options?.confirmLabel ?? 'Confirm'}
                onPress={() => close(true)}
                variant={destructive ? 'danger' : 'primary'}
                size="md"
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error('useConfirm must be used inside ConfirmProvider');
  return context;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
    width: '100%',
  },
});
