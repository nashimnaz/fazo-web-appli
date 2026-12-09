// ─────────────────────────────────────────────────────────────────────────────
// FAAZO Admin Portal — Type Definitions
// ─────────────────────────────────────────────────────────────────────────────

// ── Roles ────────────────────────────────────────────────────────────────────

export type AdminRole =
  | 'administrator'
  | 'manager'
  | 'sales_executive'
  | 'support_executive'
  | 'inventory_manager'
  | 'dealer_manager'
  | 'viewer';

export const ROLE_LABELS: Record<AdminRole, string> = {
  administrator: 'Administrator',
  manager: 'Manager',
  sales_executive: 'Sales Executive',
  support_executive: 'Support Executive',
  inventory_manager: 'Inventory Manager',
  dealer_manager: 'Dealer Manager',
  viewer: 'Viewer',
};

// ── Permissions ───────────────────────────────────────────────────────────────

export type AdminPermission =
  | 'products.view' | 'products.create' | 'products.edit' | 'products.delete'
  | 'categories.view' | 'categories.create' | 'categories.edit' | 'categories.delete'
  | 'brands.view' | 'brands.create' | 'brands.edit' | 'brands.delete'
  | 'inventory.view' | 'inventory.edit'
  | 'pricing.view' | 'pricing.edit'
  | 'orders.view' | 'orders.edit' | 'orders.cancel'
  | 'customers.view' | 'customers.edit'
  | 'dealers.view' | 'dealers.approve' | 'dealers.edit'
  | 'warranty.view' | 'warranty.process'
  | 'support.view' | 'support.respond' | 'support.close'
  | 'reports.view'
  | 'notifications.view' | 'notifications.send'
  | 'users.view' | 'users.create' | 'users.edit' | 'users.delete'
  | 'audit.view'
  | 'settings.view' | 'settings.edit';

export const ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  administrator: [
    'products.view', 'products.create', 'products.edit', 'products.delete',
    'categories.view', 'categories.create', 'categories.edit', 'categories.delete',
    'brands.view', 'brands.create', 'brands.edit', 'brands.delete',
    'inventory.view', 'inventory.edit', 'pricing.view', 'pricing.edit',
    'orders.view', 'orders.edit', 'orders.cancel',
    'customers.view', 'customers.edit',
    'dealers.view', 'dealers.approve', 'dealers.edit',
    'warranty.view', 'warranty.process',
    'support.view', 'support.respond', 'support.close',
    'reports.view', 'notifications.view', 'notifications.send',
    'users.view', 'users.create', 'users.edit', 'users.delete',
    'audit.view', 'settings.view', 'settings.edit',
  ],
  manager: [
    'products.view', 'products.create', 'products.edit',
    'categories.view', 'categories.edit', 'brands.view', 'brands.edit',
    'inventory.view', 'inventory.edit', 'pricing.view', 'pricing.edit',
    'orders.view', 'orders.edit',
    'customers.view', 'dealers.view', 'dealers.approve',
    'warranty.view', 'warranty.process',
    'support.view', 'support.respond',
    'reports.view', 'notifications.view',
    'users.view', 'audit.view', 'settings.view',
  ],
  sales_executive: [
    'products.view', 'categories.view', 'brands.view',
    'inventory.view', 'pricing.view',
    'orders.view', 'customers.view',
    'dealers.view', 'reports.view',
  ],
  support_executive: [
    'orders.view', 'customers.view',
    'warranty.view', 'warranty.process',
    'support.view', 'support.respond', 'support.close',
    'notifications.view',
  ],
  inventory_manager: [
    'products.view', 'products.edit',
    'categories.view', 'brands.view',
    'inventory.view', 'inventory.edit',
    'pricing.view',
  ],
  dealer_manager: [
    'dealers.view', 'dealers.approve', 'dealers.edit',
    'customers.view', 'orders.view',
    'reports.view',
  ],
  viewer: [
    'products.view', 'categories.view', 'brands.view',
    'inventory.view', 'pricing.view', 'orders.view',
    'reports.view',
  ],
};

