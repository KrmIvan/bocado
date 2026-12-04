// Generic foods available offline, per 100 g (edible part; raw unless stated).
// Approximate reference values compiled from public food composition tables
// (USDA FoodData Central, BEDCA). Packaged products come from Open Food Facts.
import type { Food } from './types'

type Row = [name: string, kcal: number, protein: number, carbs: number, fat: number, fiber: number, servingG?: number, servingLabel?: string]

const ROWS: Row[] = [
  // Fruta
  ['Manzana', 52, 0.3, 13.8, 0.2, 2.4, 180, 'pieza mediana'],
  ['Plátano', 89, 1.1, 22.8, 0.3, 2.6, 120, 'pieza mediana'],
  ['Naranja', 47, 0.9, 11.8, 0.1, 2.4, 160, 'pieza mediana'],
  ['Mandarina', 53, 0.8, 13.3, 0.3, 1.8, 80, 'pieza'],
  ['Pera', 57, 0.4, 15.2, 0.1, 3.1, 170, 'pieza mediana'],
  ['Fresas', 32, 0.7, 7.7, 0.3, 2.0, 150, 'bol'],
  ['Uvas', 69, 0.7, 18.1, 0.2, 0.9, 120, 'racimo pequeño'],
  ['Kiwi', 61, 1.1, 14.7, 0.5, 3.0, 75, 'pieza'],
  ['Sandía', 30, 0.6, 7.6, 0.2, 0.4, 300, 'tajada'],
  ['Melón', 34, 0.8, 8.2, 0.2, 0.9, 250, 'tajada'],
  ['Piña', 50, 0.5, 13.1, 0.1, 1.4, 150, 'rodaja gruesa'],
  ['Melocotón', 39, 0.9, 9.5, 0.3, 1.5, 150, 'pieza'],
  ['Arándanos', 57, 0.7, 14.5, 0.3, 2.4, 100, 'bol pequeño'],
  ['Aguacate', 160, 2.0, 8.5, 14.7, 6.7, 100, 'medio aguacate'],
  ['Mango', 60, 0.8, 15.0, 0.4, 1.6, 200, 'pieza'],
  ['Dátiles', 282, 2.5, 75.0, 0.4, 8.0, 8, 'unidad'],
  ['Pasas', 299, 3.1, 79.2, 0.5, 3.7, 30, 'puñado'],
  // Verdura
  ['Tomate', 18, 0.9, 3.9, 0.2, 1.2, 120, 'pieza mediana'],
  ['Lechuga', 15, 1.4, 2.9, 0.2, 1.3, 80, 'plato'],
  ['Pepino', 15, 0.7, 3.6, 0.1, 0.5, 200, 'pieza'],
  ['Zanahoria', 41, 0.9, 9.6, 0.2, 2.8, 70, 'pieza'],
  ['Cebolla', 40, 1.1, 9.3, 0.1, 1.7, 110, 'pieza'],
  ['Pimiento rojo', 31, 1.0, 6.0, 0.3, 2.1, 150, 'pieza'],
  ['Pimiento verde', 20, 0.9, 4.6, 0.2, 1.7, 120, 'pieza'],
  ['Calabacín', 17, 1.2, 3.1, 0.3, 1.0, 200, 'pieza'],
  ['Berenjena', 25, 1.0, 5.9, 0.2, 3.0, 250, 'pieza'],
  ['Brócoli', 34, 2.8, 6.6, 0.4, 2.6, 150, 'ración'],
  ['Coliflor', 25, 1.9, 5.0, 0.3, 2.0, 150, 'ración'],
  ['Espinacas', 23, 2.9, 3.6, 0.4, 2.2, 100, 'ración'],
  ['Judías verdes', 31, 1.8, 7.0, 0.2, 2.7, 150, 'ración'],
  ['Champiñones', 22, 3.1, 3.3, 0.3, 1.0, 100, 'ración'],
  ['Espárragos', 20, 2.2, 3.9, 0.1, 2.1, 100, 'ración'],
  ['Patata cocida', 87, 1.9, 20.1, 0.1, 1.8, 200, 'ración'],
  ['Patatas fritas caseras', 312, 3.4, 41.4, 15.0, 3.8, 120, 'ración'],
  ['Boniato asado', 90, 2.0, 20.7, 0.2, 3.3, 200, 'pieza'],
  ['Maíz dulce en lata', 81, 2.8, 15.3, 1.2, 2.4, 80, 'ración'],
  // Cereales y pan
  ['Arroz blanco cocido', 130, 2.7, 28.2, 0.3, 0.4, 200, 'plato'],
  ['Arroz blanco crudo', 360, 6.6, 79.3, 0.6, 1.3, 80, 'ración'],
  ['Arroz integral cocido', 123, 2.7, 25.6, 1.0, 1.6, 200, 'plato'],
  ['Pasta cocida', 158, 5.8, 30.9, 0.9, 1.8, 200, 'plato'],
  ['Pasta cruda', 371, 13.0, 74.7, 1.5, 3.2, 80, 'ración'],
  ['Pan blanco (barra)', 266, 8.9, 51.0, 1.8, 2.7, 40, 'rebanada'],
  ['Pan integral', 247, 13.0, 41.0, 3.4, 7.0, 35, 'rebanada'],
  ['Pan de molde', 265, 9.0, 49.0, 3.2, 2.7, 25, 'rebanada'],
  ['Copos de avena', 379, 13.2, 67.7, 6.5, 10.1, 40, 'ración'],
  ['Cuscús cocido', 112, 3.8, 23.2, 0.2, 1.4, 150, 'ración'],
  ['Quinoa cocida', 120, 4.4, 21.3, 1.9, 2.8, 150, 'ración'],
  ['Tortilla de trigo', 306, 8.0, 50.0, 8.0, 3.5, 40, 'unidad'],
  ['Cereales de desayuno (copos de maíz)', 357, 7.5, 84.0, 0.4, 3.3, 30, 'ración'],
  // Legumbres
  ['Lentejas cocidas', 116, 9.0, 20.1, 0.4, 7.9, 200, 'plato'],
  ['Garbanzos cocidos', 164, 8.9, 27.4, 2.6, 7.6, 200, 'plato'],
  ['Alubias cocidas', 127, 8.7, 22.8, 0.5, 6.4, 200, 'plato'],
  ['Guisantes', 81, 5.4, 14.5, 0.4, 5.1, 100, 'ración'],
  ['Hummus', 166, 7.9, 14.3, 9.6, 6.0, 30, 'cucharada colmada'],
  ['Tofu', 76, 8.1, 1.9, 4.8, 0.3, 125, 'ración'],
  // Carne y pescado (crudo salvo indicado)
  ['Pechuga de pollo', 120, 22.5, 0, 2.6, 0, 150, 'filete'],
  ['Pechuga de pollo a la plancha', 165, 31.0, 0, 3.6, 0, 120, 'filete'],
  ['Muslo de pollo', 177, 17.8, 0, 11.6, 0, 120, 'pieza'],
  ['Pavo (pechuga)', 114, 23.7, 0, 1.5, 0, 150, 'filete'],
  ['Ternera magra', 158, 21.0, 0, 8.2, 0, 150, 'filete'],
  ['Carne picada mixta', 250, 17.2, 0, 20.0, 0, 125, 'ración'],
  ['Lomo de cerdo', 143, 21.0, 0, 6.3, 0, 120, 'filete'],
  ['Jamón serrano', 241, 30.5, 0.5, 13.0, 0, 30, 'loncha gruesa'],
  ['Jamón cocido', 113, 18.0, 1.5, 3.7, 0, 20, 'loncha'],
  ['Chorizo', 455, 24.0, 1.9, 38.3, 0, 30, 'ración'],
  ['Salchicha tipo frankfurt', 290, 11.0, 2.5, 26.0, 0, 50, 'unidad'],
  ['Merluza', 86, 17.8, 0, 1.6, 0, 150, 'filete'],
  ['Salmón', 208, 20.4, 0, 13.4, 0, 150, 'filete'],
  ['Atún en lata al natural (escurrido)', 116, 25.5, 0, 0.8, 0, 56, 'lata pequeña'],
  ['Atún en aceite (escurrido)', 198, 29.1, 0, 8.2, 0, 56, 'lata pequeña'],
  ['Sardinas en aceite (escurridas)', 208, 24.6, 0, 11.5, 0, 85, 'lata'],
  ['Gambas', 85, 20.1, 0, 0.5, 0, 100, 'ración'],
  ['Huevo', 143, 12.6, 0.7, 9.5, 0, 60, 'unidad (L)'],
  ['Clara de huevo', 52, 10.9, 0.7, 0.2, 0, 33, 'unidad'],
  ['Tortilla de patatas', 166, 6.0, 12.6, 10.3, 1.2, 150, 'pincho grande'],
  // Lácteos
  ['Leche entera', 64, 3.2, 4.7, 3.6, 0, 250, 'vaso'],
  ['Leche semidesnatada', 46, 3.3, 4.8, 1.6, 0, 250, 'vaso'],
  ['Leche desnatada', 35, 3.4, 4.9, 0.1, 0, 250, 'vaso'],
  ['Bebida de avena', 45, 0.5, 6.8, 1.5, 0.8, 250, 'vaso'],
  ['Bebida de soja sin azúcar', 33, 3.3, 0.6, 1.8, 0.6, 250, 'vaso'],
  ['Yogur natural', 61, 3.5, 4.7, 3.3, 0, 125, 'unidad'],
  ['Yogur griego natural', 120, 3.6, 4.0, 10.0, 0, 125, 'unidad'],
  ['Yogur natural desnatado', 40, 4.3, 5.6, 0.1, 0, 125, 'unidad'],
  ['Queso fresco tipo Burgos', 174, 13.0, 2.5, 12.5, 0, 50, 'ración'],
  ['Queso fresco batido 0%', 46, 8.0, 3.5, 0.2, 0, 100, 'ración'],
  ['Queso curado', 410, 26.0, 0.5, 34.0, 0, 30, 'ración'],
  ['Queso mozzarella', 280, 22.0, 2.2, 20.0, 0, 30, 'ración'],
  ['Mantequilla', 717, 0.9, 0.1, 81.1, 0, 10, 'porción'],
  // Grasas, frutos secos, dulces
  ['Aceite de oliva', 884, 0, 0, 100, 0, 10, 'cucharada'],
  ['Almendras', 579, 21.2, 21.6, 49.9, 12.5, 30, 'puñado'],
  ['Nueces', 654, 15.2, 13.7, 65.2, 6.7, 30, 'puñado'],
  ['Cacahuetes', 567, 25.8, 16.1, 49.2, 8.5, 30, 'puñado'],
  ['Crema de cacahuete', 588, 25.1, 20.0, 50.0, 6.0, 16, 'cucharada'],
  ['Chocolate negro 70%', 598, 7.8, 45.9, 42.6, 10.9, 20, '2 onzas'],
  ['Azúcar', 387, 0, 100, 0, 0, 8, 'sobre'],
  ['Miel', 304, 0.3, 82.4, 0, 0.2, 21, 'cucharada'],
  ['Mermelada', 250, 0.4, 60.0, 0.1, 1.0, 20, 'cucharada'],
  ['Galletas tipo María', 436, 7.0, 74.0, 12.0, 2.5, 6, 'unidad'],
  ['Croissant', 406, 8.2, 45.8, 21.0, 2.6, 60, 'unidad'],
  ['Pizza (media)', 266, 11.0, 33.0, 10.0, 2.3, 110, 'porción'],
  ['Hamburguesa con pan (media)', 254, 13.0, 25.0, 11.0, 1.5, 220, 'unidad'],
  // Bebidas
  ['Café solo', 2, 0.1, 0, 0, 0, 50, 'taza'],
  ['Zumo de naranja', 45, 0.7, 10.4, 0.2, 0.2, 200, 'vaso'],
  ['Refresco de cola', 42, 0, 10.6, 0, 0, 330, 'lata'],
  ['Cerveza', 43, 0.5, 3.6, 0, 0, 330, 'lata'],
  ['Vino tinto', 85, 0.1, 2.6, 0, 0, 150, 'copa'],
]

function slug(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export const BASIC_FOODS: Food[] = ROWS.map(([name, kcal, protein, carbs, fat, fiber, servingG, servingLabel]) => ({
  id: `b:${slug(name)}`,
  name,
  per100: { kcal, protein, carbs, fat, fiber },
  servingG,
  servingLabel,
  source: 'builtin',
  updatedAt: 0,
  deleted: 0,
  dirty: 0,
}))

/** Lowercase, accent-free, for matching "platano" to "Plátano". */
export function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export function matches(name: string, query: string): boolean {
  const n = norm(name)
  return norm(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => n.includes(w))
}
