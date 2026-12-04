import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";

/** tone="hc": interruptor do visual novo (56×32, laranja ligado, bolinha branca de 28 px). Sem tone: o de antes (Admin etc.). */
const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root> & { tone?: "hc" }
>(({ className, tone, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors data-[state=checked]:bg-primary data-[state=unchecked]:bg-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
      tone === "hc" && "h-8 w-14 duration-hc-base data-[state=checked]:bg-hc-orange data-[state=unchecked]:bg-hc-surface-3 focus-visible:ring-hc-orange focus-visible:ring-offset-hc-bg",
      className,
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        "pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0",
        tone === "hc" && "h-7 w-7 bg-white shadow-[0_2px_6px_rgba(0,0,0,.35)] duration-hc-base [transition-timing-function:var(--ease-spring)] data-[state=checked]:translate-x-6",
      )}
    />
  </SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
