import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { allowedLeadTransitions, nextLeadAction } from '../../utils/leadWorkflow.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '../../services/api.js';
import { Modal } from '../../components/ui/Modal.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { STATUS_LABELS } from '../../utils/format.js';

const ORDER = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'];

function needsReason(from, to) {
  if (to === 'LOST') return true;
  const diff = ORDER.indexOf(to) - ORDER.indexOf(from);
  return diff === -1 && !['WON', 'LOST'].includes(to);
}

function helperText(from, to) {
  if (to === 'WON') return 'Confirm that the customer accepted the quotation. This creates the customer record, closes the deal and records the sale. A positive open quotation is required.';
  if (to === 'LOST') return 'This closes the inquiry and any open quotation. Enter why it did not convert. You cannot reopen it.';
  if (needsReason(from, to)) return 'Moving backwards is a correction: admins and managers must give a reason, which is saved in the activity history.';
  return `Move this lead from ${STATUS_LABELS[from]} to ${STATUS_LABELS[to]}?`;
}

/** Confirmation (with reason when required) before calling the status API. Server rules always win. */
export function StatusTransitionModal({ lead, nextStatus, onClose }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const open = Boolean(lead && nextStatus);
  const reasonRequired = lead && nextStatus ? needsReason(lead.status, nextStatus) : false;

  const mutation = useMutation({
    mutationFn: () => api.changeLeadStatus(lead.id, { status: nextStatus, ...(reason.trim() ? { reason: reason.trim() } : {}) }),
    onSuccess: async (updated) => {
      toast(`Lead moved to ${STATUS_LABELS[updated.status] || updated.status}.`);
      await queryClient.invalidateQueries();
      setReason('');
      onClose?.();
    },
    onError: (err) => {
      setError(apiErrorMessage(err, 'This move is not allowed.'));
      toast(apiErrorMessage(err, 'This move is not allowed.'), 'error');
    },
  });

  if (!open) return null;
  return (
    <Modal
      open={open}
      title={`Move to ${STATUS_LABELS[nextStatus]}`}
      description={helperText(lead.status, nextStatus)}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={mutation.isPending}>Cancel</button>
          <button
            type="button"
            className={nextStatus === 'LOST' ? 'btn-danger' : 'btn-primary'}
            disabled={mutation.isPending || (reasonRequired && reason.trim().length < 3)}
            onClick={() => { setError(''); mutation.mutate(); }}
          >
            {mutation.isPending ? 'Moving…' : `Move to ${STATUS_LABELS[nextStatus]}`}
          </button>
        </>
      }
    >
      {reasonRequired ? (
        <div>
          <label htmlFor="status-reason" className="label">{nextStatus === 'LOST' ? 'Loss reason *' : 'Reason *'}</label>
          <textarea
            id="status-reason"
            className="input"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={nextStatus === 'LOST' ? 'e.g. Budget postponed to next quarter' : 'Why is this lead moving backwards?'}
            data-autofocus
          />
          <p className="mt-1 text-xs text-muted">Saved in the lead activity history.</p>
        </div>
      ) : (
        <p className="text-sm text-slate-700">
          {lead.name} · currently <strong>{STATUS_LABELS[lead.status]}</strong>
        </p>
      )}
      {error ? <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
    </Modal>
  );
}

/** Accessible status <select> that opens the transition confirmation above. */
export function StatusChanger({ lead, role, disabled = false, className = '' }) {
  const [pending, setPending] = useState('');
  if (!lead) return null;
  const options = allowedLeadTransitions(lead, role);
  if (!options.length) return null;
  return (
    <>
      <label className="sr-only" htmlFor={`status-${lead.id}`}>Move {lead.name} to stage</label>
      <select
        id={`status-${lead.id}`}
        className={`input py-1.5 text-sm ${className || 'w-auto'}`}
        value={lead.status}
        disabled={disabled}
        onChange={(e) => {
          if (e.target.value !== lead.status) setPending(e.target.value);
        }}
      >
        {[lead.status, ...options].map((s) => (
          <option key={s} value={s} disabled={s === lead.status}>{STATUS_LABELS[s]}</option>
        ))}
      </select>
      {pending ? <StatusTransitionModal lead={lead} nextStatus={pending} onClose={() => setPending('')} /> : null}
    </>
  );
}

/** Show one suggested action rather than every possible stage at once. */
export function NextLeadAction({ lead, onOpenQuote, compact = false }) {
  const [pending, setPending] = useState('');
  const action = nextLeadAction(lead);
  if (!action) return null;
  const className = 'btn-primary ' + (compact ? 'w-full px-2 text-xs' : '');
  return (
    <div className={compact ? 'space-y-2' : 'flex flex-wrap items-center justify-between gap-3'}>
      {!compact ? <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Next step</p><p className="mt-1 text-sm text-muted">{action.hint}</p></div> : null}
      {action.kind === 'quote' ? (
        onOpenQuote ? <button type="button" className={className} onClick={onOpenQuote}>{action.label}<ArrowRight className="h-4 w-4" aria-hidden /></button>
          : <Link to={'/leads/' + lead.id + '?tab=deal'} className={className}>{action.label}<ArrowRight className="h-4 w-4" aria-hidden /></Link>
      ) : (
        <button type="button" className={className} onClick={() => setPending(action.status)}>{action.label}<ArrowRight className="h-4 w-4" aria-hidden /></button>
      )}
      {pending ? <StatusTransitionModal lead={lead} nextStatus={pending} onClose={() => setPending('')} /> : null}
    </div>
  );
}
