import React, { useState } from 'react';
import { updateSocial } from '../api';
import { Payment, PricingMode, SocialSummary, UpdateSocialInput } from '../types';
import { formatCurrency } from '../utils/format';

interface SocialListProps {
  socials: SocialSummary[];
  onTogglePaid: (payment: Payment) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onDeleteSocial: (socialId: string) => Promise<void>;
  onAddAttendee: (socialId: string, name: string) => Promise<void>;
  onUpdateSocial: (socialId: string, payload: UpdateSocialInput) => Promise<void>;
}

interface SocialDetailPanelProps {
  social: SocialSummary;
  onTogglePaid: (payment: Payment) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onAddAttendee: (socialId: string, name: string) => Promise<void>;
  onUpdateSocial: (socialId: string, payload: UpdateSocialInput) => Promise<void>;
}

const SocialDetailPanel: React.FC<SocialDetailPanelProps> = ({
  social,
  onTogglePaid,
  onDeletePayment,
  onAddAttendee,
  onUpdateSocial,
}) => {
  const [attendeeName, setAttendeeName] = useState('');
  const [modeDraft, setModeDraft] = useState<PricingMode>(social.pricingMode);
  const [fixedPriceDraft, setFixedPriceDraft] = useState<string>(
    String(social.fixedPrice ?? social.distributedCost)
  );
  const [syncUnpaid, setSyncUnpaid] = useState(true);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(social.note ?? '');
  const [editingCostBreakdown, setEditingCostBreakdown] = useState(false);
  const [courtCostPerHourDraft, setCourtCostPerHourDraft] = useState(
    String(social.courtCostPerHour)
  );
  const [durationHoursDraft, setDurationHoursDraft] = useState(String(social.durationHours));
  const [tubesCostPerSessionDraft, setTubesCostPerSessionDraft] = useState(
    String(social.tubesCostPerSession)
  );
  const [tubesUsedDraft, setTubesUsedDraft] = useState(String(social.tubesUsed));
  const [syncUnpaidBreakdown, setSyncUnpaidBreakdown] = useState(true);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  const registrationUrl = `${window.location.origin}/register/${social.id}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(registrationUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setPanelError(`Copy failed — share this URL: ${registrationUrl}`);
    }
  };

  const handleAddAttendee = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = attendeeName.trim();
    if (!trimmed) {
      setPanelError('Please enter an attendee name');
      return;
    }

    setBusy(true);
    setPanelError(null);
    try {
      await onAddAttendee(social.id, trimmed);
      setAttendeeName('');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to add attendee');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setPanelError(null);
    try {
      await onUpdateSocial(social.id, { note: noteDraft });
      setEditingNote(false);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePricing = async () => {
    setBusy(true);
    setPanelError(null);
    try {
      const parsedFixed = Number(fixedPriceDraft);
      await onUpdateSocial(social.id, {
        pricingMode: modeDraft,
        fixedPrice:
          modeDraft === 'fixed' && Number.isFinite(parsedFixed) && parsedFixed >= 0
            ? parsedFixed
            : undefined,
        syncUnpaidAmounts: syncUnpaid,
      });
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to update pricing');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCostBreakdown = async () => {
    setBusy(true);
    setPanelError(null);
    try {
      await onUpdateSocial(social.id, {
        courtCostPerHour: Number(courtCostPerHourDraft) || 0,
        durationHours: Number(durationHoursDraft) || 0,
        tubesCostPerSession: Number(tubesCostPerSessionDraft) || 0,
        tubesUsed: Number(tubesUsedDraft) || 0,
        syncUnpaidAmounts: syncUnpaidBreakdown,
      });
      setEditingCostBreakdown(false);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to update cost breakdown');
    } finally {
      setBusy(false);
    }
  };

  const handleResetCostBreakdown = () => {
    setCourtCostPerHourDraft(String(social.courtCostPerHour));
    setDurationHoursDraft(String(social.durationHours));
    setTubesCostPerSessionDraft(String(social.tubesCostPerSession));
    setTubesUsedDraft(String(social.tubesUsed));
    setSyncUnpaidBreakdown(true);
  };

  const costBreakdownDirty =
    Number(courtCostPerHourDraft) !== social.courtCostPerHour ||
    Number(durationHoursDraft) !== social.durationHours ||
    Number(tubesCostPerSessionDraft) !== social.tubesCostPerSession ||
    Number(tubesUsedDraft) !== social.tubesUsed;

  const pricingDirty =
    modeDraft !== social.pricingMode ||
    (modeDraft === 'fixed' && Number(fixedPriceDraft) !== (social.fixedPrice ?? 0));

  return (
    <div className="social-detail-panel">
      {panelError && <div className="error-banner">{panelError}</div>}

      <div className="social-meta" style={{ marginBottom: '0.75rem' }}>
        Breakdown: {social.durationHours}h @ {formatCurrency(social.courtCostPerHour)}/hr (
        {formatCurrency(social.totalCourtCost)}) + {social.tubesUsed} tubes @{' '}
        {formatCurrency(social.tubesCostPerSession)} ({formatCurrency(social.totalTubesCost)}) ={' '}
        <strong>{formatCurrency(social.totalCost)}</strong> total • Distributed:{' '}
        <strong>
          {social.participants > 0 ? formatCurrency(social.distributedCost) : '—'}
        </strong>
      </div>

      <div className="note-box">
        {editingNote ? (
          <form onSubmit={handleSaveNote} className="note-edit-form">
            <textarea
              placeholder="Optional note (e.g. Court 3 & 4, PayID...)"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              rows={3}
            />
            <button type="submit" className="primary" disabled={busy}>
              Save Note
            </button>
            <button
              type="button"
              onClick={() => {
                setNoteDraft(social.note ?? '');
                setEditingNote(false);
              }}
              disabled={busy}
            >
              Cancel
            </button>
          </form>
        ) : (
          <div className="note-display">
            <span>
              <strong>Note:</strong>{' '}
              {social.note ? social.note : <em className="social-meta">None</em>}
            </span>
            <button
              type="button"
              onClick={() => {
                setNoteDraft(social.note ?? '');
                setEditingNote(true);
              }}
            >
              {social.note ? 'Edit Note' : 'Add Note'}
            </button>
          </div>
        )}
      </div>

      <div className="cost-breakdown-box">
        {editingCostBreakdown ? (
          <form onSubmit={handleSaveCostBreakdown} className="cost-breakdown-edit-form">
            <div className="cost-breakdown-grid">
              <div className="cost-field">
                <label htmlFor="cbd-court">Court ($/hr)</label>
                <input
                  id="cbd-court"
                  type="number"
                  min={0}
                  step="0.01"
                  value={courtCostPerHourDraft}
                  onChange={(e) => setCourtCostPerHourDraft(e.target.value)}
                />
              </div>
              <div className="cost-field">
                <label htmlFor="cbd-hours">Hours</label>
                <input
                  id="cbd-hours"
                  type="number"
                  min={0}
                  step="0.5"
                  value={durationHoursDraft}
                  onChange={(e) => setDurationHoursDraft(e.target.value)}
                />
              </div>
              <div className="cost-field">
                <label htmlFor="cbd-tube-cost">Tube cost ($)</label>
                <input
                  id="cbd-tube-cost"
                  type="number"
                  min={0}
                  step="0.01"
                  value={tubesCostPerSessionDraft}
                  onChange={(e) => setTubesCostPerSessionDraft(e.target.value)}
                />
              </div>
              <div className="cost-field">
                <label htmlFor="cbd-tubes">Tubes used</label>
                <input
                  id="cbd-tubes"
                  type="number"
                  min={0}
                  step="1"
                  value={tubesUsedDraft}
                  onChange={(e) => setTubesUsedDraft(e.target.value)}
                />
              </div>
            </div>
            <label className="sync-checkbox">
              <input
                type="checkbox"
                checked={syncUnpaidBreakdown}
                onChange={(e) => setSyncUnpaidBreakdown(e.target.checked)}
              />
              Sync unpaid amounts
            </label>
            <div className="form-actions">
              <button type="submit" className="primary" disabled={busy || !costBreakdownDirty}>
                Save
              </button>
              <button type="button" onClick={handleResetCostBreakdown} disabled={busy}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="cost-breakdown-display">
            <span>
              <strong>Cost breakdown:</strong>{' '}
              {formatCurrency(social.courtCostPerHour)}/hr × {social.durationHours}h +{' '}
              {formatCurrency(social.tubesCostPerSession)} × {social.tubesUsed} tubes
            </span>
            <button
              type="button"
              onClick={() => {
                handleResetCostBreakdown();
                setEditingCostBreakdown(true);
              }}
            >
              Edit
            </button>
          </div>
        )}
      </div>

      <div className="share-link-bar">
        <strong>Self-register link:</strong>
        <span className="share-link-url" title={registrationUrl}>
          {registrationUrl}
        </span>
        <button type="button" onClick={handleCopyLink}>
          {copied ? 'Copied!' : 'Copy Link'}
        </button>
        <a href={`/register/${social.id}`} target="_blank" rel="noopener noreferrer">
          Open
        </a>
      </div>

      <div className="pricing-bar">
        <strong>Pricing:</strong>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
          <input
            type="radio"
            checked={modeDraft === 'distributed'}
            onChange={() => setModeDraft('distributed')}
            style={{ width: 'auto' }}
          />
          Distributed ({social.participants > 0 ? formatCurrency(social.distributedCost) : '—'})
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
          <input
            type="radio"
            checked={modeDraft === 'fixed'}
            onChange={() => setModeDraft('fixed')}
            style={{ width: 'auto' }}
          />
          Fixed ($)
        </label>
        {modeDraft === 'fixed' && (
          <input
            type="number"
            min={0}
            step="0.01"
            value={fixedPriceDraft}
            onChange={(e) => setFixedPriceDraft(e.target.value)}
            aria-label="Fixed price per person"
          />
        )}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
          <input
            type="checkbox"
            checked={syncUnpaid}
            onChange={(e) => setSyncUnpaid(e.target.checked)}
            style={{ width: 'auto' }}
          />
          Sync unpaid
        </label>
        <button
          type="button"
          className="primary"
          disabled={busy || !pricingDirty}
          onClick={handleUpdatePricing}
        >
          Apply
        </button>
      </div>

      <div className="payments-section">
        <form className="add-payment-form" onSubmit={handleAddAttendee}>
          <input
            type="text"
            placeholder="Enter attendee name"
            value={attendeeName}
            onChange={(e) => setAttendeeName(e.target.value)}
            required
          />
          <button type="submit" className="primary" disabled={busy || !attendeeName.trim()}>
            Add Attendee
          </button>
        </form>

        {social.payments.length === 0 ? (
          <p className="social-meta" style={{ margin: 0 }}>
            No attendees added yet. Enter a name above or share the self-register link.
          </p>
        ) : (
          <ul className="payment-list">
            {social.payments.map((payment) => (
              <li className="payment-row" key={payment.id}>
                <div>
                  <strong>{payment.participantName}</strong> — {formatCurrency(payment.amount)}{' '}
                  <span className={`badge ${payment.paid ? 'badge-green' : 'badge-red'}`}>
                    {payment.paid ? 'Paid' : 'Owes'}
                  </span>
                </div>
                <div className="payment-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    title={payment.paid ? 'Mark unpaid' : 'Mark paid'}
                    onClick={() => onTogglePaid(payment)}
                    disabled={busy}
                  >
                    <span className="material-symbols-outlined">
                      {payment.paid ? 'check_circle' : 'radio_button_unchecked'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    title="Remove attendee"
                    onClick={() => onDeletePayment(payment.id)}
                    disabled={busy}
                  >
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

const SocialList: React.FC<SocialListProps> = ({ socials, onTogglePaid, onDeletePayment, onDeleteSocial, onAddAttendee, onUpdateSocial }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [tableError, setTableError] = useState<string | null>(null);

  if (socials.length === 0) {
    return (
      <div className="card">
        <h3>Social Sessions</h3>
        <p className="social-meta" style={{ margin: 0 }}>
          No badminton socials recorded yet. Create one on the left to calculate costs and track who
          owes you.
        </p>
      </div>
    );
  }

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleDeleteSocial = async (id: string) => {
    setDeletingId(id);
    setTableError(null);
    try {
      await onDeleteSocial(id);
      if (expandedId === id) setExpandedId(null);
    } catch (err) {
      setTableError(err instanceof Error ? err.message : 'Failed to delete social');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="card">
      <div className="social-header" style={{ marginBottom: '0.5rem' }}>
        <div>
          <h3 style={{ marginBottom: '0.15rem' }}>Social Sessions</h3>
          <div className="social-meta">Click a row to drill into attendees and mark payments.</div>
        </div>
      </div>

      {tableError && <div className="error-banner">{tableError}</div>}

      <div className="table-wrapper">
        <table className="socials-table">
          <thead>
            <tr>
              <th>Session</th>
              <th>Attendees</th>
              <th>Cost</th>
              <th>Pricing</th>
              <th>Profit</th>
              <th>Collected / Owed</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {socials.map((social) => {
              const isExpanded = expandedId === social.id;
              const unpaidCount = social.payments.filter((p) => !p.paid).length;
              return (
                <React.Fragment key={social.id}>
                  <tr
                    className={`social-summary-row ${isExpanded ? 'expanded' : ''}`}
                    onClick={() => toggleExpand(social.id)}
                  >
                    <td>
                      <strong>{social.name}</strong>
                      <div className="social-meta">
                        {social.date}
                        {social.note ? ` • ${social.note}` : ''}
                      </div>
                    </td>
                    <td>
                      <strong>{social.participants}</strong>
                      {unpaidCount > 0 && (
                        <div className="social-meta text-danger">{unpaidCount} unpaid</div>
                      )}
                    </td>
                    <td>
                      <div>{formatCurrency(social.totalCost)}</div>
                      <div className="social-meta">
                        {social.participants > 0
                          ? `${formatCurrency(social.distributedCost)}/ea`
                          : '—'}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          social.pricingMode === 'fixed' ? 'badge-purple' : 'badge-blue'
                        }`}
                      >
                        {social.pricingMode === 'fixed'
                          ? `Fixed ${formatCurrency(social.chargePerPerson)}`
                          : 'Distributed'}
                      </span>
                    </td>
                    <td>
                      <strong
                        className={
                          social.potentialProfit > 0
                            ? 'text-success'
                            : social.potentialProfit < 0
                              ? 'text-danger'
                              : ''
                        }
                      >
                        {social.potentialProfit > 0 ? '+' : ''}
                        {formatCurrency(social.potentialProfit)}
                      </strong>
                    </td>
                    <td>
                      <span className="text-success">{formatCurrency(social.collectedAmount)}</span>{' '}
                      /{' '}
                      <span className={social.outstandingAmount > 0 ? 'text-danger' : ''}>
                        {formatCurrency(social.outstandingAmount)}
                      </span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          title={isExpanded ? 'Hide details' : 'Manage details'}
                          onClick={() => toggleExpand(social.id)}
                        >
                          <span className="material-symbols-outlined">
                            {isExpanded ? 'expand_less' : 'expand_more'}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          title="Delete session"
                          onClick={() => handleDeleteSocial(social.id)}
                          disabled={deletingId === social.id}
                        >
                          <span className="material-symbols-outlined">delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="social-detail-row">
                      <td colSpan={7}>
                        <SocialDetailPanel
                          social={social}
                          onTogglePaid={onTogglePaid}
                          onDeletePayment={onDeletePayment}
                          onAddAttendee={onAddAttendee}
                          onUpdateSocial={onUpdateSocial}
                        />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default SocialList;
