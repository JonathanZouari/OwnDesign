-- Synthetic demo data for public.products (85 rows: 5 per product_type across 17 types).
-- Prices, names and descriptions are invented for demonstration only; no real supplier or
-- brand names are used. `image_url` and `is_demo` are left to their column defaults.

-- ============ FURNITURE (25 rows: sofa, armchair, coffee_table, bed, dresser) ============
insert into public.products
  (id, category, product_type, name, description, price, price_unit, color, material, dimensions)
values
  ('sofa-01', 'furniture', 'sofa', 'Harlow 3-Seat Sofa', 'A relaxed three-seat sofa with deep cushions and soft linen upholstery, ideal for everyday lounging.', 2400.00, 'unit', 'Oatmeal beige', 'Linen upholstery', '{"width_cm": 220, "depth_cm": 95, "height_cm": 85}'::jsonb),
  ('sofa-02', 'furniture', 'sofa', 'Linden Compact Loveseat', 'A space-saving loveseat with a plush boucle seat, suited to small living rooms and reading corners.', 1899.00, 'unit', 'Ivory white', 'Boucle fabric', '{"width_cm": 180, "depth_cm": 90, "height_cm": 80}'::jsonb),
  ('sofa-03', 'furniture', 'sofa', 'Marlowe Sectional Sofa', 'A generous L-shaped sectional in performance velvet, built for family movie nights and lounging.', 5200.00, 'unit', 'Charcoal grey', 'Performance velvet', '{"width_cm": 280, "depth_cm": 160, "height_cm": 88}'::jsonb),
  ('sofa-04', 'furniture', 'sofa', 'Dalton Chesterfield Sofa', 'A classic tufted chesterfield in top-grain leather with rolled arms and a deep seat.', 6500.00, 'unit', 'Cognac brown', 'Top-grain leather', '{"width_cm": 230, "depth_cm": 100, "height_cm": 90}'::jsonb),
  ('sofa-05', 'furniture', 'sofa', 'Ferro Modular Sofa', 'A modular chenille sofa with reconfigurable sections to fit different room layouts.', 3100.00, 'unit', 'Sage green', 'Woven chenille', '{"width_cm": 240, "depth_cm": 100, "height_cm": 82}'::jsonb),

  ('armchair-01', 'furniture', 'armchair', 'Oslo Reading Armchair', 'A compact wingback-style chair in soft wool blend, sized for a cozy reading nook.', 1450.00, 'unit', 'Mustard yellow', 'Wool blend', '{"width_cm": 70, "depth_cm": 80, "height_cm": 95}'::jsonb),
  ('armchair-02', 'furniture', 'armchair', 'Birch Lounge Chair', 'An oak-framed lounge chair with a leather sling seat, inspired by mid-century design.', 2600.00, 'unit', 'Tan brown', 'Oak frame with leather seat', '{"width_cm": 75, "depth_cm": 78, "height_cm": 90}'::jsonb),
  ('armchair-03', 'furniture', 'armchair', 'Nessa Swivel Armchair', 'A rounded boucle swivel chair that rotates 360 degrees for flexible seating.', 1899.00, 'unit', 'Blush pink', 'Boucle fabric', '{"width_cm": 80, "depth_cm": 82, "height_cm": 88}'::jsonb),
  ('armchair-04', 'furniture', 'armchair', 'Kesby Wingback Chair', 'A tall wingback chair in navy linen with a high back for extra head support.', 2950.00, 'unit', 'Navy blue', 'Linen upholstery', '{"width_cm": 85, "depth_cm": 90, "height_cm": 110}'::jsonb),
  ('armchair-05', 'furniture', 'armchair', 'Pebble Accent Chair', 'A petite velvet accent chair with tapered legs, suited to small spaces.', 999.00, 'unit', 'Emerald green', 'Velvet', '{"width_cm": 65, "depth_cm": 70, "height_cm": 80}'::jsonb),

  ('coffee-table-01', 'furniture', 'coffee_table', 'Rivermark Coffee Table', 'A solid walnut coffee table with a live-edge detail and tapered legs.', 1200.00, 'unit', 'Walnut brown', 'Solid walnut', '{"width_cm": 120, "depth_cm": 60, "height_cm": 40}'::jsonb),
  ('coffee-table-02', 'furniture', 'coffee_table', 'Nordic Glass Coffee Table', 'A glass-top coffee table on a slim steel frame for a light, airy look.', 950.00, 'unit', 'Smoked grey', 'Tempered glass and steel', '{"width_cm": 110, "depth_cm": 55, "height_cm": 38}'::jsonb),
  ('coffee-table-03', 'furniture', 'coffee_table', 'Mono Marble Coffee Table', 'A round marble-top coffee table with a sculptural single-pedestal base.', 1800.00, 'unit', 'White marble', 'Marble', '{"width_cm": 100, "depth_cm": 100, "height_cm": 35}'::jsonb),
  ('coffee-table-04', 'furniture', 'coffee_table', 'Finch Nesting Tables (Set)', 'A set of two nesting tables in oak veneer that slide together to save space.', 650.00, 'unit', 'Natural oak', 'Engineered oak veneer', '{"width_cm": 90, "depth_cm": 50, "height_cm": 45}'::jsonb),
  ('coffee-table-05', 'furniture', 'coffee_table', 'Studio Lift-Top Coffee Table', 'A lift-top coffee table that rises to laptop height for work or dining.', 420.00, 'unit', 'Matte black', 'Powder-coated steel and MDF', '{"width_cm": 115, "depth_cm": 58, "height_cm": 42}'::jsonb),

  ('bed-01', 'furniture', 'bed', 'Haven Single Bed Frame', 'A simple pine single bed frame with a slatted headboard, ideal for a kids room.', 1200.00, 'unit', 'Natural pine', 'Solid pine', '{"width_cm": 90, "depth_cm": 200, "height_cm": 100}'::jsonb),
  ('bed-02', 'furniture', 'bed', 'Wilton Double Bed Frame', 'A solid oak double bed frame with clean lines and a low profile headboard.', 2200.00, 'unit', 'Walnut brown', 'Solid oak', '{"width_cm": 140, "depth_cm": 205, "height_cm": 105}'::jsonb),
  ('bed-03', 'furniture', 'bed', 'Alden Queen Bed Frame', 'An upholstered queen bed frame in charcoal linen with a channel-tufted headboard.', 2900.00, 'unit', 'Charcoal grey', 'Upholstered linen', '{"width_cm": 160, "depth_cm": 210, "height_cm": 110}'::jsonb),
  ('bed-04', 'furniture', 'bed', 'Marbury King Bed Frame', 'A king-size bed frame in deep teal velvet with a tall curved headboard.', 3800.00, 'unit', 'Deep teal', 'Velvet upholstery', '{"width_cm": 180, "depth_cm": 210, "height_cm": 115}'::jsonb),
  ('bed-05', 'furniture', 'bed', 'Castor Super King Platform Bed', 'A super king low-profile platform bed in ash grey veneer with integrated bedside shelves.', 4500.00, 'unit', 'Ash grey', 'Engineered oak veneer', '{"width_cm": 200, "depth_cm": 215, "height_cm": 65}'::jsonb),

  ('dresser-01', 'furniture', 'dresser', 'Linby 3-Drawer Dresser', 'A compact three-drawer dresser in oak veneer, suited to smaller bedrooms.', 950.00, 'unit', 'Natural oak', 'Engineered oak veneer', '{"width_cm": 90, "depth_cm": 45, "height_cm": 75}'::jsonb),
  ('dresser-02', 'furniture', 'dresser', 'Harlan 6-Drawer Dresser', 'A wide six-drawer dresser in solid oak with brushed brass handles.', 2400.00, 'unit', 'Walnut brown', 'Solid oak', '{"width_cm": 150, "depth_cm": 48, "height_cm": 85}'::jsonb),
  ('dresser-03', 'furniture', 'dresser', 'Mira Lacquered Dresser', 'A glossy white lacquered dresser with soft-close drawers and a sleek front.', 1600.00, 'unit', 'Glossy white', 'Lacquered MDF', '{"width_cm": 120, "depth_cm": 45, "height_cm": 80}'::jsonb),
  ('dresser-04', 'furniture', 'dresser', 'Forge Industrial Dresser', 'An industrial-style dresser pairing powder-coated steel legs with wood drawers.', 2000.00, 'unit', 'Matte black', 'Powder-coated steel and wood', '{"width_cm": 130, "depth_cm": 46, "height_cm": 82}'::jsonb),
  ('dresser-05', 'furniture', 'dresser', 'Alcove Rattan Dresser', 'A rattan-fronted dresser with a solid wood frame for a relaxed, natural look.', 3500.00, 'unit', 'Honey brown', 'Rattan and solid wood', '{"width_cm": 140, "depth_cm": 48, "height_cm": 88}'::jsonb);

