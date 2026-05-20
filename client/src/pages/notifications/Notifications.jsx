import { useEffect } from 'react';
import { PageHeader, Card, Button } from '../../components/ui';
import { useNotificationStore } from '../../stores';
import { Bell, Check, Trash2, AlertTriangle, DollarSign } from 'lucide-react';
import { formatDateTime } from '../../utils/helpers';
import api from '../../services/api';

export default function Notifications() {
  const { notifications, fetchNotifications, markAllRead, markRead } = useNotificationStore();

  useEffect(() => { fetchNotifications(); }, []);

  const getIcon = (type) => {
    switch(type) {
      case 'low_stock': return <AlertTriangle className="text-amber-500" />;
      case 'payment_due': return <DollarSign className="text-rose-500" />;
      default: return <Bell className="text-primary-500" />;
    }
  };

  const handleDeleteAll = async () => {
    if (!confirm('Clear all notifications?')) return;
    await api.delete('/notifications/clear');
    fetchNotifications();
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader title="Notifications">
        <Button icon={Check} variant="secondary" onClick={markAllRead}>Mark All Read</Button>
        <Button icon={Trash2} variant="danger" onClick={handleDeleteAll}>Clear All</Button>
      </PageHeader>
      <Card noPad>
        {notifications.length === 0 ? (
          <div className="py-12 text-center text-dark-400">
            <Bell size={48} className="mx-auto mb-4 opacity-20" />
            <p>You&apos;re all caught up!</p>
          </div>
        ) : (
          <div className="divide-y divide-dark-100 dark:divide-dark-700/50">
            {notifications.map(n => (
              <div key={n.id} className={`p-4 flex gap-4 transition-colors ${!n.is_read ? 'bg-primary-50/50 dark:bg-primary-900/10' : ''}`}>
                <div className="w-10 h-10 rounded-full bg-white dark:bg-dark-700 flex items-center justify-center flex-shrink-0 shadow-sm">{getIcon(n.type)}</div>
                <div className="flex-1">
                  <div className="flex justify-between items-start mb-1">
                    <h4 className={`font-semibold ${!n.is_read ? 'text-dark-900 dark:text-white' : 'text-dark-700 dark:text-dark-300'}`}>{n.title}</h4>
                    <span className="text-xs text-dark-400">{formatDateTime(n.createdAt)}</span>
                  </div>
                  <p className="text-sm text-dark-500 dark:text-dark-400">{n.message}</p>
                  {!n.is_read && <button onClick={() => markRead(n.id)} className="text-xs text-primary-500 hover:underline mt-2">Mark as read</button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
