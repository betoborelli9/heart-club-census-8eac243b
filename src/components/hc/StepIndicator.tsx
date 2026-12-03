/**
 * [CAMINHO]: src/components/hc/StepIndicator.tsx
 * [MÓDULO]: Indicador "Passo N de 3" do design novo (DESIGN-SYSTEM / TELAS 01–03): 3 tracinhos de 28 × 4 px,
 * os já feitos em laranja, o resto em --hc-surface-4. O texto é opcional (na tela 02 só aparecem os tracinhos).
 */
export function StepIndicator({ step, total = 3, label }: { step: number; total?: number; label?: string }) {
  return (
    <div className="flex items-center gap-2.5" data-testid="step-indicator">
      <div className="flex gap-1.5" role="img" aria-label={label ?? `${step}/${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1 w-7 rounded-sm ${i < step ? "bg-hc-orange" : "bg-hc-surface-4"}`} />
        ))}
      </div>
      {label && <span className="text-[13px] text-hc-muted">{label}</span>}
    </div>
  );
}
