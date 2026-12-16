import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

const BRAND_ICON = require('../../assets/images/icon.png');

export function BrandMark({ size = 32 }: { size?: number }) {
  const radius = Math.round(size * 0.28);
  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
      ]}
    >
      <Image
        source={BRAND_ICON}
        style={{ width: size, height: size, borderRadius: radius }}
        resizeMode="cover"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: '#0E1018',
  },
});
