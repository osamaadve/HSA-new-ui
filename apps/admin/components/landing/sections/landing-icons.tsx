'use client'

import {
  Zap, Target, MessageSquare, Shield, DollarSign, Sparkles, Rocket, CheckCircle2,
  Smartphone, ShieldCheck, Timer, Palette, BarChart3, Wrench, Lightbulb, Trophy,
  Heart, Users, ClipboardList, Clock, Star, Globe, Phone, Mail, MapPin, Home,
  Car, Plane, GraduationCap, Briefcase, Package, Settings, Lock, Eye, Headphones,
  TrendingUp, Award, Layers, Code, Database, Cloud, Wifi, Camera, Music, Video,
  BookOpen, FileText, Search, Bell, Calendar, ShoppingCart, CreditCard, Gift,
  ThumbsUp, Megaphone, PenTool, Cpu, Monitor, Server, Compass, Map, Navigation,
  Flame, Droplets, Wind, Sun, Moon, Umbrella, Coffee, Utensils, Stethoscope,
  Building2, Landmark, Scale, Gavel, Truck, Box, Gem, Crown, Fingerprint,
  QrCode, Scan, CircleDot, Hexagon, Triangle, Square, Circle, Diamond,
  ArrowRight, ChevronRight, ExternalLink, Download, Upload, Share2, Bookmark,
  RefreshCw, Folder, UserCheck, Tag, PartyPopper,
  type LucideIcon,
} from 'lucide-react'

// ═══════════════════════════════════════════════════════════════════════════
// Lucide Icon Registry — maps string keys to Lucide components
// ═══════════════════════════════════════════════════════════════════════════

export const ICON_REGISTRY: Record<string, LucideIcon> = {
  // Business & Commerce
  'zap': Zap,
  'target': Target,
  'dollar-sign': DollarSign,
  'shopping-cart': ShoppingCart,
  'credit-card': CreditCard,
  'gift': Gift,
  'briefcase': Briefcase,
  'trending-up': TrendingUp,
  'bar-chart': BarChart3,
  'package': Package,
  'truck': Truck,
  'box': Box,
  'building': Building2,
  'landmark': Landmark,
  'scale': Scale,
  'gavel': Gavel,

  // Communication
  'message-square': MessageSquare,
  'phone': Phone,
  'mail': Mail,
  'megaphone': Megaphone,
  'bell': Bell,
  'headphones': Headphones,

  // Security & Trust
  'shield': Shield,
  'shield-check': ShieldCheck,
  'lock': Lock,
  'fingerprint': Fingerprint,
  'eye': Eye,
  'scan': Scan,
  'qr-code': QrCode,

  // Creative & Design
  'sparkles': Sparkles,
  'palette': Palette,
  'pen-tool': PenTool,
  'camera': Camera,
  'music': Music,
  'video': Video,
  'lightbulb': Lightbulb,

  // Technology
  'rocket': Rocket,
  'cpu': Cpu,
  'monitor': Monitor,
  'server': Server,
  'code': Code,
  'database': Database,
  'cloud': Cloud,
  'wifi': Wifi,
  'layers': Layers,
  'settings': Settings,
  'wrench': Wrench,
  'smartphone': Smartphone,

  // People & Social
  'users': Users,
  'heart': Heart,
  'thumbs-up': ThumbsUp,
  'share': Share2,

  // Education & Knowledge
  'graduation-cap': GraduationCap,
  'book-open': BookOpen,
  'file-text': FileText,
  'clipboard-list': ClipboardList,
  'search': Search,

  // Time & Planning
  'timer': Timer,
  'clock': Clock,
  'calendar': Calendar,

  // Achievement
  'trophy': Trophy,
  'award': Award,
  'star': Star,
  'gem': Gem,
  'crown': Crown,
  'check-circle': CheckCircle2,

  // Navigation & Location
  'globe': Globe,
  'home': Home,
  'map-pin': MapPin,
  'compass': Compass,
  'map': Map,
  'navigation': Navigation,
  'arrow-right': ArrowRight,
  'chevron-right': ChevronRight,
  'external-link': ExternalLink,

  // Nature & Weather
  'flame': Flame,
  'droplets': Droplets,
  'wind': Wind,
  'sun': Sun,
  'moon': Moon,
  'umbrella': Umbrella,

  // Food & Lifestyle
  'coffee': Coffee,
  'utensils': Utensils,
  'car': Car,
  'plane': Plane,

  // Health
  'stethoscope': Stethoscope,

  // Shapes
  'circle-dot': CircleDot,
  'hexagon': Hexagon,
  'triangle': Triangle,
  'square': Square,
  'circle': Circle,
  'diamond': Diamond,

  // Actions
  'download': Download,
  'upload': Upload,
  'bookmark': Bookmark,
  'refresh-cw': RefreshCw,
  'folder': Folder,
  'user-check': UserCheck,
  'tag': Tag,
  'party-popper': PartyPopper,
}

// ═══════════════════════════════════════════════════════════════════════════
// Curated icon groups for the admin Icon Picker
// ═══════════════════════════════════════════════════════════════════════════