// ── Navigation ────────────────────────────────────────────────────────────────

export type AdminSection =
  | 'dashboard'
  | 'homepage' | 'daily-offers' | 'brand-deals'
  | 'products' | 'categories' | 'brands' | 'combos' | 'offers' | 'solutions' | 'bestsellers' | 'reviews'
  | 'inventory' | 'pricing'
  | 'orders' | 'returns' | 'fulfillment'
  | 'customers' | 'dealers'
  | 'warranty' | 'support'
  | 'reports' | 'notifications' | 'push-campaigns' | 'analytics'
  | 'users' | 'audit' | 'settings';

export interface NavItem {
  id: AdminSection;
  label: string;
  icon: string;
  path: string;
  badge?: number;
  badgeVariant?: 'danger' | 'warning' | 'info';
  requiredPermission?: AdminPermission;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

export interface DashboardStat {
  id: string;
  label: string;
  value: string | number;
  subValue?: string;
  trend?: number;
  trendLabel?: string;
  variant: 'teal' | 'orange' | 'red' | 'green' | 'blue' | 'purple';
  icon: string;
  actionLabel?: string;
  actionPath?: string;
}

export interface ActivityItem {
  id: string;
  type: 'order' | 'customer' | 'dealer' | 'support' | 'warranty' | 'product' | 'system';
  title: string;
  description: string;
  timestamp: string;
  user?: string;
  avatarColor?: string;
}

export interface QuickAction {
  id: string;
  label: string;
  description: string;
  icon: string;
  path: string;
  color: 'teal' | 'orange' | 'blue' | 'purple' | 'green';
}

// ── Notifications ─────────────────────────────────────────────────────────────

export type NotificationType = 'order' | 'dealer' | 'support' | 'warranty' | 'system' | 'alert';

export interface AdminNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: string;
  isRead: boolean;
  actionLabel?: string;
  actionPath?: string;
  priority: 'low' | 'medium' | 'high';
}

// ── Data Table ────────────────────────────────────────────────────────────────

export type SortDirection = 'asc' | 'desc' | null;

export interface ColumnDef<T = Record<string, unknown>> {
  key: string;
  header: string;
  sortable?: boolean;
  width?: string;
  render?: (value: unknown, row: T) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
}

// ── Breadcrumb ────────────────────────────────────────────────────────────────

export interface BreadcrumbItem {
  label: string;
  path?: string;
  icon?: string;
}

// ── Status ────────────────────────────────────────────────────────────────────

export type StatusVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'purple';

export interface StatusConfig {
  label: string;
  variant: StatusVariant;
}

// ── Filters ───────────────────────────────────────────────────────────────────

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterConfig {
  key: string;
  label: string;
  type: 'select' | 'date' | 'daterange' | 'search';
  options?: FilterOption[];
}

export interface ActiveFilter {
  key: string;
  label: string;
  value: string;
  displayValue: string;
}

// ── Pagination ────────────────────────────────────────────────────────────────

export interface PaginationState {
  page: number;
  pageSize: number;
  total: number;
}

// ── Toast ─────────────────────────────────────────────────────────────────────

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  variant: ToastVariant;
  title: string;
  message?: string;
  duration?: number;
}

// ── Admin User ────────────────────────────────────────────────────────────────

export interface AdminUser {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  is_staff: boolean;
  role: AdminRole;
  avatar?: string;
}

// ── Catalogue Foundation (Phase 5B) ───────────────────────────────────────────

