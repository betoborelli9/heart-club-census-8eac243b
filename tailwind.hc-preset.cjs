/**
 * Heart Club · preset do Tailwind com os mesmos valores de tokens.css.
 * Uso: em tailwind.config.js -> presets: [require('./heartclub-design/tailwind.preset.js')]
 * As cores do clube vêm de variáveis CSS (--club-primary / --club-secondary),
 * definidas por página a partir do cadastro do clube.
 */
module.exports = {
  theme: {
    extend: {
      colors: {
        hc: {
          bg: '#0B0B0C',
          surface: '#151517',
          'surface-2': '#1A1A1D',
          'surface-3': '#232326',
          'surface-4': '#2A2A2E',
          dashed: '#3F3F46',
          text: '#F5F5F5',
          'text-2': '#D4D4D8',
          'text-3': '#C4C4CC',
          muted: '#A1A1AA',
          faint: '#8E8E95',
          off: '#71717A',
          orange: '#FF6B00',
          'orange-text': '#FF8A3D',
          'orange-soft': '#FFB37A',
          'orange-bg': '#1D1410',
          'orange-bg-2': '#1A120B',
          success: '#F5F5F5',
          'success-bg': '#232326',
          'success-text': '#F5F5F5',
          red: '#FF6B00', // perigo e "ao vivo": laranja (vermelho é cor de rival)
          'red-text': '#FF8A3D',
          whatsapp: '#25D366',
          telegram: '#229ED9',
        },
        heat: { 0: '#1E1E22', 1: '#2E1E14', 2: '#3A2414', 3: '#6B3210', 4: '#8A3F0D', 5: '#E85F00', 6: '#FF6B00', 7: '#FFB37A' },
        club: { primary: 'var(--club-primary)', secondary: 'var(--club-secondary)' },
      },
      borderColor: {
        'hc-line': 'rgba(255,255,255,.07)',
        'hc-line-strong': 'rgba(255,255,255,.12)',
        'hc-line-button': 'rgba(255,255,255,.16)',
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: { 'hc-12': '12px', 'hc-13': '13px', 'hc-14': '14px', 'hc-15': '15px', 'hc-16': '16px' },
      borderRadius: { field: '16px', 'input-lg': '18px', row: '18px', tile: '20px', card: '24px', 'card-lg': '28px', hero: '32px' },
      boxShadow: { nav: '0 12px 40px rgba(0,0,0,.6)', crest: '0 10px 30px rgba(0,0,0,.25)' },
      maxWidth: { container: '1240px' },
      spacing: { touch: '44px', btn: '56px' },
      // Movimento: mesmos valores de motion.css (DESIGN-SYSTEM.md, seção 9)
      transitionTimingFunction: { 'hc-out': 'cubic-bezier(.16,1,.3,1)', 'hc-standard': 'cubic-bezier(.2,0,0,1)', 'hc-spring': 'cubic-bezier(.34,1.56,.64,1)', 'hc-in': 'cubic-bezier(.4,0,1,1)' },
      transitionDuration: { 'hc-press': '90ms', 'hc-fast': '160ms', 'hc-base': '240ms', 'hc-slow': '420ms', 'hc-enter': '560ms' },
      scale: { 'hc-press': '.97', 'hc-press-icon': '.90' },
    },
  },
};
