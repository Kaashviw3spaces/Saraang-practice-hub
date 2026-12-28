import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';

interface SkeletonCardProps {
  lines?: number;
  height?: number;
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({ lines = 3, height = 118 }) => {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.9,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View style={[styles.card, { minHeight: height, opacity: pulse }]}>
      <View style={styles.headerRow}>
        <View style={styles.barTitle} />
        <View style={styles.barBadge} />
      </View>
      <View style={styles.body}>
        {Array.from({ length: lines }).map((_, i) => (
          <View
            key={i}
            style={[styles.barLine, i === lines - 1 && { width: '55%' }]}
          />
        ))}
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#15151A',
    borderWidth: 1.5,
    borderColor: '#262635',
    borderRadius: 10,
    padding: 16,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  barTitle: {
    height: 16,
    width: '48%',
    borderRadius: 4,
    backgroundColor: '#2A2A36',
  },
  barBadge: {
    height: 18,
    width: 72,
    borderRadius: 9,
    backgroundColor: '#24242F',
  },
  body: {
    gap: 8,
  },
  barLine: {
    height: 10,
    width: '85%',
    borderRadius: 4,
    backgroundColor: '#20202A',
  },
});
