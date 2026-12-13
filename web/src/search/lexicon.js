// Spanish <-> English food vocabulary. Each group is a set of words that mean the same thing for search. The keyword
// index uses it as two-way synonyms, and the semantic search appends the English words to Spanish queries because the
// small embedding model is English-only.
export const GROUPS = [
  { es: ['pollo', 'gallina'], en: ['chicken'] },
  { es: ['puerco', 'cerdo', 'chancho', 'marrano'], en: ['pork', 'pig'] },
  { es: ['res', 'carne', 'ternera', 'vaca'], en: ['beef', 'steak', 'meat'] },
  { es: ['camaron', 'camarones', 'langostino'], en: ['shrimp', 'prawn', 'prawns'] },
  { es: ['marisco', 'mariscos'], en: ['seafood', 'shellfish'] },
  { es: ['pescado', 'tilapia', 'huachinango', 'mojarra'], en: ['fish'] },
  { es: ['pulpo'], en: ['octopus'] },
  { es: ['cangrejo', 'jaiba'], en: ['crab'] },
  { es: ['langosta'], en: ['lobster', 'crawfish'] },
  { es: ['postre', 'postres', 'dulce', 'dulces'], en: ['dessert', 'sweet', 'treat'] },
  { es: ['bebida', 'bebidas', 'agua', 'aguas', 'refresco', 'jugo'], en: ['drink', 'drinks', 'beverage', 'juice'] },
  { es: ['picante', 'enchilado', 'enchilada', 'chile', 'chiles'], en: ['spicy', 'hot', 'chili', 'chile'] },
  { es: ['sopa', 'caldo', 'consome'], en: ['soup', 'broth'] },
  { es: ['guisado', 'estofado'], en: ['stew'] },
  { es: ['frijol', 'frijoles'], en: ['beans'] },
  { es: ['arroz'], en: ['rice'] },
  { es: ['ensalada', 'ensaladas'], en: ['salad', 'salads'] },
  { es: ['salsa', 'salsas'], en: ['sauce', 'salsa', 'dip'] },
  { es: ['queso'], en: ['cheese'] },
  { es: ['verdura', 'verduras', 'legumbre'], en: ['vegetable', 'vegetables', 'veggie', 'veggies'] },
  { es: ['vegetariano', 'vegetariana', 'sinCarne'], en: ['vegetarian', 'meatless'] },
  { es: ['vegano', 'vegana'], en: ['vegan'] },
  { es: ['gluten'], en: ['gluten'] },
  { es: ['frio', 'fria', 'helado', 'helada'], en: ['cold', 'chilled', 'iced'] },
  { es: ['caliente'], en: ['hot', 'warm'] },
  { es: ['fresa', 'fresas'], en: ['strawberry', 'strawberries'] },
  { es: ['desayuno'], en: ['breakfast', 'brunch'] },
  { es: ['comida', 'almuerzo'], en: ['lunch', 'meal'] },
  { es: ['cena'], en: ['dinner', 'supper'] },
  { es: ['fiesta', 'evento', 'reunion', 'cumpleanos'], en: ['party', 'event', 'gathering', 'birthday'] },
  { es: ['charola', 'charolas', 'bandeja', 'bandejas'], en: ['tray', 'trays', 'platter'] },
  { es: ['tamal', 'tamales'], en: ['tamale', 'tamales'] },
  { es: ['antojito', 'antojitos', 'botana', 'botanas', 'aperitivo', 'aperitivos', 'entrada'], en: ['appetizer', 'appetizers', 'snack', 'snacks', 'starter'] },
  { es: ['aguacate'], en: ['avocado'] },
  { es: ['limon'], en: ['lime', 'lemon'] },
  { es: ['huevo', 'huevos'], en: ['egg', 'eggs'] },
  { es: ['salchicha', 'chorizo', 'embutido'], en: ['sausage'] },
  { es: ['espagueti', 'pasta', 'macarrones', 'fideo'], en: ['spaghetti', 'pasta', 'noodle', 'noodles'] },
  { es: ['pastel', 'tarta'], en: ['cake'] },
  { es: ['flan', 'budin'], en: ['custard', 'pudding'] },
  { es: ['tostada', 'tostadas'], en: ['tostada', 'crispy'] },
  { es: ['barbacoa'], en: ['barbecue', 'bbq'] },
  { es: ['asado', 'asada', 'parrilla'], en: ['grilled', 'roasted'] },
  { es: ['frito', 'frita', 'empanizado'], en: ['fried', 'breaded'] },
  { es: ['coco'], en: ['coconut'] },
  { es: ['mango'], en: ['mango'] },
  { es: ['arroz con leche'], en: ['rice pudding'] },
  { es: ['libra', 'libras'], en: ['pound', 'lb', 'lbs'] },
  { es: ['barato', 'economico'], en: ['cheap', 'budget'] },
];

export const SPANISH_STOP = ['con', 'sin', 'los', 'las', 'del', 'para', 'por', 'una', 'uno', 'unos', 'unas', 'que', 'quiero', 'busco', 'algo', 'tienen', 'hay', 'como', 'muy', 'mas'];

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const esWords = new Map();
for (const g of GROUPS) {
  for (const w of g.es) {
    const k = norm(w);
    if (!esWords.has(k)) esWords.set(k, []);
    esWords.get(k).push(...g.en.slice(0, 2));
  }
}

/** English words to append to a query that contains Spanish food words ('' when none). */
export function englishFor(query) {
  const out = new Set();
  for (const w of norm(query).split(/[^a-z0-9]+/)) {
    for (const en of esWords.get(w) ?? []) out.add(en);
  }
  return [...out].join(' ');
}
