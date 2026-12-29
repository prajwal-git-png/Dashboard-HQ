import { ArrowUpRight, GitBranch, Pencil, Pin, RefreshCw } from 'lucide-react';
import { ProjectRecord } from '../types/project';
import { ProjectThumbnail } from './ProjectThumbnail';

interface ProjectCardProps {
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
      return 'Unchecked';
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
}: ProjectCardProps) {
  const hostLabel = project.host || formatHostname(project.url);
  const statusLabel = formatStatusLabel(project.lastStatus);

  return (
    <article className="swiss-card group flex flex-col h-full">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <span className="text-[11px] uppercase tracking-[0.1em] text-[#4B5563] truncate">
          {project.category}
          <span className="mx-1.5" aria-hidden="true">·</span>
          {hostLabel}
          {project.pinned && (
            <>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="text-black font-medium">Pinned</span>
            </>
          )}
        </span>
        <span className={`text-[11px] font-medium uppercase tracking-[0.08em] tabular-nums whitespace-nowrap shrink-0 ${statusTextColor(project.lastStatus)}`}>
          {isChecking ? 'Checking…' : statusLabel}
          {!isChecking && project.lastHttpCode > 0 && ` ${project.lastHttpCode}`}
        </span>
      </div>

      <a
        href={safeHref(project.url)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${project.name} in a new tab`}
        className="block mb-4"
      >
        <ProjectThumbnail
          src={project.thumbnailUrl}
          name={project.name}
          url={project.url}
          category={project.category}
        />
      </a>

      <div className="flex-1 flex flex-col">
        <h3 className="text-[1.375rem] font-normal tracking-[-0.015em] text-black leading-snug">
          {project.name}
        </h3>
        <p className="text-xs font-mono text-[#4B5563] mt-1 truncate">
          {formatHostname(project.url)}
          {project.lastLatencyMs > 0 && (
            <>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="tabular-nums">{project.lastLatencyMs} ms</span>
            </>
          )}
        </p>

        {project.description && (
          <p className="text-sm text-[#4B5563] mt-2.5 leading-relaxed line-clamp-2">
            {project.description}
          </p>
        )}

        <div className="mt-auto pt-5 flex items-center justify-between gap-2 border-t border-[#E5E7EB]">
          <a
            href={safeHref(project.url)}
            target="_blank"
            rel="noopener noreferrer"
            className="swiss-button min-h-[44px] py-2.5 px-4 text-xs"
          >
            Open app
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </a>

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => onCheckStatus(project)}
              disabled={isChecking}
              aria-label={`Check status for ${project.name}`}
              title="Check live status"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-black hover:bg-[#F5F1E8] transition-colors cursor-pointer disabled:opacity-40"
            >
              <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>

            {project.repoUrl && /^https?:\/\//i.test(project.repoUrl) && (
              <a
                href={safeHref(project.repoUrl)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open repository for ${project.name}`}
                title="Open repository"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-black hover:bg-[#F5F1E8] transition-colors"
              >
                <GitBranch className="w-4 h-4" aria-hidden="true" />
              </a>
            )}

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => onTogglePin(project)}
                  aria-label={project.pinned ? `Unpin ${project.name}` : `Pin ${project.name} to hero`}
                  title={project.pinned ? 'Unpin from hero' : 'Pin to hero'}
                  className={`min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#F5F1E8] transition-colors cursor-pointer ${
                    project.pinned ? 'text-black' : 'text-[#4B5563]'
                  }`}
                >
                  <Pin className={`w-4 h-4 ${project.pinned ? 'fill-current' : ''}`} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(project)}
                  aria-label={`Edit ${project.name}`}
                  title="Edit project"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-black hover:bg-[#F5F1E8] transition-colors cursor-pointer"
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
