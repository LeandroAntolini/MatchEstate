import React from 'react';
import { 
  Bell, 
  Zap, 
  Users, 
  Building2, 
  Clock,
  MoreHorizontal,
  Trash2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { cn, formatDate } from '../lib/utils';
import toast from 'react-hot-toast';

export default function Notificacoes() {
  const { 
    notifications, 
    markNotificationAsRead, 
    markAllNotificationsAsRead, 
    deleteNotification,
    clearAllNotifications
  } = useAppStore();
  const navigate = useNavigate();

  const getIcon = (tipo: string) => {
    switch (tipo) {
      case 'match': return <Zap className="text-amber-500 fill-amber-500" size={18} />;
      case 'cliente': return <Users className="text-blue-500" size={18} />;
      case 'imovel': return <Building2 className="text-indigo-500" size={18} />;
      default: return <Bell className="text-gray-500" size={18} />;
    }
  };

  const handleMarkAll = () => {
    markAllNotificationsAsRead();
    toast.success('Todas as notificações foram marcadas como lidas.');
  };

  const handleClearAll = () => {
    if (window.confirm('Tem certeza que deseja limpar todas as notificações?')) {
      clearAllNotifications();
      toast.success('Notificações limpas.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Central de Notificações</h1>
          <p className="text-gray-500 text-sm">Acompanhe as últimas atualizações e alertas do sistema.</p>
        </div>
        <div className="flex gap-4">
          {notifications.length > 0 && (
            <>
              <button 
                onClick={handleMarkAll}
                className="text-sm font-bold text-secondary hover:underline"
              >
                Marcar todas como lidas
              </button>
              <button 
                onClick={handleClearAll}
                className="text-sm font-bold text-rose-500 hover:underline"
              >
                Limpar notificações
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="divide-y divide-gray-50">
          {notifications.length > 0 ? (
            notifications.map((n) => (
              <div 
                key={n.id} 
                className={cn(
                  "p-6 flex gap-4 hover:bg-gray-50 transition-colors group relative cursor-pointer",
                  !n.lida && "bg-secondary/5"
                )}
                onClick={() => markNotificationAsRead(n.id)}
              >
                {!n.lida && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-secondary" />
                )}
                <div className={cn(
                  "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0",
                  n.tipo === 'match' ? "bg-amber-50" : 
                  n.tipo === 'cliente' ? "bg-blue-50" : "bg-indigo-50"
                )}>
                  {getIcon(n.tipo)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={cn("text-sm font-bold truncate", n.lida ? "text-gray-700" : "text-gray-900")}>
                      {n.titulo}
                    </h3>
                    <span className="text-[10px] text-gray-400 font-medium flex items-center gap-1 shrink-0">
                      <Clock size={10} />
                      {formatDate(n.data)}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mt-1 line-clamp-2">{n.mensagem}</p>
                  
                  <div className="mt-4 flex items-center gap-3">
                    {n.link && (
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          markNotificationAsRead(n.id);
                          navigate(n.link!);
                        }}
                        className="px-4 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 hover:bg-gray-50 transition-all shadow-sm"
                      >
                        Ver Detalhes
                      </button>
                    )}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNotification(n.id);
                        toast.success('Notificação excluída.');
                      }}
                      className="p-1.5 text-gray-400 hover:text-rose-500 transition-colors"
                      title="Excluir"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <button className="p-1 text-gray-300 hover:text-gray-600 opacity-0 group-hover:opacity-100 transition-all">
                  <MoreHorizontal size={20} />
                </button>
              </div>
            ))
          ) : (
            <div className="p-12 text-center">
              <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300">
                <Bell size={32} />
              </div>
              <h3 className="font-bold text-gray-900">Nenhuma notificação</h3>
              <p className="text-sm text-gray-500 mt-1">Você está em dia com todas as suas tarefas.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}