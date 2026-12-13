import React, { useState } from 'react';
import Badge from '../atoms/Badge';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import CheckboxGroup from '../atoms/CheckboxGroup';
import Input from '../atoms/Input';
import RadioSelect from '../atoms/RadioSelect';
import Select from '../atoms/Select';
import Typography from '../atoms/Typography';
import { formatMinor } from '../../utils/money';
import { isOpenOrder, ORDER_STATUS_LABEL, orderLabel, orderTotalMinor } from '../../utils/drinkOrderStatus';
import { DrinkOrder, SocialDrink } from '../../types';

export interface OrderingPerson {
  id: string; // Payment.id
  name: string;
  waitlisted: boolean;
}

export interface PublicOrderValues {
  attendeeId: string;
  drinkId: string;
  toppingIds: string[];
  qty: number;
  status: 'tab' | 'unpaid';
  note?: string;
}

interface PublicDrinkOrderProps {
  currency: string;
  menu: SocialDrink[];
  /** The visitor's own registration group. Empty = not registered on this device. */
  people: OrderingPerson[];
  orders: DrinkOrder[];
  closed: boolean; // the social's date has passed
  placing: boolean;
  cancellingId: string | null;
  onOrder: (values: PublicOrderValues) => Promise<boolean>;
  onCancel: (order: DrinkOrder) => void;
}

const PAYMENT_OPTIONS = [
  { label: 'Add to my tab', value: 'tab' },
  { label: 'Pay at the session', value: 'unpaid' },
];
const MAX_NOTE = 200;
const muted: React.CSSProperties = { color: 'var(--color-text-secondary)', fontSize: '0.85rem' };

function isPaymentMode(value: string): value is 'tab' | 'unpaid' {
  return value === 'tab' || value === 'unpaid';
}

