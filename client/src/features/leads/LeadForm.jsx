import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage, fieldErrors } from '../../services/api.js';
import { Drawer } from '../../components/ui/Drawer.jsx';
import { FieldError } from '../../components/ui/ui.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { paiseToRupeesInput, rupeesToPaise } from '../../utils/format.js';

const leadFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Lead name is required').max(150),
    company: z.string().trim().max(150).optional(),
    email: z.string().trim().refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address').optional(),
    phone: z.string().trim().refine((v) => !v || /^\+?[0-9\s\-()]{7,20}$/.test(v), 'Enter a valid phone number').optional(),
    source: z.enum(['WEBSITE', 'REFERRAL', 'EMAIL', 'PHONE', 'OTHER']),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
    estimatedRupees: z.coerce.number().min(0, 'Value cannot be negative').max(100000000, 'Value is too large').optional(),
    ownerId: z.string().optional(),
  })
  .refine((v) => Boolean(v.email?.trim() || v.phone?.trim()), {
    message: 'Provide at least an email or a phone number',
    path: ['email'],
  });

const emptyValues = {
  name: '', company: '', email: '', phone: '', source: 'OTHER', priority: 'MEDIUM', estimatedRupees: '', ownerId: '',
};

/**
 * Create/edit lead drawer. Status, owner (on edit) and archive state are
 * deliberately NOT editable here - they have dedicated, authorized endpoints.
 */
export default function LeadForm({ open, lead = null, assignableUsers = [], currentUser, onClose }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [serverFieldErrors, setServerFieldErrors] = useState({});
  const isEdit = Boolean(lead);

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(leadFormSchema),
    defaultValues: emptyValues,
  });

  useEffect(() => {
    if (!open) return;
    setServerFieldErrors({});
    reset(
      lead
        ? {
            name: lead.name || '',
            company: lead.company || '',
            email: lead.email || '',
            phone: lead.phone || '',
            source: lead.source || 'OTHER',
            priority: lead.priority || 'MEDIUM',
            estimatedRupees: paiseToRupeesInput(lead.estimatedValuePaise),
            ownerId: lead.ownerId || '',
          }
        : { ...emptyValues, ownerId: currentUser ? String(currentUser.id) : '' }
    );
  }, [open, lead, currentUser, reset]);

  const mutation = useMutation({
    mutationFn: (values) => {
      const body = {
        name: values.name.trim(),
        company: (values.company || '').trim(),
        email: (values.email || '').trim().toLowerCase(),
        phone: (values.phone || '').trim(),
        source: values.source,
        priority: values.priority,
        estimatedValuePaise: rupeesToPaise(values.estimatedRupees || 0),
      };
      if (!isEdit && values.ownerId) body.ownerId = values.ownerId;
      return isEdit ? api.updateLead(lead.id, body) : api.createLead(body);
    },
    onSuccess: async () => {
      toast(isEdit ? 'Lead updated.' : 'Lead created.');
      await queryClient.invalidateQueries();
      onClose();
    },
    onError: (error) => {
      setServerFieldErrors(fieldErrors(error));
      toast(apiErrorMessage(error, 'Could not save this lead.'), 'error');
    },
  });

  const showOwnerPicker = !isEdit && currentUser?.role !== 'EMPLOYEE' && assignableUsers.length > 0;
  const err = (field) => errors[field]?.message || serverFieldErrors[field];

  return (
    <Drawer
      open={open}
      title={isEdit ? 'Edit inquiry' : 'Add new inquiry'}
      description={isEdit ? 'Status and assignment are changed separately.' : 'New inquiries begin at the first stage. Add contact details so you can follow up.'}
      onClose={onClose}
    >
      <form className="space-y-4" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
        <div>
          <label htmlFor="lead-name" className="label">Lead / customer name *</label>
          <input id="lead-name" className="input" {...register('name')} aria-invalid={Boolean(err('name'))} />
          <FieldError>{err('name')}</FieldError>
        </div>
        <div>
          <label htmlFor="lead-company" className="label">Company</label>
          <input id="lead-company" className="input" {...register('company')} />
          <FieldError>{err('company')}</FieldError>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lead-email" className="label">Email</label>
            <input id="lead-email" type="email" className="input" placeholder="name@company.example" {...register('email')} aria-invalid={Boolean(err('email'))} />
            <FieldError>{err('email')}</FieldError>
          </div>
          <div>
            <label htmlFor="lead-phone" className="label">Phone</label>
            <input id="lead-phone" type="tel" className="input" placeholder="+91 ..." {...register('phone')} aria-invalid={Boolean(err('phone'))} />
            <FieldError>{err('phone')}</FieldError>
          </div>
        </div>
        <p className="-mt-2 text-xs text-muted">At least an email or a phone number is required.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lead-source" className="label">Source</label>
            <select id="lead-source" className="input" {...register('source')}>
              <option value="WEBSITE">Website</option>
              <option value="REFERRAL">Referral</option>
              <option value="EMAIL">Email</option>
              <option value="PHONE">Phone</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div>
            <label htmlFor="lead-priority" className="label">Priority</label>
            <select id="lead-priority" className="input" {...register('priority')}>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="lead-value" className="label">Estimated deal value (₹)</label>
          <input id="lead-value" type="number" min="0" step="1" inputMode="numeric" className="input" placeholder="0" {...register('estimatedRupees')} aria-invalid={Boolean(err('estimatedRupees'))} />
          <FieldError>{err('estimatedRupees')}</FieldError>
        </div>
        {showOwnerPicker ? (
          <div>
            <label htmlFor="lead-owner" className="label">Assign to</label>
            <select id="lead-owner" className="input" {...register('ownerId')}>
              {assignableUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Add inquiry'}
          </button>
        </div>
      </form>
    </Drawer>
  );
}
