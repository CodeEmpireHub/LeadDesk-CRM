export const LEAD_STEPS = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON'];

export function allowedLeadTransitions(lead, role) {
  if (!lead || lead.archivedAt || ['WON', 'LOST'].includes(lead.status)) return [];
  const index = LEAD_STEPS.indexOf(lead.status);
  if (index < 0) return [];
  const allowed = [LEAD_STEPS[index + 1], 'LOST'].filter(Boolean);
  if (index > 0 && ['ADMIN', 'MANAGER'].includes(role)) allowed.push(LEAD_STEPS[index - 1]);
  return allowed;
}

export function nextLeadAction(lead) {
  if (!lead || lead.archivedAt) return null;
  const openQuote = lead.deal?.stage === 'OPEN' && Number(lead.deal.amountPaise) > 0;
  switch (lead.status) {
    case 'NEW': return { kind: 'status', status: 'CONTACTED', label: 'Mark contacted', hint: 'Call or message this inquiry first, then record that you contacted them.' };
    case 'CONTACTED': return { kind: 'status', status: 'QUALIFIED', label: 'Mark interested', hint: 'Confirm that they are interested in your product or service.' };
    case 'QUALIFIED': return openQuote
      ? { kind: 'status', status: 'PROPOSAL', label: 'Mark quotation sent', hint: 'Share the agreed quotation yourself, then record that it was sent.' }
      : { kind: 'quote', label: 'Create quotation', hint: 'Record the expected sale and amount before moving forward.' };
    case 'PROPOSAL': return openQuote
      ? { kind: 'status', status: 'WON', label: 'Convert to customer', hint: 'When your customer accepts the offer, confirm the sale.' }
      : { kind: 'quote', label: 'Add quotation amount', hint: 'An open quotation with a positive amount is required before conversion.' };
    default: return null;
  }
}