-- ============ LIGHTING (15 rows: ceiling_lamp, floor_lamp, table_lamp) ============
insert into public.products
  (id, category, product_type, name, description, price, price_unit, color, material, dimensions)
values
  ('ceiling-lamp-01', 'lighting', 'ceiling_lamp', 'Halo Flush Mount Ceiling Lamp', 'A low-profile brushed brass flush mount, suited to rooms with low ceilings.', 350.00, 'unit', 'Brass', 'Brushed brass', '{"diameter_cm": 40, "height_cm": 15}'::jsonb),
  ('ceiling-lamp-02', 'lighting', 'ceiling_lamp', 'Drift Paper Pendant Lamp', 'A rice paper pendant shade that casts a soft, diffused glow.', 180.00, 'unit', 'Ivory white', 'Rice paper', '{"diameter_cm": 45, "height_cm": 35}'::jsonb),
  ('ceiling-lamp-03', 'lighting', 'ceiling_lamp', 'Orbit Globe Pendant', 'An opal glass globe pendant that gives an even, warm light.', 420.00, 'unit', 'Milky white', 'Opal glass', '{"diameter_cm": 30, "height_cm": 30}'::jsonb),
  ('ceiling-lamp-04', 'lighting', 'ceiling_lamp', 'Cluster Multi-Drop Chandelier', 'A cluster chandelier with smoked glass globes at staggered heights.', 900.00, 'unit', 'Smoked grey', 'Smoked glass and brass', '{"diameter_cm": 60, "height_cm": 50}'::jsonb),
  ('ceiling-lamp-05', 'lighting', 'ceiling_lamp', 'Lune Rattan Pendant Lamp', 'A woven rattan pendant shade that filters light into soft patterns.', 260.00, 'unit', 'Natural rattan', 'Woven rattan', '{"diameter_cm": 50, "height_cm": 40}'::jsonb),

  ('floor-lamp-01', 'lighting', 'floor_lamp', 'Arcwood Tripod Floor Lamp', 'An oak tripod floor lamp with a linen drum shade for ambient light.', 650.00, 'unit', 'Natural oak', 'Solid oak and linen shade', '{"diameter_cm": 40, "height_cm": 150}'::jsonb),
  ('floor-lamp-02', 'lighting', 'floor_lamp', 'Noir Arc Floor Lamp', 'A sweeping arc floor lamp in matte black steel, designed to hang over a sofa.', 980.00, 'unit', 'Matte black', 'Powder-coated steel', '{"diameter_cm": 45, "height_cm": 200}'::jsonb),
  ('floor-lamp-03', 'lighting', 'floor_lamp', 'Pebble Uplight Floor Lamp', 'A slim brushed steel uplight that washes light up a wall or corner.', 310.00, 'unit', 'Brushed silver', 'Brushed steel', '{"diameter_cm": 25, "height_cm": 160}'::jsonb),
  ('floor-lamp-04', 'lighting', 'floor_lamp', 'Sienna Task Floor Lamp', 'An adjustable task floor lamp in terracotta steel for reading corners.', 250.00, 'unit', 'Terracotta orange', 'Painted steel', '{"diameter_cm": 20, "height_cm": 155}'::jsonb),
  ('floor-lamp-05', 'lighting', 'floor_lamp', 'Monolith Marble Base Floor Lamp', 'A floor lamp on a solid marble base with a slim brass stem.', 1100.00, 'unit', 'White marble', 'Marble and brass', '{"diameter_cm": 35, "height_cm": 165}'::jsonb),

  ('table-lamp-01', 'lighting', 'table_lamp', 'Dune Ceramic Table Lamp', 'A sand-toned ceramic table lamp with a simple drum shade.', 180.00, 'unit', 'Sand beige', 'Ceramic', '{"diameter_cm": 20, "height_cm": 45}'::jsonb),
  ('table-lamp-02', 'lighting', 'table_lamp', 'Nook Mini Table Lamp', 'A small amber glass lamp suited to a nightstand or shelf.', 95.00, 'unit', 'Amber', 'Glass', '{"diameter_cm": 12, "height_cm": 28}'::jsonb),
  ('table-lamp-03', 'lighting', 'table_lamp', 'Form Brass Table Lamp', 'A sculptural brass table lamp with a sweeping curved stem.', 320.00, 'unit', 'Brass', 'Brass', '{"diameter_cm": 18, "height_cm": 50}'::jsonb),
  ('table-lamp-04', 'lighting', 'table_lamp', 'Linen Shade Table Lamp', 'A wood-base table lamp with a soft linen shade for warm light.', 150.00, 'unit', 'Oatmeal beige', 'Linen shade and wood base', '{"diameter_cm": 22, "height_cm": 48}'::jsonb),
  ('table-lamp-05', 'lighting', 'table_lamp', 'Crescent Marble Table Lamp', 'A marble-base table lamp with a crescent-shaped brass shade.', 450.00, 'unit', 'White marble', 'Marble', '{"diameter_cm": 16, "height_cm": 42}'::jsonb);