const PublicDrinkOrder: React.FC<PublicDrinkOrderProps> = ({
  currency,
  menu,
  people,
  orders,
  closed,
  placing,
  cancellingId,
  onOrder,
  onCancel,
}) => {
  const canOrderFor = people.filter((p) => !p.waitlisted);
  const [personId, setPersonId] = useState('');
  const [drinkId, setDrinkId] = useState('');
  const [toppingIds, setToppingIds] = useState<string[]>([]);
  const [qty, setQty] = useState('1');
  const [payment, setPayment] = useState<'tab' | 'unpaid'>('tab');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const byName = (a: SocialDrink, b: SocialDrink) => a.name.localeCompare(b.name);
  const drinkItems = menu.filter((d) => d.kind === 'drink').sort(byName);
  const toppingItems = menu.filter((d) => d.kind === 'topping').sort(byName);
  const selectedDrink = drinkItems.find((d) => d.id === drinkId);
  const unitMinor =
    (selectedDrink?.priceMinor ?? 0) +
    toppingItems.filter((t) => toppingIds.includes(t.id)).reduce((sum, t) => sum + t.priceMinor, 0);
  const qtyNumber = Number(qty);
  // Default to the only person when there's just one.
  const selectedPerson = canOrderFor.length === 1 ? canOrderFor[0].id : personId;
  const drinkNames = new Map(menu.map((d) => [d.id, d.name]));
  // Cancelled orders are left out: nothing to pay and nothing left to do with them.
  const shownOrders = orders.filter((o) => o.status !== 'cancelled');
  const owed = shownOrders.filter((o) => isOpenOrder(o.status)).reduce((sum, o) => sum + orderTotalMinor(o), 0);
  const names = new Map(people.map((p) => [p.id, p.name]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const count = Number(qty);
    if (!selectedPerson) return setProblem('Choose who the drink is for');
    if (!drinkId) return setProblem('Choose a drink');
    if (!Number.isInteger(count) || count < 1 || count > 20) return setProblem('Quantity must be 1–20');
    if (note.length > MAX_NOTE) return setProblem(`Notes are limited to ${MAX_NOTE} characters`);
    setProblem(null);
    const trimmedNote = note.trim();
    const ok = await onOrder({
      attendeeId: selectedPerson,
      drinkId,
      toppingIds,
      qty: count,
      status: payment,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });
    if (ok) {
      setDrinkId('');
      setToppingIds([]);
      setQty('1');
      setNote('');
    }
  };

  // The form's drink dropdown and topping checkboxes already list everything with prices, so
  // the menu list is only shown when there's no form (not registered, closed, waitlisted).
  const canOrder = !closed && people.length > 0 && canOrderFor.length > 0 && drinkItems.length > 0;

  return (
    <Box>
      <Typography variant="h3" spacing="xs" style={{ fontSize: '1rem' }}>Drinks</Typography>

      {!canOrder && (
        <Box style={{ marginBottom: '0.75rem' }}>
          {drinkItems.map((drink) => (
            <Box key={drink.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.2rem 0' }}>
              <Typography variant="span">{drink.name}</Typography>
              <Typography variant="span">{formatMinor(drink.priceMinor, drink.currency)}</Typography>
            </Box>
          ))}
          {toppingItems.length > 0 && (
            <>
              <Typography variant="span" style={{ ...muted, display: 'block', marginTop: '0.4rem' }}>
                Toppings (add to any drink)
              </Typography>
              {toppingItems.map((topping) => (
                <Box key={topping.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.15rem 0 0.15rem 0.75rem' }}>
                  <Typography variant="span" style={muted}>{topping.name}</Typography>
                  <Typography variant="span" style={muted}>+{formatMinor(topping.priceMinor, topping.currency)}</Typography>
                </Box>
              ))}
            </>
          )}
        </Box>
      )}

      {closed ? (
        <Typography style={muted}>Drink ordering is closed for this session.</Typography>
      ) : people.length === 0 ? (
        <Typography style={muted}>
          Register to order drinks. Already registered? Open your private link on this device.
        </Typography>
      ) : canOrderFor.length === 0 ? (
        <Typography style={muted}>Drinks can be ordered once you're off the waitlist.</Typography>
      ) : drinkItems.length === 0 ? (
        <Typography style={muted}>No drinks to order yet.</Typography>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)}>
          <Box style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {canOrderFor.length > 1 && (
              <Box>
                <label htmlFor="order-for" className="field-label">Ordering for</label>
                <Select
                  id="order-for"
                  placeholder="Choose a person…"
                  value={personId}
                  onChange={setPersonId}
                  options={canOrderFor.map((p) => ({ value: p.id, label: p.name }))}
                />
              </Box>
            )}
            <Box style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <Box style={{ flex: '3 1 12rem' }}>
                <label htmlFor="order-drink" className="field-label">Drink</label>
                <Select
                  id="order-drink"
                  placeholder="Choose a drink…"
                  value={drinkId}
                  onChange={setDrinkId}
                  options={drinkItems.map((d) => ({
                    value: d.id,
                    label: `${d.name} — ${formatMinor(d.priceMinor, d.currency)}`,
                  }))}
                />
              </Box>
              <Box style={{ flex: '1 1 4rem' }}>
                <label htmlFor="order-qty" className="field-label">Qty</label>
                <Input id="order-qty" type="number" value={qty} onChange={setQty} required />
              </Box>
            </Box>
            {toppingItems.length > 0 && (
              <Box>
                <Typography variant="span" className="field-label" style={{ marginBottom: '0.35rem' }}>
                  Toppings (optional, per drink)
                </Typography>
                <CheckboxGroup
                  className="order-toppings"
                  options={toppingItems.map((t) => ({
                    value: t.id,
                    label: `${t.name} +${formatMinor(t.priceMinor, t.currency)}`,
                  }))}
                  values={toppingIds}
                  onChange={setToppingIds}
                />
              </Box>
            )}
            {selectedDrink && Number.isInteger(qtyNumber) && qtyNumber >= 1 && (
              <Typography variant="span" style={{ fontWeight: 600 }}>
                {qtyNumber > 1
                  ? `${qtyNumber} × ${formatMinor(unitMinor, currency)} = ${formatMinor(qtyNumber * unitMinor, currency)}`
                  : formatMinor(unitMinor, currency)}
              </Typography>
            )}
            <Box>
              <label htmlFor="order-note" className="field-label">Note (optional)</label>
              <Input id="order-note" value={note} onChange={setNote} placeholder="e.g. less sugar" />
            </Box>
            <Box>
              <Typography variant="span" className="field-label" style={{ marginBottom: '0.35rem' }}>
                Payment
              </Typography>
              <RadioSelect
                className="order-payment"
                options={PAYMENT_OPTIONS}
                value={payment}
                onChange={(v) => isPaymentMode(v) && setPayment(v)}
              />
            </Box>
            <Box style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="primary" type="submit" loading={placing} disabled={placing}>
                Order
              </Button>
            </Box>
            {problem && <Typography variant="span" style={{ color: 'var(--color-danger)', fontSize: '0.85rem' }}>{problem}</Typography>}
          </Box>
        </form>
      )}

      {shownOrders.length > 0 && (
        <Box style={{ marginTop: '1rem' }}>
          <Typography variant="h4" spacing="xs" style={{ fontSize: '0.95rem' }}>
            Your orders{owed > 0 ? ` · ${formatMinor(owed, currency)} to pay` : ''}
          </Typography>
          {[...shownOrders]
            .sort((a, b) => a.createdUTC.localeCompare(b.createdUTC))
            .map((order) => (
              <Box
                key={order.id}
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', padding: '0.25rem 0' }}
              >
                <Typography variant="span" style={{ flex: '1 1 10rem' }}>
                  {order.qty} × {orderLabel(order, drinkNames)}
                  {people.length > 1 && (
                    <Typography variant="span" style={muted}> for {names.get(order.attendeeId) ?? order.attendeeName}</Typography>
                  )}
                  {order.note && (
                    <Typography variant="span" style={{ ...muted, display: 'block', marginTop: '0.2rem', fontStyle: 'italic' }}>
                      “{order.note}”
                    </Typography>
                  )}
                </Typography>
                <Badge variant={order.status === 'paid' ? 'success' : isOpenOrder(order.status) ? 'info' : 'danger'}>
                  {ORDER_STATUS_LABEL[order.status]}
                </Badge>
                <Typography variant="span">{formatMinor(orderTotalMinor(order), order.currency)}</Typography>
                {order.preparedUTC && (
                  <Badge variant="success">Made</Badge>
                )}
                {isOpenOrder(order.status) && !closed && !order.preparedUTC && (
                  <Button
                    variant="icon"
                    title="Cancel order"
                    aria-label="Cancel order"
                    disabled={cancellingId === order.id}
                    onClick={() => onCancel(order)}
                  >
                    <Typography variant="span" className="material-symbols-outlined" style={{ fontSize: '20px', color: 'inherit', lineHeight: 1 }}>
                      close
                    </Typography>
                  </Button>
                )}
              </Box>
            ))}
        </Box>
      )}
    </Box>
  );
};

export default PublicDrinkOrder;
