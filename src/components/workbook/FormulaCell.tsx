import { useState } from 'react';
import type { CellFormulaMeta } from '../../engine/workbookFormulas';

interface FormulaCellProps {
  value: string;
  meta: CellFormulaMeta;
  isSelected?: boolean;
  emphasis?: 'normal' | 'strong' | 'negative' | 'positive';
  onSelect: (meta: CellFormulaMeta) => void;
  onHover?: (meta: CellFormulaMeta | null) => void;
}

export function FormulaCell({
  value,
  meta,
  isSelected = false,
  emphasis = 'normal',
  onSelect,
  onHover,
}: FormulaCellProps) {
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const handleEnter = (e: React.MouseEvent<HTMLTableCellElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const popWidth = 320;
    const popHeight = 152;
    const left = Math.min(window.innerWidth - popWidth - 12, Math.max(12, rect.left));
    const top =
      rect.bottom + 8 + popHeight > window.innerHeight
        ? Math.max(12, rect.top - popHeight - 8)
        : rect.bottom + 6;
    setCoords({ top, left });
    onHover?.(meta);
  };

  const handleLeave = () => {
    setCoords(null);
    onHover?.(null);
  };

  const colorClass =
    emphasis === 'strong'
      ? 'formula-val-strong'
      : emphasis === 'negative'
        ? 'formula-val-neg'
        : emphasis === 'positive'
          ? 'formula-val-pos'
          : '';

  return (
    <td
      className={`formula-cell ${isSelected ? 'selected' : ''} ${colorClass}`}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onClick={() => onSelect(meta)}
      tabIndex={0}
      onFocus={() => onSelect(meta)}
    >
      <span className="formula-corner" aria-hidden="true" />
      <span className="mono">{value}</span>

      {coords && (
        <div
          className="formula-popover"
          style={{ top: coords.top, left: coords.left }}
          role="tooltip"
        >
          <div className="formula-popover-head">
            <span className="mono" style={{ fontWeight: 600, color: '#F7C9B6' }}>
              {meta.cellRef}
            </span>
            <span style={{ opacity: 0.85 }}>{meta.label}</span>
          </div>
          <div className="formula-popover-code mono">{meta.formula}</div>
          <div className="formula-popover-sub mono">{meta.substituted}</div>
          <div className="formula-popover-desc">{meta.plainExplanation}</div>
        </div>
      )}
    </td>
  );
}