-- ============ RUGS (5 rows: rug) ============
insert into public.products
  (id, category, product_type, name, description, price, price_unit, color, material, dimensions)
values
  ('rug-01', 'rugs', 'rug', 'Dunes Jute Area Rug', 'A natural jute area rug with a chunky weave, suited to casual living rooms.', 450.00, 'unit', 'Natural tan', 'Jute', '{"length_cm": 200, "width_cm": 140}'::jsonb),
  ('rug-02', 'rugs', 'rug', 'Horizon Wool Rug', 'A dense wool rug in charcoal grey with a subtle tonal border.', 1200.00, 'unit', 'Charcoal grey', 'Wool', '{"length_cm": 250, "width_cm": 180}'::jsonb),
  ('rug-03', 'rugs', 'rug', 'Mira Persian-Style Rug', 'A Persian-style wool blend rug with an intricate medallion pattern.', 2500.00, 'unit', 'Deep red', 'Wool blend', '{"length_cm": 300, "width_cm": 200}'::jsonb),
  ('rug-04', 'rugs', 'rug', 'Breeze Cotton Flatweave Rug', 'A lightweight cotton flatweave rug suited to kitchens and entryways.', 320.00, 'unit', 'Ivory white', 'Cotton', '{"length_cm": 180, "width_cm": 120}'::jsonb),
  ('rug-05', 'rugs', 'rug', 'Sahara Shag Rug', 'A plush shag rug in sage green for a soft, cozy underfoot feel.', 780.00, 'unit', 'Sage green', 'Synthetic shag pile', '{"length_cm": 220, "width_cm": 160}'::jsonb);

