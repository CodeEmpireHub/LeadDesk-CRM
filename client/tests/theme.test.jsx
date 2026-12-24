import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ThemeToggle from '../src/components/ui/ThemeToggle.jsx';
import { applyTheme, readTheme, THEME_KEY } from '../src/utils/theme.js';

beforeEach(() => {
  localStorage.clear();
  applyTheme(readTheme());
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('ThemeToggle', () => {
  it('toggles both directions and persists the choice', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    expect(document.documentElement.dataset.theme).toBe('light');
    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });
  it('restores a saved dark preference on load', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    applyTheme(readTheme());
    render(<ThemeToggle />);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();
  });
  it('uses light mode for invalid stored preferences', () => {
    localStorage.setItem(THEME_KEY, 'invalid');
    expect(readTheme()).toBe('light');
  });
});
