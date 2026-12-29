import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from 'react-native';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected startup error.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Unhandled app error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.container}>
          <View style={styles.card}>
            <Text style={styles.tag}>SAARANG PRACTICE HUB</Text>
            <Text style={styles.title}>Something went wrong</Text>
            <Text style={styles.message}>{this.state.message}</Text>
            <TouchableOpacity
              style={styles.button}
              onPress={() => this.setState({ hasError: false, message: '' })}
            >
              <Text style={styles.buttonText}>TRY AGAIN</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F0F13',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#16161D',
    borderWidth: 1,
    borderColor: '#7D1D22',
    borderRadius: 12,
    padding: 24,
  },
  tag: {
    color: '#B0DA30',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  title: {
    color: '#F6F2EB',
    fontSize: 22,
    fontWeight: '900',
    marginBottom: 10,
  },
  message: {
    color: '#C4BEB2',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 18,
  },
  button: {
    backgroundColor: '#B0DA30',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonText: {
    color: '#121212',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1,
  },
});
