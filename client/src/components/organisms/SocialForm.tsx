import React, { useMemo, useState } from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import TextArea from '../atoms/TextArea';
import Typography from '../atoms/Typography';
import { setError } from '../../contexts/ErrorStore';
import { PricingMode } from '../../types';
import { formatCurrency, roundCurrency } from '../../utils/format';

interface SocialFormProps {
  onCreateSocial: (payload: {
    name: string;
    date: string;
    startTime?: string;
    endTime?: string;
    note?: string;
    courtCostPerHour: number;
    tubesCostPerSession: number;
    tubesUsed: number;
    durationHours: number;
    pricingMode: PricingMode;
    fixedPrice?: number;
    headcountLimit?: number;
  }) => Promise<void>;
}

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
  const [submitting, setSubmitting] = useState(false);

  const notify = (message: string) => {
    setError(message);
  };

  const preview = useMemo(() => {
    const courtCost = roundCurrency((courtCostPerHour || 0) * (durationHours || 0));
    const tubesCost = roundCurrency((tubesCostPerSession || 0) * (tubesUsed || 0));
    const totalCost = roundCurrency(courtCost + tubesCost);

    const headcount = expectedHeadcount || 0;
    const revenue = roundCurrency((fixedPrice || 0) * headcount);
    const expectedProfit = roundCurrency(revenue - totalCost);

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
        courtCostPerHour: courtCostPerHour || 0,
        tubesCostPerSession: tubesCostPerSession || 0,
        tubesUsed: tubesUsed || 0,
        durationHours: durationHours || 0,
        pricingMode,
        fixedPrice: pricingMode === 'fixed' ? (fixedPrice || 0) : undefined,
        headcountLimit: headcountLimit || undefined,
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

      <Box variant="preview">
        <div className="preview-formula">
          Formula: {formatCurrency(courtCostPerHour || 0)} × {durationHours || 0}h +{' '}
          {formatCurrency(tubesCostPerSession || 0)} × {tubesUsed || 0}
        </div>
        <div className="preview-row">
          <span>Total Session Cost</span>
          <strong>
            {formatCurrency(preview.totalCost)} ({formatCurrency(preview.courtCost)} court +{' '}
            {formatCurrency(preview.tubesCost)} tubes)
          </strong>
        </div>
        <div className="preview-row">
          <span>Cost per Person</span>
          <strong>
            {pricingMode === 'fixed'
              ? formatCurrency(fixedPrice || 0)
              : 'Add attendees after creating'}
          </strong>
        </div>

        {pricingMode === 'fixed' && (
          <>
            <div className="preview-row">
              <span>Expected Revenue ({expectedHeadcount || 0} × {formatCurrency(fixedPrice || 0)})</span>
              <strong>{formatCurrency(preview.revenue)}</strong>
            </div>
            <div className="preview-row">
              <span>Expected Profit</span>
              <strong
                style={{
                  color: preview.expectedProfit >= 0 ? '#059669' : '#dc2626',
                }}
              >
                {formatCurrency(preview.expectedProfit)}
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
