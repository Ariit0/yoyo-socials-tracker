import React from 'react';
import Badge from '../atoms/Badge';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';
import { color } from '../../styles/tokens';
import { formatMinor } from '../../utils/money';
import {
  isOpenOrder,
  ORDER_STATUS_LABEL,
  orderLabel,
  orderTotalMinor,
  organiserTransitions,
  unpaidStatusFor,
} from '../../utils/drinkOrderStatus';
import { DrinkOrder, DrinkOrderStatus } from '../../types';

interface DrinkOrderListProps {
  orders: DrinkOrder[];
  /** Drink names by SocialDrink.id; removed menu drinks fall back to "Removed drink". */
  drinkNames: Map<string, string>;
  currency: string;
  loading: boolean;
  updatingId: string | null;
  onSetStatus: (order: DrinkOrder, status: DrinkOrderStatus) => void;
  /** Settle every open order of one attendee at once (drinks are paid separately from the social). */
  onMarkAllPaid: (attendeeName: string, openOrders: DrinkOrder[]) => void;
}

type BadgeVariant = 'success' | 'danger' | 'warning' | 'info';

const STATUS_BADGE: Record<DrinkOrderStatus, BadgeVariant> = {
  tab: 'info',
  unpaid: 'warning',
  paid: 'success',
  refunded: 'danger',
  cancelled: 'danger',
};


const muted: React.CSSProperties = { color: color.textSecondary, fontSize: '0.85rem' };

function sumMinor(orders: DrinkOrder[]): number {
  return orders.reduce((total, o) => total + orderTotalMinor(o), 0);
}

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <Box variant="stat" style={{ flex: '1 1 7rem', padding: '0.6rem 0.8rem' }}>
    <Typography variant="span" style={{ ...muted, display: 'block' }}>{label}</Typography>
    <Typography variant="span" style={{ fontWeight: 700, fontSize: '1.05rem' }}>{value}</Typography>
  </Box>
);