export interface BrandDocument {
  id: string;
  title: string;
  document_type: 'catalogue' | 'certification' | 'ifu' | 'price_list' | 'other';
  file: string | null;
  external_url: string;
  is_public: boolean;
  created_at: string;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  logo_url?: string | null;
  product_count?: number;
  description?: string;
  country_of_origin: string;
  support_email: string;
  support_phone: string;
  website_url: string;
  warranty_months_default: number;
  is_warranty_transferable: boolean;
  warranty_policy_text: string;
  service_policy_text: string;
  service_turnaround_days: number | null;
  documentation_url: string;
  certifications: Array<{ name: string; number: string; issued_by: string; valid_until: string }>;
  is_active: boolean;
  documents?: BrandDocument[];
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parent: string | null;
  parent_name: string | null;
  full_path: string;
  depth: number;
  sort_order: number;
  description?: string;
  image?: string | null;
  is_active: boolean;
  is_leaf: boolean;
  active_product_count: number;
  children?: Category[];
}

export interface ProductImage {
  id: string;
  image: string;
  alt_text: string;
  sort_order: number;
  is_primary: boolean;
  created_at: string;
}

export interface ProductAttribute {
  id: string;
  name: string;
  value: string;
  unit: string;
  sort_order: number;
}

export interface ProductDocument {
  id: string;
  title: string;
  document_type: 'brochure' | 'ifu' | 'compliance' | 'manual' | 'other';
  file: string | null;
  external_url: string;
  is_public: boolean;
  created_at: string;
}

export interface ProductPricing {
  id?: string;
  mrp: string;
  selling_price: string;
  offer_price: string | null;
  dealer_price: string | null;
  gst_percentage: string;
  offer_start_date: string | null;
  offer_end_date: string | null;
  is_offer_active: boolean;
  effective_price: string;
  discount_percentage: number | null;
  you_save: string | null;
  updated_at?: string;
}

export interface ProductInventory {
  id?: string;
  current_stock: number;
  reserved_stock: number;
  available_stock: number;
  low_stock_threshold: number;
  allow_backorders: boolean;
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock';
  is_purchasable: boolean;
  updated_at?: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  brand: string;
  brand_name: string;
  category: string;
  category_name: string;
  status: 'draft' | 'active' | 'archived' | 'discontinued';
  is_featured: boolean;
  primary_image: string | null;
  short_description: string;
  long_description: string;
  warranty_months_override: number | null;
  effective_warranty?: number | null;
  weight_kg: number | null;
  tags: string[];
  images?: ProductImage[];
  attributes?: ProductAttribute[];
  documents?: ProductDocument[];
  pricing?: ProductPricing | null;
  inventory?: ProductInventory | null;
  created_at: string;
}

// ── Homepage CMS ──────────────────────────────────────────────────────────────

export interface HomepagePromoBanner {
  id: string;
  title: string;
  subtitle: string;
  link_url: string;
  is_active: boolean;
  bg_color?: string;
  tagline_color?: string;
  text_color?: string;
  border_color?: string;
  visual_layout?: any;
  updated_at?: string;
}

export type BannerDisplayMode = 'carousel' | 'standalone';
export type BannerTargetPlatform = 'both' | 'website' | 'app';

export interface HeroSlide {
  id: string;
  title?: string;
  heading: string;
  subheading: string;
  cta_text: string;
  cta_link: string;
  desktop_image_url: string | null;
  mobile_image_url: string | null;
  display_mode?: BannerDisplayMode;
  standalone_placement?: 'hero' | 'promotional' | 'below_most_searched';
  target_platform?: BannerTargetPlatform;
  start_date?: string | null;
  end_date?: string | null;
  sort_order: number;
  is_active: boolean;
  visual_layout?: any;
}

export interface HomepageCategory {
  id: string;
  category: string;
  category_name: string;
  category_slug: string;
  display_title: string;
  card_image_url: string | null;
  icon_key: string;
  sort_order: number;
  is_visible: boolean;
}

export interface HomepageBrand {
  id: string;
  brand: string;
  brand_name: string;
  brand_slug: string;
  brand_is_active?: boolean;
  product_count?: number;
  logo_url: string | null;
  sort_order: number;
  is_visible: boolean;
}

