/**
 * Template Types
 * Types for the tenant templates feature
 */

export interface Template {
  id: string
  name: string
  slug: string
  schema_name: string
  description: string | null
  industry: string
  icon: string
  is_default: boolean
  is_active: boolean
  seed_data_tables: string[]
  metadata: TemplateMetadata
  created_at: string
  updated_at: string
  tenant_count?: number
}

export interface TemplateMetadata {
  version?: string
  created_by?: string
  features?: string[]
  recommended_for?: string[]
  [key: string]: unknown
}

export interface TemplatePreview {
  template: {
    id: string
    name: string
    industry: string
    icon: string
    seed_data_tables?: string[]
  }
  preview: {
    teams: TemplateTeamPreview[]
    priorities: TemplatePriorityPreview[]
    categories: TemplateCategoryPreview[]
  }
}

export interface TemplateTeamPreview {
  id: string
  name: string
  description: string | null
  is_active?: boolean
}

export interface TemplatePriorityPreview {
  id: string
  name: string
  level: number
  color: string | null
  response_time_hours: number
  resolution_time_hours?: number
}

export interface TemplateCategoryPreview {
  id: string
  name: string
  description: string | null
  is_active?: boolean
}

export interface CreateTemplateRequest {
  name: string
  slug: string
  description?: string
  industry?: string
  icon?: string
  seed_data_tables?: string[]
  metadata?: TemplateMetadata
  base_template_id?: string
}

export interface UpdateTemplateRequest {
  name?: string
  description?: string
  industry?: string
  icon?: string
  is_active?: boolean
  is_default?: boolean
  seed_data_tables?: string[]
  metadata?: TemplateMetadata
}

export interface TemplateListResponse {
  templates: Template[]
}

export interface TemplateResponse {
  success: boolean
  template?: Template
  stats?: {
    tenant_count: number
    schema_exists: boolean
    table_count?: number
  }
  error?: string
}

export interface CreateTemplateResponse {
  success: boolean
  template_id?: string
  schema_name?: string
  message?: string
  error?: string
}

// Industry options for UI
export const TEMPLATE_INDUSTRIES = [
  { value: 'general', label: 'General', icon: 'building-2' },
  { value: 'healthcare', label: 'Healthcare', icon: 'heart-pulse' },
  { value: 'hospitality', label: 'Hospitality', icon: 'bed' },
  { value: 'technology', label: 'Technology', icon: 'code-2' },
  { value: 'education', label: 'Education', icon: 'graduation-cap' },
  { value: 'retail', label: 'Retail', icon: 'shopping-cart' },
  { value: 'finance', label: 'Finance', icon: 'landmark' },
  { value: 'manufacturing', label: 'Manufacturing', icon: 'factory' },
  { value: 'realestate', label: 'Real Estate', icon: 'home' },
] as const

export type TemplateIndustry = typeof TEMPLATE_INDUSTRIES[number]['value']

// Icon options for templates
export const TEMPLATE_ICONS = [
  'building-2',
  'heart-pulse',
  'bed',
  'code-2',
  'graduation-cap',
  'shopping-cart',
  'landmark',
  'factory',
  'briefcase',
  'users',
  'globe',
  'truck',
  'plane',
  'home',
  'building',
] as const
