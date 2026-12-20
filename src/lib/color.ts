export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').trim();
  const match = /^#?([0-9a-fA-F]{6})$/.exec(clean);
  const safeAlpha = Math.min(1, Math.max(0, Number.isFinite(alpha) ? alpha : 1));
  if (!match) return `rgba(109, 40, 217, ${safeAlpha})`;
  const value = match[1];
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
}

export function isHexColor(value: string | null | undefined): boolean {
  return !!value && /^#[0-9a-fA-F]{6}$/.test(value);
}
