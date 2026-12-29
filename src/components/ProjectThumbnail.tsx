import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

interface ProjectThumbnailProps {
  src?: string;
  name: string;
  url: string;
  category: string;
}

function getHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function ProjectThumbnail({ src, name, url, category }: ProjectThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const host = getHostname(url);

  if (!src || failed) {
    return (
      <div className="w-full aspect-[16/10] bg-[#F5F1E8] flex flex-col justify-between p-5 select-none transition-colors duration-200 group-hover:bg-[#EFE9DC]">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.12em] text-[#4B5563]">
          <span>{category}</span>
          <ArrowUpRight className="w-4 h-4 text-black opacity-60 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
        </div>
        <div>
          <p className="text-2xl font-light tracking-[-0.025em] text-black leading-tight line-clamp-1">
            {name}
          </p>
          <p className="text-xs font-mono text-[#4B5563] mt-1 truncate">{host}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full aspect-[16/10] bg-[#F5F1E8] overflow-hidden">
      <img
        src={src}
        alt={`Preview thumbnail for ${name}`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-top block transition-transform duration-300 ease-out group-hover:scale-[1.03]"
      />
    </div>
  );
}
