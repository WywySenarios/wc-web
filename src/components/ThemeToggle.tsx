import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useState } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { useTheme } from "@/hooks/use-theme";
import type { Theme } from "@/lib/theme";

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const active = OPTIONS.find((option) => option.value === theme) ?? OPTIONS[2];
  const ActiveIcon = active.icon;

  function select(next: Theme): void {
    setTheme(next);
    setOpen(false);
  }

  return (
    <SidebarMenuItem>
      <Popover open={open} onOpenChange={setOpen}>
        <SidebarMenuButton
          render={<PopoverTrigger />}
          tooltip={`Theme: ${active.label}`}
        >
          <ActiveIcon />
          <span>Theme: {active.label}</span>
        </SidebarMenuButton>
        <PopoverContent side="top" align="start" className="w-40 p-1">
          {OPTIONS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => select(value)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-hidden hover:bg-muted focus-visible:bg-muted"
            >
              <Icon aria-hidden="true" className="size-4" />
              <span>{label}</span>
              {value === theme && (
                <Check aria-hidden="true" className="ml-auto size-4" />
              )}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  );
}
