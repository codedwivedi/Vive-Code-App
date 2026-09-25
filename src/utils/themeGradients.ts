export interface ThemeGradient {
  id: string;
  name: string;
  headerBar: string;
  headerCardBg: string;
  headerText: string;
  accentBadge: string;
  progressBar: string;
  buttonGradient: string;
  radioChecked: string;
  bubbleSelected: string;
  ringColor: string;
  swatch: string;
}

export const THEME_GRADIENTS: Record<string, ThemeGradient> = {
  'indigo-slate': {
    id: 'indigo-slate',
    name: 'Minimal Indigo',
    headerBar: 'from-indigo-600 via-indigo-700 to-slate-900',
    headerCardBg: 'bg-gradient-to-br from-indigo-50/50 via-white to-slate-50/30',
    headerText: 'text-indigo-600',
    accentBadge: 'text-indigo-700 bg-indigo-50 border-indigo-200/80',
    progressBar: 'bg-gradient-to-r from-indigo-600 via-indigo-500 to-indigo-700',
    buttonGradient: 'bg-gradient-to-r from-indigo-600 via-indigo-700 to-slate-900 hover:from-indigo-700 hover:to-slate-950 text-white shadow-xs',
    radioChecked: 'border-indigo-600 bg-indigo-50/40 text-indigo-950 shadow-2xs',
    bubbleSelected: 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white border-transparent shadow-xs',
    ringColor: 'focus:ring-indigo-500 focus-within:border-indigo-500',
    swatch: 'from-indigo-600 to-slate-900',
  },
  'emerald-forest': {
    id: 'emerald-forest',
    name: 'Sage & Emerald',
    headerBar: 'from-emerald-600 via-teal-700 to-slate-900',
    headerCardBg: 'bg-gradient-to-br from-emerald-50/50 via-white to-teal-50/20',
    headerText: 'text-emerald-700',
    accentBadge: 'text-emerald-800 bg-emerald-50 border-emerald-200/80',
    progressBar: 'bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-700',
    buttonGradient: 'bg-gradient-to-r from-emerald-600 via-teal-700 to-slate-900 hover:from-emerald-700 hover:to-slate-950 text-white shadow-xs',
    radioChecked: 'border-emerald-600 bg-emerald-50/40 text-emerald-950 shadow-2xs',
    bubbleSelected: 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white border-transparent shadow-xs',
    ringColor: 'focus:ring-emerald-500 focus-within:border-emerald-500',
    swatch: 'from-emerald-600 to-teal-800',
  },
  'violet-night': {
    id: 'violet-night',
    name: 'Velvet Dusk',
    headerBar: 'from-violet-600 via-purple-700 to-slate-900',
    headerCardBg: 'bg-gradient-to-br from-purple-50/40 via-white to-slate-50/30',
    headerText: 'text-violet-700',
    accentBadge: 'text-violet-800 bg-purple-50 border-purple-200/80',
    progressBar: 'bg-gradient-to-r from-violet-600 via-purple-500 to-violet-700',
    buttonGradient: 'bg-gradient-to-r from-violet-600 via-purple-700 to-slate-900 hover:from-violet-700 hover:to-slate-950 text-white shadow-xs',
    radioChecked: 'border-violet-600 bg-violet-50/40 text-violet-950 shadow-2xs',
    bubbleSelected: 'bg-gradient-to-r from-violet-600 to-purple-700 text-white border-transparent shadow-xs',
    ringColor: 'focus:ring-violet-500 focus-within:border-violet-500',
    swatch: 'from-violet-600 to-purple-800',
  },
  'ocean-sky': {
    id: 'ocean-sky',
    name: 'Ocean Azure',
    headerBar: 'from-sky-600 via-blue-700 to-slate-900',
    headerCardBg: 'bg-gradient-to-br from-sky-50/40 via-white to-blue-50/20',
    headerText: 'text-sky-700',
    accentBadge: 'text-sky-800 bg-sky-50 border-sky-200/80',
    progressBar: 'bg-gradient-to-r from-sky-600 via-blue-500 to-sky-700',
    buttonGradient: 'bg-gradient-to-r from-sky-600 via-blue-700 to-slate-900 hover:from-sky-700 hover:to-slate-950 text-white shadow-xs',
    radioChecked: 'border-sky-600 bg-sky-50/40 text-sky-950 shadow-2xs',
    bubbleSelected: 'bg-gradient-to-r from-sky-600 to-blue-700 text-white border-transparent shadow-xs',
    ringColor: 'focus:ring-sky-500 focus-within:border-sky-500',
    swatch: 'from-sky-600 to-blue-800',
  },
  'sunset-rose': {
    id: 'sunset-rose',
    name: 'Warm Sunset',
    headerBar: 'from-rose-500 via-amber-600 to-slate-900',
    headerCardBg: 'bg-gradient-to-br from-rose-50/30 via-white to-amber-50/20',
    headerText: 'text-rose-700',
    accentBadge: 'text-rose-800 bg-rose-50 border-rose-200/80',
    progressBar: 'bg-gradient-to-r from-rose-500 via-amber-500 to-rose-600',
    buttonGradient: 'bg-gradient-to-r from-rose-500 via-amber-600 to-slate-900 hover:from-rose-600 hover:to-slate-950 text-white shadow-xs',
    radioChecked: 'border-rose-500 bg-rose-50/40 text-rose-950 shadow-2xs',
    bubbleSelected: 'bg-gradient-to-r from-rose-500 to-amber-600 text-white border-transparent shadow-xs',
    ringColor: 'focus:ring-rose-500 focus-within:border-rose-500',
    swatch: 'from-rose-500 to-amber-600',
  },
  'slate-minimal': {
    id: 'slate-minimal',
    name: 'Graphite Minimal',
    headerBar: 'from-slate-800 via-zinc-800 to-stone-900',
    headerCardBg: 'bg-gradient-to-br from-slate-100/50 via-white to-zinc-50/30',
    headerText: 'text-slate-800',
    accentBadge: 'text-slate-800 bg-slate-100 border-slate-300/80',
    progressBar: 'bg-gradient-to-r from-slate-700 via-slate-600 to-zinc-800',
    buttonGradient: 'bg-gradient-to-r from-slate-800 via-zinc-900 to-black hover:from-black hover:to-zinc-900 text-white shadow-xs',
    radioChecked: 'border-slate-800 bg-slate-100/60 text-slate-950 shadow-2xs',
    bubbleSelected: 'bg-gradient-to-r from-slate-800 to-zinc-900 text-white border-transparent shadow-xs',
    ringColor: 'focus:ring-slate-700 focus-within:border-slate-700',
    swatch: 'from-slate-800 to-zinc-950',
  },
};

export const getThemeGradient = (themeId?: string): ThemeGradient => {
  if (themeId && THEME_GRADIENTS[themeId]) {
    return THEME_GRADIENTS[themeId];
  }
  return THEME_GRADIENTS['indigo-slate'];
};