-- ============ TEXTILES (15 rows: curtain, throw_pillow, blanket) ============
insert into public.products
  (id, category, product_type, name, description, price, price_unit, color, material, dimensions)
values
  ('curtain-01', 'textiles', 'curtain', 'Veil Sheer Curtain Panel', 'A sheer voile curtain panel that filters light while preserving privacy.', 180.00, 'unit', 'Ivory white', 'Sheer voile', '{"length_cm": 250, "width_cm": 140}'::jsonb),
  ('curtain-02', 'textiles', 'curtain', 'Harbor Linen Curtain Panel', 'A relaxed linen curtain panel with a natural, slightly textured drape.', 320.00, 'unit', 'Oatmeal beige', 'Linen', '{"length_cm": 260, "width_cm": 150}'::jsonb),
  ('curtain-03', 'textiles', 'curtain', 'Dusk Velvet Curtain Panel', 'A heavy velvet curtain panel in navy blue for a rich, insulating drape.', 650.00, 'unit', 'Deep navy blue', 'Velvet', '{"length_cm": 270, "width_cm": 150}'::jsonb),
  ('curtain-04', 'textiles', 'curtain', 'Lumen Blackout Curtain Panel', 'A blackout curtain panel that blocks light for bedrooms and media rooms.', 280.00, 'unit', 'Charcoal grey', 'Blackout polyester', '{"length_cm": 250, "width_cm": 140}'::jsonb),
  ('curtain-05', 'textiles', 'curtain', 'Breeze Cotton Curtain Panel', 'A lightweight cotton curtain panel suited to sunrooms and kitchens.', 220.00, 'unit', 'Sage green', 'Cotton', '{"length_cm": 240, "width_cm": 135}'::jsonb),

  ('throw-pillow-01', 'textiles', 'throw_pillow', 'Nestle Linen Throw Pillow', 'A soft linen throw pillow with a hidden zip closure.', 90.00, 'unit', 'Oatmeal beige', 'Linen', '{"length_cm": 45, "width_cm": 45}'::jsonb),
  ('throw-pillow-02', 'textiles', 'throw_pillow', 'Tide Velvet Throw Pillow', 'A plush emerald velvet throw pillow that adds a pop of color.', 150.00, 'unit', 'Emerald green', 'Velvet', '{"length_cm": 50, "width_cm": 50}'::jsonb),
  ('throw-pillow-03', 'textiles', 'throw_pillow', 'Mellow Boucle Throw Pillow', 'A textured boucle throw pillow in a soft ivory tone.', 120.00, 'unit', 'Ivory white', 'Boucle fabric', '{"length_cm": 40, "width_cm": 40}'::jsonb),
  ('throw-pillow-04', 'textiles', 'throw_pillow', 'Cross-Stitch Wool Throw Pillow', 'A wool blend throw pillow with a subtle cross-stitch pattern.', 180.00, 'unit', 'Mustard yellow', 'Wool blend', '{"length_cm": 42, "width_cm": 42}'::jsonb),
  ('throw-pillow-05', 'textiles', 'throw_pillow', 'Lumbar Cotton Throw Pillow', 'A lumbar-shaped cotton throw pillow suited to sofas and daybeds.', 65.00, 'unit', 'Terracotta orange', 'Cotton', '{"length_cm": 30, "width_cm": 50}'::jsonb),

  ('blanket-01', 'textiles', 'blanket', 'Haze Cotton Throw Blanket', 'A lightweight cotton throw blanket suited to warmer evenings.', 150.00, 'unit', 'Ivory white', 'Cotton', '{"length_cm": 180, "width_cm": 130}'::jsonb),
  ('blanket-02', 'textiles', 'blanket', 'Moor Wool Throw Blanket', 'A heavyweight wool throw blanket for extra warmth on cold nights.', 320.00, 'unit', 'Charcoal grey', 'Wool', '{"length_cm": 200, "width_cm": 150}'::jsonb),
  ('blanket-03', 'textiles', 'blanket', 'Fable Knit Throw Blanket', 'A chunky knit throw blanket with a cozy, textured weave.', 180.00, 'unit', 'Oatmeal beige', 'Chunky knit acrylic', '{"length_cm": 170, "width_cm": 130}'::jsonb),
  ('blanket-04', 'textiles', 'blanket', 'Alpine Cashmere Blend Throw', 'A soft cashmere blend throw with a smooth, luxurious drape.', 450.00, 'unit', 'Dove grey', 'Cashmere blend', '{"length_cm": 190, "width_cm": 140}'::jsonb),
  ('blanket-05', 'textiles', 'blanket', 'Sprig Linen Throw Blanket', 'A breathable linen throw blanket suited to warmer climates.', 140.00, 'unit', 'Sage green', 'Linen', '{"length_cm": 180, "width_cm": 125}'::jsonb);

