import { api } from '@/lib/api';

export type CampaignCategory = 'OFFERS' | 'NEW_ARRIVALS' | 'CART_RECOVERY' | 'GENERAL_PROMO';
export type CampaignActionType = 'HOME' | 'PRODUCT' | 'CATEGORY' | 'OFFERS' | 'CUSTOM_URL';
export type CampaignTargetPlatform = 'ALL' | 'ANDROID' | 'IOS';
export type CampaignScheduleMode = 'IMMEDIATE' | 'SCHEDULED';
export type CampaignStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'QUEUED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'PARTIALLY_COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type FilterLogic = 'AND' | 'OR';

export interface SegmentFilterRules {
  registered_after?: string;
  registered_before?: string;
  last_purchase_after?: string;
  last_purchase_before?: string;
  min_completed_orders?: number | '';
  max_completed_orders?: number | '';
  min_completed_order_value?: number | '';
  max_completed_order_value?: number | '';
  product_ids?: string[];
  category_ids?: string[];
  states?: string[];
  cities?: string[];
  platform?: '' | 'android' | 'ios';
  promotional_consent?: 'opted_in' | 'opted_out' | '';
  high_value_threshold?: number | '';
  abandoned_hours?: number | '';
}

export interface CustomerSegmentItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  segment_type: 'PREDEFINED' | 'CUSTOM';
  predefined_key: string;
  filter_logic: FilterLogic;
  filter_rules: SegmentFilterRules;
  is_system: boolean;
  is_active: boolean;
  last_estimated_users: number;
  last_estimated_devices: number;
  last_estimated_at: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AudienceEstimateResult {
  eligible_customers_count: number;
  eligible_devices_count: number;
  android_devices_count: number;
  ios_devices_count: number;
  opted_out_excluded_count: number;
  no_active_token_excluded_count: number;
  sample_customers: Array<{
    id: string;
    full_name: string;
    email: string;
    role: string;
    completed_orders_count: number;
    completed_orders_value: number;
  }>;
}

