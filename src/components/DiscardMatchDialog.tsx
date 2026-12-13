import { useState } from 'react';
import { Ban, X } from 'lucide-react';

export type MatchDiscardCategory = 'Preço' | 'Tamanho' | 'Bairro' | 'Outro';

export function DiscardMatchDialog({ propertyTitle, busy = false, onCancel, onConfirm }: {
  propertyTitle: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (category: MatchDiscardCategory, note: string) => void | Promise<void>;
}) {
  const [category, setCategory] = useState<MatchDiscardCategory>('Preço');
  const [note, setNote] = useState('');
  return <div className="fixed inset-0 z-[280] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="discard-match-title" className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
      <header className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-rose-700">Descartar sugestão</p><h2 id="discard-match-title" className="mt-1 text-lg font-bold text-gray-900">Por que não serve?</h2></div><button type="button" disabled={busy} onClick={onCancel} aria-label="Fechar motivo" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50"><X size={20} /></button></header>
      <p className="mt-3 truncate text-sm text-gray-600" title={propertyTitle}>{propertyTitle}</p>
      <form className="mt-4 space-y-4" onSubmit={event => { event.preventDefault(); void onConfirm(category, note.trim()); }}>
        <fieldset disabled={busy} className="space-y-2"><legend className="mb-2 text-sm font-semibold text-gray-800">Motivo</legend>{(['Preço', 'Tamanho', 'Bairro', 'Outro'] as const).map(value => <label key={value} className="flex min-h-10 items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm text-gray-700"><input type="radio" name="discard-reason" value={value} checked={category === value} onChange={() => setCategory(value)} />{value}</label>)}</fieldset>
        <label className="block space-y-1 text-sm font-medium text-gray-800"><span>Observação (opcional)</span><textarea value={note} onChange={event => setNote(event.target.value)} maxLength={500} rows={3} placeholder="Conte um pouco mais, se quiser" className="w-full resize-y rounded-xl border border-gray-300 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-secondary/20" /></label>
        <footer className="flex gap-2 pt-1"><button type="button" disabled={busy} onClick={onCancel} className="min-h-11 flex-1 rounded-xl border border-gray-300 px-4 font-semibold text-gray-700 disabled:opacity-50">Cancelar</button><button type="submit" disabled={busy} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 font-bold text-white disabled:opacity-50"><Ban size={16} />Descartar</button></footer>
      </form>
    </section>
  </div>;
}
