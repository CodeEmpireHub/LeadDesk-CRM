import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StatusBadge, Pagination, EmptyState } from '../src/components/ui/ui.jsx';

describe('StatusBadge', () => {
  it('always shows a text label (colour is supplemental)', () => {
    render(<StatusBadge status="PROPOSAL" />);
    expect(screen.getByText('Quotation sent')).toBeInTheDocument();
  });

  it('labels Won deals/leads distinctly', () => {
    render(<StatusBadge status="WON" />);
    expect(screen.getByText('Converted')).toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('disables previous on page 1 and calls onPage for next', async () => {
    const user = userEvent.setup();
    const onPage = vi.fn();
    render(<Pagination page={1} totalPages={3} total={42} onPage={onPage} />);
    expect(screen.getByLabelText('Previous page')).toBeDisabled();
    await user.click(screen.getByLabelText('Next page'));
    expect(onPage).toHaveBeenCalledWith(2);
  });
});

describe('EmptyState', () => {
  it('renders title, explanation and action', () => {
    render(<EmptyState title="No leads" message="Create one." action={<button type="button">Add</button>} />);
    expect(screen.getByText('No leads')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });
});
