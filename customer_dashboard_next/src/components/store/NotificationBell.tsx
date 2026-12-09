'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  CheckCheck,
  ExternalLink,
  Package,
  ShieldAlert,
  HelpCircle,
  Award,
  Tag,
  Info,
  Clock,
  ChevronRight,
  Check,
  X,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  notificationService,
  NotificationItem,
  NOTIFICATIONS_UPDATED_EVENT,
  resolveNotificationHref,
} from '../../lib/services/notificationService';
import { useAuth } from '../../hooks/useAuth';
import { useStore } from '@/contexts/StoreContext';

interface NotificationBellProps {
  onOpenLoginModal?: () => void;
  variant?: 'desktop' | 'mobile';
}

export default function NotificationBell({
  onOpenLoginModal,
  variant = 'desktop',
}: NotificationBellProps = {}) {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const store = useStore();
  const triggerLoginModal = onOpenLoginModal || store.openLoginModal;
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchUnreadCount = useCallback(async () => {
    if (authLoading || !isAuthenticated) return;
    try {
      const count = await notificationService.getUnreadCount();
      setUnreadCount(count);
    } catch {
      // Background poll failure will still surface clearly when user opens the dropdown
    }
  }, [authLoading, isAuthenticated]);

  const fetchRecentNotifications = useCallback(async () => {
    if (authLoading || !isAuthenticated) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [listRes, countRes] = await Promise.allSettled([
        notificationService.getNotifications({ page: 1, page_size: 8 }),
        notificationService.getUnreadCount(),
      ]);

      if (listRes.status === 'fulfilled') {
        setNotifications(listRes.value.results || []);
      } else {
        const err: any = listRes.reason;
        setErrorMsg(
          err?.response?.data?.error?.message ||
            err?.response?.data?.message ||
            'Unable to load notifications right now.'
        );
      }

      if (countRes.status === 'fulfilled') {
        setUnreadCount(countRes.value);
      }
    } finally {
      setIsLoading(false);
    }
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setUnreadCount(0);
      setNotifications([]);
      setErrorMsg(null);
      return;
    }

    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000);
    const handleSync = () => {
      void fetchUnreadCount();
      if (isOpen) {
        void fetchRecentNotifications();
      }
    };

    window.addEventListener('focus', handleSync);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSync);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleSync);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSync);
    };
  }, [authLoading, isAuthenticated, isOpen, fetchUnreadCount, fetchRecentNotifications]);

  const handleToggle = () => {
    if (authLoading) return;
    if (!isAuthenticated) {
      triggerLoginModal?.();
      return;
    }
    if (!isOpen) {
      void fetchRecentNotifications();
    }
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkRead = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      setErrorMsg('Could not update read status.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      setErrorMsg('Could not mark all notifications as read.');
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await notificationService.deleteNotification(id);
      const target = notifications.find((n) => n.id === id);
      if (target && !target.is_read) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    } catch {
      setErrorMsg('Could not remove notification.');
    }
  };

  const handleItemClick = (item: NotificationItem) => {
    setIsOpen(false);
    if (!item.is_read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      void notificationService.markAsRead(item.id).catch(() => {});
    }
    const href = resolveNotificationHref(item);
    if (href) {
      if (/^https?:\/\//i.test(href)) {
        window.open(href, '_blank', 'noopener,noreferrer');
      } else {
        router.push(href);
      }
    } else {
      router.push('/notifications');
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'ORDERS':
        return <Package className="w-4 h-4 text-teal-600" />;
      case 'AUTHENTICATION':
        return <ShieldAlert className="w-4 h-4 text-amber-600" />;
      case 'SUPPORT':
        return <HelpCircle className="w-4 h-4 text-sky-600" />;
      case 'WARRANTY':
        return <Award className="w-4 h-4 text-indigo-600" />;
      case 'OFFERS':
        return <Tag className="w-4 h-4 text-rose-600" />;
      default:
        return <Info className="w-4 h-4 text-slate-600" />;
    }
  };

  const getPriorityBadge = (priority: string) => {
    if (priority === 'HIGH' || priority === 'URGENT') {
      return (
        <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-rose-100 text-rose-700 tracking-wider">
          {priority}
        </span>
      );
    }
    return null;
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {variant === 'mobile' ? (
        <button
          type="button"
          onClick={handleToggle}
          className={`p-1.5 sm:p-2 rounded-full transition-all duration-300 hover:bg-slate-50 cursor-pointer text-slate-700 hover:text-[#006670] relative ${
            isOpen ? 'bg-slate-50 text-[#006670]' : ''
          }`}
          aria-label="Notifications"
          aria-expanded={isOpen}
        >
          <Bell className="w-[18px] h-[18px] stroke-[1.8]" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 bg-[#006670] text-white text-[8px] font-black rounded-full min-w-[15px] h-[15px] px-1 flex items-center justify-center border border-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleToggle}
          className="relative flex flex-col items-center justify-center text-slate-800 hover:text-[#006670] transition-colors cursor-pointer"
          aria-label="Notifications"
          aria-expanded={isOpen}
        >
          <div className="relative">
            <Bell className="w-[20px] h-[20px] stroke-[1.8] mb-0.5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 bg-[#004d54] text-white text-[8px] font-black rounded-full w-[14px] h-[14px] flex items-center justify-center border border-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </div>
          <span className="text-[10px] font-bold tracking-wider uppercase leading-none mt-0.5">
            NOTIFICATIONS
          </span>
        </button>
      )}

      {isOpen && (
        <div
          className="absolute right-0 mt-2 w-[min(320px,calc(100vw-24px))] sm:w-80 md:w-96 bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200"
        >
          {/* Header */}
          <div className="bg-[#006670] p-4 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-200" />
              <h3 className="text-xs md:text-sm font-bold">Notifications</h3>
              {unreadCount > 0 && (
                <span className="bg-white/20 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                  {unreadCount} Unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-[11px] font-medium text-teal-100 hover:text-white flex items-center gap-1 hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
              </button>
            )}
          </div>

          {/* List Content */}
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {isLoading ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Loading notifications...
              </div>
            ) : errorMsg ? (
              <div className="p-6 text-center space-y-2">
                <AlertCircle className="w-7 h-7 text-rose-500 mx-auto" />
                <p className="text-xs font-semibold text-slate-700">{errorMsg}</p>
                <button
                  onClick={fetchRecentNotifications}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#006670] hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Retry
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-600">No notifications yet</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Order, shipment, and refund updates will appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const targetHref = resolveNotificationHref(item);
                return (
                  <div
                    key={item.id}
                    onClick={() => handleItemClick(item)}
                    className={`p-3.5 transition-colors flex items-start gap-3 relative group cursor-pointer ${
                      !item.is_read
                        ? 'bg-teal-50/40 hover:bg-teal-50/80'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-white shadow-sm border border-slate-100 shrink-0 mt-0.5">
                      {getCategoryIcon(item.category)}
                    </div>

                    <div className="flex-1 min-w-0 pr-6">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <h4 className="text-xs font-bold text-slate-800 truncate">
                          {item.title}
                        </h4>
                        {getPriorityBadge(item.priority)}
                      </div>
                      <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {new Date(item.created_at).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {targetHref && (
                          <span className="text-[#006670] font-bold inline-flex items-center gap-0.5">
                            View <ExternalLink className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="absolute right-2 top-3 flex items-center gap-1 opacity-80 group-hover:opacity-100">
                      {!item.is_read && (
                        <button
                          type="button"
                          onClick={(e) => void handleMarkRead(item.id, e)}
                          title="Mark as read"
                          className="p-1 text-slate-400 hover:text-teal-600 rounded cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => void handleDelete(item.id, e)}
                        title="Delete"
                        className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer View All Link */}
          <div className="p-3 bg-slate-50 border-t border-slate-100 text-center">
            <Link
              href="/notifications"
              onClick={() => setIsOpen(false)}
              className="text-xs font-bold text-[#006670] hover:text-[#004e56] inline-flex items-center gap-1 hover:underline"
            >
              View All Notifications <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