export interface ShopByBrandSetting {
  id: string;
  title: string;
  is_active: boolean;
  max_brands: number;
  display_order: number;
  view_all_url: string;
  show_product_count: boolean;
  bg_color?: string;
  created_at?: string;
  updated_at?: string;
}

export interface BestSeller {
  id: string;
  product: string;
  product_slug: string;
  product_name: string;
  display_heading: string;
  display_short_description: string;
  display_image_url: string | null;
  sort_order: number;
  is_visible: boolean;
}

export interface FeaturedCollectionItem {
  id: string;
  product: string;
  product_name: string;
  product_slug: string;
  product_image: string | null;
  sort_order: number;
}

export interface FeaturedCollection {
  id: string;
  title: string;
  description: string;
  image?: string | null;
  image_url?: string | null;
  mobile_image?: string | null;
  mobile_image_url?: string | null;
  banner_layout?: 'split' | 'background' | 'solid';
  content_width?: 'small' | 'medium' | 'large' | 'full' | 'narrow' | 'wide';
  horizontal_alignment?: 'left' | 'center' | 'right';
  vertical_alignment?: 'top' | 'center' | 'bottom';
  badge_text?: string;
  offer_text?: string;
  secondary_text?: string;
  cta_text?: string;
  cta_action_type?: 'product' | 'category' | 'brand' | 'url';
  cta_target_id?: string;
  cta_url?: string;
  cta_style?: 'filled' | 'outline' | 'ghost';
  cta_open_in_new_tab?: boolean;
  heading_size?: 'medium' | 'large' | 'xlarge' | 'jumbo' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  heading_weight?: 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold' | 'black';
  heading_color?: string;
  description_color?: string;
  badge_color?: string;
  badge_bg_color?: string;
  cta_bg_color?: string;
  cta_text_color?: string;
  cta_border_color?: string;
  bg_color?: string;
  image_position?: 'left' | 'right' | 'center';
  image_fit?: 'cover' | 'contain';
  overlay_gradient?: 'none' | 'dark' | 'light' | 'teal' | 'left' | 'right' | 'top' | 'bottom' | 'radial';
  overlay_opacity?: number;
  start_date?: string | null;
  end_date?: string | null;
  font_family?: string;
  sort_order: number;
  is_visible: boolean;
  items?: FeaturedCollectionItem[];
}

export interface DailyOfferProduct {
  id: string;
  product: string;
  product_id?: string;
  product_name: string;
  product_slug: string;
  product_sku?: string;
  product_image: string | null;
  brand_name?: string;
  category_name?: string;
  deal_price?: number | string | null;
  effective_deal_price?: number;
  badge_override?: string;
  discount_percentage?: number | null;
  sort_order: number;
  pricing?: {
    mrp: number;
    selling_price: number;
    offer_price?: number | null;
    effective_price: number;
    discount_percentage?: number | null;
  };
  inventory?: {
    quantity: number;
    is_in_stock: boolean;
  };
  average_rating?: number;
  total_reviews?: number;
}

