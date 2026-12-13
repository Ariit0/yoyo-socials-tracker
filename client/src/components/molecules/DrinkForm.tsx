import React, { useState } from 'react';
import Button from '../atoms/Button';
import Input from '../atoms/Input';
import RadioSelect from '../atoms/RadioSelect';
import Box from '../atoms/Box';
import Typography from '../atoms/Typography';
import { color } from '../../styles/tokens';
import { minorToInput, parseMajorToMinor } from '../../utils/money';
import { DrinkKind } from '../../types';

export interface DrinkFormValues {
  name: string;
  priceMinor: number;
  kind: DrinkKind;
  currency: string;
}

interface DrinkFormProps {
  /** Currency the price is entered in; editable when `currencyEditable` (catalog drinks). */
  currency: string;
  currencyEditable?: boolean;
  initial?: { name: string; priceMinor: number; kind: DrinkKind };
  submitLabel: string;
  busy?: boolean;
  /** Resolve true on success: the form clears (or the caller closes it). */
  onSubmit: (values: DrinkFormValues) => Promise<boolean>;
  onCancel?: () => void;
  /** Distinguishes several forms on one page (radio group names, input ids). */
  idPrefix: string;
}

const KIND_OPTIONS = [
  { label: 'Drink', value: 'drink' },
  { label: 'Topping', value: 'topping' },
];

function isDrinkKind(value: string): value is DrinkKind {
  return value === 'drink' || value === 'topping';
}

const DrinkForm: React.FC<DrinkFormProps> = ({
  currency: initialCurrency,
  currencyEditable = false,
  initial,
  submitLabel,
  busy = false,
  onSubmit,
  onCancel,
  idPrefix,
}) => {
  const [name, setName] = useState(initial?.name ?? '');
  const [currency, setCurrency] = useState(initialCurrency);
  const [price, setPrice] = useState(initial ? minorToInput(initial.priceMinor, initialCurrency) : '');
  const [kind, setKind] = useState<DrinkKind>(initial?.kind ?? 'drink');
  const [problem, setProblem] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const code = currency.trim().toUpperCase();
    if (!trimmed) return setProblem('Enter a name');
    if (!/^[A-Z]{3}$/.test(code)) return setProblem('Currency must be a 3-letter code, e.g. AUD');
    let priceMinor: number | null;
    try {
      priceMinor = parseMajorToMinor(price, code);
    } catch {
      return setProblem(`Unknown currency ${code}`);
    }
    if (priceMinor === null) return setProblem('Enter a valid price, e.g. 6.50');
    setProblem(null);
    const ok = await onSubmit({ name: trimmed, priceMinor, kind, currency: code });
    if (ok && !initial) {
      setName('');
      setPrice('');
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)}>
      <Box style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end' }}>
        <Box style={{ flex: '2 1 10rem' }}>
          <label htmlFor={`${idPrefix}-name`}>Name</label>
          <Input id={`${idPrefix}-name`} value={name} onChange={setName} placeholder="e.g. Brown sugar milk tea" required />
        </Box>
        <Box style={{ flex: '1 1 6rem' }}>
          <label htmlFor={`${idPrefix}-price`}>Price{currencyEditable ? '' : ` (${currency})`}</label>
          <Input id={`${idPrefix}-price`} value={price} onChange={setPrice} placeholder="6.50" required />
        </Box>
        {currencyEditable && (
          <Box style={{ flex: '0 1 5rem' }}>
            <label htmlFor={`${idPrefix}-currency`}>Currency</label>
            <Input id={`${idPrefix}-currency`} value={currency} onChange={(v) => setCurrency(v.toUpperCase())} required />
          </Box>
        )}
        <RadioSelect
          className={`${idPrefix}-kind`}
          options={KIND_OPTIONS}
          value={kind}
          onChange={(v) => isDrinkKind(v) && setKind(v)}
        />
        <Box style={{ display: 'flex', gap: '0.5rem' }}>
          <Button variant="primary" type="submit" loading={busy} disabled={busy}>
            {submitLabel}
          </Button>
          {onCancel && (
            <Button variant="secondary" type="button" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          )}
        </Box>
      </Box>
      {problem && (
        <Typography variant="span" style={{ color: color.danger, fontSize: '0.85rem' }}>
          {problem}
        </Typography>
      )}
    </form>
  );
};

export default DrinkForm;