export interface PushCampaignItem {
  id: string;
  name: string;
  category: CampaignCategory;
  title: string;
  body: string;
  image_url: string;
  action_type: CampaignActionType;
  action_target: string;
  action_url: string;
  extra_data: Record<string, any>;
  segment: string | null;
  segment_name?: string | null;
  inline_filter_logic: FilterLogic;
  inline_filter_rules: SegmentFilterRules;
  target_platform: CampaignTargetPlatform;
  respect_frequency_cap: boolean;
  audience_snapshot: Record<string, any>;
  schedule_mode: CampaignScheduleMode;
  scheduled_at: string | null;
  scheduled_at_ist: string | null;
  timezone_name: string;
  status: CampaignStatus;
  approved_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  eligible_customers_count: number;
  targeted_devices_count: number;
  queued_count: number;
  submitted_count: number;
  confirmed_delivered_count: number;
  failed_count: number;
  invalid_tokens_count: number;
  skipped_frequency_cap_count: number;
  opened_count: number;
  clicked_count: number;
  open_rate: number;
  click_rate: number;
  delivery_rate: number;
  last_error: string;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationGlobalSettingData {
  settings: {
    id: string;
    default_batch_size: number;
    batch_delay_seconds: number;
    max_promotional_per_day_per_user: number;
    max_promotional_per_week_per_user: number;
    cooldown_hours_between_campaigns: number;
    quiet_hours_enabled: boolean;
    quiet_hours_start: string | null;
    quiet_hours_end: string | null;
    default_android_channel_id: string;
    updated_at: string;
  };
  provider_health: {
    expo_access_token_configured: boolean;
    fcm_server_key_configured: boolean;
    celery_eager: boolean;
    timezone: string;
  };
  device_summary: {
    active_total: number;
    android_active: number;
    ios_active: number;
    expo_tokens: number;
    fcm_tokens: number;
    apns_tokens: number;
    invalidated_total: number;
  };
  recent_devices: Array<{
    id: string;
    user__email: string;
    user__full_name: string;
    provider: string;
    platform: string;
    device_name: string;
    app_version: string;
    is_active: boolean;
    invalidated_reason: string;
    last_seen_at: string;
    last_receipt_at: string | null;
  }>;
  location_facets: {
    states: string[];
    cities: string[];
  };
}

function unwrap<T>(res: any): T {
  return (res?.data?.data ?? res?.data) as T;
}

export const pushCampaignsService = {
  async getOverview(params?: { start_date?: string; end_date?: string }) {
    const res = await api.get('notifications/admin/push-campaigns/overview/', { params });
    return unwrap<any>(res);
  },

  async getCampaigns(params?: {
    page?: number;
    page_size?: number;
    status?: string;
    category?: string;
    search?: string;
    start_date?: string;
    end_date?: string;
  }) {
    const res = await api.get('notifications/admin/push-campaigns/', { params });
    const raw = res.data;
    return {
      results: (raw?.data ?? raw?.results ?? []) as PushCampaignItem[],
      total: Number(raw?.meta?.count ?? raw?.meta?.pagination?.count ?? raw?.count ?? 0),
    };
  },

  async createCampaign(payload: Record<string, any>) {
    const res = await api.post('notifications/admin/push-campaigns/', payload);
    return unwrap<PushCampaignItem>(res);
  },

  async updateCampaign(id: string, payload: Record<string, any>) {
    const res = await api.patch(`notifications/admin/push-campaigns/${id}/`, payload);
    return unwrap<PushCampaignItem>(res);
  },

  async deleteCampaign(id: string) {
    const res = await api.delete(`notifications/admin/push-campaigns/${id}/`);
    return unwrap<any>(res);
  },

  async sendNow(id: string) {
    const res = await api.post(`notifications/admin/push-campaigns/${id}/send/`);
    return unwrap<PushCampaignItem>(res);
  },

  async scheduleCampaign(id: string, scheduledAtIso: string) {
    const res = await api.post(`notifications/admin/push-campaigns/${id}/schedule/`, {
      scheduled_at: scheduledAtIso,
    });
    return unwrap<PushCampaignItem>(res);
  },

  async cancelCampaign(id: string) {
    const res = await api.post(`notifications/admin/push-campaigns/${id}/cancel/`);
    return unwrap<PushCampaignItem>(res);
  },

  async retryFailed(id: string) {
    const res = await api.post(`notifications/admin/push-campaigns/${id}/retry-failed/`);
    return unwrap<{ requeued_count: number }>(res);
  },

  async pollReceipts(id: string) {
    const res = await api.post(`notifications/admin/push-campaigns/${id}/poll-receipts/`);
    return unwrap<any>(res);
  },

  async getCampaignReport(
    id: string,
    params?: { page?: number; recipient_status?: string; platform?: string }
  ) {
    const res = await api.get(`notifications/admin/push-campaigns/${id}/report/`, { params });
    return unwrap<any>(res);
  },

  async getDeliveryReports(params?: {
    page?: number;
    campaign_id?: string;
    status?: string;
    start_date?: string;
    end_date?: string;
  }) {
    const res = await api.get('notifications/admin/push-campaigns/reports/', { params });
    return unwrap<any>(res);
  },

  async previewAudience(payload: {
    segment?: string | null;
    predefined_key?: string;
    filter_logic?: FilterLogic;
    filter_rules?: SegmentFilterRules;
    target_platform?: CampaignTargetPlatform;
    category?: CampaignCategory;
  }) {
    const res = await api.post('notifications/admin/push-campaigns/audience-preview/', payload);
    return unwrap<AudienceEstimateResult>(res);
  },

  async getSegments(refresh = false) {
    const res = await api.get('notifications/admin/segments/', {
      params: refresh ? { refresh: 'true' } : undefined,
    });
    return unwrap<CustomerSegmentItem[]>(res);
  },

  async createSegment(payload: {
    name: string;
    description?: string;
    filter_logic: FilterLogic;
    filter_rules: SegmentFilterRules;
  }) {
    const res = await api.post('notifications/admin/segments/', {
      ...payload,
      segment_type: 'CUSTOM',
    });
    return unwrap<CustomerSegmentItem>(res);
  },

  async updateSegment(id: string, payload: Partial<CustomerSegmentItem>) {
    const res = await api.patch(`notifications/admin/segments/${id}/`, payload);
    return unwrap<CustomerSegmentItem>(res);
  },

  async archiveSegment(id: string) {
    const res = await api.delete(`notifications/admin/segments/${id}/`);
    return unwrap<any>(res);
  },

  async getGlobalSettings() {
    const res = await api.get('notifications/admin/push-settings/');
    return unwrap<NotificationGlobalSettingData>(res);
  },

  async updateGlobalSettings(payload: Partial<NotificationGlobalSettingData['settings']>) {
    const res = await api.patch('notifications/admin/push-settings/', payload);
    return unwrap<NotificationGlobalSettingData['settings']>(res);
  },
};
