import React, { useMemo, useState } from 'react';
import { PricingMode } from '../types';
import { formatCurrency, roundCurrency } from '../utils/format';

interface SocialFormProps {
  onCreateSocial: (payload: {
    name: string;
    date: string;
    note?: string;
    courtCostPerHour: number;
    tubesCostPerSession: number;
    tubesUsed: number;
    durationHours: number;
    pricingMode: PricingMode;
    fixedPrice?: number;
    participantNames: string[];
  }) => Promise<void>;
}

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

const SocialForm: React.FC<SocialFormProps> = ({ onCreateSocial }) => {
  const [name, setName] = useState('');
  const [date, setDate] = useState(todayDateString);
  const [note, setNote] = useState('');
  const [courtCostPerHour, setCourtCostPerHour] = useState(30);
  const [durationHours, setDurationHours] = useState(2);
  const [tubesCostPerSession, setTubesCostPerSession] = useState(35);
  const [tubesUsed, setTubesUsed] = useState(1);
  const [pricingMode, setPricingMode] = useState<PricingMode>('distributed');
  const [fixedPrice, setFixedPrice] = useState(15);
  const [attendeeName, setAttendeeName] = useState('');
  const [attendees, setAttendees] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => {
    const count = attendees.length;
    const courtCost = roundCurrency(courtCostPerHour * durationHours);
    const tubesCost = roundCurrency(tubesCostPerSession * tubesUsed);
    const totalCost = roundCurrency(courtCost + tubesCost);
    const distributedCost = count > 0 ? roundCurrency(totalCost / count) : 0;
    const chargePerPerson = pricingMode === 'fixed' ? roundCurrency(fixedPrice) : distributedCost;
    const projectedRevenue =
      pricingMode === 'fixed' ? roundCurrency(fixedPrice * count) : count > 0 ? totalCost : 0;
    const potentialProfit =
      pricingMode === 'fixed' ? roundCurrency(projectedRevenue - totalCost) : 0;

    return {
      count,
      courtCost,
      tubesCost,
      totalCost,
      distributedCost,
      chargePerPerson,
      projectedRevenue,
      potentialProfit,
    };
  }, [
    attendees.length,
    courtCostPerHour,
    durationHours,
    fixedPrice,
    pricingMode,
    tubesCostPerSession,
    tubesUsed,
  ]);

  const handleAddAttendee = () => {
    const trimmed = attendeeName.trim();
    if (!trimmed) return;
    if (attendees.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      setError(`${trimmed} is already in the attendee list`);
      return;
    }
    setError(null);
    setAttendees((prev) => [...prev, trimmed]);
    setAttendeeName('');
  };

  const handleRemoveAttendee = (nameToRemove: string) => {
    setAttendees((prev) => prev.filter((a) => a !== nameToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await onCreateSocial({
        name: name.trim() || 'Badminton Social',
        date,
        note: note.trim() || undefined,
        courtCostPerHour,
        tubesCostPerSession,
        tubesUsed,
        durationHours,
        pricingMode,
        fixedPrice: pricingMode === 'fixed' ? fixedPrice : undefined,
        participantNames: attendees,
      });
      setName('');
      setNote('');
      setAttendeeName('');
      setAttendees([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add social');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h2>New Badminton Social</h2>
      {error && <div className="error-banner">{error}</div>}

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

        <div className="form-field full">
          <label htmlFor="social-note">Note (optional)</label>
          <textarea
            id="social-note"
            rows={2}
            placeholder="e.g. Court 3 & 4, PayID 04xx xxx xxx"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="court-rate">Court Hire ($/hr)</label>
          <input
            id="court-rate"
            type="number"
            value={courtCostPerHour}
            onChange={(e) => setCourtCostPerHour(Math.max(0, Number(e.target.value)))}
            required
            min={0}
            step="0.01"
          />
        </div>

        <div className="form-field">
          <label htmlFor="duration-hours">Hours</label>
          <input
            id="duration-hours"
            type="number"
            value={durationHours}
            onChange={(e) => setDurationHours(Math.max(0.5, Number(e.target.value)))}
            required
            min={0.5}
            step="0.5"
          />
        </div>

        <div className="form-field">
          <label htmlFor="tube-cost">Cost per Tube ($)</label>
          <input
            id="tube-cost"
            type="number"
            value={tubesCostPerSession}
            onChange={(e) => setTubesCostPerSession(Math.max(0, Number(e.target.value)))}
            required
            min={0}
            step="0.01"
          />
        </div>

        <div className="form-field">
          <label htmlFor="tubes-used">Tubes Used</label>
          <input
            id="tubes-used"
            type="number"
            value={tubesUsed}
            onChange={(e) => setTubesUsed(Math.max(0, Number(e.target.value)))}
            required
            min={0}
            step="0.5"
          />
        </div>

        <div className="form-field full">
          <label>Pricing Option</label>
          <div className="pricing-toggle">
            <label className={`pricing-option ${pricingMode === 'distributed' ? 'active' : ''}`}>
              <input
                type="radio"
                name="pricingMode"
                value="distributed"
                checked={pricingMode === 'distributed'}
                onChange={() => setPricingMode('distributed')}
              />
              Distributed Cost
            </label>
            <label className={`pricing-option ${pricingMode === 'fixed' ? 'active' : ''}`}>
              <input
                type="radio"
                name="pricingMode"
                value="fixed"
                checked={pricingMode === 'fixed'}
                onChange={() => setPricingMode('fixed')}
              />
              Fixed Price
            </label>
          </div>
        </div>

        {pricingMode === 'fixed' && (
          <div className="form-field full">
            <label htmlFor="fixed-price">Fixed Price per Person ($)</label>
            <input
              id="fixed-price"
              type="number"
              value={fixedPrice}
              onChange={(e) => setFixedPrice(Math.max(0, Number(e.target.value)))}
              required
              min={0}
              step="0.01"
            />
          </div>
        )}

        <div className="form-field full">
          <label htmlFor="attendee-name-input">
            Attendees ({attendees.length} — enter a name to add)
          </label>
          <div className="attendee-input-row">
            <input
              id="attendee-name-input"
              type="text"
              placeholder="Enter attendee name"
              value={attendeeName}
              onChange={(e) => setAttendeeName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddAttendee();
                }
              }}
            />
            <button
              type="button"
              onClick={handleAddAttendee}
              disabled={!attendeeName.trim()}
            >
              Add Attendee
            </button>
          </div>
          {attendees.length > 0 && (
            <div className="chip-list">
              {attendees.map((person) => (
                <span className="chip" key={person}>
                  {person}
                  <button
                    type="button"
                    aria-label={`Remove ${person}`}
                    onClick={() => handleRemoveAttendee(person)}
                    style={{ padding: 0, width: '20px', height: '20px', lineHeight: 1, background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>close</span>
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="preview-box">
        <div className="preview-formula">
          Formula: ({formatCurrency(courtCostPerHour)} × {durationHours}h +{' '}
          {formatCurrency(tubesCostPerSession)} × {tubesUsed}) / {preview.count || 'attendees'}
        </div>
        <div className="preview-row">
          <span>Total Session Cost</span>
          <strong>
            {formatCurrency(preview.totalCost)} ({formatCurrency(preview.courtCost)} court +{' '}
            {formatCurrency(preview.tubesCost)} tubes)
          </strong>
        </div>
        <div className="preview-row">
          <span>Distributed Cost / Person</span>
          <strong>
            {preview.count > 0 ? formatCurrency(preview.distributedCost) : 'Add attendees'}
          </strong>
        </div>
        {pricingMode === 'fixed' && (
          <>
            <div className="preview-row">
              <span>Fixed Charge / Person</span>
              <strong>{formatCurrency(preview.chargePerPerson)}</strong>
            </div>
            <div className="preview-row">
              <span>Projected Revenue ({preview.count} attendees)</span>
              <strong>{formatCurrency(preview.projectedRevenue)}</strong>
            </div>
            <div className="preview-row">
              <span>Potential Profit</span>
              <strong className={preview.potentialProfit >= 0 ? 'text-success' : 'text-danger'}>
                {preview.potentialProfit >= 0 ? '+' : ''}
                {formatCurrency(preview.potentialProfit)}
              </strong>
            </div>
          </>
        )}
      </div>

      <button type="submit" className="primary" style={{ width: '100%' }} disabled={submitting}>
        {submitting ? 'Creating...' : 'Create Social'}
      </button>
    </form>
  );
};

export default SocialForm;