export interface DailyOffer {
  id: string;
  badge_text?: string;
  title?: string;
  subheading?: string;
  offer_text?: string;
  secondary_text?: string;
  font_family?: string;
  heading_font_family?: string;
  description_font_family?: string;
  countdown_font_family?: string;
  cta_font_family?: string;
  cta_font_weight?: 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';
  offer_type: 'percentage' | 'flat' | 'bogo' | 'limited' | 'new_arrival' | 'clearance' | 'custom';
  desktop_image?: string | null;
  desktop_image_url?: string | null;
  mobile_image?: string | null;
  mobile_image_url?: string | null;
  image_position?: 'center' | 'left' | 'right' | 'top' | 'bottom';
  image_fit?: 'cover' | 'contain' | 'auto';
  overlay_gradient?: 'none' | 'dark' | 'light' | 'fade-right' | 'fade-bottom';
  overlay_opacity?: number;
  horizontal_alignment?: 'left' | 'center' | 'right';
  vertical_alignment?: 'top' | 'center' | 'bottom';
  content_width?: 'small' | 'medium' | 'large' | 'full';
  theme?: 'dark_premium' | 'red_hot' | 'orange_sale' | 'teal_premium' | 'minimal_light' | 'custom';
  bg_color?: string;
  bg_gradient?: string;
  heading_color?: string;
  description_color?: string;
  badge_bg_color?: string;
  badge_text_color?: string;
  offer_color?: string;
  cta_bg_color?: string;
  cta_text_color?: string;
  cta_border_color?: string;
  countdown_bg_color?: string;
  countdown_text_color?: string;
  product_badge_color?: string;
  countdown_enabled?: boolean;
  countdown_template?: 'minimal_inline' | 'compact_cards' | 'elegant_text' | 'outlined' | 'dark_premium';
  countdown_size?: 'compact' | 'regular' | 'large';
  countdown_position?: 'left' | 'center' | 'right';
  start_date?: string | null;
  end_date?: string | null;
  expired_behavior?: 'show_expired_badge' | 'hide_cta' | 'disable_cta';
  cta_enabled?: boolean;
  cta_template?: 'solid' | 'outline' | 'text_link' | 'soft_filled' | 'dark_premium';
  cta_size?: 'small' | 'medium' | 'large';
  cta_border_radius?: 'none' | 'sm' | 'md' | 'lg' | 'full';
  cta_show_arrow?: boolean;
  cta_open_in_new_tab?: boolean;
  cta_position?: 'left' | 'center' | 'right';
  cta_text?: string;
  cta_action_type?: 'product' | 'category' | 'brand' | 'collection' | 'url';
  cta_target_id?: string;
  cta_url?: string;
  status: 'draft' | 'scheduled' | 'live' | 'expired' | 'disabled';
  is_active: boolean;
  sort_order: number;
  visual_layout?: any;
  created_at?: string;
  updated_at?: string;
  items?: DailyOfferProduct[];
}


export interface LimitedTimeOffer {
  id: string;
  banner_image_url: string | null;
  heading: string;
  description: string;
  offer_text: string;
  start_date: string | null;
  end_date: string | null;
  cta_text: string;
  cta_link: string;
  sort_order: number;
  is_active: boolean;
  visual_layout?: any;
}

export interface ExploreSolution {
  id: string;
  category: string;
  category_name: string;
  category_slug: string;
  display_heading: string;
  image_url: string | null;
  sort_order: number;
  is_visible: boolean;
}

export interface Testimonial {
  id: string;
  customer_name: string;
  clinic_name: string;
  photo_url: string | null;
  rating: number;
  review: string;
  sort_order: number;
  is_active: boolean;
}

export interface RecommendedProduct {
  id: string;
  product: string;
  product_name: string;
  product_slug: string;
  product_sku: string;
  brand_name: string;
  short_description: string;
  is_featured: boolean;
  primary_image: string | null;
  sort_order: number;
  is_visible: boolean;
}

export interface ComboDealProduct {
  id: string;
  product: Product;
  quantity: number;
}

export interface ComboDealImage {
  id: string;
  image: string;
  alt_text: string;
  sort_order: number;
}

export interface ComboDeal {
  id: string;
  title: string;
  slug: string;
  short_description: string;
  full_description: string;
  thumbnail: string | null;
  banner: string | null;
  original_price: string;
  combo_price: string;
  dealer_price?: string;
  offer_price: string | null;
  offer_start_date: string | null;
  offer_end_date: string | null;
  is_featured: boolean;
  status: 'draft' | 'active' | 'archived';
  inventory: number;
  meta_title: string;
  meta_description: string;
  meta_keywords: string;
  images: ComboDealImage[];
  combo_products: ComboDealProduct[];
  discount_percentage: number | null;
  you_save: string | null;
  effective_price: string;
  is_offer_active: boolean;
  created_at: string;
  updated_at: string;
}

