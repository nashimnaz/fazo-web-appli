import { api } from '../api';

export interface NotificationDelivery {
  id: string;
  channel: string;
  status: string;
  provider_response?: Record<string, any>;
  attempt_count?: number;
  sent_at?: string | null;
  error_message?: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  notification_type: string;
  category: string;
  priority: string;
  action_url?: string | null;
  metadata?: Record<string, any>;
  is_read: boolean;
  read_at?: string | null;
  expires_at?: string | null;
  is_expired?: boolean;
  deliveries?: NotificationDelivery[];
  created_at: string;
  updated_at: string;
}

export interface PaginatedNotifications {
  count: number;
  next: string | null;
  previous: string | null;
  results: NotificationItem[];
}

export interface NotificationPreferences {
  sms_enabled: boolean;
  push_enabled: boolean;
  email_enabled: boolean;
  in_app_enabled: boolean;
  order_updates: boolean;
  promotional_updates: boolean;
  security_alerts: boolean;
  updated_at?: string;
}

export const NOTIFICATIONS_UPDATED_EVENT = 'faazo_notifications_updated';

export function emitNotificationsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
  }
}

export function normalizeWebsiteNotificationPath(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let path = rawUrl.trim();
  if (!path) return null;

  if (/^https?:\/\//i.test(path)) {
    try {
      const parsed = new URL(path);
      const isSameOrigin =
        typeof window !== 'undefined' && parsed.origin === window.location.origin;
      const isFaazoDomain = /(^|\.)faazo\.(com|cloud|in)$/i.test(parsed.hostname);
      if (isSameOrigin || isFaazoDomain) {
        path = `${parsed.pathname}${parsed.search}${parsed.hash}` || '/';
      } else {
        return parsed.href;
      }
    } catch {
      return null;
    }
  }

  if (!path.startsWith('/')) {
    path = `/${path}`;
  }

  // Map mobile-app or legacy deep links to existing Next.js website routes
  if (path === '/special-offers' || path.startsWith('/special-offers?') || path.startsWith('/special-offers/')) {
    return path.replace(/^\/special-offers/, '/offers');
  }
  if (path === '/combos' || path.startsWith('/combos?') || path.startsWith('/combos/')) {
    return path.replace(/^\/combos/, '/combo-deals');
  }
  if (path === '/account' || path.startsWith('/account/') || path === '/settings' || path.startsWith('/settings/')) {
    return '/profile';
  }
  if (path === '/orders/returns' || path.startsWith('/orders/returns/')) {
    return '/orders';
  }
  if (path.startsWith('/support/')) {
    return '/support';
  }

  return path;
}

export function resolveNotificationHref(item: NotificationItem): string | null {
  const normalizedAction = normalizeWebsiteNotificationPath(item.action_url);
  if (normalizedAction) {
    return normalizedAction;
  }

  const meta = item.metadata || {};
  if (meta.order_id) {
    return `/orders/${meta.order_id}`;
  }
  if (meta.return_id) {
    return '/orders';
  }
  if (meta.ticket_id) {
    return '/support';
  }
  if (meta.product_slug) {
    return `/products/${meta.product_slug}`;
  }
  if (meta.category_slug) {
    return `/categories/${meta.category_slug}`;
  }
  if (item.category === 'ORDERS') {
    return '/orders';
  }
  if (item.category === 'SUPPORT') {
    return '/support';
  }
  if (item.category === 'WARRANTY') {
    return '/warranty';
  }
  if (item.category === 'DEALER') {
    return '/dealer';
  }
  if (item.category === 'OFFERS') {
    return '/offers';
  }
  if (item.category === 'AUTHENTICATION') {
    return '/profile';
  }
  return null;
}

export const notificationService = {
  async getNotifications(params?: {
    category?: string;
    is_read?: boolean;
    priority?: string;
    page?: number;
    page_size?: number;
  }): Promise<PaginatedNotifications> {
    const response = await api.get('notifications/', { params });
    const raw = response.data;

    if (raw && Array.isArray(raw.results)) {
      return {
        count: Number(raw.count ?? raw.results.length),
        next: raw.next ?? null,
        previous: raw.previous ?? null,
        results: raw.results,
      };
    }

    if (raw?.data && Array.isArray(raw.data.results)) {
      return {
        count: Number(raw.data.count ?? raw.data.results.length),
        next: raw.data.next ?? null,
        previous: raw.data.previous ?? null,
        results: raw.data.results,
      };
    }

    if (Array.isArray(raw?.data)) {
      const pag = raw?.meta?.pagination;
      return {
        count: Number(pag?.count ?? raw.data.length),
        next: pag?.next ?? null,
        previous: pag?.previous ?? null,
        results: raw.data,
      };
    }

    if (Array.isArray(raw)) {
      return {
        count: raw.length,
        next: null,
        previous: null,
        results: raw,
      };
    }

    return { count: 0, next: null, previous: null, results: [] };
  },

  async getUnreadCount(): Promise<number> {
    const response = await api.get('notifications/unread-count/');
    const val = response.data?.data?.unread_count ?? response.data?.unread_count ?? 0;
    return Number(val) || 0;
  },

  async markAsRead(id: string): Promise<NotificationItem> {
    const response = await api.patch(`notifications/${id}/read/`);
    emitNotificationsUpdated();
    return response.data?.data ?? response.data;
  },

  async markAllAsRead(): Promise<number> {
    const response = await api.patch('notifications/read-all/');
    emitNotificationsUpdated();
    return Number(response.data?.data?.marked_count ?? response.data?.marked_count ?? 0);
  },

  async deleteNotification(id: string): Promise<void> {
    await api.delete(`notifications/${id}/`);
    emitNotificationsUpdated();
  },

  async deleteAllNotifications(): Promise<number> {
    const response = await api.delete('notifications/clear-all/');
    emitNotificationsUpdated();
    return Number(response.data?.data?.deleted_count ?? response.data?.deleted_count ?? 0);
  },

  async getPreferences(): Promise<NotificationPreferences> {
    const response = await api.get('notifications/preferences/');
    return response.data?.data ?? response.data;
  },

  async updatePreferences(
    payload: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const response = await api.patch('notifications/preferences/', payload);
    return response.data?.data ?? response.data;
  },
};
