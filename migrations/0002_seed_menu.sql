-- Starter menu. Edit freely (or UPDATE/INSERT through `wrangler d1 execute`); prices are in cents.
INSERT INTO menu_items (slug, name, description, category, price_cents, unit, tags, emoji, sort_order) VALUES
 ('beef-empanadas', 'Beef Empanadas', 'Flaky hand-folded pastry filled with seasoned beef, olives and egg. Baked golden.', 'Mains', 1800, 'half dozen', 'savory,pastry,baked,meat,snack,latin', '🥟', 1),
 ('arroz-con-pollo', 'Arroz con Pollo', 'Slow-simmered chicken and saffron-tinted rice with peas, peppers and herbs. Feeds 4.', 'Mains', 3200, 'tray', 'chicken,rice,family,comfort food,dinner,gluten free', '🍗', 2),
 ('veggie-lasagna', 'Garden Veggie Lasagna', 'Layers of roasted zucchini, spinach, ricotta and homemade tomato sauce.', 'Mains', 2800, 'tray', 'vegetarian,pasta,cheese,baked,dinner,italian', '🍝', 3),
 ('lentil-soup', 'Hearty Lentil Soup', 'Warm, smoky lentil soup with carrots, cumin and a squeeze of lemon. Vegan.', 'Soups & Salads', 1200, 'quart', 'vegan,vegetarian,soup,healthy,warm,winter,gluten free', '🥣', 4),
 ('chicken-tamales', 'Chicken Tamales', 'Masa steamed in corn husks with salsa verde chicken. Sold by the half dozen.', 'Mains', 2000, 'half dozen', 'corn,steamed,spicy,meat,holiday,gluten free,latin', '🫔', 5),
 ('quinoa-salad', 'Rainbow Quinoa Salad', 'Quinoa, cucumber, tomato, chickpeas, mint and a bright lemon dressing.', 'Soups & Salads', 1400, 'bowl', 'vegan,vegetarian,healthy,light,salad,lunch,gluten free', '🥗', 6),
 ('flan', 'Caramel Flan', 'Silky vanilla custard under a glossy caramel top. Made the traditional way.', 'Desserts', 900, 'each', 'dessert,sweet,creamy,caramel,custard,gluten free', '🍮', 7),
 ('banana-bread', 'Banana Walnut Bread', 'Moist banana loaf with toasted walnuts and brown sugar crumb.', 'Desserts', 1100, 'loaf', 'dessert,sweet,baked,breakfast,vegetarian,nuts', '🍞', 8),
 ('pickled-veg', 'Quick-Pickled Vegetables', 'Crunchy carrots, onions and jalapenos in a tangy brine. A jar goes with everything.', 'Pantry', 700, 'jar', 'vegan,pickles,tangy,side,condiment,spicy,gluten free', '🥒', 9),
 ('salsa-roja', 'Roasted Salsa Roja', 'Fire-roasted tomato and chile salsa, medium heat. Great with chips or eggs.', 'Pantry', 600, 'jar', 'vegan,spicy,dip,condiment,tomato,gluten free', '🌶️', 10),
 ('lemonade', 'Fresh Mint Lemonade', 'Squeezed-to-order lemons with a handful of mint. Not too sweet.', 'Drinks', 800, 'liter', 'drink,vegan,refreshing,cold,summer,gluten free', '🍋', 11),
 ('cinnamon-rolls', 'Cinnamon Rolls', 'Soft, pillowy rolls with cinnamon sugar and vanilla cream cheese glaze.', 'Desserts', 1600, 'half dozen', 'dessert,sweet,baked,breakfast,brunch,vegetarian', '🥐', 12);
