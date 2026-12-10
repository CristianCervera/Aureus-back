import type { CategoryType } from '../entities/category.entity.js';

export interface SeedCategory {
  key: string;
  es: string;
  en: string;
  type: CategoryType;
  icon: string;
  color: string;
  fallback?: boolean;
  /** Normalised keywords (lower case, no accents). */
  rules: string[];
}

export const DEFAULT_CATEGORIES: SeedCategory[] = [
  // ---------------------------------------------------------------- income
  { key: 'salary', es: 'Nómina', en: 'Salary', type: 'income', icon: 'briefcase', color: '#34d399',
    rules: ['nomina', 'salario', 'payroll', 'salary', 'haberes', 'pension'] },
  { key: 'transfers_in', es: 'Transferencias recibidas', en: 'Incoming transfers', type: 'income', icon: 'arrow-down-left', color: '#22d3ee',
    rules: ['transferencia', 'transf', 'bizum', 'traspaso', 'transfer', 'ingreso'] },
  { key: 'refunds', es: 'Devoluciones', en: 'Refunds', type: 'income', icon: 'rotate-ccw', color: '#a3e635',
    rules: ['devolucion', 'reembolso', 'refund', 'abono compra', 'anulacion'] },
  { key: 'investments', es: 'Inversiones y rendimientos', en: 'Investments & interest', type: 'income', icon: 'trending-up', color: '#facc15',
    rules: ['intereses', 'dividendo', 'interest', 'rendimiento', 'cupon'] },
  { key: 'other_income', es: 'Otros ingresos', en: 'Other income', type: 'income', icon: 'plus-circle', color: '#86efac', fallback: true, rules: [] },

  // --------------------------------------------------------------- expenses
  { key: 'groceries', es: 'Supermercado', en: 'Groceries', type: 'expense', icon: 'shopping-cart', color: '#60a5fa',
    rules: ['mercadona', 'carrefour', 'lidl', 'aldi', 'supermercado', 'supermercados dia', 'eroski', 'alcampo', 'consum', 'hipercor',
      'caprabo', 'bonpreu', 'ahorramas', 'condis', 'gadis', 'froiz', 'bm supermercados', 'masymas', 'spar', 'coviran', 'supercor', 'tesco', 'sainsbury'] },
  { key: 'restaurants', es: 'Restaurantes y bares', en: 'Restaurants & bars', type: 'expense', icon: 'utensils', color: '#f472b6',
    rules: ['restaurante', 'restaurant', 'bar ', 'cafeteria', 'cafe ', 'mcdonald', 'burger king', 'telepizza', 'glovo', 'just eat', 'uber eats',
      'starbucks', 'kfc', 'domino', 'foster', 'vips', 'tgb', '100 montaditos', 'goiko', 'deliveroo', 'pizzeria', 'taberna', 'cerveceria'] },
  { key: 'transport', es: 'Transporte', en: 'Transport', type: 'expense', icon: 'bus', color: '#38bdf8',
    rules: ['renfe', 'metro ', 'emt ', 'uber', 'cabify', 'bolt', 'taxi', 'bicing', 'iryo', 'ouigo', 'alsa', 'tmb', 'parking', 'aparcamiento',
      'autopista', 'peaje', 'via-t', 'free now', 'blablacar', 'tfl'] },
  { key: 'fuel', es: 'Combustible', en: 'Fuel', type: 'expense', icon: 'fuel', color: '#fb923c',
    rules: ['repsol', 'cepsa', 'moeve', 'galp', 'gasolinera', 'petronor', 'plenoil', 'ballenoil', 'bp ', 'shell', 'esclatoil', 'petroprix', 'carburante'] },
  { key: 'housing', es: 'Vivienda', en: 'Housing', type: 'expense', icon: 'home', color: '#a78bfa',
    rules: ['alquiler', 'hipoteca', 'comunidad de propietarios', 'comunidad prop', 'rent ', 'mortgage', 'inmobiliaria'] },
  { key: 'utilities', es: 'Suministros', en: 'Utilities', type: 'expense', icon: 'zap', color: '#fbbf24',
    rules: ['iberdrola', 'endesa', 'naturgy', 'holaluz', 'repsol luz', 'totalenergies', 'canal de isabel', 'aguas de', 'agua ', 'gas natural',
      'octopus', 'factor energia', 'lucera', 'electricidad', 'aigues'] },
  { key: 'telecom', es: 'Telefonía e internet', en: 'Phone & internet', type: 'expense', icon: 'wifi', color: '#2dd4bf',
    rules: ['movistar', 'vodafone', 'orange', 'digi ', 'digimobil', 'masmovil', 'yoigo', 'pepephone', 'o2 ', 'lowi', 'simyo', 'jazztel',
      'finetwork', 'telefonica', 'euskaltel', 'r cable', 'adamo'] },
  { key: 'subscriptions', es: 'Suscripciones', en: 'Subscriptions', type: 'expense', icon: 'repeat', color: '#e879f9',
    rules: ['netflix', 'spotify', 'hbo', 'disney', 'prime video', 'amazon prime', 'apple.com', 'icloud', 'google storage', 'google one',
      'youtube', 'dazn', 'chatgpt', 'openai', 'anthropic', 'claude.ai', 'adobe', 'microsoft', 'filmin', 'movistar plus', 'audible', 'patreon'] },
  { key: 'shopping', es: 'Compras', en: 'Shopping', type: 'expense', icon: 'shopping-bag', color: '#f87171',
    rules: ['amazon', 'zara', 'primark', 'ikea', 'decathlon', 'el corte ingles', 'aliexpress', 'shein', 'mango', 'pull&bear', 'bershka',
      'h&m', 'mediamarkt', 'pccomponentes', 'leroy merlin', 'action ', 'temu', 'vinted', 'wallapop', 'fnac', 'apple store', 'sephora', 'druni'] },
  { key: 'health', es: 'Salud', en: 'Health', type: 'expense', icon: 'heart-pulse', color: '#fb7185',
    rules: ['farmacia', 'clinica', 'dental', 'dentista', 'hospital', 'medico', 'optica', 'fisioterapia', 'pharmacy', 'quiron', 'vithas', 'hm hospitales'] },
  { key: 'insurance', es: 'Seguros', en: 'Insurance', type: 'expense', icon: 'shield', color: '#94a3b8',
    rules: ['seguro', 'mapfre', 'mutua', 'axa', 'allianz', 'linea directa', 'generali', 'zurich', 'sanitas', 'adeslas', 'dkv', 'asisa',
      'santalucia', 'ocaso', 'reale', 'insurance'] },
  { key: 'education', es: 'Educación', en: 'Education', type: 'expense', icon: 'graduation-cap', color: '#818cf8',
    rules: ['academia', 'universidad', 'colegio', 'escuela', 'udemy', 'coursera', 'matricula', 'libreria', 'domestika', 'platzi'] },
  { key: 'leisure', es: 'Ocio', en: 'Leisure', type: 'expense', icon: 'sparkles', color: '#c084fc',
    rules: ['cine', 'cinesa', 'yelmo', 'gimnasio', 'gym', 'basic-fit', 'basic fit', 'altafit', 'steam', 'playstation', 'nintendo', 'xbox',
      'ticketmaster', 'entradas', 'teatro', 'museo', 'concierto', 'padel', 'loteria', 'apuesta'] },
  { key: 'travel', es: 'Viajes', en: 'Travel', type: 'expense', icon: 'plane', color: '#0ea5e9',
    rules: ['ryanair', 'vueling', 'iberia', 'air europa', 'easyjet', 'booking', 'airbnb', 'hotel', 'expedia', 'edreams', 'hostal', 'aena', 'rumbo'] },
  { key: 'taxes', es: 'Impuestos y tasas', en: 'Taxes & fees', type: 'expense', icon: 'landmark', color: '#64748b',
    rules: ['aeat', 'hacienda', 'agencia tributaria', 'ayuntamiento', 'dgt', 'impuesto', 'tasa ', 'ibi', 'seguridad social', 'tgss', 'autonomo'] },
  { key: 'bank_fees', es: 'Comisiones bancarias', en: 'Bank fees', type: 'expense', icon: 'percent', color: '#ef4444',
    rules: ['comision', 'cuota tarjeta', 'mantenimiento', 'intereses deudores', 'descubierto', 'fee', 'cuota anual'] },
  { key: 'cash', es: 'Efectivo', en: 'Cash', type: 'expense', icon: 'banknote', color: '#84cc16',
    rules: ['cajero', 'retirada', 'reintegro', 'atm', 'cash withdrawal', 'disposicion efectivo'] },
  { key: 'transfers_out', es: 'Transferencias enviadas', en: 'Outgoing transfers', type: 'expense', icon: 'arrow-up-right', color: '#06b6d4',
    rules: ['transferencia', 'transf', 'bizum', 'traspaso', 'transfer'] },
  { key: 'other_expense', es: 'Otros gastos', en: 'Other expenses', type: 'expense', icon: 'circle-dashed', color: '#9ca3af', fallback: true, rules: [] },
];
