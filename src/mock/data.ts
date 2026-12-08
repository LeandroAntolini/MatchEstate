import { Broker, Client, Property, Match, ConstructionCompany, Notification, Agency } from '../types';

export const mockAgencies: Agency[] = [
  {
    id: 'a1',
    nome: 'Match Imóveis Matriz',
    cnpj: '12.345.678/0001-90',
    email: 'contato@matchimoveis.com',
    telefone: '2733334444',
    dataCriacao: '2024-01-01T00:00:00Z',
    configuracoesLeads: {
      distribuicaoAutomatica: true,
      proximoCorretorId: '2',
      canaisAtivos: ['Instagram', 'Google', 'Portal']
    }
  },
  {
    id: 'a2',
    nome: 'Litoral Brokers',
    cnpj: '98.765.432/0001-10',
    email: 'vendas@litoralbrokers.com',
    telefone: '2733221100',
    dataCriacao: '2024-02-15T00:00:00Z',
    configuracoesLeads: {
      distribuicaoAutomatica: false,
      canaisAtivos: ['Facebook', 'Indicação']
    }
  },
  {
    id: 'a3',
    nome: 'Vitória Real Estate',
    cnpj: '11.222.333/0001-44',
    email: 'contato@vitoriarealestate.com',
    telefone: '2733445566',
    dataCriacao: '2023-11-20T00:00:00Z'
  }
];

export const mockBrokers: Broker[] = [
  { id: '1', nome: 'João Silva', creci: 'ES-12345', telefone: '27999990001', email: 'joao@matchestate.com', foto: 'https://i.pravatar.cc/150?img=11', regioes: ['Praia da Costa', 'Itapoã'], role: 'Dono', agencyId: 'a1' },
  { id: '2', nome: 'Maria Souza', creci: 'ES-54321', telefone: '27999990002', email: 'maria@matchestate.com', foto: 'https://i.pravatar.cc/150?img=21', regioes: ['Barra do Jucu', 'Itaparica'], role: 'Colaborador', agencyId: 'a1' },
  { id: '3', nome: 'Ricardo Santos', creci: 'ES-98765', telefone: '27999990003', email: 'ricardo@matchestate.com', foto: 'https://i.pravatar.cc/150?img=33', regioes: ['Jardim Camburi', 'Praia do Canto'], role: 'Autônomo' },
  { id: '4', nome: 'Ana Paula Gestora', creci: 'ES-11111', telefone: '27999991111', email: 'ana.gestora@matchimoveis.com', foto: 'https://i.pravatar.cc/150?img=44', regioes: ['Praia da Costa'], role: 'Dono', agencyId: 'a1' },
  { id: '5', nome: 'Felipe Mendes', creci: 'ES-22222', telefone: '27999992222', email: 'felipe@litoralbrokers.com', foto: 'https://i.pravatar.cc/150?img=15', regioes: ['Itaparica'], role: 'Dono', agencyId: 'a2' },
  { id: '6', nome: 'Carla Dias', creci: 'ES-33333', telefone: '27999993333', email: 'carla@litoralbrokers.com', foto: 'https://i.pravatar.cc/150?img=25', regioes: ['Praia da Costa'], role: 'Colaborador', agencyId: 'a2' },
  { id: '7', nome: 'Beto Oliveira', creci: 'ES-44444', telefone: '27999994444', email: 'beto@vitoriarealestate.com', foto: 'https://i.pravatar.cc/150?img=35', regioes: ['Jardim da Penha'], role: 'Colaborador', agencyId: 'a3' },
];

