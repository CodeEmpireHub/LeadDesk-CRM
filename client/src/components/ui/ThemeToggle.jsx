import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { applyTheme, readTheme } from '../../utils/theme.js';

export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || readTheme());
  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  function toggleTheme() {
    const next = isDark ? 'light' : 'dark';
    applyTheme(next, true);
    setTheme(next);
  }

  return (
    <Tooltip.Provider delayDuration={350}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button type="button" aria-label={label} onClick={toggleTheme} className="ld-theme-button btn-ghost h-10 w-10 shrink-0 p-2 text-ink">
            {isDark ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal><Tooltip.Content side="bottom" sideOffset={6} className="ld-tooltip">{label}<Tooltip.Arrow className="ld-tooltip-arrow" /></Tooltip.Content></Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
