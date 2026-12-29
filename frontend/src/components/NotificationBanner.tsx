import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Platform } from 'react-native';
import { CheckCircle2, AlertTriangle, OctagonAlert, Info, X } from 'lucide-react-native';
import { useStore } from '../store/useStore';

export const NotificationBanner: React.FC = () => {
  const { activeNotification, dismissNotification } = useStore();
  const slideAnim = React.useRef(new Animated.Value(-120)).current;

  useEffect(() => {
    if (activeNotification) {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 4,
      }).start();

      const timer = setTimeout(() => {
        dismiss();
      }, 8000);
      return () => clearTimeout(timer);
    } else {
      slideAnim.setValue(-120);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNotification]);

  const dismiss = () => {
    Animated.timing(slideAnim, {
      toValue: -120,
      duration: 220,
      useNativeDriver: true,
    }).start(() => dismissNotification());
  };

  if (!activeNotification) return null;

  const type = activeNotification.type;
  const isSuccess = type === 'success';
  const isWarning = type === 'warning';
  const isAlert = type === 'alert';

  const accentColor = isAlert
    ? '#EF4444'
    : isWarning
    ? '#F59E0B'
    : isSuccess
    ? '#B0DA30'
    : '#60A5FA';

  const bgColor = isAlert
    ? '#26090C'
    : isWarning
    ? '#1F1707'
    : isSuccess
    ? '#121C09'
    : '#121926';

  const actionTextColor = isAlert ? '#FFFFFF' : '#121212';

  const renderIcon = () => {
    if (isAlert) return <OctagonAlert color={accentColor} size={20} strokeWidth={2.4} />;
    if (isWarning) return <AlertTriangle color={accentColor} size={20} strokeWidth={2.4} />;
    if (isSuccess) return <CheckCircle2 color={accentColor} size={20} strokeWidth={2.4} />;
    return <Info color={accentColor} size={20} strokeWidth={2.4} />;
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateY: slideAnim }],
          backgroundColor: bgColor,
          borderColor: accentColor,
          shadowColor: accentColor,
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={dismiss}
        style={styles.content}
        accessibilityRole="alert"
        accessibilityLabel={`${activeNotification.title}. ${activeNotification.message}`}
      >
        <View style={styles.iconContainer}>{renderIcon()}</View>

        <View style={styles.textContainer}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: accentColor }]} numberOfLines={1}>
              {activeNotification.title}
            </Text>
            <Text style={styles.timeText}>{activeNotification.timestamp}</Text>
          </View>
          <Text style={styles.message}>{activeNotification.message}</Text>

          {activeNotification.actionText && (
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: isAlert ? '#DC2626' : accentColor }]}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={activeNotification.actionText}
              onPress={() => {
                const action = activeNotification.onAction;
                dismiss();
                if (action) action();
              }}
            >
              <Text style={[styles.actionBtnText, { color: actionTextColor }]}>
                {activeNotification.actionText}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          onPress={dismiss}
          style={styles.closeBtn}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
        >
          <X color="#A1A1AA" size={16} strokeWidth={2.5} />
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: Platform.OS === 'web' ? 16 : 54,
    left: 16,
    right: 16,
    zIndex: 9999,
    borderWidth: 1.5,
    borderRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 10,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
  },
  iconContainer: {
    marginRight: 11,
    marginTop: 1,
  },
  textContainer: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  title: {
    flex: 1,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    fontFamily: Platform.select({ ios: 'System', android: 'sans-serif', default: 'sans-serif' }),
  },
  timeText: {
    color: '#A1A1AA',
    fontSize: 10,
    fontFamily: Platform.select({ web: '"Space Mono", monospace', default: 'Space Mono' }),
  },
  message: {
    color: '#E4E4E7',
    fontSize: 12,
    lineHeight: 17,
  },
  closeBtn: {
    padding: 4,
    marginLeft: 6,
  },
  actionBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 5,
  },
  actionBtnText: {
    fontSize: 10,
    fontWeight: Platform.select({ web: '900', default: undefined }),
    letterSpacing: 0.8,
    fontFamily: Platform.select({ web: '"Space Mono", monospace', default: 'Space Mono' }),
  },
});