export const mockClients: Client[] = [
  {
    id: 'c1',
    nome: 'Carlos Eduardo',
    email: 'carlos@email.com',
    telefone: '27988881111',
    status: 'Ativo',
    funnelStage: 'Em Atendimento',
    corretorId: '1',
    dataCadastro: '2024-03-15T10:00:00Z',
    foto: 'https://i.pravatar.cc/150?img=12',
    permitirMatch: true,
    visibilidade: 'Agencia',
    origem: 'Instagram',
    campanha: 'Lançamento Verão 2024',
    perfilInteresse: {
      tipos: ['Apartamento'],
      finalidade: ['Moradia Própria'],
      situacao: ['Pronto Novo', 'Pronto Usado'],
      orcamentoMin: 500000,
      orcamentoMax: 800000,
      estado: 'ES',
      cidade: 'Vila Velha',
      bairros: ['Praia da Costa', 'Itapoã'],
      bairrosEvitar: [],
      quartosMin: 3,
      vagasMin: 2,
      areaMin: 100,
      caracteristicas: ['Piscina', 'Academia', 'Varanda/Sacada'],
      coordenadas: { lat: -20.335, lng: -40.285 },
      prioridades: { localizacao: 5, preco: 4, tamanho: 3, lazer: 3, acabamento: 4 }
    }
  },
  {
    id: 'c2',
    nome: 'Ana Paula',
    email: 'ana@email.com',
    telefone: '27988882222',
    status: 'Negociando',
    funnelStage: 'Visita Agendada',
    corretorId: '2',
    dataCadastro: '2024-03-20T14:30:00Z',
    foto: 'https://i.pravatar.cc/150?img=44',
    permitirMatch: true,
    visibilidade: 'Privado',
    origem: 'Direto',
    perfilInteresse: {
      tipos: ['Casa'],
      finalidade: ['Moradia Própria'],
      situacao: ['Pronto Novo'],
      orcamentoMin: 1200000,
      orcamentoMax: 2000000,
      estado: 'ES',
      cidade: 'Vila Velha',
      bairros: ['Interlagos', 'Pontal das Garças'],
      bairrosEvitar: [],
      quartosMin: 4,
      vagasMin: 3,
      areaMin: 250,
      caracteristicas: ['Piscina', 'Churrasqueira', 'Espaço Gourmet', 'Segurança com Câmeras'],
      coordenadas: { lat: -20.405, lng: -40.325 },
      prioridades: { localizacao: 4, preco: 3, tamanho: 5, lazer: 5, acabamento: 5 }
    }
  }
];

export const mockProperties: Property[] = [
  {
    id: 'p1',
    titulo: 'Apartamento Luxo Praia da Costa',
    tipo: 'Apartamento',
    status: 'Disponível',
    finalidade: 'Venda',
    origem: 'Interno',
    preco: 720000,
    condominio: 800,
    iptu: 1200,
    areaUtil: 120,
    quartos: 3,
    suites: 1,
    vagas: 2,
    cidade: 'Vila Velha',
    bairro: 'Praia da Costa',
    endereco: 'Av. Gil Veloso, 1200',
    fotoPrincipal: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80',
    fotos: [],
    corretorId: '2',
    caracteristicas: ['Piscina', 'Academia', 'Salão de Festas', 'Varanda/Sacada', 'Vista Mar'],
    dataCadastro: '2024-03-10T09:00:00Z',
    permitirMatch: true,
    visibilidade: 'Agencia',
    exclusivo: true,
    coordenadas: { lat: -20.332, lng: -40.282 }
  },
  {
    id: 'p2',
    titulo: 'Casa de Alto Padrão Interlagos',
    tipo: 'Casa',
    status: 'Disponível',
    finalidade: 'Venda',
    origem: 'Parceria',
    preco: 1850000,
    condominio: 600,
    iptu: 2500,
    areaUtil: 300,
    quartos: 4,
    suites: 2,
    vagas: 4,
    cidade: 'Vila Velha',
    bairro: 'Interlagos',
    endereco: 'Rua das Palmeiras, 45',
    fotoPrincipal: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80',
    fotos: [],
    corretorId: '1',
    caracteristicas: ['Piscina', 'Churrasqueira', 'Espaço Gourmet', 'Energia Solar', 'Segurança com Câmeras'],
    dataCadastro: '2024-03-25T11:00:00Z',
    permitirMatch: true,
    visibilidade: 'Privado',
    coordenadas: { lat: -20.408, lng: -40.328 }
  },
  {
    id: 'p3',
    titulo: 'Residencial Aurora - Unidade 402',
    tipo: 'Apartamento',
    status: 'Disponível',
    finalidade: 'Venda',
    origem: 'Construtora',
    preco: 450000,
    areaUtil: 85,
    quartos: 2,
    suites: 1,
    vagas: 1,
    cidade: 'Vila Velha',
    bairro: 'Itaparica',
    endereco: 'Rod. do Sol, 2000',
    fotoPrincipal: 'https://images.unsplash.com/photo-1567767292278-a4f21aa2d36e?auto=format&fit=crop&w=800&q=80',
    fotos: [],
    corretorId: 'system',
    caracteristicas: ['Varanda', 'Lazer Completo'],
    dataCadastro: '2026-04-09T10:00:00Z',
    permitirMatch: true,
    visibilidade: 'Agencia',
    construtoraId: 'cc3',
    linkId: 'link-4',
    extraidoAutomatically: true,
    coordenadas: { lat: -20.365, lng: -40.295 }
  }
];

