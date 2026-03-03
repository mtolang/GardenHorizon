import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, Animated } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const fadeAnim = useState(() => new Animated.Value(1))[0];

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }).start(async () => {
        setReady(true);
        await SplashScreen.hideAsync();
      });
    }, 1800);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      </Stack>

      {!ready && (
        <Animated.View style={[st.overlay, { opacity: fadeAnim }]}>
          <Image
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            source={require('../assets/images/garden cal log.png')}
            style={st.logo}
            resizeMode="contain"
          />
          <Text style={st.title}>Ulysses</Text>
          <Text style={st.sub}>GH CALCULATOR</Text>
        </Animated.View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#f0faf0',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  logo: {
    width: 160,
    height: 160,
    marginBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: '#2e7d32',
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  sub: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4a6e4b',
    letterSpacing: 4,
  },
});
