"use client";

import React, { useState } from 'react';
import { Download, FileSpreadsheet, AlertCircle, Loader2, Upload } from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { exportCsv } from '../lib/csv';
import { useAppStore } from '../store';
import { DataImportWizard } from '../components/DataImportWizard';
import type { ImportKind } from '../lib/data-import';
import toast from 'react-hot-toast';

export default function Dados() {
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [importKind, setImportKind] = useState<ImportKind | null>(null);
  const { user, globalViewMode } = useAppStore();
  const canUseAgency = !!user?.agencyId && ['Dono', 'Colaborador'].includes(user.role);
  const importVisibility = globalViewMode === 'agencia' && canUseAgency ? 'Agencia' : 'Privado';

  const handleExport = async (type: 'clientes' | 'imoveis') => {
    setIsExporting(type);
    const toastId = toast.loading(`Preparando exportação de ${type}...`);

    try {
      const table = type === 'clientes' ? 'clients' : 'properties';
      const { data, error } = await supabase.from(table).select('*');
      if (error) throw error;

      if (!data || data.length === 0) {
        toast.error(`Nenhum dado encontrado para exportar em ${type}.`, { id: toastId });
        return;
      }

      const blob = new Blob([exportCsv(data)], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `MatchEstate_${type}_${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`Exportação de ${type} concluída!`, { id: toastId });
    } catch (error: any) {
      console.error('Export error:', error);
      toast.error('Erro ao exportar dados: ' + error.message, { id: toastId });
    } finally {
      setIsExporting(null);
    }
  };

  const downloadTemplate = (type: ImportKind) => {
    const headers = type === 'clientes'
      ? ['Nome','WhatsApp','E-mail','Origem','Interesse','Bairros','Faixa de preço']
      : ['Título','Tipo','Bairro','Cidade','Preço','Quartos','Vagas','Área','Descrição'];
    const emptyRow = Object.fromEntries(headers.map(header => [header, '']));
    const blob = new Blob([exportCsv([emptyRow])], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `modelo_importacao_${type}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-gray-900">Central de Dados</h1>
        <p className="text-gray-500 text-sm mt-1">Importe planilhas com prévia e exporte sua base de clientes e imóveis.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {([
          { type: 'clientes' as const, title: 'Exportar Clientes' },
          { type: 'imoveis' as const, title: 'Exportar Imóveis' }
        ]).map(({ type, title }) => {
          const clientStyle = type === 'clientes';
          return (
            <div key={type} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${clientStyle ? 'bg-emerald-50 text-emerald-600' : 'bg-indigo-50 text-indigo-600'}`}>
                  <FileSpreadsheet size={24} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">{clientStyle ? 'Clientes' : 'Imóveis'}</h3>
                  <p className="text-xs text-gray-500">Importar ou exportar CSV</p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" onClick={() => setImportKind(type)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-xs font-semibold text-white"><Upload size={15} /> Importar {clientStyle ? 'clientes' : 'imóveis'}</button>
                <button type="button" onClick={() => downloadTemplate(type)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs font-semibold text-gray-700"><FileSpreadsheet size={15} /> Baixar modelo CSV</button>
                <button type="button" onClick={() => handleExport(type)} disabled={isExporting !== null} aria-label={title} className={`inline-flex min-h-10 items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs font-semibold text-gray-700 disabled:opacity-50 ${clientStyle ? 'hover:text-emerald-700 hover:bg-emerald-50' : 'hover:text-indigo-700 hover:bg-indigo-50'}`}>
                  {isExporting === type ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Exportar
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <section className="bg-blue-50 rounded-3xl border border-blue-100 p-6 flex gap-4" aria-labelledby="import-status">
        <AlertCircle className="text-blue-600 shrink-0" size={22} />
        <div>
          <h2 id="import-status" className="font-bold text-blue-900">Importação segura</h2>
          <p className="text-sm text-blue-800 mt-1">Confira as colunas e a prévia antes de confirmar. Clientes com WhatsApp já cadastrado são ignorados; nenhum registro existente é sobrescrito. Arquivos do Excel ou Google Sheets devem ser salvos como CSV UTF-8.</p>
        </div>
      </section>
      {importKind && <DataImportWizard kind={importKind} visibility={importVisibility} onClose={() => setImportKind(null)} />}
    </div>
  );
}