export const ICON_GROUPS: { label: string; icons: string[] }[] = [
  {
    label: 'الأعمال والتجارة',
    icons: ['zap', 'target', 'dollar-sign', 'shopping-cart', 'credit-card', 'briefcase', 'trending-up', 'bar-chart', 'package', 'truck', 'building', 'landmark', 'tag', 'folder'],
  },
  {
    label: 'التواصل',
    icons: ['message-square', 'phone', 'mail', 'megaphone', 'bell', 'headphones'],
  },
  {
    label: 'الأمان والثقة',
    icons: ['shield', 'shield-check', 'lock', 'fingerprint', 'eye', 'check-circle'],
  },
  {
    label: 'الإبداع والتصميم',
    icons: ['sparkles', 'palette', 'pen-tool', 'camera', 'music', 'video', 'lightbulb'],
  },
  {
    label: 'التقنية',
    icons: ['rocket', 'cpu', 'monitor', 'server', 'code', 'database', 'cloud', 'wifi', 'layers', 'settings', 'wrench', 'smartphone'],
  },
  {
    label: 'الأشخاص',
    icons: ['users', 'user-check', 'heart', 'thumbs-up', 'share'],
  },
  {
    label: 'التعليم والمعرفة',
    icons: ['graduation-cap', 'book-open', 'file-text', 'clipboard-list', 'search'],
  },
  {
    label: 'الإنجاز',
    icons: ['trophy', 'award', 'star', 'gem', 'crown'],
  },
  {
    label: 'الموقع والتنقل',
    icons: ['globe', 'home', 'map-pin', 'compass', 'map', 'navigation'],
  },
  {
    label: 'الطبيعة',
    icons: ['flame', 'droplets', 'wind', 'sun', 'moon'],
  },
  {
    label: 'أخرى',
    icons: ['coffee', 'utensils', 'car', 'plane', 'stethoscope', 'gift', 'calendar', 'umbrella', 'party-popper', 'refresh-cw'],
  },
]

// ═══════════════════════════════════════════════════════════════════════════
// Emoji → Lucide fallback map (backward compatibility for existing DB data)
// ═══════════════════════════════════════════════════════════════════════════

export const EMOJI_FALLBACK: Record<string, string> = {
  '⚡': 'zap',
  '🎯': 'target',
  '💬': 'message-square',
  '🔒': 'lock',
  '💰': 'dollar-sign',
  '🌟': 'sparkles',
  '🚀': 'rocket',
  '✅': 'check-circle',
  '📱': 'smartphone',
  '🛡️': 'shield-check',
  '⏱️': 'timer',
  '🎨': 'palette',
  '📊': 'bar-chart',
  '🔧': 'wrench',
  '💡': 'lightbulb',
  '🏆': 'trophy',
  '❤️': 'heart',
  '👥': 'users',
  '📋': 'clipboard-list',
  '🕐': 'clock',
  '⭐': 'star',
  '🌍': 'globe',
  '📞': 'phone',
  '✉️': 'mail',
  '📍': 'map-pin',
  '🏠': 'home',
  '🚗': 'car',
  '✈️': 'plane',
  '🎓': 'graduation-cap',
  '💼': 'briefcase',
  '📦': 'package',
  '🔗': 'external-link',
}

// ═══════════════════════════════════════════════════════════════════════════
// LandingIcon — Theme-aware icon renderer
// ═══════════════════════════════════════════════════════════════════════════

interface LandingIconProps {
  name: string
  size?: number
  className?: string
  style?: React.CSSProperties
}

/**
 * Renders a Lucide icon by key name, with automatic fallback for legacy emoji values.
 * If the name is not found in the registry or emoji map, renders the raw string.
 */
export function LandingIcon({ name, size = 24, className = '', style }: LandingIconProps) {
  // Direct registry match
  let Icon = ICON_REGISTRY[name]

  // Fallback: try emoji → lucide mapping
  if (!Icon && EMOJI_FALLBACK[name]) {
    Icon = ICON_REGISTRY[EMOJI_FALLBACK[name]]
  }

  if (Icon) {
    return <Icon size={size} className={className} style={style} strokeWidth={1.75} />
  }

  // Final fallback: render as raw text (emoji or unknown string)
  return <span className={className} style={{ fontSize: size * 0.85, lineHeight: 1, ...style }}>{name}</span>
}

// ═══════════════════════════════════════════════════════════════════════════
// Social Media SVG Brand Icons
// ═══════════════════════════════════════════════════════════════════════════

interface SocialIconProps {
  size?: number
  className?: string
  style?: React.CSSProperties
}

export function WhatsAppIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  )
}

export function InstagramIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/>
    </svg>
  )
}

export function TwitterIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
    </svg>
  )
}

export function FacebookIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
    </svg>
  )
}

export function LinkedInIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
    </svg>
  )
}

export function TikTokIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>
    </svg>
  )
}

export function YouTubeIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
    </svg>
  )
}

