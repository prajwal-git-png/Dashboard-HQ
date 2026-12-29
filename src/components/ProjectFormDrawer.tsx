import { FormEvent, useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  HOST_OPTIONS,
  PROJECT_CATEGORIES,
  ProjectCategory,
  ProjectFormInput,
  ProjectRecord,
} from '../types/project';
import { EMPTY_PROJECT_FORM } from '../data/samples';
import { validateProjectInput } from '../services/projectsService';

const THUMBNAIL_PRESETS = [
  { label: 'None (Typographic)', value: '' },
  { label: 'Notes Grid', value: '/src/assets/images/thumb_synth_notes_1798525305606.jpg' },
  { label: 'Palette Tool', value: '/src/assets/images/thumb_palette_lab_1798525305821.jpg' },
  { label: 'Paper Tracker', value: '/src/assets/images/thumb_habit_pulse_1798525306350.jpg' },
  { label: 'Dark Console', value: '/src/assets/images/thumb_prompt_vault_1798525307128.jpg' },
];

interface ProjectFormDrawerProps {
  open: boolean;
  editing: ProjectRecord | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (input: ProjectFormInput) => Promise<void>;
  onDelete?: (project: ProjectRecord) => Promise<void>;
}

export function ProjectFormDrawer({
  open,
  editing,
  saving,
  onClose,
  onSubmit,
  onDelete,
}: ProjectFormDrawerProps) {
  const [form, setForm] = useState<ProjectFormInput>(EMPTY_PROJECT_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setForm({
        name: editing.name,
        url: editing.url,
        repoUrl: editing.repoUrl,
        description: editing.description,
        category: editing.category,
        host: editing.host || 'Vercel',
        thumbnailUrl: editing.thumbnailUrl,
        pinned: editing.pinned,
      });
    } else {
      setForm(EMPTY_PROJECT_FORM);
    }
  }, [open, editing]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateProjectInput(form);
    if (!check.valid) {
      setError(check.error || 'Please review the fields.');
      return;
    }
    setError('');
    try {
      await onSubmit(check.sanitized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white text-black h-full overflow-y-auto border-l border-black flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E5E7EB]">
          <div>
            <p className="eyebrow">{editing ? 'Edit Entry' : 'New Entry'}</p>
            <h2 id="project-drawer-title" className="text-2xl mt-1">
              {editing ? editing.name : 'Add deployed project'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close form"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#F5F1E8] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex-1 flex flex-col gap-5">
          {error && (
            <div className="border-t-2 border-[#B91C1C] bg-[#F5F1E8] p-3 text-sm text-[#B91C1C]" role="alert">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="proj-name" className="block eyebrow mb-2">
              Project name *
            </label>
            <input
              id="proj-name"
              type="text"
              required
              maxLength={FIELD_LIMITS.nameMax}
              placeholder="e.g. Weekend Kanban"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="swiss-input"
            />
          </div>

          <div>
            <label htmlFor="proj-url" className="block eyebrow mb-2">
              Live deployed URL *
            </label>
            <input
              id="proj-url"
              type="text"
              inputMode="url"
              required
              maxLength={FIELD_LIMITS.urlMax}
              placeholder="https://my-app.vercel.app"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              className="swiss-input font-mono text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="proj-category" className="block eyebrow mb-2">
                Category
              </label>
              <select
                id="proj-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ProjectCategory })}
                className="swiss-input"
              >
                {PROJECT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="proj-host" className="block eyebrow mb-2">
                Host
              </label>
              <select
                id="proj-host"
                value={HOST_OPTIONS.includes(form.host) ? form.host : 'Other'}
                onChange={(e) => setForm({ ...form, host: e.target.value })}
                className="swiss-input"
              >
                {HOST_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="proj-repo" className="block eyebrow mb-2">
              Repository URL (optional)
            </label>
            <input
              id="proj-repo"
              type="text"
              inputMode="url"
              maxLength={FIELD_LIMITS.repoUrlMax}
              placeholder="https://github.com/you/repo"
              value={form.repoUrl}
              onChange={(e) => setForm({ ...form, repoUrl: e.target.value })}
              className="swiss-input font-mono text-sm"
            />
          </div>

          <div>
            <label htmlFor="proj-desc" className="block eyebrow mb-2">
              Short note (optional)
            </label>
            <textarea
              id="proj-desc"
              rows={2}
              maxLength={FIELD_LIMITS.descriptionMax}
              placeholder="What this prototype does..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="swiss-input resize-none"
            />
          </div>

          <div>
            <label htmlFor="proj-thumb" className="block eyebrow mb-2">
              Preview thumbnail URL (optional)
            </label>
            <input
              id="proj-thumb"
              type="text"
              maxLength={FIELD_LIMITS.thumbnailUrlMax}
              placeholder="https://... or choose a preset below"
              value={form.thumbnailUrl}
              onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })}
              className="swiss-input font-mono text-sm"
            />
            <div className="flex flex-wrap gap-2 mt-2.5">
              {THUMBNAIL_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setForm({ ...form, thumbnailUrl: preset.value })}
                  className={`px-3 py-1.5 text-[11px] uppercase tracking-[0.06em] border transition-colors cursor-pointer whitespace-nowrap ${
                    form.thumbnailUrl === preset.value
                      ? 'bg-black text-white border-black'
                      : 'bg-white text-black border-[#E5E7EB] hover:border-black'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none border-t border-[#E5E7EB] pt-3">
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
              className="w-4 h-4 accent-black"
            />
            <span className="text-sm text-black">Pin as featured launch card</span>
          </label>

          <div className="mt-auto pt-4 border-t border-[#E5E7EB] flex flex-col sm:flex-row gap-3">
            <button type="submit" disabled={saving} className="swiss-button flex-1">
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add project'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="swiss-button swiss-button--outline"
            >
              Cancel
            </button>
          </div>

          {editing && onDelete && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                void onDelete(editing);
              }}
              className="min-h-[44px] flex items-center justify-center gap-2 text-xs uppercase tracking-[0.08em] text-[#B91C1C] hover:bg-[#F5F1E8] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Remove project
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
