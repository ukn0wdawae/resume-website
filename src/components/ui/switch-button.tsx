import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'


export function SwitchButton() {
  return (
    <div className="flex items-center space-x-2">
      <Label htmlFor="skills-toggle">Projects</Label>
      <Switch id="skills-toggle" />
      <Label htmlFor="skills-toggle">Academics</Label>
    </div>
  )
}

