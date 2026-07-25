import { cn } from '@/lib/utils'
import { type VariantProps, cva } from 'class-variance-authority'
import { Hash } from 'lucide-react'
import * as React from 'react'

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-3 py-1 text-sm transition-colors focus:outline-none focus:ring focus:ring-ring',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary text-primary-foreground shadow hover:bg-primary/80',
        secondary:
          'border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80',
        destructive:
          'border-transparent bg-red-950 text-destructive-foreground shadow hover:bg-secondary/80',
        outline: 'text-foreground',
        academics:
          'border-emerald-400/40 bg-gradient-to-r from-emerald-500/20 to-lime-500/10 text-emerald-700 shadow-sm hover:from-emerald-500/30 hover:to-lime-500/20 dark:border-emerald-500/30 dark:text-emerald-300',
        projects:
          'border-violet-400/40 bg-gradient-to-r from-violet-500/20 to-fuchsia-500/10 text-violet-700 shadow-sm hover:from-violet-500/30 hover:to-fuchsia-500/20 dark:border-violet-500/30 dark:text-violet-300',
        academics2:
          "border-transparent bg-red-950 text-secondary-foreground shadow hover:bg-secondary/80",
        blog:
          'border-orange-400/40 bg-gradient-to-r from-orange-500/20 via-red-500/15 to-yellow-500/10 text-orange-700 shadow-sm hover:from-orange-500/30 hover:via-red-500/25 hover:to-yellow-500/20 dark:border-orange-500/30 dark:text-orange-300'
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  showHash?: boolean
}

function Badge({ className, variant, showHash = true, ...props }: BadgeProps) {
  return (
    <div
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    >
      {showHash && <Hash className="size-3.5 -translate-x-0.5" />}
      {props.children}
    </div>
  )
}

export { Badge, badgeVariants }
