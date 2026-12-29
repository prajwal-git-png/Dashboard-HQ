import { ArrowUpRight, Pencil, Pin, RefreshCw } from 'lucide-react';
import { ProjectRecord } from '../types/project';
import { ProjectThumbnail } from './ProjectThumbnail';

interface ProjectItemProps {
  project: ProjectRecord;
  isChecking: boolean;
  canEdit: boolean;
  onCheckStatus: (project: ProjectRecord) => void;
  onTogglePin: (project: ProjectRecord) => void;
  onEdit: (project: ProjectRecord) => void;
}

export function formatStatusLabel(status: ProjectRecord['lastStatus']): string {
  switch (status) {
    case 'online':
      return 'Online';
    case 'degraded':
      return 'Slow';
    case 'offline':
      return 'Offline';
    default:
      return 'Check';
  }
}

export function statusTextColor(status: ProjectRecord['lastStatus']): string {
  switch (status) {
    case 'online':
      return 'text-[#15803D]';
    case 'degraded':
      return 'text-[#B45309]';
    case 'offline':
      return 'text-[#B91C1C]';
    default:
      return 'text-[#4B5563]';
  }
}

export function statusDotClass(status: ProjectRecord['lastStatus']): string {
  switch (status) {
    case 'online':
      return 'bg-[#15803D]';
    case 'degraded':
      return 'bg-[#B45309]';
    case 'offline':
      return 'bg-[#B91C1C]';
    default:
      return 'bg-[#808080]';
  }
}

export function formatHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function safeHref(url: string): string {
  return /^https?:\/\//i.test(url) ? url : '#';
}

export function ProjectCard({
  project,
  isChecking,
  canEdit,
  onCheckStatus,
  onTogglePin,
  onEdit,
}: ProjectItemProps) {
  const hostLabel = project.host || formatHostname(project.url);
  const statusShort = isChecking
    ? '…'
    : project.lastHttpCode > 0
      ? String(project.lastHttpCode)
      : formatStatusLabel(project.lastStatus);

  return (
    <article className="swiss-card group flex flex-col">
      <a
        href={safeHref(project.url)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${project.name}`}
        className="block mb-4"
      >
        <ProjectThumbnail
          src={project.thumbnailUrl}
          name={project.name}
          url={project.url}
          category={project.category}
        />
      </a>

      <div className="flex items-start justify-between gap-3">
        <a
          href={safeHref(project.url)}
          target="_blank"
          rel="noopener noreferrer"
          className="min-w-0 flex-1 group/link"
        >
          <div className="flex items-center gap-2">
            <h3 className="text-[1.1875rem] font-normal tracking-[-0.015em] text-black leading-snug truncate group-hover/link:underline underline-offset-4">
              {project.name}
            </h3>
            {project.pinned && (
              <Pin className="w-3 h-3 text-black fill-current shrink-0" aria-label="Pinned" />
            )}
          </div>
          <p className="text-xs text-[#4B5563] mt-1 truncate">
            {hostLabel}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono">{formatHostname(project.url)}</span>
          </p>
        </a>

        <button
          type="button"
          onClick={() => onCheckStatus(project)}
          disabled={isChecking}
          aria-label={`Check status for ${project.name}`}
          title={
            project.lastLatencyMs > 0
              ? `${formatStatusLabel(project.lastStatus)} · ${project.lastLatencyMs} ms (tap to recheck)`
              : 'Tap to check live status'
          }
          className={`min-h-[32px] px-2 inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums shrink-0 hover:bg-[#F5F1E8] transition-colors cursor-pointer disabled:opacity-50 ${statusTextColor(project.lastStatus)}`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass(project.lastStatus)}`}
            aria-hidden="true"
          />
          {statusShort}
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between text-xs text-[#4B5563]">
        <a
          href={safeHref(project.url)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 min-h-[36px] font-medium uppercase tracking-[0.08em] text-black hover:text-[#4B5563] transition-colors"
        >
          Open
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </a>

        <div className="flex items-center gap-0.5 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity duration-200">
          <button
            type="button"
            onClick={() => onCheckStatus(project)}
            disabled={isChecking}
            aria-label={`Recheck ${project.name}`}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#4B5563] hover:text-black hover:bg-[#F5F1E8] transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>

          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => onTogglePin(project)}
                aria-label={project.pinned ? `Unpin ${project.name}` : `Pin ${project.name}`}
                className={`min-w-[36px] min-h-[36px] flex items-center justify-center hover:bg-[#F5F1E8] transition-colors cursor-pointer ${
                  project.pinned ? 'text-black' : 'text-[#4B5563] hover:text-black'
                }`}
              >
                <Pin className={`w-3.5 h-3.5 ${project.pinned ? 'fill-current' : ''}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onEdit(project)}
                aria-label={`Edit ${project.name}`}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#4B5563] hover:text-black hover:bg-[#F5F1E8] transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProjectListRow({
  project,
  isChecking,
  canEdit,
  onCheckStatus,
  onEdit,
}: ProjectItemProps) {
  const safeUrl = safeHref(project.url);
  return (
    <div className="group flex items-center justify-between gap-3 py-3.5 border-b border-[#E5E7EB] hover:bg-[#F5F1E8]/60 px-2 -mx-2 transition-colors">
      <a
        href={safeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="min-w-0 flex-1 flex items-center gap-3"
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass(project.lastStatus)}`}
          aria-hidden="true"
        />
        <span className="text-[15px] font-medium text-black truncate">{project.name}</span>
        <span className="hidden sm:inline text-xs font-mono text-[#4B5563] truncate">
          {formatHostname(project.url)}
        </span>
      </a>

      <div className="flex items-center gap-1 shrink-0">
        <span
          className={`text-xs font-mono tabular-nums mr-1.5 whitespace-nowrap ${statusTextColor(project.lastStatus)}`}
        >
          {isChecking
            ? 'Checking…'
            : project.lastLatencyMs > 0
              ? `${project.lastLatencyMs} ms`
              : formatStatusLabel(project.lastStatus)}
        </span>

        <button
          type="button"
          onClick={() => onCheckStatus(project)}
          disabled={isChecking}
          aria-label={`Recheck ${project.name}`}
          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#4B5563] hover:text-black transition-colors cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>

        {canEdit && (
          <button
            type="button"
            onClick={() => onEdit(project)}
            aria-label={`Edit ${project.name}`}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#4B5563] hover:text-black transition-colors cursor-pointer"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${project.name}`}
          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-black hover:bg-black hover:text-white transition-colors"
        >
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
