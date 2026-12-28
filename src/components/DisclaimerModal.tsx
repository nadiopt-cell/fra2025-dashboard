import React, { useEffect } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { useI18n } from '../i18n';

export default function DisclaimerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    if (open) document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const ru = lang === 'ru';
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 no-print" onClick={onClose} role="dialog" aria-modal="true" aria-label={t('methodology.introTitle')}>
      <div className="card max-h-[88vh] w-full max-w-2xl overflow-y-auto scroll-thin rounded-b-none sm:rounded-2xl p-5 sm:p-7" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-sage font-semibold">{t('app.heroKicker')}</p>
            <h2 className="mt-1 text-xl font-semibold">{t('methodology.introTitle')}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full border border-line p-1.5 hover:bg-soft" aria-label={t('common.close') || 'Close'}>
            <X size={18} />
          </button>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-ink/90">{t('methodology.introText')}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-soft/60 p-3.5">
            <h3 className="text-sm font-semibold">{t('methodology.licenseTitle')}</h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t('methodology.licenseText')}</p>
          </div>
          <div className="rounded-xl border border-line bg-soft/60 p-3.5">
            <h3 className="text-sm font-semibold">{t('methodology.disclaimerTitle')}</h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t('methodology.disclaimerText')}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-[12.5px]">
          <a className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 hover:bg-soft" href="https://doi.org/10.4060/cd6709en" target="_blank" rel="noreferrer">
            {t('methodology.doiLabel')}: 10.4060/cd6709en <ExternalLink size={12} />
          </a>
          <a className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 hover:bg-soft" href="https://www.fao.org/forest-resources-assessment" target="_blank" rel="noreferrer">
            FAO FRA <ExternalLink size={12} />
          </a>
          <a className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 hover:bg-soft" href="https://elearning.fao.org/admin/tool/certificate/index.php?code=2868931947NV" target="_blank" rel="noreferrer">
            {t('methodology.certLabel')} <ExternalLink size={12} />
          </a>
        </div>
        <p className="mt-4 text-[11.5px] text-muted">{ru ? 'Независимая адаптация материалов ФАО (CC BY 4.0). Использование логотипа ФАО запрещено.' : 'Independent adaptation of FAO material (CC BY 4.0). Use of the FAO logo is prohibited.'}</p>
      </div>
    </div>
  );
}
