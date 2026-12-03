import { View, type StyleProp, type ViewStyle } from 'react-native';
import { LinkButton, buttonLook } from './Button.native';
import { pageList, type PaginationProps } from './Pagination.types';
import { Select } from './Select';
import { Text } from './native/Text';
import { maxScale, useTheme } from './native/theme';

// Native Pagination with the web's props (Pagination.tsx). Each page is a LinkButton to
// hrefFor(offset), so it navigates through the app's Navigator with { scroll: false }
// (Expo Router: the list screen is replaced in place). Phone: Previous · Page 5 · Next.
// Tablet (theme.wide): the range, page numbers and the per-page select, like the desktop.
export { pageList };
export type { PaginationProps };

const keep = { scroll: false } as const;

export function Pagination({
  offset,
  size,
  total,
  hrefFor,
  labels = ['Previous', 'Next'],
  numbered = true,
  sizes,
  onSizeChange,
  'aria-label': ariaLabel = 'Pages',
  style,
}: PaginationProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const prev = offset > 0;
  const next = offset + size < total;
  const page = Math.floor(offset / size) + 1;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = buttonLook(t, 'secondary');
  return (
    <View accessibilityLabel={ariaLabel} style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 }, style]}>
      {t.wide && total > 0 && (
        <Text token="small" tone="muted" num>
          {`${(offset + 1).toLocaleString('en-US')}–${Math.min(offset + size, total).toLocaleString('en-US')} of ${total.toLocaleString('en-US')}`}
        </Text>
      )}
      <View style={{ flex: t.wide ? undefined : 1, marginLeft: t.wide ? 'auto' : undefined, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <LinkButton href={prev ? hrefFor(Math.max(0, offset - size)) : undefined} isDisabled={!prev} routerOptions={keep}>
          {labels[0]}
        </LinkButton>
        {t.wide && numbered && total > size
          ? pageList(page, pages).map((p, i) =>
              p === 0 ? (
                <Text key={`gap${i}`} tone="muted" hidden style={{ paddingHorizontal: 4 }}>
                  …
                </Text>
              ) : p === page ? (
                <View
                  key={p}
                  accessible
                  accessibilityLabel={`Page ${p}, current page`}
                  accessibilityState={{ selected: true }}
                  style={[current.box, { minWidth: 44, paddingHorizontal: 12, borderColor: t.colors.accent, backgroundColor: t.colors.accentSoft }]}
                >
                  <Text token="control" weight={600} tone="accent" num maxFontSizeMultiplier={maxScale.control}>
                    {p}
                  </Text>
                </View>
              ) : (
                <LinkButton key={p} href={hrefFor((p - 1) * size)} routerOptions={keep} aria-label={`Page ${p}`} style={{ minWidth: 44, paddingHorizontal: 12, borderColor: t.colors.border }}>
                  {p}
                </LinkButton>
              ),
            )
          : null}
        {!t.wide && (
          <Text token="control" tone="muted" num style={{ flex: 1, textAlign: 'center' }} maxFontSizeMultiplier={maxScale.control}>
            {total > size ? `Page ${page}` : ''}
          </Text>
        )}
        <LinkButton href={next ? hrefFor(offset + size) : undefined} isDisabled={!next} routerOptions={keep}>
          {labels[1]}
        </LinkButton>
      </View>
      {t.wide && sizes && onSizeChange && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text token="control" tone="muted">
            Per page
          </Text>
          <Select aria-label="Results per page" options={sizes.map((n) => ({ id: String(n), label: String(n) }))} value={String(size)} onChange={(v) => onSizeChange(Number(v))} />
        </View>
      )}
    </View>
  );
}