export const mockMatches: Match[] = [
  {
    id: 'm1',
    clientId: 'c1',
    propertyId: 'p1',
    score: 87,
    status: 'Novo',
    dataGeracao: '2024-04-01T10:00:00Z',
    detalhes: {
      localizacao: 95,
      quartos: 100,
      preco: 80,
      vagas: 100,
      area: 75,
      lazer: 85,
      tipo: 100,
      acabamento: 70,
      financiamento: 100,
      proximidadePraia: 100
    }
  },
  {
    id: 'm2',
    clientId: 'c2',
    propertyId: 'p2',
    score: 92,
    status: 'Em Análise',
    dataGeracao: '2024-04-02T15:00:00Z',
    detalhes: {
      localizacao: 90,
      quartos: 100,
      preco: 85,
      vagas: 100,
      area: 95,
      lazer: 100,
      tipo: 100,
      acabamento: 90,
      financiamento: 100,
      proximidadePraia: 80
    }
  }
];

export const mockCompanies: ConstructionCompany[] = [
  {
    id: 'cc1',
    nome: 'Galwan Construtora',
    cnpj: '12.345.678/0001-90',
    email: 'contato@galwan.com.br',
    telefone: '(27) 3333-4444',
    logo: 'https://images.unsplash.com/photo-1541888946425-d81bb19480c5?w=100&h=100&fit=crop',
    dataCriacao: '2024-01-15T10:00:00Z',
    responsavelId: '1',
    contaAssumida: true,
    links: [
      {
        id: 'link-1',
        nome: 'Tabela de Vendas Abril 2026',
        url: 'https://docs.google.com/spreadsheets/d/1...',
        tipo: 'Tabela',
        ultimaSincronizacao: '2026-04-01T08:00:00Z',
        status: 'OK',
        adicionadoPor: '1'
      },
      {
        id: 'link-2',
        nome: 'Fotos Obra - Residencial Mar Azul',
        url: 'https://drive.google.com/drive/folders/...',
        tipo: 'Fotos',
        ultimaSincronizacao: '2026-04-05T14:30:00Z',
        status: 'OK',
        adicionadoPor: '1'
      }
    ]
  },
  {
    id: 'cc2',
    nome: 'Grand Construtora',
    cnpj: '98.765.432/0001-10',
    email: 'vendas@grand.com.br',
    telefone: '(27) 3222-1111',
    logo: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=100&h=100&fit=crop',
    dataCriacao: '2024-02-20T11:00:00Z',
    contaAssumida: false,
    links: [
      {
        id: 'link-3',
        nome: 'Drive Geral de Corretores',
        url: 'https://drive.google.com/drive/u/0/folders/...',
        tipo: 'Drive',
        ultimaSincronizacao: '2026-04-08T09:15:00Z',
        status: 'OK',
        adicionadoPor: '2'
      }
    ]
  },
  {
    id: 'cc3',
    nome: 'Argo Construtora',
    cnpj: '55.444.333/0001-22',
    email: 'contato@argo.com.br',
    telefone: '(27) 3000-0000',
    logo: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?w=100&h=100&fit=crop',
    dataCriacao: '2024-03-01T09:00:00Z',
    contaAssumida: false,
    links: [
      {
        id: 'link-4',
        nome: 'Tabela Geral - Residencial Aurora',
        url: 'https://docs.google.com/spreadsheets/d/argo-aurora',
        tipo: 'Tabela',
        ultimaSincronizacao: '2026-04-10T08:00:00Z',
        status: 'OK',
        adicionadoPor: '3'
      }
    ]
  }
];

export const mockNotifications: Notification[] = [
  { id: 'n1', titulo: 'Novo Match!', mensagem: 'Carlos Eduardo tem 87% de compatibilidade com o imóvel p1.', tipo: 'match', lida: false, data: '2024-04-08T10:00:00Z', link: '/matches' },
  { id: 'n2', titulo: 'Visita Agendada', mensagem: 'Ana Paula agendou uma visita para amanhã às 15h.', tipo: 'cliente', lida: true, data: '2024-04-07T16:00:00Z', link: '/clientes/c2' }
];