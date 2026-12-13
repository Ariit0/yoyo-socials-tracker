import React from 'react';
import Badge from '../atoms/Badge';
import Box from '../atoms/Box';
import Typography from '../atoms/Typography';
import { color } from '../../styles/tokens';
import { formatMinor } from '../../utils/money';
import { AttendeeBreakdown, BreakdownTotals } from '../../utils/costBreakdown';
import { isOpenOrder, orderLabel, orderTotalMinor } from '../../utils/drinkOrderStatus';

interface AttendeeCostBreakdownProps {
  rows: AttendeeBreakdown[];
  totals: BreakdownTotals;
  currency: string;
  /** Social + drinks can only be added up when both are AUD (court money is float AUD). */
  combined: boolean;
  /** List each attendee's drink orders under their row. */
  showOrders?: boolean;
  /** Drink names for legacy orders without a name snapshot. */
  drinkNames?: Map<string, string>;
  /** Hide the totals row (e.g. a player's own group of one). */
  showTotals?: boolean;
}

const muted: React.CSSProperties = { color: color.textSecondary, fontSize: '0.8rem' };
const COLUMNS = 'minmax(7rem, 2fr) repeat(4, minmax(4.5rem, 1fr))';
const cell: React.CSSProperties = { textAlign: 'right' };

const Money: React.FC<{ minor: number | null; currency: string; dash?: string }> = ({ minor, currency, dash = '—' }) => (
  <Typography variant="span">{minor === null ? dash : formatMinor(minor, currency)}</Typography>
);

/**
 * Per-attendee cost breakdown: social (court) cost and drinks side by side — they can be paid
 * to different people — with the combined total and what's still owed.
 */
const AttendeeCostBreakdown: React.FC<AttendeeCostBreakdownProps> = ({
  rows,
  totals,
  currency,
  combined,
  showOrders = false,
  drinkNames,
  showTotals = true,
}) => {
  const grid: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: COLUMNS,
    gap: '0.5rem',
    alignItems: 'baseline',
    padding: '0.45rem 0',
    borderBottom: `1px solid ${color.borderSecondary}`,
  };

  return (
    <Box style={{ overflowX: 'auto' }}>
      <Box style={{ ...grid, fontWeight: 600, fontSize: '0.85rem', color: color.textSecondary }}>
        <Typography variant="span">Attendee</Typography>
        <Typography variant="span" style={cell}>Social cost</Typography>
        <Typography variant="span" style={cell}>Drinks</Typography>
        <Typography variant="span" style={cell}>Total</Typography>
        <Typography variant="span" style={cell}>Still owed</Typography>
      </Box>

      {rows.map((row) => (
        <Box key={row.id} style={grid}>
          <Typography variant="span" style={{ fontWeight: 600 }}>
            {row.name}
            {row.removed && <Typography variant="span" style={muted}> (removed)</Typography>}
          </Typography>
          <Box style={cell}>
            {row.socialMinor === null ? (
              <Typography variant="span" style={muted}>{row.removed ? '—' : 'Waitlisted'}</Typography>
            ) : (
              <>
                <Money minor={row.socialMinor} currency="AUD" />{' '}
                <Badge variant={row.socialPaid ? 'success' : 'danger'}>{row.socialPaid ? 'Paid' : 'Owes'}</Badge>
              </>
            )}
          </Box>
          <Box style={cell}>
            <Money minor={row.drinksMinor} currency={currency} />
            {row.drinksMinor > 0 && (
              <Typography variant="span" style={{ ...muted, display: 'block' }}>
                {row.drinksOwedMinor === 0 ? 'paid' : `${formatMinor(row.drinksOwedMinor, currency)} owed`}
              </Typography>
            )}
          </Box>
          <Box style={{ ...cell, fontWeight: 600 }}>
            <Money minor={row.totalMinor} currency={currency} dash="n/a" />
          </Box>
          <Box style={{ ...cell, color: (row.owedMinor ?? 0) > 0 ? color.danger : color.success }}>
            <Money minor={row.owedMinor} currency={currency} dash="n/a" />
          </Box>
          {showOrders && row.orders.length > 0 && (
            <Box style={{ gridColumn: '1 / -1', paddingLeft: '0.75rem' }}>
              {row.orders.map((order) => (
                <Typography
                  key={order.id}
                  variant="span"
                  style={{
                    ...muted,
                    display: 'block',
                    textDecoration: isOpenOrder(order.status) || order.status === 'paid' ? 'none' : 'line-through',
                  }}
                >
                  {order.qty} × {orderLabel(order, drinkNames)} · {formatMinor(orderTotalMinor(order), order.currency)} ·{' '}
                  {order.status === 'paid' ? 'paid' : isOpenOrder(order.status) ? 'owed' : order.status}
                </Typography>
              ))}
            </Box>
          )}
        </Box>
      ))}

      {showTotals && rows.length > 1 && (
        <Box style={{ ...grid, fontWeight: 700, borderBottom: 'none' }}>
          <Typography variant="span">Total</Typography>
          <Box style={cell}>
            <Money minor={totals.socialMinor} currency="AUD" />
            <Typography variant="span" style={{ ...muted, display: 'block', fontWeight: 400 }}>
              {formatMinor(totals.socialOwedMinor, 'AUD')} owed
            </Typography>
          </Box>
          <Box style={cell}>
            <Money minor={totals.drinksMinor} currency={currency} />
            <Typography variant="span" style={{ ...muted, display: 'block', fontWeight: 400 }}>
              {formatMinor(totals.drinksOwedMinor, currency)} owed
            </Typography>
          </Box>
          <Box style={cell}><Money minor={totals.totalMinor} currency={currency} dash="n/a" /></Box>
          <Box style={cell}><Money minor={totals.owedMinor} currency={currency} dash="n/a" /></Box>
        </Box>
      )}

      {!combined && (
        <Typography style={{ ...muted, marginTop: '0.5rem' }}>
          Social costs are in AUD and drinks in {currency}, so they aren't added together.
        </Typography>
      )}
    </Box>
  );
};

export default AttendeeCostBreakdown;
