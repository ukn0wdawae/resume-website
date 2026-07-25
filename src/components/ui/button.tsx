import { cn } from '@/lib/utils'
import { Slot } from '@radix-ui/react-slot'
import { type VariantProps, cva } from 'class-variance-authority'
import * as React from 'react'

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-secondary/50',
        destructive:
          'bg-destructive text-destructive-foreground over:bg-destructive/50',
        outline: 'border border-input bg-background hover:bg-secondary/50',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
        projects:
          'border border-violet-400/40 bg-gradient-to-r from-violet-500/20 to-fuchsia-500/10 text-violet-700 shadow-sm hover:from-violet-500/30 hover:to-fuchsia-500/20 dark:border-violet-500/30 dark:text-violet-300',
        academics:
          'border border-emerald-400/40 bg-gradient-to-r from-emerald-500/20 to-lime-500/10 text-emerald-700 shadow-sm hover:from-emerald-500/30 hover:to-lime-500/20 dark:border-emerald-500/30 dark:text-emerald-300',
        blog:
          'border border-orange-400/40 bg-gradient-to-r from-orange-500/20 via-red-500/15 to-yellow-500/10 text-orange-700 shadow-sm hover:from-orange-500/30 hover:via-red-500/25 hover:to-yellow-500/20 dark:border-orange-500/30 dark:text-orange-300',
      },
      size: {
        default: 'h-11 px-6 py-2.5 text-base',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-12 rounded-md px-10 text-base',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'

export { Button, buttonVariants }