/** Organiser view of one social's drink payments: totals, then orders grouped by attendee. */
const DrinkOrderList: React.FC<DrinkOrderListProps> = ({
  orders: allOrders,
  drinkNames,
  currency,
  loading,
  updatingId,
  onSetStatus,
  onMarkAllPaid,
}) => {
  // Cancelled orders are hidden (undo is offered as a toast right after cancelling).
  const orders = allOrders.filter((o) => o.status !== DrinkOrderStatus.cancelled);
  const byStatus = (statuses: DrinkOrderStatus[]) => orders.filter((o) => statuses.includes(o.status));
  const tab = byStatus([DrinkOrderStatus.tab]);
  const unpaid = byStatus([DrinkOrderStatus.unpaid]);
  const paid = byStatus([DrinkOrderStatus.paid]);

  const groups = new Map<string, { name: string; orders: DrinkOrder[] }>();
  for (const order of [...orders].sort((a, b) => a.createdUTC.localeCompare(b.createdUTC))) {
    const group = groups.get(order.attendeeId) ?? { name: order.attendeeName, orders: [] };
    group.orders.push(order);
    groups.set(order.attendeeId, group);
  }
  const sortedGroups = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Box>
      <Typography variant="h3" spacing="xs" style={{ fontSize: '1.05rem' }}>
        Drink payments ({orders.length} orders)
      </Typography>
      <Typography spacing="sm" style={muted}>
        Tracked separately from social cost.
      </Typography>

      <Box style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
        <Stat label={`On tab (${tab.length})`} value={formatMinor(sumMinor(tab), currency)} />
        <Stat label={`Pay in person (${unpaid.length})`} value={formatMinor(sumMinor(unpaid), currency)} />
        <Stat label={`Paid (${paid.length})`} value={formatMinor(sumMinor(paid), currency)} />
      </Box>

      {loading ? (
        <Typography style={muted}>Loading orders…</Typography>
      ) : orders.length === 0 ? (
        <Typography style={muted}>No drink orders yet.</Typography>
      ) : (
        sortedGroups.map((group, index) => {
          const open = group.orders.filter((o) => isOpenOrder(o.status));
          return (
            <Box
              key={group.name + group.orders[0].attendeeId}
              // A line between people so each person's orders read as one block.
              style={{
                padding: '0.6rem 0',
                borderTop: index > 0 ? `1px solid ${color.borderSecondary}` : 'none',
              }}
            >
              <Box style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                <Typography variant="h4" spacing="none" style={{ fontSize: '0.95rem', fontWeight: 700, flex: '1 1 auto' }}>
                  {group.name}
                  <Typography variant="span" style={{ ...muted, fontWeight: 400 }}>
                    {open.length > 0 ? ` · owes ${formatMinor(sumMinor(open), currency)}` : ' · drinks settled'}
                  </Typography>
                </Typography>
                {open.length > 1 && (
                  <Button size="sm" variant="primary" onClick={() => onMarkAllPaid(group.name, open)} disabled={updatingId !== null}>
                    Mark all paid
                  </Button>
                )}
              </Box>
              {group.orders.map((order) => {
                const settled = !isOpenOrder(order.status);
                return (
                  <Box
                    key={order.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.6rem',
                      flexWrap: 'wrap',
                      padding: '0.3rem 0',
                      opacity: order.status === DrinkOrderStatus.refunded ? 0.6 : 1,
                    }}
                  >
                    <Typography variant="span" style={{ flex: '1 1 12rem' }}>
                      {order.qty} × {orderLabel(order, drinkNames)}
                      {order.note && <Typography variant="span" style={muted}> — “{order.note}”</Typography>}
                    </Typography>
                    <Badge variant={STATUS_BADGE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</Badge>
                    <Typography
                      variant="span"
                      style={{ minWidth: '4.5rem', textAlign: 'right', textDecoration: settled && order.status !== DrinkOrderStatus.paid ? 'line-through' : 'none' }}
                    >
                      {formatMinor(orderTotalMinor(order), order.currency)}
                    </Typography>
                    {(isOpenOrder(order.status) || order.status === DrinkOrderStatus.paid) && (
                      <Button
                        variant="icon"
                        title={order.status === DrinkOrderStatus.paid ? 'Mark unpaid' : 'Mark paid'}
                        className={order.status === DrinkOrderStatus.paid ? 'is-success' : ''}
                        disabled={updatingId === order.id}
                        onClick={() =>
                          onSetStatus(order, order.status === DrinkOrderStatus.paid ? unpaidStatusFor(order) : DrinkOrderStatus.paid)
                        }
                      >
                        <Typography
                          variant="span"
                          className="material-symbols-outlined"
                          // .typography--span would otherwise override the icon's size and the toggle's colour.
                          style={{ fontSize: '20px', color: 'inherit', lineHeight: 1 }}
                        >
                          {order.status === DrinkOrderStatus.paid ? 'check_circle' : 'radio_button_unchecked'}
                        </Typography>
                      </Button>
                    )}
                    {/* Paid orders can be refunded, open ones cancelled: never both on one row. */}
                    {organiserTransitions(order.status).includes(DrinkOrderStatus.refunded) && (
                      <Button
                        variant="icon"
                        title="Refund"
                        aria-label="Refund order"
                        disabled={updatingId === order.id}
                        onClick={() => onSetStatus(order, DrinkOrderStatus.refunded)}
                      >
                        <Typography variant="span" className="material-symbols-outlined" style={{ fontSize: '20px', color: 'inherit', lineHeight: 1 }}>
                          currency_exchange
                        </Typography>
                      </Button>
                    )}
                    {organiserTransitions(order.status).includes(DrinkOrderStatus.cancelled) && (
                      <Button
                        variant="icon"
                        title="Cancel order"
                        aria-label="Cancel order"
                        disabled={updatingId === order.id}
                        onClick={() => onSetStatus(order, DrinkOrderStatus.cancelled)}
                      >
                        <Typography variant="span" className="material-symbols-outlined" style={{ fontSize: '20px', color: 'inherit', lineHeight: 1 }}>
                          close
                        </Typography>
                      </Button>
                    )}
                  </Box>
                );
              })}
            </Box>
          );
        })
      )}
    </Box>
  );
};

export default DrinkOrderList;
