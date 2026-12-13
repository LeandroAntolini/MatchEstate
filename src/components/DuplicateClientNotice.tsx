import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { findDuplicateClients } from '../lib/client-attendance';

export function useDuplicateClientLookup(phone: string, email = '', excludeId?: string) {
  const [contact, setContact] = useState({ phone, email });
  useEffect(() => {
    const timer = window.setTimeout(() => setContact({ phone, email }), 400);
    return () => window.clearTimeout(timer);
  }, [phone, email]);
  const lookup = useQuery({
    queryKey: ['client_duplicates', contact.phone, contact.email, excludeId],
    queryFn: () => findDuplicateClients(contact.phone, contact.email, excludeId),
    enabled: contact.phone.replace(/\D/g, '').length >= 10 || contact.email.includes('@'),
    staleTime: 0,
  });
  return { ...lookup, isCurrentContact: contact.phone === phone && contact.email === email };
}

export function DuplicateClientNotice({ phone, email, excludeId }: { phone: string; email: string; excludeId?: string }) {
  const lookup = useDuplicateClientLookup(phone, email, excludeId);
  if (lookup.error) return <p role="status" className="text-sm text-amber-800">A verificação de duplicados está indisponível. Ela será repetida ao salvar.</p>;
  if (!lookup.data?.length) return null;
  return <aside role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm space-y-2">
    <p className="font-semibold">Possível cadastro duplicado pelo telefone ou email:</p>
    <ul>{lookup.data.map(client => <li key={client.id}><Link className="underline" to={'/clientes/' + client.id}>{client.nome}{client.status === 'Inativo' ? ' (arquivado)' : ''}</Link></li>)}</ul>
    <p>Confira o cadastro existente antes de criar outro histórico.</p>
  </aside>;
}
