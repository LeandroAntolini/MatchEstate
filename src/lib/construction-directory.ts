import { supabase } from '../integrations/supabase/client';
import { prepareConstructionCompany } from './construction-materials';
import type { ConstructionCompanyForm, ConstructionDirectoryEntry } from './construction-materials';

export async function saveConstructionCompany(input: { entry?: ConstructionDirectoryEntry; form: ConstructionCompanyForm; scope: 'Privado' | 'Agencia'; agencyId?: string }) {
  const values = prepareConstructionCompany(input.form);
  const request = input.entry
    ? supabase.from('construction_companies').update(values).eq('id', input.entry.id).eq('version', input.entry.version)
    : supabase.from('construction_companies').insert({ ...values, visibilidade: input.scope, agency_id: input.scope === 'Agencia' ? input.agencyId : null });
  const { data, error } = await request.select('*').single<ConstructionDirectoryEntry>();
  if (error) {
    if (error.code === 'PGRST116') throw new Error('Este cadastro foi alterado ou está indisponível. Atualize a lista antes de editar novamente.');
    if (error.code === '42501') throw new Error('Você não tem permissão para salvar este cadastro nesta lista.');
    throw new Error('Não foi possível salvar a construtora. Verifique os dados e tente novamente.');
  }
  return data;
}
export async function deleteConstructionCompany(entry: ConstructionDirectoryEntry) {
  const { error } = await supabase.from('construction_companies').delete().eq('id', entry.id).eq('version', entry.version).select('id').single();
  if (error) throw new Error('Não foi possível excluir. O cadastro pode ter sido alterado ou você não tem permissão. Atualize a lista.');
}
