import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from '../src/components/ui/Modal.jsx';
import { Drawer } from '../src/components/ui/Drawer.jsx';

function Example({ drawer = false }) {
  const [open, setOpen] = useState(false);
  const Component = drawer ? Drawer : Modal;
  return <><button onClick={() => setOpen(true)}>Open form</button><Component open={open} title="Create inquiry" description="Enter an inquiry name." onClose={() => setOpen(false)}><label htmlFor="dialog-name">Name</label><input id="dialog-name" /><button type="button" onClick={() => setOpen(false)}>Done</button></Component></>;
}

describe('accessible overlays', () => {
  it('focuses a form field and closes the modal with Escape', async () => {
    const user = userEvent.setup();
    render(<Example />);
    const trigger = screen.getByRole('button', { name: 'Open form' });
    await user.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Create inquiry' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('opens and closes the accessible drawer', async () => {
    const user = userEvent.setup();
    render(<Example drawer />);
    await user.click(screen.getByRole('button', { name: 'Open form' }));
    expect(screen.getByRole('dialog', { name: 'Create inquiry' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
