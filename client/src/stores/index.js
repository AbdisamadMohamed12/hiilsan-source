import { create } from 'zustand';
import api from '../services/api';

export const useAuthStore = create((set) => ({
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  token: localStorage.getItem('token') || null,
  isAuthenticated: !!localStorage.getItem('token'),
  loading: false,
  login: async (email, password) => {
    set({ loading: true });
    try {
      const { data } = await api.post('/auth/login', { email, password });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      if(data.onboarding_completed) localStorage.setItem('onboarding_completed', 'true');
      set({ user: data.user, token: data.token, isAuthenticated: true, loading: false });
      return { success: true };
    } catch (error) {
      set({ loading: false });
      return { success: false, message: error.response?.data?.message || 'Login failed' };
    }
  },
  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('onboarding_completed');
    set({ user: null, token: null, isAuthenticated: false });
  },
  updateUser: (user) => {
    localStorage.setItem('user', JSON.stringify(user));
    set({ user });
  },
}));

export const useThemeStore = create((set) => ({
  darkMode: localStorage.getItem('darkMode') === 'true', // Default false
  sidebarCollapsed: localStorage.getItem('sidebarCollapsed') === 'true', // Default false
  toggleDarkMode: () => set((s) => {
    const newMode = !s.darkMode;
    localStorage.setItem('darkMode', String(newMode));
    if (newMode) document.body.classList.add('dark');
    else document.body.classList.remove('dark');
    return { darkMode: newMode };
  }),
  toggleSidebar: () => set((s) => {
    const newState = !s.sidebarCollapsed;
    localStorage.setItem('sidebarCollapsed', String(newState));
    return { sidebarCollapsed: newState };
  }),
  setSidebarCollapsed: (v) => {
    localStorage.setItem('sidebarCollapsed', String(v));
    set({ sidebarCollapsed: v });
  },
}));

export const useNotificationStore = create((set) => ({
  notifications: [],
  unreadCount: 0,
  fetchNotifications: async () => {
    try {
      const { data } = await api.get('/notifications?limit=10');
      set({ notifications: data.data, unreadCount: data.unreadCount });
    } catch (e) { /* silent */ }
  },
  markRead: async (id) => {
    await api.put(`/notifications/${id}/read`);
    set((s) => ({
      notifications: s.notifications.map(n => n.id === id ? { ...n, is_read: true } : n),
      unreadCount: Math.max(0, s.unreadCount - 1),
    }));
  },
  markAllRead: async () => {
    await api.put('/notifications/read-all');
    set((s) => ({ notifications: s.notifications.map(n => ({ ...n, is_read: true })), unreadCount: 0 }));
  },
}));