-- ============ DECOR ACCESSORIES (15 rows: mirror, wall_art, vase) ============
insert into public.products
  (id, category, product_type, name, description, price, price_unit, color, material, dimensions)
values
  ('mirror-01', 'decor_accessories', 'mirror', 'Arch Floor Mirror', 'A tall arched floor mirror in an oak frame, suited to a bedroom corner.', 950.00, 'unit', 'Natural oak', 'Wood frame', '{"length_cm": 170, "width_cm": 60}'::jsonb),
  ('mirror-02', 'decor_accessories', 'mirror', 'Halo Round Wall Mirror', 'A round wall mirror with a slim brass frame for a modern look.', 420.00, 'unit', 'Brass', 'Brass frame', '{"length_cm": 80, "width_cm": 80}'::jsonb),
  ('mirror-03', 'decor_accessories', 'mirror', 'Mina Oval Wall Mirror', 'An oval wall mirror in matte black steel with a slim profile.', 280.00, 'unit', 'Matte black', 'Powder-coated steel', '{"length_cm": 90, "width_cm": 60}'::jsonb),
  ('mirror-04', 'decor_accessories', 'mirror', 'Frameless Bevelled Mirror', 'A frameless bevelled mirror with a polished edge for a minimal look.', 150.00, 'unit', 'Clear glass', 'Bevelled glass', '{"length_cm": 70, "width_cm": 50}'::jsonb),
  ('mirror-05', 'decor_accessories', 'mirror', 'Grand Venetian-Style Mirror', 'A large Venetian-style mirror with etched glass and an antique brass border.', 1200.00, 'unit', 'Antique brass', 'Glass and brass etching', '{"length_cm": 180, "width_cm": 100}'::jsonb),

  ('wall-art-01', 'decor_accessories', 'wall_art', 'Linea Abstract Canvas Print', 'An abstract canvas print in warm, layered tones for a living room wall.', 280.00, 'unit', 'Multicolor', 'Canvas print', '{"length_cm": 100, "width_cm": 70}'::jsonb),
  ('wall-art-02', 'decor_accessories', 'wall_art', 'Botanic Line Art Print', 'A framed line-art print of botanical leaves in a simple palette.', 150.00, 'unit', 'Sage green', 'Framed paper print', '{"length_cm": 60, "width_cm": 45}'::jsonb),
  ('wall-art-03', 'decor_accessories', 'wall_art', 'Terra Ceramic Wall Panel Set', 'A set of textured ceramic wall panels in earthy terracotta tones.', 420.00, 'unit', 'Terracotta orange', 'Ceramic', '{"length_cm": 50, "width_cm": 50}'::jsonb),
  ('wall-art-04', 'decor_accessories', 'wall_art', 'Horizon Triptych Painting', 'A three-panel painting in ochre tones depicting a layered horizon.', 900.00, 'unit', 'Ochre yellow', 'Acrylic on canvas', '{"length_cm": 150, "width_cm": 60}'::jsonb),
  ('wall-art-05', 'decor_accessories', 'wall_art', 'Mono Framed Photography Print', 'A framed black-and-white photography print with a slim wood frame.', 220.00, 'unit', 'Black and white', 'Framed giclee print', '{"length_cm": 70, "width_cm": 50}'::jsonb),

  ('vase-01', 'decor_accessories', 'vase', 'Dune Ceramic Vase', 'A sand-toned ceramic vase with a simple, rounded silhouette.', 95.00, 'unit', 'Sand beige', 'Ceramic', '{"diameter_cm": 15, "height_cm": 30}'::jsonb),
  ('vase-02', 'decor_accessories', 'vase', 'Riva Glass Bud Vase', 'A small clear glass bud vase suited to single stems.', 65.00, 'unit', 'Clear', 'Glass', '{"diameter_cm": 8, "height_cm": 20}'::jsonb),
  ('vase-03', 'decor_accessories', 'vase', 'Mono Stoneware Vase', 'A matte stoneware vase in charcoal grey with a tapered neck.', 150.00, 'unit', 'Charcoal grey', 'Stoneware', '{"diameter_cm": 18, "height_cm": 35}'::jsonb),
  ('vase-04', 'decor_accessories', 'vase', 'Terra Textured Floor Vase', 'A tall textured terracotta floor vase for dried stems or branches.', 280.00, 'unit', 'Terracotta orange', 'Terracotta clay', '{"diameter_cm": 25, "height_cm": 55}'::jsonb),
  ('vase-05', 'decor_accessories', 'vase', 'Luna Marble Vase', 'A polished marble vase with a smooth, sculptural form.', 500.00, 'unit', 'White marble', 'Marble', '{"diameter_cm": 14, "height_cm": 28}'::jsonb);

