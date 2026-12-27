import React, { useEffect, useState } from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Badge from '../atoms/Badge';
import Input from '../atoms/Input';
import TextArea from '../atoms/TextArea';
import Typography from '../atoms/Typography';
import RadioSelect from '../atoms/RadioSelect';
import { updateSocial } from '../../api';
import { setError } from '../../contexts/ErrorStore';
import { Payment, PricingMode, SocialSummary, UpdateSocialInput } from '../../types';
import { formatMinor, minorToInput, parseMajorToMinor } from '../../utils/money';

interface SocialListProps {
  socials: SocialSummary[];
  onTogglePaid: (payment: Payment) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onDeleteSocial: (socialId: string) => Promise<void>;
  onAddAttendee: (socialId: string, name: string) => Promise<void>;
  onUpdateSocial: (socialId: string, payload: UpdateSocialInput) => Promise<void>;
  onToggleAttendance: (paymentId: string, attended: boolean) => Promise<void>;
  /** Issues (rotates) an attendee's return link and resolves to the full URL. */
  onIssueReturnLink: (socialId: string, paymentId: string) => Promise<string>;
  /** Opens the social's drinks page (menu, drink payments, cost breakdown). */
  onManageDrinks: (socialId: string) => void;
}

interface SocialDetailPanelProps {
  social: SocialSummary;
  onTogglePaid: (payment: Payment) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onAddAttendee: (socialId: string, name: string) => Promise<void>;
  onUpdateSocial: (socialId: string, payload: UpdateSocialInput) => Promise<void>;
  onToggleAttendance: (paymentId: string, attended: boolean) => Promise<void>;
  /** Issues (rotates) an attendee's return link and resolves to the full URL. */
  onIssueReturnLink: (socialId: string, paymentId: string) => Promise<string>;
  onManageDrinks: (socialId: string) => void;
}

