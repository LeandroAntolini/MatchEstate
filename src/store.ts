import { create } from 'zustand';
import { Broker, Notification, Agency } from './types';

interface AppState {
  user: Broker | null;
  agency: Agency | null;
  notifications: Notification[];
  isSidebarOpen: boolean;
  globalViewMode: 'meu' | 'agencia';
  setUser: (user: Broker | null) => void;
  updateUser: (updates: Partial<Broker>) => void;
  setAgency: (agency: Agency | null) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (isOpen: boolean) => void;
  setGlobalViewMode: (mode: 'meu' | 'agencia') => void;
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  deleteNotification: (id: string) => void;
  clearAllNotifications: () => void;
  addNotification: (notification: Notification) => void;
  setNotifications: (notifications: Notification[]) => void;
  
  // Helpers
  isOwner: () => boolean;
  isCollaborator: () => boolean;
  isAutonomous: () => boolean;
}

export const useAppStore = create<AppState>((set, get) => ({
  user: null,
  agency: null,
  notifications: [],
  isSidebarOpen: true,
  globalViewMode: 'meu',
  setUser: (user) => set({ user }),
  updateUser: (updates) => set((state) => ({
    user: state.user ? { ...state.user, ...updates } : null
  })),
  setAgency: (agency) => set({ agency }),
  toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
  setSidebarOpen: (isOpen) => set({ isSidebarOpen: isOpen }),
  setGlobalViewMode: (mode) => set((state) => ({
    globalViewMode: mode === 'agencia' && !state.user?.agencyId ? 'meu' : mode
  })),
  markNotificationAsRead: (id) => set((state) => {
    try {
      const readIds = JSON.parse(localStorage.getItem('read_notifications') || '[]');
      if (!readIds.includes(id)) {
        readIds.push(id);
        localStorage.setItem('read_notifications', JSON.stringify(readIds));
      }
    } catch (e) {
      console.error('Error saving read notification to localStorage:', e);
    }
    return {
      notifications: state.notifications.map((n) => n.id === id ? { ...n, lida: true } : n)
    };
  }),
  markAllNotificationsAsRead: () => set((state) => {
    try {
      const readIds = JSON.parse(localStorage.getItem('read_notifications') || '[]');
      state.notifications.forEach((n) => {
        if (!readIds.includes(n.id)) {
          readIds.push(n.id);
        }
      });
      localStorage.setItem('read_notifications', JSON.stringify(readIds));
    } catch (e) {
      console.error('Error saving read notifications to localStorage:', e);
    }
    return {
      notifications: state.notifications.map((n) => ({ ...n, lida: true }))
    };
  }),
  deleteNotification: (id) => set((state) => ({
    notifications: state.notifications.filter((n) => n.id !== id)
  })),
  clearAllNotifications: () => set({ notifications: [] }),
  addNotification: (notification) => set((state) => {
    const exists = state.notifications.some(n => n.id === notification.id);
    if (exists) return state;
    return {
      notifications: [notification, ...state.notifications]
    };
  }),
  setNotifications: (notifications) => set({ notifications }),
  
  isOwner: () => get().user?.role === 'Dono',
  isCollaborator: () => get().user?.role === 'Colaborador',
  isAutonomous: () => get().user?.role === 'Autônomo' || !get().user?.agencyId,
}));