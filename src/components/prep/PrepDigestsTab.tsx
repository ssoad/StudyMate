import { useEffect, useState } from 'react';
import { Download, Eye, FileText, Newspaper } from 'lucide-react';
import { prepService } from '../../lib/prepService';
import type { PrepDigest } from '../../types/prep';

interface PrepDigestsTabProps {
  onOpenPdf: (title: string, url: string) => void;
}

export function PrepDigestsTab({ onOpenPdf }: PrepDigestsTabProps) {
  const [digests, setDigests] = useState<PrepDigest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    prepService.getDigests().then((rows) => {
      if (cancelled) return;
      setDigests(rows);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="card h-72 animate-pulse bg-[var(--surface-hover)]/40" />
        ))}
      </div>
    );
  }

  if (digests.length === 0) {
    return (
      <div className="card p-10 text-center text-sm text-[var(--text-muted)]">
        No daily digest issues available yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Newspaper size={16} className="text-[var(--primary)]" />
          <span>{digests.length} curated daily briefing PDFs with cover previews</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {digests.map((d) => (
          <div
            key={d.digest_date}
            className="card overflow-hidden flex flex-col justify-between group hover:border-[var(--primary)] transition-colors"
          >
            <div>
              <div className="aspect-[4/5] bg-[var(--surface-hover)] relative overflow-hidden border-b border-[var(--border)]">
                {d.cover_url ? (
                  <img
                    src={d.cover_url}
                    alt={`${d.title} (${d.digest_date})`}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)]">
                    <FileText size={32} />
                  </div>
                )}
                <div className="absolute top-2.5 left-2.5 rounded-lg bg-black/75 backdrop-blur-sm text-white px-2.5 py-1 text-[11px] font-semibold">
                  {d.digest_date}
                </div>
                {d.pages > 0 && (
                  <div className="absolute bottom-2.5 right-2.5 rounded-lg bg-black/70 text-white px-2 py-0.5 text-[11px]">
                    {d.pages} pages · {d.file_size_label}
                  </div>
                )}
              </div>

              <div className="p-4 space-y-1">
                <h3 className="text-sm font-bold text-[var(--text)] line-clamp-2">{d.title}</h3>
                <p className="text-xs text-[var(--text-muted)]">Issue {d.digest_date}</p>
              </div>
            </div>

            <div className="px-4 pb-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenPdf(`${d.title} · ${d.digest_date}`, d.pdf_url)}
                className="btn btn-primary btn-sm flex-1 inline-flex items-center justify-center gap-1.5"
              >
                <Eye size={14} /> Read
              </button>
              <a
                href={d.pdf_url}
                download
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary btn-sm inline-flex items-center justify-center"
                title="Download Digest PDF"
              >
                <Download size={14} />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
