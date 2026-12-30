import { X } from 'lucide-react';
import type { SavedStoreState } from '../state/usePlannerState';
import type { UserFinancialPlan } from '../types/finance';
import { InputsWorkspace } from './InputsWorkspace';

interface EditDetailsDrawerProps {
  open: boolean;
  onClose: () => void;
  store: SavedStoreState;
  plan: UserFinancialPlan;
  onUpdatePlan: (updater: (prev: UserFinancialPlan) => UserFinancialPlan) => void;
  onReopenOnboarding: () => void;
  onSelectPlan: (id: string) => void;
  onCreateFromPreset: (presetId: string) => void;
  onApplyPresetToCurrent: (presetId: string) => void;
  onDuplicateActive: () => void;
  onDeletePlan: (id: string) => void;
  onImportJson: (json: string) => boolean;
}

export function EditDetailsDrawer({
  open,
  onClose,
  ...workspaceProps
}: EditDetailsDrawerProps) {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        aria-label="Edit financial details"
      >
        <div className="drawer-header">
          <div>
            <h2 style={{ fontSize: 22 }}>Edit Your Financial Details</h2>
            <p className="card-subtitle" style={{ marginTop: 2 }}>
              Changes save automatically and update your goal, tree, and 5-year projection live.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            aria-label="Close drawer"
          >
            <X size={16} /> Done
          </button>
        </div>

        <div className="drawer-body">
          <InputsWorkspace
            {...workspaceProps}
            onReopenOnboarding={() => {
              onClose();
              workspaceProps.onReopenOnboarding();
            }}
          />
        </div>
      </aside>
    </div>
  );
}