const SocialDetailPanel: React.FC<SocialDetailPanelProps> = ({
  social,
  onTogglePaid,
  onDeletePayment,
  onAddAttendee,
  onUpdateSocial,
  onToggleAttendance,
  onIssueReturnLink,
  onManageDrinks,
}) => {
  const [attendeeName, setAttendeeName] = useState('');
  const [copiedReturnLinkId, setCopiedReturnLinkId] = useState<string | null>(null);
  const [modeDraft, setModeDraft] = useState<PricingMode>(social.pricingMode);
  const [fixedPriceDraft, setFixedPriceDraft] = useState<string>(
    minorToInput(social.fixedPriceMinor ?? social.distributedCostMinor, social.currency)
  );
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(social.note ?? '');
  const [editingTime, setEditingTime] = useState(false);
  const [startTimeDraft, setStartTimeDraft] = useState(social.startTime ?? '');
  const [endTimeDraft, setEndTimeDraft] = useState(social.endTime ?? '');
  const [editingCostBreakdown, setEditingCostBreakdown] = useState(false);
  const [courtCostPerHourDraft, setCourtCostPerHourDraft] = useState(
    minorToInput(social.courtCostPerHourMinor, social.currency)
  );
  const [durationHoursDraft, setDurationHoursDraft] = useState(String(social.durationHours));
  const [tubesCostPerSessionDraft, setTubesCostPerSessionDraft] = useState(
    minorToInput(social.tubesCostPerSessionMinor, social.currency)
  );
  const [tubesUsedDraft, setTubesUsedDraft] = useState(String(social.tubesUsed));
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [headcountLimitDraft, setHeadcountLimitDraft] = useState<string>(
    social.headcountLimit != null ? String(social.headcountLimit) : ''
  );

  // Re-sync drafts when social prop changes (e.g. after refetch post-mutation)
  useEffect(() => {
    setModeDraft(social.pricingMode);
    setFixedPriceDraft(minorToInput(social.fixedPriceMinor ?? social.distributedCostMinor, social.currency));
    setHeadcountLimitDraft(social.headcountLimit != null ? String(social.headcountLimit) : '');
    setCourtCostPerHourDraft(minorToInput(social.courtCostPerHourMinor, social.currency));
    setDurationHoursDraft(String(social.durationHours));
    setTubesCostPerSessionDraft(minorToInput(social.tubesCostPerSessionMinor, social.currency));
    setTubesUsedDraft(String(social.tubesUsed));
  }, [social.id, social.pricingMode, social.fixedPriceMinor, social.distributedCostMinor, social.headcountLimit, social.courtCostPerHourMinor, social.durationHours, social.tubesCostPerSessionMinor, social.tubesUsed, social.currency]);

  const registrationUrl = `${window.location.origin}/register/${social.id}`;

  const notify = (message: string) => {
    setError(message);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(registrationUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify(`Copy failed — share this URL: ${registrationUrl}`);
    }
  };

  const findUniqueName = (baseName: string, payments: { participantName: string }[]): string => {
    const lower = baseName.toLowerCase();
    const exists = payments.some((p) => p.participantName.toLowerCase() === lower);
    if (!exists) return baseName;

    let suffix = 2;
    let candidate = `${baseName} (${suffix})`;
    while (payments.some((p) => p.participantName.toLowerCase() === candidate.toLowerCase())) {
      suffix += 1;
      candidate = `${baseName} (${suffix})`;
    }
    return candidate;
  };

  const handleAddAttendee = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = attendeeName.trim();
    if (!trimmed) {
      notify('Please enter an attendee name');
      return;
    }

    setBusy(true);
    try {
      const finalName = findUniqueName(trimmed, social.payments);
      await onAddAttendee(social.id, finalName);
      setAttendeeName('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add attendee');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onUpdateSocial(social.id, { note: noteDraft });
      setEditingNote(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      setBusy(false);
    }
  };

  const handleEditTime = () => {
    setStartTimeDraft(social.startTime ?? '');
    setEndTimeDraft(social.endTime ?? '');
    setEditingTime(true);
  };

  const handleSaveTime = async (e: React.FormEvent) => {
    e.preventDefault();
    // HH:MM strings compare in time order. A session is on one date, so it can't run past midnight.
    if (startTimeDraft && endTimeDraft && endTimeDraft <= startTimeDraft) {
      notify('End time must be after the start time');
      return;
    }
    setBusy(true);
    try {
      // An empty string clears the time on the server.
      await onUpdateSocial(social.id, { startTime: startTimeDraft, endTime: endTimeDraft });
      setEditingTime(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update session time');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePricing = async () => {
    setBusy(true);
    try {
      const parsedFixed = parseMajorToMinor(fixedPriceDraft, social.currency);
      await onUpdateSocial(social.id, {
        pricingMode: modeDraft,
        fixedPriceMinor: modeDraft === 'fixed' && parsedFixed !== null ? parsedFixed : undefined,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update pricing');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateHeadcountLimit = async () => {
    setBusy(true);
    try {
      const parsed = Number(headcountLimitDraft);
      await onUpdateSocial(social.id, {
        headcountLimit:
          headcountLimitDraft.trim() !== '' && Number.isFinite(parsed) && parsed > 0
            ? parsed
            : undefined,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update headcount limit');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyReturnLink = async (paymentId: string, participantName: string) => {
    if (
      !window.confirm(
        `Create a new private link for ${participantName}? Any link they already have ` +
          '(shared with anyone they registered with) will stop working.'
      )
    ) {
      return;
    }
    let link: string;
    try {
      link = await onIssueReturnLink(social.id, paymentId);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create return link');
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopiedReturnLinkId(paymentId);
      setTimeout(() => setCopiedReturnLinkId((id) => (id === paymentId ? null : id)), 2000);
    } catch {
      notify(`Copy failed — send ${participantName} this link: ${link}`);
    }
  };

  const handleDeletePayment = (paymentId: string, participantName: string) => {
    if (!window.confirm(`Remove ${participantName} from this social?`)) return;
    onDeletePayment(paymentId);
  };

  const headcountLimitDirty =
    (headcountLimitDraft.trim() !== '' &&
      (social.headcountLimit == null ||
        Number(headcountLimitDraft) !== social.headcountLimit)) ||
    (headcountLimitDraft.trim() === '' && social.headcountLimit != null);

  const handleSaveCostBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onUpdateSocial(social.id, {
        courtCostPerHourMinor: parseMajorToMinor(courtCostPerHourDraft, social.currency) ?? 0,
        durationHours: Number(durationHoursDraft) || 0,
        tubesCostPerSessionMinor: parseMajorToMinor(tubesCostPerSessionDraft, social.currency) ?? 0,
        tubesUsed: Number(tubesUsedDraft) || 0,
      });
      setEditingCostBreakdown(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update cost breakdown');
    } finally {
      setBusy(false);
    }
  };

  const handleResetCostBreakdown = () => {
    setCourtCostPerHourDraft(minorToInput(social.courtCostPerHourMinor, social.currency));
    setDurationHoursDraft(String(social.durationHours));
    setTubesCostPerSessionDraft(minorToInput(social.tubesCostPerSessionMinor, social.currency));
    setTubesUsedDraft(String(social.tubesUsed));
    setEditingCostBreakdown(false);
  };

  // The mark comes from the server data (payment.attended); the hook updates it optimistically.
  const handleToggleAttendance = async (paymentId: string, currentAttended: boolean) => {
    try {
      await onToggleAttendance(paymentId, !currentAttended);
    } catch {
      // Rolled back by the hook; the page reports the error.
    }
  };

  const costBreakdownDirty =
    parseMajorToMinor(courtCostPerHourDraft, social.currency) !== social.courtCostPerHourMinor ||
    Number(durationHoursDraft) !== social.durationHours ||
    parseMajorToMinor(tubesCostPerSessionDraft, social.currency) !== social.tubesCostPerSessionMinor ||
    Number(tubesUsedDraft) !== social.tubesUsed;

  const timeDirty =
    startTimeDraft !== (social.startTime ?? '') || endTimeDraft !== (social.endTime ?? '');

  const pricingDirty =
    modeDraft !== social.pricingMode ||
    (modeDraft === 'fixed' && parseMajorToMinor(fixedPriceDraft, social.currency) !== (social.fixedPriceMinor ?? 0));

  return (
    <div className="social-detail-panel">

      <div className="social-meta" style={{ marginBottom: '0.75rem' }}>
        Breakdown: {social.durationHours}h @ {formatMinor(social.courtCostPerHourMinor, social.currency)}/hr (
        {formatMinor(social.totalCourtCostMinor, social.currency)}) + {social.tubesUsed} tubes @{' '}
        {formatMinor(social.tubesCostPerSessionMinor, social.currency)} ({formatMinor(social.totalTubesCostMinor, social.currency)}) ={' '}
        <strong>{formatMinor(social.totalCostMinor, social.currency)}</strong> total
      </div>

      <Box variant="note">
        {editingNote ? (
          <form className="note-edit-form" onSubmit={handleSaveNote}>
            <TextArea
              className="note-textarea"
              placeholder="Optional note (e.g. Court 3 & 4, PayID...)"
              value={noteDraft}
              onChange={setNoteDraft}
              rows={3}
            />
            <div className="note-edit-actions">
              <Button variant="secondary" type="button" disabled={busy} onClick={() => setEditingNote(false)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={busy} type="submit">
                Save Note
              </Button>
            </div>
          </form>
        ) : (
          <div className="note-display">
            <span>
              <Typography variant="span" style={{ fontWeight: 700, fontSize: '0.8125rem' }}>Note:</Typography>{' '}
              {social.note ? social.note : <em className="social-meta">None</em>}
            </span>
            <Button
              variant="secondary"
              onClick={() => {
                setNoteDraft(social.note ?? '');
                setEditingNote(true);
              }}
            >
              {social.note ? 'Edit Note' : 'Add Note'}
            </Button>
          </div>
        )}
      </Box>

      <Box variant="plain" className="cost-breakdown-box">
        {editingTime ? (
          <form onSubmit={handleSaveTime} className="cost-breakdown-edit-form">
            <div className="cost-breakdown-grid session-time-grid">
              <div className="cost-field">
                <label htmlFor="session-start-time">Start time</label>
                <Input id="session-start-time" type="time" value={startTimeDraft} onChange={setStartTimeDraft} />
              </div>
              <div className="cost-field">
                <label htmlFor="session-end-time">End time</label>
                <Input id="session-end-time" type="time" value={endTimeDraft} onChange={setEndTimeDraft} />
              </div>
            </div>
            <div className="form-actions">
              <Button variant="primary" type="submit" disabled={busy || !timeDirty}>
                Save
              </Button>
              <Button variant="secondary" type="button" onClick={() => setEditingTime(false)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="cost-breakdown-display">
            <span>
              <Typography variant="span" style={{ fontWeight: 700, fontSize: '0.8125rem' }}>Time:</Typography>{' '}
              {social.startTime || social.endTime ? (
                `${social.startTime || 'Not set'} - ${social.endTime || 'Not set'}`
              ) : (
                <em className="social-meta">Not set</em>
              )}
            </span>
            <Button variant="secondary" onClick={handleEditTime}>
              {social.startTime || social.endTime ? 'Edit Time' : 'Add Time'}
            </Button>
          </div>
        )}
      </Box>

      <Box variant="plain" className="cost-breakdown-box">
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
            <div className="form-actions">
              <Button variant="primary" disabled={busy || !costBreakdownDirty}>
                Save
              </Button>
              <Button variant="secondary" type="button" onClick={handleResetCostBreakdown} disabled={busy}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="cost-breakdown-display">
            <span>
              <Typography variant="span" style={{ fontWeight: 700, fontSize: '0.8125rem' }}>Cost breakdown:</Typography>{' '}
              {formatMinor(social.courtCostPerHourMinor, social.currency)}/hr × {social.durationHours}h +{' '}
              {formatMinor(social.tubesCostPerSessionMinor, social.currency)} × {social.tubesUsed} tubes
            </span>
            <Button
              variant="secondary"
              onClick={() => {
                handleResetCostBreakdown();
                setEditingCostBreakdown(true);
              }}
            >
              Edit
            </Button>
          </div>
        )}
      </Box>

      <Box variant="preview" className="share-link-bar">
        <Typography variant="span" style={{ fontWeight: 700, fontSize: '0.8125rem' }}>Self-register link:</Typography>
        <span className="share-link-url" title={registrationUrl}>
          {registrationUrl}
        </span>
        <Button variant="secondary" onClick={handleCopyLink}>
          {copied ? 'Copied!' : 'Copy Link'}
        </Button>
        <a
          className="share-link-open"
          href={`/register/${social.id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open
        </a>
      </Box>

      <Box variant="preview" className="headcount-limit-bar">
        <Typography variant="span" style={{ fontWeight: 700, fontSize: '0.8125rem' }}>Headcount limit:</Typography>
        <input
          type="number"
          min={1}
          step={1}
          placeholder="No limit"
          value={headcountLimitDraft}
          onChange={(e) => setHeadcountLimitDraft(e.target.value)}
          aria-label="Headcount limit"
        />
        <Button
          variant="primary"
          disabled={busy || !headcountLimitDirty}
          onClick={handleUpdateHeadcountLimit}
        >
          Apply
        </Button>
      </Box>

      <Box variant="plain" className="pricing-bar">
        <Typography variant="span" style={{ fontWeight: 700, fontSize: '0.8125rem' }}>Pricing:</Typography>
        <RadioSelect
          options={[
            { label: 'Distributed', value: 'distributed' },
            { label: 'Fixed ($)', value: 'fixed' },
          ]}
          value={modeDraft}
          onChange={(value) => setModeDraft(value as PricingMode)}
        />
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
        <Button
          variant="primary"
          disabled={busy || !pricingDirty}
          onClick={handleUpdatePricing}
        >
          Apply
        </Button>
      </Box>

      <Box variant="plain" className="pricing-bar">
        <Typography variant="span" style={{ fontWeight: 700, fontSize: '0.8125rem' }}>Drinks:</Typography>
        <Typography variant="span" style={{ flex: '1 1 auto' }}>Menu, drink payments and cost breakdown</Typography>
        <Button variant="primary" onClick={() => onManageDrinks(social.id)}>
          Manage drinks
        </Button>
      </Box>

      <div className="payments-section">
        <form className="add-payment-form" onSubmit={handleAddAttendee}>
          <input
            type="text"
            placeholder="Enter attendee name"
            value={attendeeName}
            onChange={(e) => setAttendeeName(e.target.value)}
            required
          />
          <Button variant="primary" disabled={busy || !attendeeName.trim()}>
            Add Attendee
          </Button>
        </form>

        {social.payments.length === 0 ? (
          <p className="social-meta" style={{ margin: 0 }}>
            No attendees added yet. Enter a name above or share the self-register link.
          </p>
        ) : (
          <ul className="payment-list">
            {social.payments.map((payment) => {
              const isWaitlisted = payment.waitlistPosition != null;
              return (
                <li className="payment-row" key={payment.id}>
                  <div>
                    <strong>{payment.participantName}</strong>
                    {' '}
                    {isWaitlisted ? (
                      <Badge variant="warning">
                        Waitlist #{payment.waitlistPosition}
                      </Badge>
                    ) : (
                      <>
                        — {formatMinor(payment.amountMinor, social.currency)}{' '}
                        <Badge variant={payment.paid ? 'success' : 'danger'}>
                          {payment.paid ? 'Paid' : 'Owes'}
                        </Badge>
                      </>
                    )}
                  </div>
                  <div className="payment-actions">
                    <Button
                      variant="icon"
                      title={payment.paid ? 'Mark unpaid' : 'Mark paid'}
                      onClick={() => onTogglePaid(payment)}
                      disabled={busy || isWaitlisted}
                      className={payment.paid ? 'is-success' : ''}
                    >
                      <span className="material-symbols-outlined">
                        {payment.paid ? 'check_circle' : 'radio_button_unchecked'}
                      </span>
                    </Button>
                    <Button
                      variant="icon"
                      title={payment.attended ? 'Mark absent' : 'Mark present'}
                      onClick={() => handleToggleAttendance(payment.id, payment.attended === true)}
                      disabled={busy || isWaitlisted}
                      className={payment.attended ? 'is-success' : ''}
                    >
                      <span className="material-symbols-outlined">
                        {payment.attended ? 'person_check' : 'person'}
                      </span>
                    </Button>
                    <Button
                      variant="icon"
                      title="Copy private return link (replaces any existing link)"
                      onClick={() => void handleCopyReturnLink(payment.id, payment.participantName)}
                      disabled={busy}
                      className={copiedReturnLinkId === payment.id ? 'is-success' : ''}
                    >
                      <span className="material-symbols-outlined">
                        {copiedReturnLinkId === payment.id ? 'check' : 'link'}
                      </span>
                    </Button>
                    <Button
                      variant="iconDanger"
                      title="Remove attendee"
                      onClick={() => handleDeletePayment(payment.id, payment.participantName)}
                      disabled={busy || payment.paid || payment.attended === true}
                    >
                      <span className="material-symbols-outlined">close</span>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

const SocialList: React.FC<SocialListProps> = ({ socials, onTogglePaid, onDeletePayment, onDeleteSocial, onAddAttendee, onUpdateSocial, onToggleAttendance, onIssueReturnLink, onManageDrinks }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const notify = (message: string) => {
    setError(message);
  };

  if (socials.length === 0) {
    return (
      <Box variant="card">
        <Typography variant="h3">Social Sessions</Typography>
        <p className="social-meta" style={{ margin: 0 }}>
          No badminton socials recorded yet. Create one on the left to calculate costs and track who
          owes you.
        </p>
      </Box>
    );
  }

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleDeleteSocial = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteSocial(id);
      if (expandedId === id) setExpandedId(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete social');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Box variant="card">
      <div className="social-header" style={{ marginBottom: '0.5rem' }}>
        <div>
          <Typography variant="h3" spacing="xs">Social Sessions</Typography>
          <div className="social-meta">Click a row to drill into attendees and mark payments.</div>
        </div>
      </div>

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
                      <div style={{ maxWidth: '120px' }}>
                        <strong
                          style={{
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={social.name}
                        >
                          {social.name}
                        </strong>
                        <div className="social-meta">{social.date}</div>
                        {social.startTime && (
                          <div className="social-meta">
                            {social.startTime}
                            {social.endTime ? ` - ${social.endTime}` : ''}
                          </div>
                        )}
                      </div>
                    </td>
                    <td>
                      {social.headcountLimit != null ? (
                        <>
                          <strong>{social.participants} registered</strong>
                          {social.totalParticipants > social.participants && (
                            <><br />{social.totalParticipants - social.participants} waitlisted</>
                          )}
                          {unpaidCount > 0 && (
                            <><br /><span className="social-meta text-danger">{unpaidCount} unpaid</span></>
                          )}
                        </>
                      ) : (
                        <>
                          <strong>{social.totalParticipants}</strong>
                          {unpaidCount > 0 && (
                            <div className="social-meta text-danger">{unpaidCount} unpaid</div>
                          )}
                        </>
                      )}
                    </td>
                    <td>
                      {formatMinor(social.totalCostMinor, social.currency)}
                      {social.pricingMode === 'distributed' && social.participants > 0 && (
                        <div className="social-meta">
                          {formatMinor(social.distributedCostMinor, social.currency)}/ea
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge mode={social.pricingMode} priceMinor={social.chargePerPersonMinor} currency={social.currency} />
                    </td>
                    <td>
                      <strong
                        className={
                          social.potentialProfitMinor > 0
                            ? 'text-success'
                            : social.potentialProfitMinor < 0
                              ? 'text-danger'
                              : ''
                        }
                      >
                        {social.potentialProfitMinor > 0 ? '+' : ''}
                        {formatMinor(social.potentialProfitMinor, social.currency)}
                      </strong>
                    </td>
                    <td>
                      <span className="text-success">{formatMinor(social.collectedMinor, social.currency)}</span>{' '}
                      /{' '}
                      <span className={social.outstandingMinor > 0 ? 'text-danger' : ''}>
                        {formatMinor(social.outstandingMinor, social.currency)}
                      </span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        <Button
                          variant="icon"
                          title={isExpanded ? 'Hide details' : 'Manage details'}
                          onClick={() => toggleExpand(social.id)}
                        >
                          <span className="material-symbols-outlined">
                            {isExpanded ? 'expand_less' : 'expand_more'}
                          </span>
                        </Button>
                        <Button
                          variant="iconDanger"
                          title="Delete session"
                          onClick={() => handleDeleteSocial(social.id)}
                          disabled={deletingId === social.id || social.payments.length > 0}
                        >
                          <span className="material-symbols-outlined">delete</span>
                        </Button>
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
                          onToggleAttendance={onToggleAttendance}
                          onIssueReturnLink={onIssueReturnLink}
                          onManageDrinks={onManageDrinks}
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
    </Box>
  );
};

export default SocialList;
