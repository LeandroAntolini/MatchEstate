export type PropertyType = 'Apartamento' | 'Casa' | 'Cobertura' | 'Terreno' | 'Comercial' | 'Galpão' | 'Flat';
export type PropertyStatus = 'Disponível' | 'Reservado' | 'Vendido' | 'Locação' | 'Inativo';
export type PropertyOrigin = 'Interno' | 'Parceria' | 'Construtora';
export type ClientStatus = 'Ativo' | 'Inativo' | 'Negociando' | 'Fechado';
export type ClientOrigin = 'Direto' | 'Instagram' | 'Facebook' | 'Google' | 'Indicação' | 'Portal' | 'Imobiliária' | 'WhatsApp' | 'LandingPage' | 'Placa' | 'TikTok';
export type FunnelStage = 
  | 'Novo Lead' 
  | 'Em Atendimento' 
  | 'Visita Agendada' 
  | 'Proposta Enviada' 
  | 'Aguardando Resposta' 
  | 'Assinando Contrato' 
  | 'Finalizando Compra' 
  | 'Venda Concluída' 
  | 'Perdido / Arquivado';

export type BrokerRole = 'Autônomo' | 'Dono' | 'Colaborador' | 'Parceiro';

export interface Agency {
  id: string;
  nome: string;
  cnpj?: string;
  logo?: string;
  endereco?: string;
  telefone?: string;
  email?: string;
  dataCriacao: string;
  configuracoesLeads?: {
    distribuicaoAutomatica: boolean;
    proximoCorretorId?: string;
    canaisAtivos: string[];
  };
}

export interface Broker {
  id: string;
  nome: string;
  creci: string;
  telefone: string;
  email: string;
  foto: string;
  regioes: string[];
  role: BrokerRole;
  agencyId?: string;
  estado?: string;
  cidade?: string;
}

export interface Client {
  id: string;
  nome: string;
  cpf?: string;
  email: string;
  telefone: string;
  status: ClientStatus;
  funnelStage: FunnelStage;
  corretorId: string;
  dataCadastro: string;
  foto?: string;
  permitirMatch: boolean;
  visibilidade: 'Privado' | 'Agencia';
  origem: ClientOrigin;
  campanha?: string;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  ultimo_contato?: string;
  perfilInteresse: {
    tipos: PropertyType[];
    finalidade: string[];
    situacao: string[];
    orcamentoMin: number;
    orcamentoMax: number;
    estado: string;
    cidade: string;
    bairros: string[];
    bairrosEvitar: string[];
    quartosMin: number;
    vagasMin: number;
    areaMin: number;
    sol?: 'Manhã' | 'Tarde' | 'Indiferente';
    andar?: 'Baixo' | 'Médio' | 'Alto' | 'Indiferente';
    lazerLocalizacao?: 'Térreo' | 'Cobertura' | 'Indiferente';
    caracteristicas: string[];
    coordenadas?: {
      lat: number;
      lng: number;
    };
    prioridades: {
      localizacao: number;
      preco: number;
      tamanho: number;
      lazer: number;
      acabamento: number;
    };
  };
}

export interface Property {
  id: string;
  titulo: string;
  tipo: PropertyType;
  status: PropertyStatus;
  finalidade: 'Venda' | 'Aluguel';
  origem: PropertyOrigin;
  preco: number;
  comissaoPercentual?: number;
  condominio?: number;
  iptu?: number;
  areaUtil: number;
  quartos: number;
  suites: number;
  vagas: number;
  cidade: string;
  bairro: string;
  endereco: string;
  fotoPrincipal: string;
  fotos: string[];
  corretorId: string;
  caracteristicas: string[];
  dataCadastro: string;
  permitirMatch: boolean;
  visibilidade: 'Privado' | 'Agencia';
  exclusivo?: boolean;
  construtoraId?: string;
  linkId?: string;
  extraidoAutomatically?: boolean;
  sol?: 'Manhã' | 'Tarde';
  andar?: number;
  lazerLocalizacao?: 'Térreo' | 'Cobertura';
  coordenadas?: {
    lat: number;
    lng: number;
  };
}

export interface ConstructionCompany {
  id: string;
  nome: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
  logo?: string;
  responsavelId?: string;
  contaAssumida: boolean;
  dataCriacao: string;
  links: {
    id: string;
    nome: string;
    url: string;
    tipo: 'Tabela' | 'Booking' | 'Fotos' | 'Videos' | 'Memorial' | 'Planta' | 'Drive';
    ultimaSincronizacao: string;
    status: 'OK' | 'Lento' | 'Erro';
    adicionadoPor: string;
  }[];
}

export interface Match {
  id: string;
  clientId: string;
  propertyId: string;
  score: number;
  status: 'Novo' | 'Em Análise' | 'Visita Agendada' | 'Proposta' | 'Fechado' | 'Descartado';
  dataGeracao: string;
  detalhes: {
    localizacao: number;
    quartos: number;
    preco: number;
    vagas: number;
    area: number;
    lazer: number;
    tipo: number;
    acabamento: number;
    financiamento: number;
    proximidadePraia: number;
  };
}

export interface Notification {
  id: string;
  titulo: string;
  mensagem: string;
  tipo: 'match' | 'sistema' | 'cliente' | 'imovel';
  lida: boolean;
  data: string;
  link?: string;
}
