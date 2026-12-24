import { useRef } from 'react';
import { X } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';

// Radix handles focus trapping, Escape, screen reader labels and scroll locking.
export function Modal({ open, title, description, onClose, children, footer, wide = false }) {
  const panelRef = useRef(null);
  const previousRef = useRef(null);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose?.(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="ld-dialog-backdrop" />
        <Dialog.Content
          ref={panelRef}
          className={'ld-dialog-panel ' + (wide ? 'ld-dialog-wide' : '')}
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
            <Dialog.Close asChild><button type="button" aria-label="Close dialog" className="rounded-lg p-1.5 text-muted hover:bg-slate-100"><X className="h-5 w-5" aria-hidden /></button></Dialog.Close>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer ? <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ConfirmModal({ open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, loading = false, onCancel, onConfirm }) {
  return (
    <Modal
      open={open}
      title={title}
      description={message}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={loading} data-autofocus>{cancelLabel}</button>
          <button type="button" className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={loading}>
            {loading ? 'Please wait.' : confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm text-muted">Review this action before confirming.</p>
    </Modal>
  );
}