export function SnapchatIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.075.045.203.09.401.09.3-.016.659-.12.922-.214.095-.032.188-.066.272-.09a.738.738 0 01.209-.03.546.546 0 01.41.165c.164.164.223.39.164.614-.022.08-.054.157-.096.227-.18.312-.51.5-.87.598-.165.045-.351.083-.534.12-.224.045-.462.094-.672.18-.184.074-.315.186-.349.37-.024.135.01.27.083.39.085.136.242.324.435.552l.014.016c.81.936 1.83 1.557 2.55 1.781.18.06.345.112.45.194a.57.57 0 01.21.39c.03.264-.15.495-.33.6-.45.27-1.065.42-1.83.42-.225 0-.465-.015-.69-.03l-.06-.004c-.135-.01-.29-.02-.47-.02-.355 0-.665.103-.92.29-.355.261-.66.674-.96 1.083-.405.558-.87 1.191-1.636 1.578-.34.165-.705.254-1.11.254-.09 0-.195-.008-.286-.014-.07-.007-.135-.014-.2-.014-.12 0-.255.014-.42.044-1.305.24-2.445-.18-3.345-1.185l-.021-.024a6.093 6.093 0 00-.39-.375c-.38-.33-.81-.505-1.275-.505-.07 0-.12.003-.163.008l-.066.004c-.225.015-.465.03-.69.03-.77 0-1.38-.15-1.83-.42-.18-.105-.36-.34-.33-.6a.58.58 0 01.21-.39c.105-.082.27-.134.45-.194.72-.224 1.74-.845 2.55-1.78l.014-.017c.193-.228.35-.416.435-.552a.56.56 0 00.082-.39c-.033-.183-.165-.296-.349-.37-.21-.086-.448-.135-.672-.18-.183-.037-.369-.075-.534-.12-.36-.099-.69-.287-.87-.598a.632.632 0 01-.096-.227c-.06-.224 0-.45.164-.614a.546.546 0 01.41-.165.738.738 0 01.209.03c.084.024.177.058.272.09.263.094.622.23.921.214.199 0 .327-.045.402-.09-.008-.165-.018-.33-.03-.51l-.003-.06c-.104-1.628-.23-3.654.298-4.847C7.86 1.07 11.216.793 12.207.793z"/>
    </svg>
  )
}

export function TelegramIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M11.944 0A12 12 0 000 12a12 12 0 0012 12 12 12 0 0012-12A12 12 0 0012 0a12 12 0 00-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 01.171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
    </svg>
  )
}

export function MessengerIcon({ size = 20, className, style }: SocialIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} style={style}>
      <path d="M.001 11.639C.001 4.949 5.241 0 12.001 0S24 4.95 24 11.639c0 6.689-5.24 11.638-12 11.638-1.21 0-2.38-.16-3.47-.46a.96.96 0 00-.64.05l-2.39 1.05a.96.96 0 01-1.35-.85l-.07-2.14a.97.97 0 00-.32-.68A11.39 11.389 0 01.002 11.64zm8.32-2.19l-3.52 5.6c-.35.53.32 1.139.82.75l3.79-2.87c.26-.2.6-.2.87 0l2.8 2.1c.84.63 2.04.4 2.6-.48l3.52-5.6c.35-.53-.32-1.13-.82-.75l-3.79 2.87c-.25.2-.6.2-.86 0l-2.8-2.1a1.8 1.8 0 00-2.61.48z"/>
    </svg>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Social Icon Resolver — maps platform keys to brand SVG components
// ═══════════════════════════════════════════════════════════════════════════

const SOCIAL_ICON_MAP: Record<string, React.FC<SocialIconProps>> = {
  whatsapp: WhatsAppIcon,
  instagram: InstagramIcon,
  twitter: TwitterIcon,
  facebook: FacebookIcon,
  linkedin: LinkedInIcon,
  tiktok: TikTokIcon,
  youtube: YouTubeIcon,
  snapchat: SnapchatIcon,
  telegram: TelegramIcon,
  messenger: MessengerIcon,
}

interface SocialBrandIconProps extends SocialIconProps {
  platform: string
}

/**
 * Renders the correct brand SVG for a social platform.
 * Falls back to a Globe icon for unknown platforms.
 */
export function SocialBrandIcon({ platform, size = 20, className, style }: SocialBrandIconProps) {
  const IconComponent = SOCIAL_ICON_MAP[platform.toLowerCase()]
  if (IconComponent) {
    return <IconComponent size={size} className={className} style={style} />
  }
  return <Globe size={size} className={className} style={style} />
}

// ═══════════════════════════════════════════════════════════════════════════
// Messaging channel icon resolver
// ═══════════════════════════════════════════════════════════════════════════

const CHANNEL_ICON_MAP: Record<string, React.FC<SocialIconProps>> = {
  whatsapp: WhatsAppIcon,
  messenger: MessengerIcon,
  instagram: InstagramIcon,
  telegram: TelegramIcon,
}

export function ChannelBrandIcon({ platform, size = 20, className, style }: SocialBrandIconProps) {
  const IconComponent = CHANNEL_ICON_MAP[platform.toLowerCase()]
  if (IconComponent) {
    return <IconComponent size={size} className={className} style={style} />
  }
  return <Globe size={size} className={className} style={style} />
}