-- ============ PARQUET (10 rows: laminate_parquet, wood_parquet) ============
insert into public.products
  (id, category, product_type, name, description, price, price_unit, color, material, dimensions)
values
  ('laminate-parquet-01', 'parquet', 'laminate_parquet', 'Nordic Oak Laminate Flooring', 'A light oak laminate floor with a realistic wood grain texture.', 65.00, 'sqm', 'Light oak', 'Laminate flooring (HDF core)', '{"plank_length_cm": 120, "plank_width_cm": 19}'::jsonb),
  ('laminate-parquet-02', 'parquet', 'laminate_parquet', 'Stonewash Grey Laminate Flooring', 'A stonewash grey laminate floor suited to modern, minimal interiors.', 75.00, 'sqm', 'Stonewash grey', 'Laminate flooring (AC4-rated HDF core)', '{"plank_length_cm": 128, "plank_width_cm": 18}'::jsonb),
  ('laminate-parquet-03', 'parquet', 'laminate_parquet', 'Smoked Walnut Laminate Flooring', 'A smoked walnut laminate floor with a deep, warm tone.', 95.00, 'sqm', 'Smoked walnut', 'Laminate flooring (embossed HDF core)', '{"plank_length_cm": 134, "plank_width_cm": 20}'::jsonb),
  ('laminate-parquet-04', 'parquet', 'laminate_parquet', 'Herringbone Laminate Flooring', 'A herringbone-pattern laminate floor in honey oak for a classic look.', 110.00, 'sqm', 'Honey oak', 'Laminate flooring (herringbone-cut HDF core)', '{"plank_length_cm": 60, "plank_width_cm": 12}'::jsonb),
  ('laminate-parquet-05', 'parquet', 'laminate_parquet', 'Textured Ash Laminate Flooring', 'A textured ash laminate floor with a matte, low-sheen finish.', 140.00, 'sqm', 'Ash grey', 'Laminate flooring (matte-finish HDF core)', '{"plank_length_cm": 130, "plank_width_cm": 21}'::jsonb),

  ('wood-parquet-01', 'parquet', 'wood_parquet', 'Essential Oak Wood Parquet', 'An entry-level solid oak parquet in a small-format classic block.', 120.00, 'sqm', 'Natural oak', 'Solid oak (small-format block)', '{"plank_length_cm": 16, "plank_width_cm": 16}'::jsonb),
  ('wood-parquet-02', 'parquet', 'wood_parquet', 'Heritage Walnut Wood Parquet', 'A solid walnut parquet floor with a rich, heritage-style tone.', 280.00, 'sqm', 'Walnut brown', 'Solid walnut', '{"plank_length_cm": 60, "plank_width_cm": 10}'::jsonb),
  ('wood-parquet-03', 'parquet', 'wood_parquet', 'Chevron Oak Wood Parquet', 'A solid oak parquet cut for a chevron pattern with a honey finish.', 320.00, 'sqm', 'Honey oak', 'Solid oak (chevron-cut)', '{"plank_length_cm": 55, "plank_width_cm": 9}'::jsonb),
  ('wood-parquet-04', 'parquet', 'wood_parquet', 'Wide Plank Ash Wood Parquet', 'A wide-plank solid ash parquet floor with a light, airy tone.', 380.00, 'sqm', 'Ash grey', 'Solid ash (wide plank)', '{"plank_length_cm": 190, "plank_width_cm": 18}'::jsonb),
  ('wood-parquet-05', 'parquet', 'wood_parquet', 'Smoked Oak Wood Parquet', 'A smoked-finish solid oak parquet with a deep, rich brown tone.', 450.00, 'sqm', 'Smoked oak brown', 'Solid oak (smoked finish)', '{"plank_length_cm": 140, "plank_width_cm": 16}'::jsonb);
