import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs } from 'expo-router';
import { FloatingMiniPlayer } from '@/components/FloatingMiniPlayer';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { useTabBarHeight } from '@/hooks/useBottomInset';
import { usePlayerStore } from '@/store/playerStore';

export default function TabsLayout() {
  const accentKey = usePlayerStore((s) => s.accentKey);
  const accent = ACCENT_PRESETS[accentKey];
  const tabBarHeight = useTabBarHeight();

  return (
    <View style={styles.root}>
      <Tabs
        screenLayout={({ children }) => (
          <View style={styles.sceneWrap}>
            {children}
            {/* Render bottom fade scrim inside each scene so it sits below the floating tab bar */}
            <LinearGradient
              pointerEvents="none"
              colors={['transparent', 'rgba(6, 7, 12, 0.88)', COLORS.bg]}
              locations={[0, 0.45, 1]}
              style={[styles.bottomScrim, { height: tabBarHeight + 22 }]}
            />
          </View>
        )}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: accent.primary,
          tabBarInactiveTintColor: COLORS.textMuted,
          tabBarLabelStyle: {
            fontSize: 10.5,
            fontWeight: '700',
            marginBottom: 4,
          },
          tabBarStyle: {
            position: 'absolute',
            left: 12,
            right: 12,
            bottom: Math.max(tabBarHeight - 64, 10),
            height: 62,
            borderRadius: 999,
            borderTopWidth: 0,
            borderWidth: 1,
            borderColor: 'rgba(255, 255, 255, 0.20)',
            backgroundColor: Platform.OS === 'ios' ? 'transparent' : 'rgba(10, 12, 20, 0.86)',
            overflow: 'hidden',
            elevation: 16,
            paddingTop: 5,
            paddingBottom: 5,
          },
          tabBarBackground: () => (
            <BlurView
              intensity={Platform.OS === 'ios' ? 68 : 74}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
          ),
        }}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'home' : 'home-outline'} size={20} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="browse"
          options={{
            title: 'Explore',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'compass' : 'compass-outline'} size={21} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="radio"
          options={{
            title: 'Radio',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'radio' : 'radio-outline'} size={20} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="library"
          options={{
            title: 'Library',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'library' : 'library-outline'} size={20} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="search"
          options={{
            title: 'Search',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'search' : 'search-outline'} size={20} color={color} />
            ),
          }}
        />
      </Tabs>

      <FloatingMiniPlayer bottomOffset={tabBarHeight + 16} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  sceneWrap: {
    flex: 1,
  },
  bottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
});
