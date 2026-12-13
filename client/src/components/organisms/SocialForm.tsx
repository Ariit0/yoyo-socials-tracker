import React, { useMemo, useState } from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import CheckboxGroup from '../atoms/CheckboxGroup';
import TextArea from '../atoms/TextArea';
import Typography from '../atoms/Typography';
import { setError } from '../../contexts/ErrorStore';
import { CreateSocialInput, PricingMode } from '../../types';
import { DEFAULT_CURRENCY, formatMinor, majorToMinor } from '../../utils/money';

interface SocialFormProps {
  onCreateSocial: (payload: CreateSocialInput) => Promise<void>;
}

/** Socials are AUD-only for now; prices are typed in dollars and sent as cents. */
const CURRENCY = DEFAULT_CURRENCY;
const toMinor = (major: number | '') => majorToMinor(major || 0, CURRENCY);
const money = (minor: number) => formatMinor(minor, CURRENCY);

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

const SocialForm: React.FC<SocialFormProps> = ({ onCreateSocial }) => {
  const [name, setName] = useState('');
  const [date, setDate] = useState(todayDateString);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [note, setNote] = useState('');
  const [courtCostPerHour, setCourtCostPerHour] = useState<number | ''>(30);
  const [durationHours, setDurationHours] = useState<number | ''>(2);
  const [tubesCostPerSession, setTubesCostPerSession] = useState<number | ''>(35);
  const [tubesUsed, setTubesUsed] = useState<number | ''>(1);
  const [pricingMode, setPricingMode] = useState<PricingMode>('distributed');
  const [fixedPrice, setFixedPrice] = useState<number | ''>(15);
  const [expectedHeadcount, setExpectedHeadcount] = useState<number | ''>(10);
  const [headcountLimit, setHeadcountLimit] = useState<number | ''>('');
  // Kept between socials: organisers who want the default drinks usually want them every time.
  const [addDefaultDrinks, setAddDefaultDrinks] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const notify = (message: string) => {
    setError(message);
  };

  const preview = useMemo(() => {
    // Same maths as the server's cost calculator, in minor units.
    const courtCost = Math.round(toMinor(courtCostPerHour) * (durationHours || 0));
    const tubesCost = Math.round(toMinor(tubesCostPerSession) * (tubesUsed || 0));
    const totalCost = courtCost + tubesCost;

    const headcount = expectedHeadcount || 0;
    const revenue = toMinor(fixedPrice) * headcount;
    const expectedProfit = revenue - totalCost;

    return {
      courtCost,
      tubesCost,
      totalCost,
      revenue,
      expectedProfit,
    };
  }, [
    courtCostPerHour,
    durationHours,
    fixedPrice,
    expectedHeadcount,
    pricingMode,
    tubesCostPerSession,
    tubesUsed,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      await onCreateSocial({
        name: name.trim() || 'Badminton Social',
        date,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
        note: note.trim() || undefined,
        courtCostPerHourMinor: toMinor(courtCostPerHour),
        tubesCostPerSessionMinor: toMinor(tubesCostPerSession),
        tubesUsed: tubesUsed || 0,
        durationHours: durationHours || 0,
        pricingMode,
        fixedPriceMinor: pricingMode === 'fixed' ? toMinor(fixedPrice) : undefined,
        headcountLimit: headcountLimit || undefined,
        addDefaultDrinks,
      });
      setName('');
      setNote('');
      setCourtCostPerHour(30);
      setDurationHours(2);
      setTubesCostPerSession(35);
      setTubesUsed(1);
      setPricingMode('distributed');
      setFixedPrice(10);
      setExpectedHeadcount(10);
      setHeadcountLimit('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add social');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Box variant="card">
        <Typography variant="h2">New Badminton Social</Typography>

        <div className="form-grid">
        <div className="form-field">
          <label htmlFor="social-name">Session Name</label>
          <input
            id="social-name"
            type="text"
            placeholder="e.g. Friday Night Social"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="social-date">Date</label>
          <input
            id="social-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="social-start-time">Start time</label>
          <input
            id="social-start-time"
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="social-end-time">End time</label>
          <input
            id="social-end-time"
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
          />
        </div>

        <div className="form-field full">
          <label htmlFor="social-note">Note (optional)</label>
          <TextArea
            id="social-note"
            rows={2}
            placeholder="e.g. Court 3 & 4, PayID 04xx xxx xxx"
            value={note}
            onChange={setNote}
          />
        </div>

        <div className="form-field">
          <label htmlFor="court-rate">Court Hire ($/hr)</label>
          <input
            id="court-rate"
            type="number"
            value={courtCostPerHour}
            onChange={(e) => setCourtCostPerHour(e.target.value === '' ? '' : Number(e.target.value))}
            required
            step="0.01"
          />
        </div>

        <div className="form-field">
          <label htmlFor="duration-hours">Hours</label>
          <input
            id="duration-hours"
            type="number"
            value={durationHours}
            onChange={(e) => setDurationHours(e.target.value === '' ? '' : Number(e.target.value))}
            required
            step="0.5"
          />
        </div>

        <div className="form-field">
          <label htmlFor="tube-cost">Cost per Tube ($)</label>
          <input
            id="tube-cost"
            type="number"
            value={tubesCostPerSession}
            onChange={(e) => setTubesCostPerSession(e.target.value === '' ? '' : Number(e.target.value))}
            required
            step="0.01"
          />
        </div>

        <div className="form-field">
          <label htmlFor="tubes-used">Tubes Used</label>
          <input
            id="tubes-used"
            type="number"
            value={tubesUsed}
            onChange={(e) => setTubesUsed(e.target.value === '' ? '' : Number(e.target.value))}
            required
            step="0.5"
          />
        </div>

        <div className="form-field full">
          <label>Pricing Option</label>
          <div className="pricing-toggle">
            <button
              type="button"
              className={`pricing-option ${pricingMode === 'distributed' ? 'active' : ''}`}
              onClick={() => setPricingMode('distributed')}
            >
              Distributed Cost
            </button>
            <button
              type="button"
              className={`pricing-option ${pricingMode === 'fixed' ? 'active' : ''}`}
              onClick={() => setPricingMode('fixed')}
            >
              Fixed Price
            </button>
          </div>
        </div>

        {pricingMode === 'fixed' && (
          <div className="form-field">
            <label htmlFor="fixed-price">Fixed Price per Person ($)</label>
            <input
              id="fixed-price"
              type="number"
              value={fixedPrice}
              onChange={(e) => setFixedPrice(e.target.value === '' ? '' : Number(e.target.value))}
              required
              step="0.01"
            />
          </div>
        )}

        {pricingMode === 'fixed' && (
          <div className="form-field">
            <label htmlFor="expected-headcount">Expected Headcount</label>
            <input
              id="expected-headcount"
              type="number"
              value={expectedHeadcount}
              onChange={(e) => setExpectedHeadcount(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))}
              min={0}
              step={1}
            />
          </div>
        )}

        <div className="form-field">
          <label htmlFor="headcount-limit">Headcount Limit (optional)</label>
          <input
            id="headcount-limit"
            type="number"
            value={headcountLimit}
            onChange={(e) => setHeadcountLimit(e.target.value === '' ? '' : Math.max(1, Number(e.target.value)))}
            min={1}
            step={1}
            placeholder="No limit"
          />
        </div>
      </div>

      <CheckboxGroup
        className="form-checkbox"
        options={[{ value: 'defaults', label: 'Add default drinks to the menu (starred in the drink catalog)' }]}
        values={addDefaultDrinks ? ['defaults'] : []}
        onChange={(values) => setAddDefaultDrinks(values.includes('defaults'))}
      />

      <Box variant="preview">
        <div className="preview-formula">
          Formula: {money(toMinor(courtCostPerHour))} × {durationHours || 0}h +{' '}
          {money(toMinor(tubesCostPerSession))} × {tubesUsed || 0}
        </div>
        <div className="preview-row">
          <span>Total Session Cost</span>
          <strong>
            {money(preview.totalCost)} ({money(preview.courtCost)} court +{' '}
            {money(preview.tubesCost)} tubes)
          </strong>
        </div>
        <div className="preview-row">
          <span>Cost per Person</span>
          <strong>
            {pricingMode === 'fixed'
              ? money(toMinor(fixedPrice))
              : 'Add attendees after creating'}
          </strong>
        </div>

        {pricingMode === 'fixed' && (
          <>
            <div className="preview-row">
              <span>Expected Revenue ({expectedHeadcount || 0} × {money(toMinor(fixedPrice))})</span>
              <strong>{money(preview.revenue)}</strong>
            </div>
            <div className="preview-row">
              <span>Expected Profit</span>
              <strong
                style={{
                  color: preview.expectedProfit >= 0 ? '#059669' : '#dc2626',
                }}
              >
                {money(preview.expectedProfit)}
              </strong>
            </div>
          </>
        )}
      </Box>

      <Button variant="primary" fullWidth loading={submitting} type="submit">
        {submitting ? 'Creating...' : 'Create Social'}
      </Button>
      </Box>
    </form>
  );
};

export default SocialForm;