// ── Customers Module ─────────────────────────────────────────────────────────

export interface CustomerAddress {
  id: string;
  label: string;
  full_name: string;
  mobile: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  address_type: 'shipping' | 'billing' | 'both';
  is_default: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CustomerAuditLog {
  id: string;
  action: string;
  action_by_name: string | null;
  action_by_email: string | null;
  description: string;
  created_at: string;
}

export interface Customer {
  id: string;
  customer_id: string;
  email: string;
  full_name: string;
  phone_number: string | null;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;

  avatar_url: string | null;
  profession: string;
  clinic_name: string;
  gst_number: string;
  clinic_phone: string;
  clinic_email: string;
  is_blocked: boolean;
  is_deleted: boolean;
  admin_notes: string;
  tags: string[];

  addresses: CustomerAddress[];
  default_address: CustomerAddress | null;
  dealer_request_status: 'pending' | 'approved' | 'rejected' | null;
  customer_audit_logs: CustomerAuditLog[];
}

// ── Dealers Module ────────────────────────────────────────────────────────────

export type DealerStatus = 'pending' | 'approved' | 'rejected';

export interface DealerApplication {
  id: string;
  company_name: string;
  status: DealerStatus;
  status_display: string;
  rejection_reason: string;
  admin_notes: string;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
  reviewed_by_email: string | null;
  reviewed_by_name: string | null;
  applicant_id: string;
  applicant_name: string;
  applicant_email: string;
  applicant_phone: string | null;
  applicant_role: string;
  date_joined: string;
  last_login: string | null;
  profession: string;
  clinic_name: string;
  gst_number: string;
  clinic_phone: string;
  clinic_email: string;
  city: string;
  state: string;
  address_line1: string;
  address_pincode: string;
  document_url: string | null;
  documents?: { id: string; name: string; document_url: string; }[];
}

export interface DealerStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  approval_rate: number;
}

