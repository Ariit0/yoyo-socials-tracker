import React, { useState } from 'react';
import { addPayments, deletePayment, deleteSocial, updateSocial } from '../api';
import { Payment, PricingMode, SocialSummary } from '../types';
import { formatCurrency } from '../utils/format';

interface SocialListProps {
  socials: SocialSummary[];
  onChanged: () => Promise<void> | void;
  onTogglePaid: (payment: Payment) => Promise<void>;
}

interface SocialDetailPanelProps {
  social: SocialSummary;
  onChanged: () => Promise<void> | void;
  onTogglePaid: (payment: Payment) => Promise<void>;
}

const SocialDetailPanel: React.FC<SocialDetailPanelProps> = ({
  social,
  onChanged,
  onTogglePaid,
}) => {
  const [attendeeName, setAttendeeName] = useState('');
  const [modeDraft, setModeDraft] = useState<PricingMode>(social.pricingMode);
  const [fixedPriceDraft, setFixedPriceDraft] = useState<string>(
    String(social.fixedPrice ?? social.distributedCost)
  );
  const [syncUnpaid, setSyncUnpaid] = useState(true);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(social.note ?? '');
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
      await addPayments(social.id, { participantName: trimmed });
      setAttendeeName('');
      await onChanged();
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
      await updateSocial(social.id, { note: noteDraft });
      setEditingNote(false);
      await onChanged();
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
      await updateSocial(social.id, {
        pricingMode: modeDraft,
        fixedPrice:
          modeDraft === 'fixed' && Number.isFinite(parsedFixed) && parsedFixed >= 0
            ? parsedFixed
            : undefined,
        syncUnpaidAmounts: syncUnpaid,
      });
      await onChanged();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to update pricing');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    setBusy(true);
    setPanelError(null);
    try {
      await deletePayment(paymentId);
      await onChanged();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to remove attendee');
    } finally {
      setBusy(false);
    }
  };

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
            <input
              type="text"
              placeholder="Optional note (e.g. Court 3 & 4, PayID...)"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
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

      <div className="share-link-bar">
        <strong>Self-register link:</strong>
        <span className="share-link-url" title={registrationUrl}>
          {registrationUrl}
        </span>
        <button type="button" onClick={handleCopyLink}>
          {copied ? 'Copied!' : 'Copy Link'}
        </button>
        <a href={`/register/${social.id}`}>Open</a>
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
                    {payment.paid ? (
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                        <path d="M2.75 14.5A.75.75 0 0 1 2 13.75v-1.5a.75.75 0 0 1 1.5 0v1.5a.75.75 0 0 1-.75.75zm10.5 0A.75.75 0 0 1 12.75 13.75v-1.5a.75.75 0 0 1 1.5 0v1.5a.75.75 0 0 1-.75.75zM8 2.75a.75.75 0 0 1 .75.75v2.5h2.5a.75.75 0 0 1 0 1.5h-2.5v2.5a.75.75 0 0 1-1.5 0v-2.5h-2.5a.75.75 0 0 1 0-1.5h2.5v-2.5A.75.75 0 0 1 8 2.75z"/>
                      </svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                        <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8z"/>
                        <path d="M8 3.25a.75.75 0 0 1 .75.75v3.25H11a.75.75 0 0 1 0 1.5H7.25V4A.75.75 0 0 1 8 3.25z"/>
                      </svg>
                    )}
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    title="Remove attendee"
                    onClick={() => handleDeletePayment(payment.id)}
                    disabled={busy}
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                      <path d="M4.28 1.22a.75.75 0 0 0-1.06 1.06L6.94 8l-3.72 3.72a.751.751 0 0 0 1.06 1.06L8 9.06l3.72 3.72a.749.749 0 0 0 1.275-.326.75.75 0 0 0-.215-.734l-3.72-3.72 3.72-3.72a.75.75 0 1 0-1.06-1.06L9.06 6.94 5.34 3.22a.75.75 0 0 0-.06-.06z"/>
                    </svg>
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

const SocialList: React.FC<SocialListProps> = ({ socials, onChanged, onTogglePaid }) => {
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
      await deleteSocial(id);
      if (expandedId === id) setExpandedId(null);
      await onChanged();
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
                          {isExpanded ? (
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                              <path d="M8 11.5a.75.75 0 0 1-.54-.23L2.65 6.59a.75.75 0 0 1 1.07-1.05L8 9.9l4.28-4.36a.75.75 0 1 1 1.07 1.05l-4.81 4.68A.75.75 0 0 1 8 11.5z"/>
                            </svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                              <path d="M8 4.5a.75.75 0 0 1 .54.23l4.81 4.68a.75.75 0 1 1-1.07 1.05L8 6.1l-4.28 4.36a.75.75 0 1 1-1.07-1.05l4.81-4.68A.75.75 0 0 1 8 4.5z"/>
                            </svg>
                          )}
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          title="Delete session"
                          onClick={() => handleDeleteSocial(social.id)}
                          disabled={deletingId === social.id}
                        >
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                            <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z"/>
                            <path fillRule="evenodd" d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H5.5l1-1h3l1 1H13a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z"/>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="social-detail-row">
                      <td colSpan={7}>
                        <SocialDetailPanel
                          social={social}
                          onChanged={onChanged}
                          onTogglePaid={onTogglePaid}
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
