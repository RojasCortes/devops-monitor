import type { OnceUIStyleConfig } from '@once-ui-system/core'

export const style: OnceUIStyleConfig = {
  // Keep "system" here: any other value locks the theme and disables the switch.
  theme: 'system',
  // Made to stay open on a screen all day. Anyone can still choose the light theme.
  defaultTheme: 'dark',
  neutral: 'slate',
  brand: 'cyan',
  accent: 'cyan',
  solid: 'color',
  solidStyle: 'flat',
  border: 'sharp',
  surface: 'filled',
  transition: 'all',
  density: 'compact',
  tint: 'brand',
}
