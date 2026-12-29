import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { ProjectRecord } from '../types/project';
import { formatHostname, formatStatusLabel, statusTextColor } from './ProjectCard';

interface StatusTableProps {
  projects: ProjectRecord[];
  checkingIds: Set<string>;
  onCheckOne: (project: ProjectRecord) => void;
}

function formatCheckedTime(iso: string): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Never';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function StatusTable({ projects, checkingIds, onCheckOne }: StatusTableProps) {
  if (!projects.length) {
    return (
      <div className="border-t border-black pt-6 text-sm text-[#4B5563]">
        No projects to monitor yet. Add a deployed URL to run live HTTP checks.
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-collapse text-left min-w-[640px]">
        <thead>
          <tr className="border-b-2 border-black text-[11px] uppercase tracking-[0.1em] text-[#4B5563]">
            <th className="py-3 pr-4 font-medium">Project</th>
            <th className="py-3 pr-4 font-medium">Host</th>
            <th className="py-3 pr-4 font-medium">Status</th>
            <th className="py-3 pr-4 font-medium text-right">HTTP</th>
            <th className="py-3 pr-4 font-medium text-right">Latency</th>
            <th className="py-3 pr-4 font-medium text-right">Checked</th>
            <th className="py-3 font-medium text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((project) => {
            const isChecking = checkingIds.has(project.id);
            const safeUrl = /^https?:\/\//i.test(project.url) ? project.url : '#';

            return (
              <tr
                key={project.id}
                className="border-b border-[#E5E7EB] hover:bg-white/70 transition-colors"
              >
                <td className="py-3.5 pr-4">
                  <div className="text-sm font-medium text-black leading-snug">
                    {project.name}
                  </div>
                  <div className="text-xs font-mono text-[#4B5563] truncate max-w-[240px]">
                    {formatHostname(project.url)}
                  </div>
                </td>
                <td className="py-3.5 pr-4 text-sm text-[#4B5563] whitespace-nowrap">
                  {project.host || 'Custom'}
                </td>
                <td className="py-3.5 pr-4 whitespace-nowrap">
                  <span className={`text-xs font-medium uppercase tracking-[0.08em] ${statusTextColor(project.lastStatus)}`}>
                    {isChecking ? 'Checking…' : formatStatusLabel(project.lastStatus)}
                  </span>
                </td>
                <td className="py-3.5 pr-4 text-sm font-mono tabular-nums text-right text-black">
                  {project.lastHttpCode > 0 ? project.lastHttpCode : '—'}
                </td>
                <td className="py-3.5 pr-4 text-sm font-mono tabular-nums text-right text-black">
                  {project.lastLatencyMs > 0 ? `${project.lastLatencyMs} ms` : '—'}
                </td>
                <td className="py-3.5 pr-4 text-xs font-mono tabular-nums text-right text-[#4B5563] whitespace-nowrap">
                  {formatCheckedTime(project.lastCheckedAt)}
                </td>
                <td className="py-3.5 text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onCheckOne(project)}
                      disabled={isChecking}
                      aria-label={`Recheck ${project.name}`}
                      className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-black hover:bg-white transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
                    </button>
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${project.name}`}
                      className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-black hover:bg-white transition-colors"
                    >
                      <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    </a>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
