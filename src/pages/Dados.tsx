"use client";

import React, { useState } from 'react';
import { 
  Upload, 
  FileText, 
  CheckCircle2, 
  AlertCircle, 
  ChevronRight, 
  ChevronLeft,
  Download,
  Table as TableIcon,
  Settings2,
  FileSpreadsheet,
  Loader2
} from 'lucide-react';
import { cn } from '../lib/utils';
import { supabase } from '../integrations/supabase/client';
import { exportCsv } from '../lib/csv';
import toast from 'react-hot-toast';

export default function Dados() {
  const [step, setStep] = useState(1);
  const [importType, setImportType] = useState<'clientes' | 'imoveis'>('clientes');
  const [isExporting, setIsExporting] = useState<string | null>(null);

  const steps = [
    { number: 1, label: 'Upload', icon: Upload },
    { number: 2, label: 'Mapeamento', icon: Settings2 },
    { number: 3, label: 'Revisão', icon: CheckCircle2 },
  ];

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
      link.download = 'MatchEstate_' + type + '_' + new Date().toISOString().split('T')[0] + '.csv';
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

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-gray-900">Central de Dados</h1>
        <p className="text-gray-500 text-sm mt-1">Importe ou exporte sua base de clientes e imóveis.</p>
      </div>

      {/* Export Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-center justify-between group hover:border-secondary/30 transition-all">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600">
              <FileSpreadsheet size={24} />
            </div>
            <div>
              <h3 className="font-bold text-gray-900">Exportar Clientes</h3>
              <p className="text-xs text-gray-500">Baixar planilha completa (.csv)</p>
            </div>
          </div>
          <button 
            onClick={() => handleExport('clientes')}
            disabled={isExporting !== null}
            className="p-3 bg-gray-50 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all disabled:opacity-50"
          >
            {isExporting === 'clientes' ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
          </button>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-center justify-between group hover:border-secondary/30 transition-all">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600">
              <FileSpreadsheet size={24} />
            </div>
            <div>
              <h3 className="font-bold text-gray-900">Exportar Imóveis</h3>
              <p className="text-xs text-gray-500">Baixar planilha completa (.csv)</p>
            </div>
          </div>
          <button 
            onClick={() => handleExport('imoveis')}
            disabled={isExporting !== null}
            className="p-3 bg-gray-50 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all disabled:opacity-50"
          >
            {isExporting === 'imoveis' ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
          </button>
        </div>
      </div>

      <div className="relative">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-gray-100"></div>
        </div>
        <div className="relative flex justify-center">
          <span className="bg-background px-4 text-xs font-bold text-gray-400 uppercase tracking-widest">Importação de Dados</span>
        </div>
      </div>

      {/* Stepper */}
      <div className="flex items-center justify-center gap-4">
        {steps.map((s, i) => (
          <React.Fragment key={s.number}>
            <div className="flex flex-col items-center gap-2">
              <div className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300",
                step === s.number ? "bg-secondary text-white shadow-lg shadow-secondary/20" : 
                step > s.number ? "bg-emerald-500 text-white" : "bg-gray-100 text-gray-400"
              )}>
                {step > s.number ? <CheckCircle2 size={20} /> : <s.icon size={20} />}
              </div>
              <span className={cn(
                "text-[10px] font-bold uppercase tracking-wider",
                step === s.number ? "text-secondary" : "text-gray-400"
              )}>
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={cn(
                "w-16 h-0.5 rounded-full",
                step > s.number ? "bg-emerald-500" : "bg-gray-100"
              )} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Step Content */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-xl shadow-gray-200/50 overflow-hidden">
        {step === 1 && (
          <div className="p-8 space-y-8">
            <div className="grid grid-cols-2 gap-4">
              <button 
                onClick={() => setImportType('clientes')}
                className={cn(
                  "p-6 rounded-2xl border-2 transition-all text-left group",
                  importType === 'clientes' ? "border-secondary bg-secondary/5" : "border-gray-100 hover:border-gray-200"
                )}
              >
                <div className={cn(
                  "w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-colors",
                  importType === 'clientes' ? "bg-secondary text-white" : "bg-gray-50 text-gray-400 group-hover:text-gray-600"
                )}>
                  <FileText size={24} />
                </div>
                <h3 className="font-bold text-gray-900">Importar Clientes</h3>
                <p className="text-xs text-gray-500 mt-1">Base de contatos e perfis de interesse.</p>
              </button>
              <button 
                onClick={() => setImportType('imoveis')}
                className={cn(
                  "p-6 rounded-2xl border-2 transition-all text-left group",
                  importType === 'imoveis' ? "border-secondary bg-secondary/5" : "border-gray-100 hover:border-gray-200"
                )}
              >
                <div className={cn(
                  "w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-colors",
                  importType === 'imoveis' ? "bg-secondary text-white" : "bg-gray-50 text-gray-400 group-hover:text-gray-600"
                )}>
                  <TableIcon size={24} />
                </div>
                <h3 className="font-bold text-gray-900">Importar Imóveis</h3>
                <p className="text-xs text-gray-500 mt-1">Base de captações e parcerias.</p>
              </button>
            </div>

            <div className="border-2 border-dashed border-gray-100 rounded-3xl p-12 flex flex-col items-center justify-center text-center hover:border-secondary/30 transition-colors cursor-pointer group">
              <div className="w-16 h-16 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-400 group-hover:text-secondary group-hover:bg-secondary/5 transition-all mb-4">
                <Upload size={32} />
              </div>
              <h4 className="font-bold text-gray-900">Arraste seu arquivo aqui</h4>
              <p className="text-sm text-gray-500 mt-1">Ou clique para selecionar (CSV, XLS, XLSX)</p>
              <p className="text-[10px] text-gray-400 mt-4 uppercase font-bold tracking-widest">Tamanho máximo: 10MB</p>
            </div>

            <div className="flex items-center justify-between pt-4">
              <button className="flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors">
                <Download size={18} />
                Baixar Template de Exemplo
              </button>
              <button 
                onClick={() => setStep(2)}
                className="flex items-center gap-2 px-8 py-3 bg-secondary text-white rounded-xl font-bold text-sm hover:bg-secondary/90 transition-all shadow-lg shadow-secondary/20"
              >
                Próximo Passo
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="p-8 space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-900">Mapeamento de Colunas</h3>
              <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">Arquivo: dados_abril.csv</span>
            </div>

            <div className="space-y-4">
              {[
                { label: 'Nome Completo', required: true, mapped: 'Nome' },
                { label: 'Telefone Principal', required: true, mapped: 'Celular' },
                { label: 'E-mail', required: false, mapped: 'E-mail' },
                { label: 'Orçamento Máximo', required: true, mapped: 'Valor Max' },
                { label: 'Tipo de Imóvel', required: false, mapped: 'Interesse' },
              ].map((field) => (
                <div key={field.label} className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <div className="flex-1">
                    <p className="text-sm font-bold text-gray-900">
                      {field.label}
                      {field.required && <span className="text-rose-500 ml-1">*</span>}
                    </p>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mt-0.5">Campo MatchEstate</p>
                  </div>
                  <ChevronRight className="text-gray-300" size={20} />
                  <div className="flex-1">
                    <select className="w-full bg-white border-gray-200 rounded-xl px-4 py-2 text-sm font-medium focus:ring-2 focus:ring-secondary/20 outline-none">
                      <option>{field.mapped}</option>
                      <option>Outra Coluna...</option>
                      <option>Não Importar</option>
                    </select>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mt-0.5">Coluna do Arquivo</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-6">
              <button 
                onClick={() => setStep(1)}
                className="flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors"
              >
                <ChevronLeft size={18} />
                Voltar
              </button>
              <button 
                onClick={() => setStep(3)}
                className="flex items-center gap-2 px-8 py-3 bg-secondary text-white rounded-xl font-bold text-sm hover:bg-secondary/90 transition-all shadow-lg shadow-secondary/20"
              >
                Revisar Importação
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="p-8 space-y-8">
            <div className="grid grid-cols-3 gap-4">
              <div className="p-6 bg-emerald-50 rounded-2xl border border-emerald-100 text-center">
                <p className="text-2xl font-black text-emerald-600">142</p>
                <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-widest mt-1">Registros Válidos</p>
              </div>
              <div className="p-6 bg-amber-50 rounded-2xl border border-amber-100 text-center">
                <p className="text-2xl font-black text-amber-600">8</p>
                <p className="text-[10px] text-amber-600 font-bold uppercase tracking-widest mt-1">Duplicados</p>
              </div>
              <div className="p-6 bg-rose-50 rounded-2xl border border-rose-100 text-center">
                <p className="text-2xl font-black text-rose-600">3</p>
                <p className="text-[10px] text-rose-600 font-bold uppercase tracking-widest mt-1">Com Erro</p>
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="text-sm font-bold text-gray-900">Opções de Importação</h4>
              <div className="space-y-3">
                <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-2xl border border-gray-100 cursor-pointer hover:bg-gray-100 transition-colors">
                  <input type="checkbox" defaultChecked className="w-5 h-5 rounded border-gray-300 text-secondary focus:ring-secondary" />
                  <div className="flex-1">
                    <p className="text-sm font-bold text-gray-900">Atualizar registros existentes</p>
                    <p className="text-xs text-gray-500">Baseado em Telefone ou CPF.</p>
                  </div>
                </label>
                <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-2xl border border-gray-100 cursor-pointer hover:bg-gray-100 transition-colors">
                  <input type="checkbox" defaultChecked className="w-5 h-5 rounded border-gray-300 text-secondary focus:ring-secondary" />
                  <div className="flex-1">
                    <p className="text-sm font-bold text-gray-900">Rodar motor de matching após importar</p>
                    <p className="text-xs text-gray-500">Gera notificações automáticas para novos matches.</p>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4">
              <button 
                onClick={() => setStep(2)}
                className="flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors"
              >
                <ChevronLeft size={18} />
                Voltar
              </button>
              <button 
                onClick={() => {
                  alert('Importação concluída com sucesso!');
                  setStep(1);
                }}
                className="flex items-center gap-2 px-12 py-4 bg-emerald-500 text-white rounded-2xl font-bold text-base hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/20"
              >
                <CheckCircle2 size={20} />
                Confirmar Importação
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 p-4 bg-amber-50 rounded-2xl border border-amber-100">
        <AlertCircle className="text-amber-500 shrink-0" size={20} />
        <p className="text-xs text-amber-700 font-medium">
          Certifique-se de que seu arquivo segue o padrão de codificação UTF-8 para evitar problemas com caracteres especiais.
        </p>
      </div>
    </div>
  );
}