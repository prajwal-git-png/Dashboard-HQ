import { useState } from 'react';
import { Globe } from 'lucide-react';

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
      <div className="w-full aspect-[16/9] bg-[#F5F1E8] border border-[#E5E7EB] flex flex-col justify-between p-4 select-none">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.1em] text-[#4B5563]">
          <span>{category}</span>
          <Globe className="w-3.5 h-3.5 text-black" aria-hidden="true" />
        </div>
        <div>
          <p className="text-xl font-light tracking-[-0.02em] text-black leading-tight line-clamp-1">
            {name}
          </p>
          <p className="text-xs font-mono text-[#4B5563] mt-1 truncate">{host}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full aspect-[16/9] bg-[#F5F1E8] border border-[#E5E7EB] overflow-hidden">
      <img
        src={src}
        alt={`Preview thumbnail for ${name}`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-top block transition-transform duration-200 group-hover:scale-[1.02]"
      />
    </div>
  );
}
