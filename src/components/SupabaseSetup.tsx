import { Building2 } from 'lucide-react';

export function SupabaseSetup() {
  return (
    <main className="min-h-screen bg-background px-6 py-16 flex items-center justify-center">
      <section className="max-w-lg bg-white border border-gray-200 rounded-2xl p-8 space-y-5">
        <Building2 className="text-secondary" size={32} aria-hidden="true" />
        <h1 className="text-2xl font-bold text-gray-900">Preparando sua imobiliária</h1>
        <p className="text-gray-600">O ambiente de desenvolvimento ainda precisa ser configurado para você entrar no MatchEstate.</p>
        <p className="text-gray-600">Assim que a configuração estiver concluída, atualize esta página para acessar sua conta.</p>
      </section>
    </main>
  );
}
