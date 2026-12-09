/**
 * Small building blocks for the designed screens (docs/design/DESIGN.md). Every value comes from
 * theme.ts; screens do not hard-code colours, sizes or radii.
 */
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  type TextProps,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { icons } from '../icons';
import { colors, radius, size, space, type } from '../theme';

export type TypeStyle = keyof typeof type;

/** Text in one of the design's type styles. Mono styles are decorative upper case: pass `a11y`. */
export function T({
  v = 'body',
  color = colors.text,
  style,
  a11y,
  children,
  ...rest
}: TextProps & {
  v?: TypeStyle;
  color?: string;
  a11y?: string;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text
      {...rest}
      accessibilityLabel={a11y ?? rest.accessibilityLabel}
      style={[type[v] as TextStyle, { color }, style]}
    >
      {children}
    </Text>
  );
}

export function Icon({
  name,
  color = colors.text,
  s = size.icon,
}: {
  name: keyof typeof icons;
  color?: string;
  s?: number;
}) {
  return (
    <Svg width={s} height={s} viewBox="0 0 24 24" fill="none" accessible={false}>
      {icons[name]!.map((shape, i) => {
        const common = {
          stroke: color,
          strokeWidth: size.iconStroke,
          strokeLinecap: 'round' as const,
          strokeLinejoin: 'round' as const,
          fill: 'none',
        };
        if (shape.type === 'path') return <Path key={i} {...common} d={shape.d} />;
        if (shape.type === 'circle')
          return <Circle key={i} {...common} cx={shape.cx} cy={shape.cy} r={shape.r} />;
        return (
          <Rect
            key={i}
            {...common}
            x={shape.x}
            y={shape.y}
            width={shape.width}
            height={shape.height}
            rx={shape.rx}
          />
        );
      })}
    </Svg>
  );
}

/** Ink page with safe-area padding at the top (and bottom unless a tab bar handles it). */
export function Screen({
  children,
  bottom = true,
  bg = colors.ink,
}: {
  children: ReactNode;
  bottom?: boolean;
  bg?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: bg,
        paddingTop: insets.top,
        paddingBottom: bottom ? insets.bottom : 0,
      }}
    >
      {children}
    </View>
  );
}

/** Cover art from the catalogue, or a panel square with the music icon. */
export function Cover({
  url,
  s,
  r = radius.cover,
}: {
  url?: string | null;
  s: number;
  r?: number;
}) {
  if (url)
    return (
      <Image
        source={{ uri: url }}
        style={{ width: s, height: s, borderRadius: r, backgroundColor: colors.panel }}
        contentFit="cover"
        accessible={false}
      />
    );
  return (
    <View
      style={{
        width: s,
        height: s,
        borderRadius: r,
        backgroundColor: colors.panel,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {s >= 32 ? (
        <Icon name="music" color={colors.textMuted} s={Math.min(size.icon, s / 2)} />
      ) : null}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  large,
  inverted,
  icon,
}: {
  label: string;
  onPress(): void;
  disabled?: boolean;
  large?: boolean;
  /** On the lime In sync screen: ink fill, echo text. */
  inverted?: boolean;
  icon?: keyof typeof icons;
}) {
  const fg = inverted ? colors.echo : colors.onEcho;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.primary,
        {
          height: large ? size.buttonHeightLarge : size.buttonHeight,
          backgroundColor: inverted ? colors.ink : colors.echo,
          opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon ? <Icon name={icon} color={fg} /> : null}
      <T v="button" color={fg}>
        {label}
      </T>
    </Pressable>
  );
}

/** A plain text button, 44 high. */
export function TextButton({
  label,
  onPress,
  color = colors.text,
  disabled,
}: {
  label: string;
  onPress(): void;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.textButton, (pressed || disabled) && { opacity: 0.6 }]}
    >
      <T v="bodyStrong" color={color} style={{ fontSize: 16 }}>
        {label}
      </T>
    </Pressable>
  );
}

export function IconButton({
  name,
  label,
  onPress,
  bg = colors.panel,
  color = colors.text,
}: {
  name: keyof typeof icons;
  label: string;
  onPress(): void;
  bg?: string;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [s.iconButton, { backgroundColor: bg, opacity: pressed ? 0.7 : 1 }]}
    >
      <Icon name={name} color={color} s={size.iconSmall} />
    </Pressable>
  );
}

/** Equal buttons in a row; the selected one has an echo border and text. */
export function Segments<K extends string | number | null>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { key: K; label: string; a11y?: string }[];
  value: K;
  onChange(k: K): void;
  label: string;
}) {
  return (
    <View style={s.segments} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={String(o.key)}
            accessibilityRole="radio"
            accessibilityLabel={o.a11y ?? o.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={[s.segment, { borderColor: on ? colors.echo : colors.line }]}
          >
            <T v="bodyStrong" color={on ? colors.echo : colors.text}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

/** A notice the screen must show (error states are not designed yet: plain, from the tokens). */
export function Notice({
  text,
  action,
  onAction,
  tone = 'signal',
}: {
  text: string;
  action?: string;
  onAction?(): void;
  tone?: 'signal' | 'echo';
}) {
  const c = tone === 'signal' ? colors.signal : colors.echo;
  return (
    <View style={[s.notice, { borderColor: c }]} accessibilityRole="alert">
      <Icon name="info" color={c} />
      <View style={{ flex: 1, gap: space.sm }}>
        <T v="body">{text}</T>
        {action && onAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action}
            onPress={onAction}
            style={s.noticeAction}
          >
            <T v="bodyStrong" color={c}>
              {action}
            </T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Mono section label, decorative upper case. */
export function Label({
  children,
  color = colors.textMuted,
}: {
  children: string;
  color?: string;
}) {
  return (
    <T v="monoLabel" color={color} style={{ fontSize: 12 }} a11y={children.toLowerCase()}>
      {children}
    </T>
  );
}

const s = StyleSheet.create({
  primary: {
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: space.lg,
  },
  textButton: { minHeight: size.touchTarget, alignItems: 'center', justifyContent: 'center' },
  iconButton: {
    width: size.touchTarget,
    height: size.touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segments: { flexDirection: 'row', gap: space.sm },
  segment: {
    flex: 1,
    minHeight: size.buttonHeight,
    borderRadius: radius.button,
    borderWidth: 1.5,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xs,
  },
  card: { backgroundColor: colors.panel, borderRadius: radius.card, padding: space.md },
  notice: {
    flexDirection: 'row',
    gap: space.md,
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1.5,
    alignItems: 'flex-start',
  },
  noticeAction: { minHeight: size.touchTarget, justifyContent: 'center', alignSelf: 'flex-start' },
});
