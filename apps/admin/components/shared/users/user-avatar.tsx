import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

interface UserAvatarProps {
  user: {
    name: string
    avatar_url?: string
    role?: string
  }
  size?: 'sm' | 'default' | 'lg'
  showOnlineStatus?: boolean
  isOnline?: boolean
  className?: string
}

const roleColors: Record<string, string> = {
  system_admin: 'bg-red-100 text-red-700',
  support_manager: 'bg-purple-100 text-purple-700',
  support_agent: 'bg-blue-100 text-blue-700',
  customer: 'bg-gray-100 text-gray-700',
}

const sizeClasses = {
  sm: 'h-6 w-6 text-xs',
  default: 'h-8 w-8 text-sm',
  lg: 'h-12 w-12 text-base',
}

export function UserAvatar({ 
  user, 
  size = 'default',
  showOnlineStatus = false,
  isOnline = false,
  className,
}: UserAvatarProps) {
  const initials = user.name
    .split(' ')
    .map(n => n.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const roleClass = user.role ? roleColors[user.role] || roleColors.customer : roleColors.customer

  return (
    <div className="relative">
      <Avatar className={cn(sizeClasses[size], className)}>
        <AvatarImage src={user.avatar_url} alt={user.name} />
        <AvatarFallback className={roleClass}>
          {initials}
        </AvatarFallback>
      </Avatar>
      
      {showOnlineStatus && (
        <span className={cn(
          "absolute bottom-0 right-0 rounded-full border-2 border-background",
          size === 'sm' && "h-2 w-2",
          size === 'default' && "h-2.5 w-2.5",
          size === 'lg' && "h-3 w-3",
          isOnline ? "bg-green-500" : "bg-gray-400"
        )} />
      )}
    </div>
  )
}