export interface DealerProductPriceItem {
  id: string;
  dealer: string;
  dealer_name: string;
  dealer_email: string;
  dealer_company: string;
  dealer_status: DealerStatus | null;
  product: string;
  product_name: string;
  product_slug: string;
  product_sku: string;
  product_mrp: string | null;
  product_selling_price: string | null;
  default_dealer_price: string | null;
  dealer_price: string;
  is_active: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

// ── Brand Deals Module ────────────────────────────────────────────────────────

export interface BrandDealProduct {
  id: string;
  brand_deal: string;
  product: string;
  product_id?: string;
  product_name: string;
  product_slug: string;
  product_sku: string;
  product_image_url: string | null;
  product_mrp: number;
  product_selling_price: number;
  deal_price: number;
  discount_percentage: number;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface BrandDeal {
  id: string;
  brand: string;
  brand_id?: string;
  brand_name: string;
  brand_slug: string;
  brand_logo_url: string | null;
  name: string;
  slug: string;
  title: string;
  subtitle: string;
  description?: string;
  promotional_tag?: string;
  offer_text?: string;
  badge_text: string;
  cta_text: string;
  discount_percentage: number | null;
  banner_desktop: string | null;
  banner_mobile: string | null;
  desktop_image_url?: string | null;
  mobile_image_url?: string | null;
  bg_color: string;
  text_color: string;
  accent_color: string;
  start_datetime: string;
  end_datetime: string;
  status: 'draft' | 'scheduled' | 'active' | 'expired' | 'paused';
  status_display?: string;
  is_active: boolean;
  show_on_homepage: boolean;
  is_all_brand_products?: boolean;
  sort_order: number;
  product_count?: number;
  deal_products?: BrandDealProduct[];
  is_currently_valid?: boolean;
  is_homepage_eligible?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface NewArrivalSetting {
  id: string;
  title: string;
  subtitle: string;
  is_active: boolean;
  bg_color: string;
  show_badge: boolean;
  badge_text: string;
  max_products: number;
  view_all_url: string;
  created_at?: string;
  updated_at?: string;
}

export interface NewArrivalProductItem {
  id: string;
  product: string;
  product_id?: string;
  product_slug: string;
  product_name: string;
  product_sku: string;
  product_image: string | null;
  brand_name?: string;
  category_name?: string;
  category_slug?: string;
  short_description?: string;
  pricing?: {
    mrp: number;
    selling_price: number;
    offer_price?: number | null;
    effective_price: number;
    discount_percentage?: number | null;
  };
  inventory?: {
    stock_status?: string;
    current_stock?: number;
    available_stock?: number;
  };
  average_rating?: number;
  total_reviews?: number;
  sort_order: number;
  is_active: boolean;
  custom_badge?: string;
  created_at?: string;
}

export interface WebinarBannerSetting {
  id: string;
  is_section_enabled: boolean;
  created_at?: string;
  updated_at?: string;
}

export type WebinarBannerPlacement =
  | 'carousel'
  | 'after_daily_offers'
  | 'after_brands'
  | 'below'
  | 'before_footer'
  | 'hero';

export interface WebinarBannerItem {
  id: string;
  title?: string;
  desktop_image_url: string | null;
  mobile_image_url: string | null;
  destination_url: string;
  display_mode?: BannerDisplayMode;
  placement: WebinarBannerPlacement;
  target_platform?: BannerTargetPlatform;
  start_date?: string | null;
  end_date?: string | null;
  status: 'draft' | 'published';
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export type TrendingSelectionMode = 'automatic' | 'manual' | 'hybrid';
export type TrendingRuleType = 'manual' | 'pinned' | 'excluded';

export interface TrendingProductSetting {
  id: string;
  title: string;
  subtitle: string;
  is_active: boolean;
  display_order: number;
  bg_color: string;
  show_badge: boolean;
  badge_text: string;
  max_products: number;
  view_all_url: string;
  selection_mode: TrendingSelectionMode;
  activity_window_days: number;
  min_activity_threshold: number;
  refresh_interval_minutes: number;
  max_pinned_products: number;
  weight_purchases: number;
  weight_cart: number;
  weight_views: number;
  weight_wishlist: number;
  exclude_out_of_stock: boolean;
  last_refreshed_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TrendingCuratedProductItem {
  id: string;
  product: string;
  product_id?: string;
  product_slug: string;
  product_name: string;
  product_sku: string;
  product_status?: string;
  product_image: string | null;
  brand_name?: string;
  category_name?: string;
  category_slug?: string;
  short_description?: string;
  pricing?: {
    mrp: number;
    selling_price: number;
    offer_price?: number | null;
    effective_price: number;
    discount_percentage?: number | null;
  };
  inventory?: {
    stock_status?: string;
    current_stock?: number;
    available_stock?: number;
  };
  average_rating?: number;
  total_reviews?: number;
  rule_type: TrendingRuleType;
  sort_order: number;
  is_active: boolean;
  custom_badge?: string;
  created_at?: string;
}

export interface TrendingProductScoreItem {
  id: string;
  product_id: string;
  product_slug: string;
  product_name: string;
  product_sku: string;
  product_image: string | null;
  brand_name?: string;
  pricing?: {
    mrp: number;
    selling_price: number;
    effective_price: number;
    discount_percentage?: number | null;
  };
  inventory?: {
    stock_status?: string;
    current_stock?: number;
    available_stock?: number;
  };
  rank: number;
  score: string;
  purchase_count: number;
  order_count: number;
  recent_growth_rate: string;
  cart_add_count: number;
  view_count: number;
  wishlist_count: number;
  raw_activity_total: number;
  window_days: number;
  calculated_at: string;
}

export interface TrendingPreviewProductItem {
  id: string;
  product: string;
  product_id?: string;
  product_slug: string;
  product_name: string;
  product_sku?: string;
  product_image?: string | null;
  brand_name?: string;
  category_name?: string;
  category_slug?: string;
  short_description?: string;
  pricing?: {
    mrp: number;
    selling_price: number;
    offer_price?: number | null;
    effective_price: number;
    discount_percentage?: number | null;
  };
  inventory?: {
    stock_status?: string;
    current_stock?: number;
    available_stock?: number;
  };
  average_rating?: number | string;
  total_reviews?: number;
  custom_badge?: string;
  source?: 'manual' | 'pinned' | 'automatic';
  trending_score?: string | null;
  trending_rank?: number | null;
}

export type MostSearchedSelectionMode = 'automatic' | 'manual' | 'hybrid';
export type MostSearchedRuleType = 'manual' | 'pinned' | 'excluded';

export interface MostSearchedProductSetting {
  id: string;
  title: string;
  subtitle: string;
  is_active: boolean;
  display_order: number;
  bg_color: string;
  show_badge: boolean;
  badge_text: string;
  max_products: number;
  view_all_url: string;
  selection_mode: MostSearchedSelectionMode;
  activity_window_days: number;
  min_search_threshold: number;
  refresh_interval_minutes: number;
  max_pinned_products: number;
  weight_impressions: number;
  weight_clicks: number;
  weight_visits: number;
  exclude_out_of_stock: boolean;
  last_refreshed_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface MostSearchedCuratedProductItem {
  id: string;
  product: string;
  product_id?: string;
  product_slug: string;
  product_name: string;
  product_sku: string;
  product_status?: string;
  product_image: string | null;
  brand_name?: string;
  category_name?: string;
  category_slug?: string;
  short_description?: string;
  pricing?: {
    mrp: number;
    selling_price: number;
    offer_price?: number | null;
    effective_price: number;
    discount_percentage?: number | null;
  };
  inventory?: {
    stock_status?: string;
    current_stock?: number;
    available_stock?: number;
  };
  average_rating?: number;
  total_reviews?: number;
  rule_type: MostSearchedRuleType;
  sort_order: number;
  is_active: boolean;
  custom_badge?: string;
  created_at?: string;
}

export interface MostSearchedAnalyticsScoreItem {
  id: string;
  product_id: string;
  product_slug: string;
  product_name: string;
  product_sku: string;
  product_image: string | null;
  brand_name?: string;
  pricing?: {
    mrp: number;
    selling_price: number;
    effective_price: number;
    discount_percentage?: number | null;
  };
  inventory?: {
    stock_status?: string;
    current_stock?: number;
    available_stock?: number;
  };
  rank: number;
  score: string;
  impression_count: number;
  search_click_count: number;
  search_visit_count: number;
  distinct_query_count: number;
  raw_activity_total: number;
  click_through_rate: number;
  window_days: number;
  calculated_at: string;
}

export interface MostSearchedQuerySummaryItem {
  query: string;
  search_count: number;
}

export interface MostSearchedAnalyticsResponse {
  last_refreshed_at: string | null;
  activity_window_days: number;
  total_search_events: number;
  total_search_queries: number;
  insufficient_data: boolean;
  scores: MostSearchedAnalyticsScoreItem[];
  top_queries: MostSearchedQuerySummaryItem[];
}

export interface MostSearchedPreviewProductItem {
  id: string;
  product: string;
  product_id?: string;
  product_slug: string;
  product_name: string;
  product_sku?: string;
  product_image?: string | null;
  brand_name?: string;
  category_name?: string;
  category_slug?: string;
  short_description?: string;
  pricing?: {
    mrp: number;
    selling_price: number;
    offer_price?: number | null;
    effective_price: number;
    discount_percentage?: number | null;
  };
  inventory?: {
    stock_status?: string;
    current_stock?: number;
    available_stock?: number;
  };
  average_rating?: number | string;
  total_reviews?: number;
  custom_badge?: string;
  source?: 'manual' | 'pinned' | 'automatic';
  search_score?: string | null;
  search_rank?: number | null;
}



