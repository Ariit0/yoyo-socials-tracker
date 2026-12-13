import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';
import { color } from '../../styles/tokens';
import { orderLabel } from '../../utils/drinkOrderStatus';
import { DrinkOrder, DrinkOrderStatus } from '../../types';

interface DrinkPrepListProps {
  orders: DrinkOrder[];
  /** Drink names by SocialDrink.id; removed menu drinks fall back to "Removed drink". */
  drinkNames: Map<string, string>;
  loading: boolean;
  updatingId: string | null;
  onSetPrepared: (order: DrinkOrder, prepared: boolean) => void;
}

const muted: React.CSSProperties = { color: color.textSecondary, fontSize: '0.85rem' };
// .typography--span would otherwise override the icon's size and the button's colour.
const iconStyle: React.CSSProperties = { fontSize: '22px', color: 'inherit', lineHeight: 1 };

/** Drinks that still need making: open and paid orders (cancelled / refunded ones are skipped). */
const LIVE: readonly DrinkOrderStatus[] = [DrinkOrderStatus.tab, DrinkOrderStatus.unpaid, DrinkOrderStatus.paid];

function orderedAt(order: DrinkOrder): string {
  return new Date(order.createdUTC).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
}

/**
 * The drink maker's queue: what to make (oldest first, with a tally for batching) and what's
 * done. Ticking is separate from payment.
 */
const DrinkPrepList: React.FC<DrinkPrepListProps> = ({ orders, drinkNames, loading, updatingId, onSetPrepared }) => {
  const live = orders.filter((o) => LIVE.includes(o.status));
  const toMake = live.filter((o) => !o.preparedUTC).sort((a, b) => a.createdUTC.localeCompare(b.createdUTC));
  const done = live
    .filter((o) => o.preparedUTC)
    .sort((a, b) => (b.preparedUTC ?? '').localeCompare(a.preparedUTC ?? ''));

  // Same drink + toppings together, so they can be made in one go.
  const tally = new Map<string, number>();
  for (const order of toMake) {
    const label = orderLabel(order, drinkNames);
    tally.set(label, (tally.get(label) ?? 0) + order.qty);
  }
  const cups = toMake.reduce((sum, o) => sum + o.qty, 0);

  const row = (order: DrinkOrder, isDone: boolean) => (
    <Box
      key={order.id}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.6rem',
        padding: '0.5rem 0',
        borderTop: `1px solid ${color.borderSecondary}`,
        opacity: isDone ? 0.6 : 1,
      }}
    >
      <Button
        variant="icon"
        title={isDone ? 'Mark not made' : 'Mark made'}
        aria-label={isDone ? 'Mark not made' : 'Mark made'}
        className={isDone ? 'is-success' : ''}
        disabled={updatingId === order.id}
        onClick={() => onSetPrepared(order, !isDone)}
      >
        <Typography variant="span" className="material-symbols-outlined" style={iconStyle}>
          {isDone ? 'check_box' : 'check_box_outline_blank'}
        </Typography>
      </Button>
      <Box style={{ flex: '1 1 auto' }}>
        <Typography
          variant="span"
          style={{ display: 'block', fontWeight: 700, textDecoration: isDone ? 'line-through' : 'none' }}
        >
          {order.qty} × {orderLabel(order, drinkNames)}
        </Typography>
        {order.note && (
          <Typography variant="span" style={{ ...muted, display: 'block', fontStyle: 'italic', marginTop: '0.2rem' }}>
            “{order.note}”
          </Typography>
        )}
        <Typography variant="span" style={{ ...muted, display: 'block', marginTop: '0.2rem' }}>
          for {order.attendeeName} · ordered {orderedAt(order)}
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box>
      <Typography variant="h3" spacing="xs" style={{ fontSize: '1.05rem' }}>
        To make ({cups} {cups === 1 ? 'drink' : 'drinks'})
      </Typography>
      <Typography spacing="sm" style={muted}>
        Oldest first. Tick each one once it's made; this doesn't affect payment.
      </Typography>

      {loading ? (
        <Typography style={muted}>Loading orders…</Typography>
      ) : (
        <>
          {tally.size > 0 && (
            <Box style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
              {[...tally.entries()]
                .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
                .map(([label, qty]) => (
                  <Box key={label} variant="stat" style={{ padding: '0.35rem 0.65rem' }}>
                    <Typography variant="span" style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      {qty} × {label}
                    </Typography>
                  </Box>
                ))}
            </Box>
          )}

          {toMake.length === 0 ? (
            <Typography style={{ ...muted, padding: '0.5rem 0' }}>
              {done.length > 0 ? 'All caught up.' : 'No drinks to make yet.'}
            </Typography>
          ) : (
            toMake.map((order) => row(order, false))
          )}

          {done.length > 0 && (
            <Box style={{ marginTop: '1rem' }}>
              <Typography variant="h4" spacing="xs" style={{ fontSize: '0.95rem', color: color.textSecondary }}>
                Done ({done.length})
              </Typography>
              {done.map((order) => row(order, true))}
            </Box>
          )}
        </>
      )}
    </Box>
  );
};

export default DrinkPrepList;
