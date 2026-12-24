import { useRef } from 'react';
import { X } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';

export function Drawer({ open, title, description, onClose, children }) {
  const panelRef = useRef(null);
  const previousRef = useRef(null);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose?.(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="ld-dialog-backdrop ld-drawer-overlay" />
        <Dialog.Content ref={panelRef} className="ld-drawer-panel"
          onOpenAutoFocus={(event) => {
            previousRef.current = document.activeElement;
            const target = panelRef.current?.querySelector('[data-autofocus], input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
            if (target) { event.preventDefault(); target.focus(); }
          }}
          onCloseAutoFocus={(event) => {
            if (previousRef.current?.isConnected) { event.preventDefault(); previousRef.current.focus(); }
          }}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <Dialog.Title className="text-lg font-semibold text-ink">{title}</Dialog.Title>
              <Dialog.Description className={description ? 'mt-1 text-sm text-muted' : 'sr-only'}>{description || title}</Dialog.Description>
            </div>
            <Dialog.Close asChild><button type="button" aria-label="Close panel" className="rounded-lg p-1.5 text-muted hover:bg-slate-100"><X className="h-5 w-5" aria-hidden /></button></Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
