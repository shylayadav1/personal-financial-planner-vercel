import { useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTipProps {
  label: string;
  explanation: string;
}

export function InfoTip({ label, explanation }: InfoTipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="infotip-wrap">
      <button
        type="button"
        className="infotip-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={label}
      >
        <HelpCircle size={13} />
        <span>{label}</span>
      </button>
      {open && (
        <span className="infotip-box" role="note">
          {explanation}
        </span>
      )}
    </span>
  );
}
