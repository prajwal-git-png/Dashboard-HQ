import { FormEvent, useEffect, useState } from 'react';
import { ChevronDown, Trash2, X } from 'lucide-react';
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
  { label: 'Auto', value: '' },
  { label: 'Notes', value: '/src/assets/images/thumb_synth_notes_1798525305606.jpg' },
  { label: 'Palette', value: '/src/assets/images/thumb_palette_lab_1798525305821.jpg' },
  { label: 'Paper', value: '/src/assets/images/thumb_habit_pulse_1798525306350.jpg' },
  { label: 'Dark', value: '/src/assets/images/thumb_prompt_vault_1798525307128.jpg' },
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
  const [showMore, setShowMore] = useState(false);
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
      setShowMore(Boolean(editing.repoUrl || editing.thumbnailUrl || editing.description));
    } else {
      setForm(EMPTY_PROJECT_FORM);
      setShowMore(false);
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
      <div className="w-full max-w-md bg-white text-black h-full overflow-y-auto border-l border-black flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E5E7EB]">
          <h2 id="project-drawer-title" className="text-2xl font-light tracking-[-0.02em]">
            {editing ? 'Edit project' : 'Add project'}
          </h2>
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
              Name *
            </label>
            <input
              id="proj-name"
              type="text"
              required
              autoFocus
              maxLength={FIELD_LIMITS.nameMax}
              placeholder="Weekend App"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="swiss-input"
            />
          </div>

          <div>
            <label htmlFor="proj-url" className="block eyebrow mb-2">
              Live URL *
            </label>
            <input
              id="proj-url"
              type="text"
              inputMode="url"
              required
              maxLength={FIELD_LIMITS.urlMax}
              placeholder="my-app.vercel.app"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              className="swiss-input font-mono text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="proj-category" className="block eyebrow mb-2">
                Type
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

          <label className="flex items-center gap-3 min-h-[40px] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
              className="w-4 h-4 accent-black"
            />
            <span className="text-sm text-black">Pin to featured card</span>
          </label>

          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className="flex items-center justify-between py-3 border-t border-b border-[#E5E7EB] text-xs uppercase tracking-[0.08em] text-[#4B5563] hover:text-black cursor-pointer"
          >
            <span>More options</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${showMore ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {showMore && (
            <div className="flex flex-col gap-4">
              <div>
                <label htmlFor="proj-thumb" className="block eyebrow mb-2">
                  Thumbnail URL
                </label>
                <input
                  id="proj-thumb"
                  type="text"
                  maxLength={FIELD_LIMITS.thumbnailUrlMax}
                  placeholder="Optional image URL"
                  value={form.thumbnailUrl}
                  onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })}
                  className="swiss-input font-mono text-sm"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {THUMBNAIL_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setForm({ ...form, thumbnailUrl: preset.value })}
                      className={`px-2.5 py-1 text-[11px] uppercase tracking-[0.06em] border transition-colors cursor-pointer whitespace-nowrap ${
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

              <div>
                <label htmlFor="proj-repo" className="block eyebrow mb-2">
                  Repo URL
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
                  Note
                </label>
                <textarea
                  id="proj-desc"
                  rows={2}
                  maxLength={FIELD_LIMITS.descriptionMax}
                  placeholder="Optional short note..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="swiss-input resize-none"
                />
              </div>
            </div>
          )}

          <div className="mt-auto pt-4 flex gap-3">
            <button type="submit" disabled={saving} className="swiss-button flex-1">
              {saving ? 'Saving…' : editing ? 'Save' : 'Add'}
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
              Remove
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
