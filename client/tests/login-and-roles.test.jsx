import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  csrf: vi.fn(),
  team: vi.fn(),
  teamReport: vi.fn(),
  listUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  assignableUsers: vi.fn(),
}));

vi.mock('../src/services/api.js', () => ({
  api: mocks,
  apiErrorMessage: (error, fallback = 'Something went wrong.') =>
    error?.response?.data?.error?.message || fallback,
  fieldErrors: () => ({}),
  apiClient: {},
}));

import { AuthProvider } from '../src/app/AuthContext.jsx';
import LoginPage from '../src/features/auth/LoginPage.jsx';
import TeamPage from '../src/features/team/TeamPage.jsx';
import { ToastProvider } from '../src/components/ui/Toast.jsx';

function renderWithProviders(ui, { user = null } = {}) {
  mocks.me.mockResolvedValue(user);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>{ui}</AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const managerUser = {
  id: 'mgr-1', name: 'Ananya Sharma', email: 'manager1@example.test', role: 'MANAGER', active: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.me.mockRejectedValue(new Error('unauthenticated'));
  mocks.logout.mockResolvedValue({});
  mocks.csrf.mockResolvedValue({});
  mocks.teamReport.mockResolvedValue({ data: [] });
  mocks.listUsers.mockResolvedValue({ data: [] });
  mocks.assignableUsers.mockResolvedValue([]);
});

describe('LoginPage form + states', () => {
  it('shows field errors for empty submit', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it('calls login with typed credentials on valid submit', async () => {
    const user = userEvent.setup();
    mocks.login.mockResolvedValue({ id: '1', name: 'Test', role: 'EMPLOYEE' });
    renderWithProviders(<LoginPage />);
    await user.type(screen.getByLabelText(/Email/), 'employee1@example.test');
    await user.type(screen.getByLabelText(/Password/), 'EmployeePass123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(mocks.login).toHaveBeenCalledWith('employee1@example.test', 'EmployeePass123!');
  });

  it('shows the server generic error on failed login', async () => {
    const user = userEvent.setup();
    mocks.login.mockRejectedValue({
      response: { data: { error: { message: 'Invalid email or password.' } } },
    });
    renderWithProviders(<LoginPage />);
    await user.type(screen.getByLabelText(/Email/), 'employee1@example.test');
    await user.type(screen.getByLabelText(/Password/), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
  });

  it('redirects an already signed-in user away from /login', async () => {
    renderWithProviders(<LoginPage />, { user: managerUser });
    // Once /me resolves, LoginPage redirects away and the form unmounts.
    await waitFor(() => {
      expect(screen.queryByLabelText(/Password/)).not.toBeInTheDocument();
    });
  });
});

describe('role-gated Team view (manager is read-only)', () => {
  it('manager sees direct reports but no create/edit controls', async () => {
    const user = userEvent.setup();
    mocks.team.mockResolvedValue([
      { id: 'mgr-1', name: 'Ananya Sharma', email: 'manager1@example.test', role: 'MANAGER', managerId: null, active: true },
      { id: 'emp-1', name: 'Rohit Verma', email: 'employee1@example.test', role: 'EMPLOYEE', managerId: 'mgr-1', active: true },
    ]);
    renderWithProviders(<TeamPage />, { user: managerUser });

    expect(await screen.findByText('Rohit Verma')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Create account/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Rohit Verma/ })).not.toBeInTheDocument();
    await user.click(screen.getByText('Rohit Verma')); // table is interactive/stable
  });
});
