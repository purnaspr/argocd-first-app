const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool } = require('./db');
const { slugify, round2 } = require('./utils');

const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

const img = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=700&q=80`;

const CATEGORIES = [
  { name: 'Mobiles', slug: 'mobiles', icon: '📱', sort_order: 1 },
  { name: 'Fashion', slug: 'fashion', icon: '👕', sort_order: 2 },
  { name: 'Electronics', slug: 'electronics', icon: '💻', sort_order: 3 },
  { name: 'Home & Furniture', slug: 'home-furniture', icon: '🛋️', sort_order: 4 },
  { name: 'Appliances', slug: 'appliances', icon: '🔌', sort_order: 5 },
  { name: 'Beauty & Toys', slug: 'beauty-toys', icon: '💄', sort_order: 6 },
  { name: 'Grocery', slug: 'grocery', icon: '🛒', sort_order: 7 },
  { name: 'Sports & Books', slug: 'sports-books', icon: '🏏', sort_order: 8 },
];

const PRODUCTS = [
  // ---------------- MOBILES ----------------
  {
    name: 'Apple iPhone 16 Pro (Natural Titanium, 256 GB)',
    category: 'mobiles',
    brand: 'Apple',
    price: 119900,
    original: 129900,
    rating: 4.8,
    rating_count: 2841,
    stock: 15,
    featured: true,
    image: img('1592899677977-9c10ca588bbd'),
    description: 'The iPhone 16 Pro features a stunning 6.3-inch Super Retina XDR display with ProMotion, the powerful A18 Pro chip and a professional-grade 48MP Fusion camera system. Built in aerospace-grade titanium, it is the lightest Pro iPhone ever made.',
    highlights: ['6.3-inch Super Retina XDR display with 120Hz ProMotion', 'A18 Pro chip with 6-core CPU and 6-core GPU', '48MP Fusion Main + 48MP Ultra Wide + 12MP Telephoto', '48 hours video playback with fast USB-C charging', '1 Year manufacturer warranty for device and 6 months for accessories'],
  },
  {
    name: 'Samsung Galaxy S24 Ultra 5G (Titanium Gray, 256 GB)',
    category: 'mobiles',
    brand: 'Samsung',
    price: 109999,
    original: 134999,
    rating: 4.7,
    rating_count: 3120,
    stock: 20,
    featured: true,
    image: img('1610945265064-0e34e5519bbf'),
    description: 'Meet the Galaxy S24 Ultra with a 200MP camera, built-in S Pen and a bright 6.8-inch QHD+ Dynamic AMOLED 2X display. Galaxy AI brings real-time translation, Circle to Search and powerful photo editing to your fingertips.',
    highlights: ['6.8-inch QHD+ Dynamic AMOLED 2X, 120Hz, 2600 nits', '200MP wide + 50MP periscope + 12MP ultra-wide + 10MP telephoto', 'Snapdragon 8 Gen 3 for Galaxy, 12GB RAM', '5000mAh battery with 45W fast charging', 'Built-in S Pen and titanium frame with Gorilla Armor'],
  },
  {
    name: 'Nothing Phone (2a) Plus (Black, 128 GB)',
    category: 'mobiles',
    brand: 'Nothing',
    price: 24999,
    original: 29999,
    rating: 4.5,
    rating_count: 1284,
    stock: 40,
    featured: false,
    image: img('1598327105666-5b89351aff97'),
    description: 'The Nothing Phone (2a) Plus combines the signature Glyph Interface with a 50MP dual camera and the MediaTek Dimensity 7350 Pro chip. A clean Nothing OS experience with 3 years of Android updates and 4 years of security patches.',
    highlights: ['6.7-inch Flexible AMOLED, 120Hz, 1300 nits peak', '50MP main + 50MP ultra-wide camera with 4K video', 'Dimensity 7350 Pro 5G processor, 8GB RAM', '5000mAh battery with 50W fast charging', 'Glyph Interface with customizable light patterns'],
  },
  {
    name: 'Apple iPhone 15 (Blue, 128 GB)',
    category: 'mobiles',
    brand: 'Apple',
    price: 59999,
    original: 69900,
    rating: 4.7,
    rating_count: 5310,
    stock: 25,
    featured: false,
    image: img('1592750475338-74b7b21085ab'),
    description: 'iPhone 15 brings the Dynamic Island, a 48MP Main camera with 2x Telephoto and USB-C charging to the base model. Powered by the A16 Bionic chip with an all-day battery that keeps up with everything you do.',
    highlights: ['6.1-inch Super Retina XDR display with Dynamic Island', '48MP Main camera with 2x Telephoto zoom', 'A16 Bionic chip with 5-core GPU', 'USB-C port and MagSafe wireless charging', 'Ceramic Shield front, aluminum enclosure'],
  },
  {
    name: 'OnePlus Nord CE 4 5G (Celadon Marble, 256 GB)',
    category: 'mobiles',
    brand: 'OnePlus',
    price: 24999,
    original: 27999,
    rating: 4.4,
    rating_count: 980,
    stock: 35,
    featured: false,
    image: img('1511707171634-5f897ff02aa9'),
    description: 'The OnePlus Nord CE 4 5G delivers flagship-grade speed with the Snapdragon 7 Gen 3 processor and 100W SUPERVOOC charging. The 5500mAh battery gets you through the day and beyond.',
    highlights: ['6.7-inch 120Hz AMOLED display, 1100 nits peak', 'Snapdragon 7 Gen 3 with 8GB RAM + 8GB virtual RAM', '50MP Sony OIS main camera + 8MP ultra-wide', '5500mAh battery with 100W SUPERVOOC charging', 'OxygenOS 14 with 4 years of software updates'],
  },
  {
    name: 'Google Pixel 8a (Aloe, 128 GB)',
    category: 'mobiles',
    brand: 'Google',
    price: 43999,
    original: 52999,
    rating: 4.5,
    rating_count: 760,
    stock: 22,
    featured: false,
    image: img('1580910051074-3eb694886505'),
    description: 'Pixel 8a packs Google Tensor G3, a brilliant Actua display with 120Hz refresh rate and the best of Google AI. Magic Editor, Best Take and Audio Magic Eraser make every photo and video look its best.',
    highlights: ['6.1-inch Actua display, 120Hz, 2000 nits peak', 'Google Tensor G3 with 8GB RAM', '64MP main + 13MP ultra-wide camera', 'Android 14 with 7 years of OS and security updates', '4492mAh battery with 18W wired charging'],
  },
  {
    name: 'Xiaomi Redmi Note 13 Pro 5G (Midnight Black, 256 GB)',
    category: 'mobiles',
    brand: 'Xiaomi',
    price: 23999,
    original: 29999,
    rating: 4.3,
    rating_count: 4210,
    stock: 50,
    featured: false,
    image: img('1601784551446-20c9e07cdbdb'),
    description: 'Redmi Note 13 Pro 5G features a 200MP OIS camera, a 1.5K curved AMOLED display and 67W turbo charging. The Snapdragon 7s Gen 2 keeps gaming and multitasking smooth.',
    highlights: ['6.67-inch 1.5K AMOLED display, 120Hz, 1800 nits', '200MP OIS main camera with 4x lossless zoom', 'Snapdragon 7s Gen 2, 8GB RAM + 256GB storage', '5100mAh battery with 67W turbo charging', 'IP54 dust and splash resistant'],
  },

  // ---------------- FASHION ----------------
  {
    name: 'Men Slim Fit Casual Cotton Shirt',
    category: 'fashion',
    brand: 'Peter England',
    price: 899,
    original: 1999,
    rating: 4.3,
    rating_count: 1200,
    stock: 60,
    featured: false,
    image: img('1602810318383-e386cc2a3ccf'),
    description: 'A timeless slim-fit casual shirt crafted from breathable 100% cotton. Pair it with jeans or chinos for an easy everyday look.',
    highlights: ['100% premium cotton, breathable and soft', 'Slim fit with spread collar and full sleeves', 'Machine washable, colour-fast fabric', 'Available in multiple sizes'],
  },
  {
    name: 'Women Floral Print Anarkali Kurta Set',
    category: 'fashion',
    brand: 'Libas',
    price: 1299,
    original: 2999,
    rating: 4.6,
    rating_count: 2100,
    stock: 45,
    featured: true,
    image: img('1512496015851-a90fb38ba796'),
    description: 'An elegant floral print Anarkali kurta set with matching palazzo and dupatta. Lightweight rayon fabric makes it perfect for festive and casual occasions.',
    highlights: ['Kurta, palazzo and dupatta set', 'Soft rayon fabric with floral print', 'Anarkali fit with 3/4 sleeves', 'Hand wash recommended'],
  },
  {
    name: 'Nike Air Max Running Sneakers',
    category: 'fashion',
    brand: 'Nike',
    price: 4499,
    original: 7999,
    rating: 4.5,
    rating_count: 3400,
    stock: 25,
    featured: true,
    image: img('1542291026-7eec264c27ff'),
    description: 'Inspired by the iconic Air Max line, these running sneakers feature a breathable mesh upper and visible Air cushioning for all-day comfort.',
    highlights: ['Breathable engineered mesh upper', 'Visible Air Max unit for lightweight cushioning', 'Rubber outsole for durable traction', 'Padded collar and tongue for comfort'],
  },
  {
    name: "Levi's 511 Slim Fit Denim Jeans",
    category: 'fashion',
    brand: "Levi's",
    price: 2199,
    original: 3999,
    rating: 4.4,
    rating_count: 1800,
    stock: 55,
    featured: false,
    image: img('1542272604-787c3835535d'),
    description: "The Levi's 511 slim fit jeans sit below the waist with a slim leg from hip to ankle. Made with stretch denim for freedom of movement.",
    highlights: ['Slim fit through thigh and leg', 'Stretch denim with comfort waistband', 'Classic 5-pocket styling', 'Zip fly with button closure'],
  },
  {
    name: 'Classic Fit Crew Neck T-Shirt (Pack of 2)',
    category: 'fashion',
    brand: 'U.S. Polo Assn.',
    price: 599,
    original: 1299,
    rating: 4.2,
    rating_count: 970,
    stock: 100,
    featured: false,
    image: img('1521572163474-6864f9cf17ab'),
    description: 'Everyday essential crew neck t-shirts made from soft combed cotton. Comes as a value pack of two in classic colours.',
    highlights: ['Pack of 2 crew neck t-shirts', '100% combed cotton, bio-washed', 'Regular fit, pre-shrunk fabric', 'Machine washable'],
  },
  {
    name: 'Titan Analog Leather Strap Watch',
    category: 'fashion',
    brand: 'Titan',
    price: 2495,
    original: 3995,
    rating: 4.5,
    rating_count: 890,
    stock: 30,
    featured: false,
    image: img('1523275335684-37898b6baf30'),
    description: 'A sophisticated analog watch from Titan with a round dial, mineral glass and a genuine leather strap. Water resistant up to 50 metres.',
    highlights: ['Analog display with date function', 'Genuine leather strap with buckle closure', 'Mineral glass and brass case', 'Water resistant up to 5 ATM', '2 year manufacturer warranty'],
  },
  {
    name: 'Lavie Women Handbag (Brown)',
    category: 'fashion',
    brand: 'Lavie',
    price: 1799,
    original: 3499,
    rating: 4.3,
    rating_count: 640,
    stock: 28,
    featured: false,
    image: img('1584917865442-de89df76afd3'),
    description: 'A spacious and stylish handbag with multiple compartments, sturdy handles and a detachable sling strap. Perfect for work and weekends.',
    highlights: ['Premium faux leather with gold-tone hardware', 'Multiple inner and outer pockets', 'Detachable and adjustable sling strap', 'Zip closure with spacious main compartment'],
  },
  {
    name: 'Banarasi Silk Saree with Blouse Piece',
    category: 'fashion',
    brand: 'Pothys',
    price: 2999,
    original: 6999,
    rating: 4.6,
    rating_count: 520,
    stock: 18,
    featured: false,
    image: img('1610030469983-98e550d6193c'),
    description: 'A traditional Banarasi silk saree woven with intricate zari work and a rich pallu. Comes with an unstitched matching blouse piece.',
    highlights: ['Banarasi silk with zari woven motifs', 'Saree length 5.5 m + 0.8 m blouse piece', 'Rich contrast pallu', 'Dry clean only'],
  },
  {
    name: 'Fastrack UV Protected Sunglasses',
    category: 'fashion',
    brand: 'Fastrack',
    price: 1099,
    original: 1999,
    rating: 4.3,
    rating_count: 1500,
    stock: 40,
    featured: false,
    image: img('1511499767150-a48a237f0083'),
    description: 'Sporty sunglasses from Fastrack with UV400 protected lenses and a lightweight frame. A must-have accessory for sunny days.',
    highlights: ['UV400 protected polycarbonate lenses', 'Lightweight and durable frame', 'Comfortable nose grip', 'Includes protective case and cleaning cloth'],
  },
  {
    name: 'Men Bomber Jacket (Olive)',
    category: 'fashion',
    brand: 'Jack & Jones',
    price: 2799,
    original: 4999,
    rating: 4.4,
    rating_count: 410,
    stock: 24,
    featured: false,
    image: img('1551028719-00167b16eac5'),
    description: 'A stylish bomber jacket with ribbed collar, cuffs and hem. Quilted lining keeps you warm while the water-repellent shell handles light showers.',
    highlights: ['Regular fit bomber silhouette', 'Ribbed collar, cuffs and hem', 'Zip front with side pockets', 'Water-repellent polyester shell'],
  },

  // ---------------- ELECTRONICS ----------------
  {
    name: 'Sony WH-1000XM5 ANC Wireless Headphones',
    category: 'electronics',
    brand: 'Sony',
    price: 26990,
    original: 34990,
    rating: 4.8,
    rating_count: 5400,
    stock: 18,
    featured: true,
    image: img('1618366712010-f4ae9c647dcb'),
    description: 'Industry-leading noise cancellation with eight microphones and two processors. Up to 30 hours of battery life, crystal-clear hands-free calling and multipoint connection.',
    highlights: ['Industry-leading Active Noise Cancellation', 'Up to 30 hours battery (3 min charge = 3 hours)', 'Precise Voice Pickup with 4 beamforming mics', 'Multipoint Bluetooth connection', 'Lightweight design with soft fit leather'],
  },
  {
    name: 'Apple MacBook Air M3 (16GB RAM, 512GB SSD)',
    category: 'electronics',
    brand: 'Apple',
    price: 114900,
    original: 134900,
    rating: 4.9,
    rating_count: 890,
    stock: 10,
    featured: true,
    image: img('1517336714731-489689fd1ca8'),
    description: 'The 13-inch MacBook Air with the Apple M3 chip is incredibly thin and light, yet blazingly fast. Up to 18 hours of battery life and a Liquid Retina display.',
    highlights: ['Apple M3 chip with 8-core CPU and 10-core GPU', '13.6-inch Liquid Retina display', '16GB unified memory, 512GB SSD', 'Up to 18 hours battery life', 'MagSafe charging, 2x Thunderbolt / USB 4 ports'],
  },
  {
    name: 'Samsung 55-inch 4K Ultra HD Smart QLED TV',
    category: 'electronics',
    brand: 'Samsung',
    price: 54999,
    original: 79999,
    rating: 4.6,
    rating_count: 2300,
    stock: 12,
    featured: false,
    image: img('1593359677879-a4bb92f829d1'),
    description: 'Experience vivid Quantum Dot colour with this 55-inch 4K QLED smart TV. Tizen OS brings all your favourite streaming apps, while Q-Symphony pairs with soundbars for room-filling audio.',
    highlights: ['55-inch 4K QLED display with Quantum HDR', '120Hz refresh rate with Motion Xcelerator', 'Tizen Smart TV with built-in voice assistants', 'Built-in 20W speakers with Q-Symphony', '3 HDMI, 2 USB and Wi-Fi / Bluetooth'],
  },
  {
    name: 'Apple Watch Series 9 GPS (41mm)',
    category: 'electronics',
    brand: 'Apple',
    price: 34999,
    original: 42900,
    rating: 4.7,
    rating_count: 1600,
    stock: 16,
    featured: false,
    image: img('1546868871-7041f2a55e12'),
    description: 'Apple Watch Series 9 with the S9 chip, a brighter Retina display and double tap gesture. Advanced health features include ECG, Blood Oxygen and sleep tracking.',
    highlights: ['S9 SiP with 4-core Neural Engine', 'Always-On Retina display, up to 2000 nits', 'ECG, Blood Oxygen and heart rate notifications', 'Double tap gesture and Siri on device', 'Up to 18 hours battery life'],
  },
  {
    name: 'JBL Flip 6 Bluetooth Speaker',
    category: 'electronics',
    brand: 'JBL',
    price: 8999,
    original: 12999,
    rating: 4.6,
    rating_count: 2900,
    stock: 26,
    featured: true,
    image: img('1608043152269-423dbba4e7e1'),
    description: 'Bold JBL Original Pro Sound in a portable design. The Flip 6 is IP67 waterproof and dustproof, with 12 hours of playtime and PartyBoost for pairing multiple speakers.',
    highlights: ['2-way speaker system with racetrack woofer and tweeter', 'IP67 waterproof and dustproof', 'Up to 12 hours playtime', 'PartyBoost for pairing multiple JBL speakers', 'Bluetooth 5.1 with USB-C charging'],
  },
  {
    name: 'HP Victus Gaming Laptop (Ryzen 5, RTX 3050)',
    category: 'electronics',
    brand: 'HP',
    price: 58990,
    original: 74990,
    rating: 4.5,
    rating_count: 720,
    stock: 14,
    featured: false,
    image: img('1603302576837-37561b2e2302'),
    description: 'A powerful gaming laptop with AMD Ryzen 5, NVIDIA GeForce RTX 3050 graphics and a 144Hz FHD display. Built for smooth gaming and creative work.',
    highlights: ['15.6-inch FHD IPS 144Hz anti-glare display', 'AMD Ryzen 5 7640HS with 16GB DDR5 RAM', 'NVIDIA GeForce RTX 3050 6GB graphics', '512GB PCIe NVMe SSD', 'Backlit keyboard with numeric keypad'],
  },
  {
    name: 'Canon EOS 200D II DSLR Camera (18-55mm Lens)',
    category: 'electronics',
    brand: 'Canon',
    price: 46990,
    original: 55990,
    rating: 4.7,
    rating_count: 430,
    stock: 8,
    featured: false,
    image: img('1516035069371-29a1b244cc32'),
    description: 'The EOS 200D II is a lightweight DSLR with a 24.1MP APS-C sensor, Dual Pixel CMOS AF and 4K movie recording. Ideal for beginners and enthusiasts alike.',
    highlights: ['24.1MP APS-C CMOS sensor', 'Dual Pixel CMOS AF with 3975 AF points', '4K UHD video recording', '3-inch vari-angle touchscreen', 'Includes EF-S 18-55mm IS STM lens'],
  },
  {
    name: 'Apple iPad (10th Gen, 64GB, Wi-Fi, Blue)',
    category: 'electronics',
    brand: 'Apple',
    price: 31999,
    original: 39900,
    rating: 4.7,
    rating_count: 1100,
    stock: 20,
    featured: false,
    image: img('1544244015-0df4b3ffc6b0'),
    description: 'The colourful iPad with a 10.9-inch Liquid Retina display, A14 Bionic chip and landscape front camera. Great for streaming, note-taking and creative projects.',
    highlights: ['10.9-inch Liquid Retina display', 'A14 Bionic chip', '64GB storage, Wi-Fi 6', '12MP rear and 12MP landscape front camera', 'Works with Apple Pencil (1st gen) and Magic Keyboard Folio'],
  },
  {
    name: 'boAt Airdopes 141 TWS Earbuds',
    category: 'electronics',
    brand: 'boAt',
    price: 1299,
    original: 4490,
    rating: 4.1,
    rating_count: 89000,
    stock: 120,
    featured: true,
    image: img('1590658268037-6bf12165a8df'),
    description: 'True wireless earbuds with 42 hours of total playback, ENx noise cancellation for calls and BEAST low-latency mode for gaming.',
    highlights: ['Up to 42 hours total playback with case', 'ENx noise cancellation for clear calls', 'BEAST mode for low latency gaming', 'IPX4 sweat and splash resistance', 'ASAP Charge: 5 min = 75 min playback'],
  },
  {
    name: 'Dell 24-inch IPS Full HD Monitor (S2421HN)',
    category: 'electronics',
    brand: 'Dell',
    price: 11999,
    original: 15999,
    rating: 4.5,
    rating_count: 1300,
    stock: 19,
    featured: false,
    image: img('1588872657578-7efd1f1555ed'),
    description: 'A sleek 24-inch monitor with AMD FreeSync, 75Hz refresh rate and ComfortView Plus low blue light technology. Dual HDMI ports make it easy to switch between devices.',
    highlights: ['23.8-inch Full HD IPS display, 75Hz', 'AMD FreeSync for smooth visuals', 'ComfortView Plus eye comfort technology', '2x HDMI 1.4 ports', '3-sided ultra-thin bezel design'],
  },

  // ---------------- HOME & FURNITURE ----------------
  {
    name: 'Fabric 3-Seater Sofa (Grey)',
    category: 'home-furniture',
    brand: 'Urban Living',
    price: 18999,
    original: 32999,
    rating: 4.4,
    rating_count: 510,
    stock: 9,
    featured: false,
    image: img('1555041469-a586c61ea9bc'),
    description: 'A modern 3-seater sofa with solid wood frame, high-density foam cushions and premium fabric upholstery. Built for everyday comfort and durability.',
    highlights: ['Solid sheesham wood frame', 'High-density foam seat cushions', 'Premium stain-resistant fabric', 'Seats 3 comfortably', '5 year warranty on frame'],
  },
  {
    name: 'Queen Size Engineered Wood Bed with Storage',
    category: 'home-furniture',
    brand: 'Wakefit',
    price: 21999,
    original: 34999,
    rating: 4.5,
    rating_count: 830,
    stock: 11,
    featured: false,
    image: img('1505693416388-ac5ce068fe85'),
    description: 'A spacious queen-size bed with hydraulic storage and a stylish walnut finish. Engineered wood construction ensures strength and stability.',
    highlights: ['Queen size (60 x 78 inches)', 'Hydraulic lift-up storage space', 'Engineered wood with laminate finish', 'Termite and moisture resistant', 'Easy DIY assembly with tools included'],
  },
  {
    name: 'Sheesham Wood Coffee Table (Honey Finish)',
    category: 'home-furniture',
    brand: 'Home Centre',
    price: 6999,
    original: 11999,
    rating: 4.3,
    rating_count: 320,
    stock: 15,
    featured: false,
    image: img('1533090481720-856c6e3c1fdc'),
    description: 'A compact rectangular coffee table crafted from solid sheesham wood with a lower shelf for magazines and remote controls.',
    highlights: ['Solid sheesham wood construction', 'Honey finish with natural grain', 'Lower storage shelf', 'Dimensions: 100 x 55 x 42 cm', 'No assembly required'],
  },
  {
    name: '6-Seater Solid Wood Dining Table Set',
    category: 'home-furniture',
    brand: 'FurnitureKart',
    price: 27999,
    original: 44999,
    rating: 4.4,
    rating_count: 240,
    stock: 6,
    featured: false,
    image: img('1617806118233-18e1de247200'),
    description: 'A complete 6-seater dining set with a solid wood table and six cushioned chairs. The warm teak finish adds elegance to any dining room.',
    highlights: ['Solid sheesham wood table + 6 chairs', 'Cushioned seats with fabric upholstery', 'Table dimensions: 180 x 90 x 76 cm', 'Scratch-resistant teak finish', '3 year warranty on wood'],
  },
  {
    name: 'Ergonomic Mesh Office Chair (Black)',
    category: 'home-furniture',
    brand: 'Green Soul',
    price: 8999,
    original: 15999,
    rating: 4.5,
    rating_count: 1500,
    stock: 22,
    featured: true,
    image: img('1592078615290-033ee584e267'),
    description: 'Work comfortably for hours with a breathable mesh back, adjustable lumbar support and 3D armrests. Built with a sturdy nylon base and smooth casters.',
    highlights: ['Breathable mesh backrest with lumbar support', 'Adjustable headrest and 3D armrests', 'Synchro-tilt mechanism with locking', 'Heavy-duty nylon base with 60mm casters', 'Recommended for up to 110 kg'],
  },
  {
    name: 'Modern Ceramic Table Lamp (Warm White)',
    category: 'home-furniture',
    brand: 'Philips',
    price: 1499,
    original: 2499,
    rating: 4.3,
    rating_count: 410,
    stock: 30,
    featured: false,
    image: img('1507473885765-e6ed057f782c'),
    description: 'A stylish ceramic base table lamp with a fabric shade. Casts a warm, cosy glow perfect for bedside tables and living rooms.',
    highlights: ['Ceramic base with fabric shade', 'Warm white E27 LED bulb included', 'In-line switch with 1.5 m cord', 'Height: 42 cm', '1 year warranty'],
  },
  {
    name: "Premium Cotton Curtain Set (2 Panels, 7 ft)",
    category: 'home-furniture',
    brand: "D'Decor",
    price: 1799,
    original: 3199,
    rating: 4.2,
    rating_count: 280,
    stock: 35,
    featured: false,
    image: img('1513694203232-719a280e022f'),
    description: 'Blackout curtains made from premium cotton-blend fabric with 85% light blocking. Includes two panels with eyelets for easy hanging.',
    highlights: ['Pack of 2 curtain panels', '85% blackout fabric', '8 metal eyelets per panel', 'Size: 4.5 ft wide x 7 ft high each', 'Machine washable'],
  },
  {
    name: 'Bean Bag XXL with Beans (Blue)',
    category: 'home-furniture',
    brand: 'Solimo',
    price: 1299,
    original: 2499,
    rating: 4.2,
    rating_count: 660,
    stock: 40,
    featured: false,
    image: img('1586023492125-27b2c045efd7'),
    description: 'Relax in this spacious XXL bean bag pre-filled with high-quality beans. Durable leatherette cover with a concealed zip.',
    highlights: ['XXL size with beans prefilled', 'Durable leatherette cover', 'Double-stitched seams', 'Concealed zip and washable cover', 'Capacity: up to 100 kg'],
  },

  // ---------------- APPLIANCES ----------------
  {
    name: 'LG 1.5 Ton 5 Star Inverter Split AC',
    category: 'appliances',
    brand: 'LG',
    price: 38990,
    original: 56500,
    rating: 4.5,
    rating_count: 1250,
    stock: 8,
    featured: false,
    image: img('1616486338812-3dadae4b4ace'),
    description: 'Stay cool and save energy with a 5-star inverter split AC featuring Dual Inverter Compressor and AI Convertible 6-in-1 cooling modes.',
    highlights: ['1.5 Ton capacity, 5 Star energy rating', 'Dual Inverter Compressor with 10 year warranty', 'AI Convertible 6-in-1 cooling', 'HD Filter with anti-virus protection', 'Copper condenser with ocean black protection'],
  },
  {
    name: 'Samsung 7 Kg Fully Automatic Front Load Washing Machine',
    category: 'appliances',
    brand: 'Samsung',
    price: 26990,
    original: 34990,
    rating: 4.5,
    rating_count: 1900,
    stock: 13,
    featured: true,
    image: img('1626806787461-102c1bfaaea1'),
    description: 'A fully automatic front-load washing machine with Digital Inverter Technology, Bubble Soak and Hygiene Steam for deep cleaning.',
    highlights: ['7 kg capacity, front load', 'Digital Inverter Technology, 10 year warranty', 'Bubble Soak for tough stains', 'Hygiene Steam removes 99.9% bacteria', 'Diamond Drum protects fabrics'],
  },
  {
    name: 'Whirlpool 265 L Double Door Refrigerator',
    category: 'appliances',
    brand: 'Whirlpool',
    price: 25490,
    original: 32900,
    rating: 4.4,
    rating_count: 1100,
    stock: 10,
    featured: false,
    image: img('1571175443880-49e1d25b2bc5'),
    description: 'A frost-free double door refrigerator with IntelliSense Inverter Technology and 6th Sense PowerCool. Keeps food fresh longer while saving energy.',
    highlights: ['265 L gross capacity, frost free', '3 Star energy rating', 'IntelliSense Inverter compressor', '6th Sense PowerCool technology', 'Toughened glass shelves with 10 year warranty'],
  },
  {
    name: 'IFB 30 L Convection Microwave Oven',
    category: 'appliances',
    brand: 'IFB',
    price: 11990,
    original: 16990,
    rating: 4.3,
    rating_count: 740,
    stock: 17,
    featured: false,
    image: img('1585659722983-3a675dabf23d'),
    description: 'A 30-litre convection microwave with 101 auto-cook menus and multi-stage cooking. Bake, grill and roast with ease.',
    highlights: ['30 L capacity, convection', '101 auto-cook Indian menus', 'Multi-stage cooking and steam clean', 'Stainless steel cavity', 'Child lock and quick start'],
  },
  {
    name: 'Preethi Zodiac Mixer Grinder 750W',
    category: 'appliances',
    brand: 'Preethi',
    price: 6499,
    original: 8999,
    rating: 4.6,
    rating_count: 2600,
    stock: 25,
    featured: true,
    image: img('1585515320310-259814833e62'),
    description: 'A powerful 750W mixer grinder with 5 jars including a Master Chef jar and juicer. Turbo Vent and Revel to keep the motor cool.',
    highlights: ['750W powerful motor with 5 year warranty', '5 jars: Master Chef, Big, Medium, Small, Chutney', 'Master Chef Jar with food processor attachment', 'Turbo Vent for heat dissipation', '3-speed control with pulse function'],
  },
  {
    name: 'Dyson V8 Cordless Vacuum Cleaner',
    category: 'appliances',
    brand: 'Dyson',
    price: 32900,
    original: 39900,
    rating: 4.6,
    rating_count: 380,
    stock: 7,
    featured: false,
    image: img('1558317374-067fb5f30001'),
    description: 'Dyson V8 cordless vacuum with powerful suction, up to 40 minutes of run time and whole-machine filtration. Transforms into a handheld in seconds.',
    highlights: ['Up to 40 minutes of fade-free suction', 'Whole-machine HEPA filtration', 'Converts to handheld for cars and stairs', '14 cyclones for powerful suction', '2 year warranty'],
  },
  {
    name: 'Philips Air Purifier 1000 Series',
    category: 'appliances',
    brand: 'Philips',
    price: 12999,
    original: 17999,
    rating: 4.4,
    rating_count: 450,
    stock: 14,
    featured: false,
    image: img('1584568694244-14fbdf83bd30'),
    description: 'Breathe cleaner air with a 3-layer HEPA filter that removes 99.97% of airborne particles. Covers rooms up to 63 square metres.',
    highlights: ['HEPA + activated carbon 3-layer filter', 'Removes 99.97% of particles as small as 0.3 microns', 'Covers up to 63 m²', 'Auto mode with air quality indicator', 'Low noise sleep mode'],
  },

  // ---------------- BEAUTY & TOYS ----------------
  {
    name: 'Bella Vita Luxury CEO Man Perfume (100ml)',
    category: 'beauty-toys',
    brand: 'Bella Vita',
    price: 599,
    original: 1499,
    rating: 4.4,
    rating_count: 12000,
    stock: 80,
    featured: false,
    image: img('1541643600914-78b084683601'),
    description: 'A long-lasting woody aromatic perfume with notes of citrus, lavender and amber. Perfect for daily wear and special occasions.',
    highlights: ['100ml Eau de Parfum for men', 'Woody aromatic fragrance', 'Long lasting up to 10 hours', 'Ideal for gifting'],
  },
  {
    name: 'Maybelline New York Matte Lipstick - Red',
    category: 'beauty-toys',
    brand: 'Maybelline',
    price: 349,
    original: 625,
    rating: 4.3,
    rating_count: 8300,
    stock: 100,
    featured: false,
    image: img('1596462502278-27bfdc403348'),
    description: 'A creamy matte lipstick with rich colour payoff in a single swipe. Enriched with honey nectar for a comfortable finish.',
    highlights: ['Creamy matte finish', 'Intense colour in one swipe', 'Enriched with honey nectar', 'Long-wearing formula'],
  },
  {
    name: 'Minimalist Vitamin C Face Serum (30ml)',
    category: 'beauty-toys',
    brand: 'Minimalist',
    price: 599,
    original: 699,
    rating: 4.3,
    rating_count: 15000,
    stock: 90,
    featured: true,
    image: img('1556228578-8c89e6adf883'),
    description: 'A 10% Vitamin C face serum with E and ferulic acid that brightens dull skin and reduces dark spots. Lightweight and fast absorbing.',
    highlights: ['10% Vitamin C + 0.5% Ferulic Acid + Vitamin E', 'Brightens skin and reduces dark spots', 'Fragrance-free and non-comedogenic', 'Suitable for all skin types'],
  },
  {
    name: 'Soft Plush Teddy Bear (3 Feet, Brown)',
    category: 'beauty-toys',
    brand: 'Toy Galaxy',
    price: 799,
    original: 1999,
    rating: 4.5,
    rating_count: 2100,
    stock: 45,
    featured: false,
    image: img('1566576912321-d58ddd7a6088'),
    description: 'A cuddly 3-feet tall teddy bear made from ultra-soft plush fabric with hypoallergenic filler. A perfect gift for kids and loved ones.',
    highlights: ['3 feet tall (90 cm)', 'Non-toxic ultra-soft plush fabric', 'Hypoallergenic filler', 'Perfect for gifting', 'Easy to wash'],
  },
  {
    name: 'LEGO Classic Creative Building Bricks Set',
    category: 'beauty-toys',
    brand: 'LEGO',
    price: 1999,
    original: 2999,
    rating: 4.8,
    rating_count: 900,
    stock: 30,
    featured: false,
    image: img('1587654780291-39c9404d746b'),
    description: 'Unlock creativity with a colourful mix of classic LEGO bricks and special pieces. Includes ideas for animals, buildings and more.',
    highlights: ['500+ bricks in 33 colours', 'Includes build ideas for kids', 'Develops creativity and motor skills', 'Compatible with all LEGO sets', 'Ages 5+'],
  },
  {
    name: 'Mamaearth Ubtan Face Wash (100ml)',
    category: 'beauty-toys',
    brand: 'Mamaearth',
    price: 249,
    original: 449,
    rating: 4.2,
    rating_count: 9400,
    stock: 110,
    featured: false,
    image: img('1571781926291-c477ebfd024b'),
    description: 'A gentle face wash with turmeric and saffron that removes tan and cleanses pores without drying the skin. Dermatologically tested.',
    highlights: ['With turmeric and saffron', 'Removes tan and deep cleanses', 'Suitable for all skin types', 'Free from sulphates and parabens'],
  },
  {
    name: 'Nykaa Naturals Body Lotion (400ml)',
    category: 'beauty-toys',
    brand: 'Nykaa',
    price: 449,
    original: 699,
    rating: 4.2,
    rating_count: 1300,
    stock: 55,
    featured: false,
    image: img('1598440947619-2c35fc9aa908'),
    description: 'A nourishing body lotion with shea butter and almond oil that keeps skin moisturised for 24 hours. Non-greasy and fast absorbing.',
    highlights: ['24-hour moisturisation', 'With shea butter and almond oil', 'Non-greasy, fast absorbing', 'Dermatologically tested'],
  },

  // ---------------- GROCERY ----------------
  {
    name: 'Tata Sampann Unpolished Toor Dal (1 kg)',
    category: 'grocery',
    brand: 'Tata Sampann',
    price: 169,
    original: 210,
    rating: 4.4,
    rating_count: 5600,
    stock: 200,
    featured: false,
    image: img('1542838132-92c53300491e'),
    description: 'Unpolished toor dal with high protein content, sourced directly from farms. No artificial polish or chemicals.',
    highlights: ['1 kg pack of unpolished toor dal', 'High in protein and rich in fibre', 'No artificial colour or polish', 'Hygienically packed'],
  },
  {
    name: 'Nescafe Classic Instant Coffee (200g)',
    category: 'grocery',
    brand: 'Nescafe',
    price: 499,
    original: 620,
    rating: 4.6,
    rating_count: 7800,
    stock: 120,
    featured: false,
    image: img('1447933601403-0c6688de566e'),
    description: '100% pure instant coffee made from selected coffee beans. Rich aroma and bold taste in every cup.',
    highlights: ['200g jar of classic instant coffee', '100% pure coffee', 'Rich aroma and refreshing taste', 'Makes up to 110 cups'],
  },
  {
    name: 'Happilo Premium Dry Fruits Combo (500g)',
    category: 'grocery',
    brand: 'Happilo',
    price: 649,
    original: 999,
    rating: 4.3,
    rating_count: 6400,
    stock: 90,
    featured: true,
    image: img('1599599810769-bcde5a160d32'),
    description: 'A healthy combination of almonds, cashews, raisins and pistachios. Handpicked, hygienically packed and perfect for snacking.',
    highlights: ['500g mixed dry fruits combo', 'Almonds, cashews, raisins and pistachios', 'Rich source of protein and antioxidants', 'Resealable pouch'],
  },
  {
    name: 'Taj Mahal Tea (500g)',
    category: 'grocery',
    brand: 'Brooke Bond',
    price: 299,
    original: 340,
    rating: 4.5,
    rating_count: 3100,
    stock: 100,
    featured: false,
    image: img('1564890369478-c89ca6d9cde9'),
    description: 'Premium Assam tea leaves selected for a rich colour and exquisite aroma. A perfect cup of tea every morning.',
    highlights: ['500g pack of rich Assam tea', 'Distinctive aroma and taste', 'Perfect for tea and masala chai', 'Freshness locked pack'],
  },
  {
    name: '24 Mantra Organic Breakfast Oats (1 kg)',
    category: 'grocery',
    brand: '24 Mantra',
    price: 249,
    original: 350,
    rating: 4.3,
    rating_count: 1200,
    stock: 85,
    featured: false,
    image: img('1599490659213-e2b9527bd087'),
    description: 'Certified organic rolled oats that cook in 3 minutes. A wholesome breakfast rich in fibre and protein.',
    highlights: ['1 kg organic rolled oats', 'High fibre and protein', 'Cooks in 3 minutes', 'No added sugar or preservatives'],
  },
  {
    name: 'Fortune Sunflower Refined Oil (1L)',
    category: 'grocery',
    brand: 'Fortune',
    price: 139,
    original: 185,
    rating: 4.2,
    rating_count: 2800,
    stock: 150,
    featured: false,
    image: img('1474979266404-7eaacbcd87c5'),
    description: 'Light and healthy refined sunflower oil, rich in Vitamin E. Ideal for everyday cooking and frying.',
    highlights: ['1 litre pouch', 'Rich in Vitamin E', 'Light and easy to digest', 'Low absorption while frying'],
  },
  {
    name: 'Dabur Pure Honey (500g)',
    category: 'grocery',
    brand: 'Dabur',
    price: 219,
    original: 285,
    rating: 4.4,
    rating_count: 4100,
    stock: 110,
    featured: false,
    image: img('1587049352846-4a222e784d38'),
    description: '100% pure honey with no added sugar, sourced from natural sources. Great for breakfast, beverages and natural sweetness.',
    highlights: ['500g bottle of pure honey', 'No added sugar or artificial colour', 'Naturally rich in antioxidants', 'NMR tested for purity'],
  },

  // ---------------- SPORTS & BOOKS ----------------
  {
    name: 'SG Cricket Bat English Willow (Full Size)',
    category: 'sports-books',
    brand: 'SG',
    price: 4499,
    original: 6999,
    rating: 4.5,
    rating_count: 520,
    stock: 18,
    featured: false,
    image: img('1531415074968-036ba1b575da'),
    description: 'A full-size English willow cricket bat with a traditionally shaped profile and a mid-to-low sweet spot. Comes with a full-length bat cover.',
    highlights: ['Grade 3 English willow', 'Full size (Short Handle)', 'Mid-to-low sweet spot', 'Pre-applied anti-scuff sheet', 'Includes full-length bat cover'],
  },
  {
    name: 'Nivia Storm Football (Size 5)',
    category: 'sports-books',
    brand: 'Nivia',
    price: 899,
    original: 1299,
    rating: 4.3,
    rating_count: 1900,
    stock: 40,
    featured: false,
    image: img('1575361204480-aadea25e6e68'),
    description: 'A durable hand-stitched football with a butyl bladder for excellent air retention. Suitable for training and matches on all surfaces.',
    highlights: ['Size 5 hand-stitched football', 'Synthetic leather cover', 'Butyl bladder for air retention', 'Suitable for grass and turf'],
  },
  {
    name: 'Boldfit Anti-Slip Yoga Mat (6mm)',
    category: 'sports-books',
    brand: 'Boldfit',
    price: 699,
    original: 1499,
    rating: 4.4,
    rating_count: 5200,
    stock: 60,
    featured: false,
    image: img('1601925260368-ae2f83cf8b7f'),
    description: 'A 6mm thick yoga mat with anti-slip texture and high cushioning for joints. Lightweight with a carrying strap for easy transport.',
    highlights: ['6mm thick high-density TPE foam', 'Anti-slip textured surface', 'Moisture resistant and easy to clean', 'Includes carrying strap', 'Size: 72 x 24 inches'],
  },
  {
    name: '20 Kg Adjustable Dumbbell Set',
    category: 'sports-books',
    brand: 'Kore',
    price: 2499,
    original: 4499,
    rating: 4.3,
    rating_count: 1500,
    stock: 25,
    featured: false,
    image: img('1517836357463-d25dfeac3438'),
    description: 'A complete home gym dumbbell set with PVC-coated plates, rods and lock nuts. Adjustable weight from 2 kg to 20 kg.',
    highlights: ['20 kg total adjustable set', 'PVC coated plates protect floors', 'Includes 2 rods and lock nuts', 'Rust resistant chrome plating'],
  },
  {
    name: 'Atomic Habits by James Clear (Paperback)',
    category: 'sports-books',
    brand: 'Penguin',
    price: 399,
    original: 799,
    rating: 4.8,
    rating_count: 23000,
    stock: 100,
    featured: true,
    image: img('1544947950-fa07a98d237f'),
    description: 'Atomic Habits is a practical guide to building good habits and breaking bad ones. Learn how tiny changes compound into remarkable results.',
    highlights: ['International bestseller by James Clear', 'Paperback, 320 pages', 'Practical strategies for habit formation', 'Published by Penguin Random House'],
  },
  {
    name: 'Nike Revolution 7 Running Shoes',
    category: 'sports-books',
    brand: 'Nike',
    price: 3499,
    original: 5495,
    rating: 4.5,
    rating_count: 2300,
    stock: 35,
    featured: false,
    image: img('1595950653106-6c9ebd614d3a'),
    description: 'Soft foam midsole and a breathable mesh upper make the Revolution 7 a comfortable everyday running shoe for all paces.',
    highlights: ['Soft foam midsole for cushioning', 'Breathable mesh upper', 'Rubber outsole with flex grooves', 'Lightweight design for daily runs'],
  },
  {
    name: 'Rich Dad Poor Dad by Robert Kiyosaki',
    category: 'sports-books',
    brand: 'Penguin',
    price: 299,
    original: 499,
    rating: 4.7,
    rating_count: 18000,
    stock: 120,
    featured: false,
    image: img('1512820790803-83ca734da794'),
    description: 'The classic personal finance book that challenges how you think about money. Learn the difference between assets and liabilities.',
    highlights: ['Bestselling personal finance book', 'Paperback, 336 pages', 'Published by Penguin Random House', 'Includes lessons on financial literacy'],
  },
  {
    name: 'Boldfit Resistance Bands Set (5 Levels)',
    category: 'sports-books',
    brand: 'Boldfit',
    price: 499,
    original: 1199,
    rating: 4.3,
    rating_count: 3100,
    stock: 70,
    featured: false,
    image: img('1571019613454-1cb2f99b2d8b'),
    description: 'A set of 5 resistance bands with varying levels from light to extra heavy. Perfect for home workouts, stretching and physiotherapy.',
    highlights: ['Set of 5 bands with different resistance levels', 'Natural latex, snap-resistant', 'Includes carry pouch and workout guide', 'Suitable for men and women'],
  },
];

const COUPONS = [
  {
    code: 'WELCOME10',
    description: '10% instant discount on your first order. Max discount ₹150.',
    discount_type: 'percent',
    discount_value: 10,
    min_order_value: 499,
    max_discount: 150,
  },
  {
    code: 'FLAT500',
    description: 'Flat ₹500 off on orders above ₹4,999.',
    discount_type: 'fixed',
    discount_value: 500,
    min_order_value: 4999,
    max_discount: null,
  },
  {
    code: 'MEGA20',
    description: '20% off on orders above ₹2,999. Max discount ₹2,000.',
    discount_type: 'percent',
    discount_value: 20,
    min_order_value: 2999,
    max_discount: 2000,
  },
];

const USERS = [
  { name: 'Store Admin', email: 'admin@cloudkart.com', phone: '9000000000', password: 'Admin@123', role: 'admin' },
  { name: 'Rahul Sharma', email: 'demo@cloudkart.com', phone: '9876543210', password: 'Demo@123', role: 'user' },
  { name: 'Priya Patel', email: 'priya@example.com', phone: '9812345678', password: 'Priya@123', role: 'user' },
  { name: 'Arjun Reddy', email: 'arjun@example.com', phone: '9701234567', password: 'Arjun@123', role: 'user' },
];

const REVIEWS = [
  { product: 'Apple iPhone 16 Pro (Natural Titanium, 256 GB)', user: 'demo@cloudkart.com', rating: 5, title: 'Camera beast!', comment: 'The camera quality is outstanding and the titanium finish feels premium. Battery easily lasts a full day of heavy use.' },
  { product: 'Apple iPhone 16 Pro (Natural Titanium, 256 GB)', user: 'priya@example.com', rating: 4, title: 'Premium but pricey', comment: 'Excellent performance and display. Would have loved a charger in the box at this price.' },
  { product: 'Sony WH-1000XM5 ANC Wireless Headphones', user: 'demo@cloudkart.com', rating: 5, title: 'Best ANC headphones', comment: 'Noise cancellation is unreal. Used it on a flight and the engine noise just disappeared. Super comfortable too.' },
  { product: 'Sony WH-1000XM5 ANC Wireless Headphones', user: 'arjun@example.com', rating: 5, title: 'Worth every rupee', comment: 'Sound quality is balanced and the battery life is fantastic. Multipoint connection works flawlessly.' },
  { product: 'Apple MacBook Air M3 (16GB RAM, 512GB SSD)', user: 'priya@example.com', rating: 5, title: 'Fast and silent', comment: 'Handles heavy multitasking without breaking a sweat. The display and battery life are top notch.' },
  { product: 'Apple MacBook Air M3 (16GB RAM, 512GB SSD)', user: 'arjun@example.com', rating: 4, title: 'Great for developers', comment: 'Builds and Docker run smoothly. Only wish it had more USB-C ports.' },
  { product: 'Nike Air Max Running Sneakers', user: 'demo@cloudkart.com', rating: 4, title: 'Comfortable daily trainer', comment: 'Cushioning is great for morning runs. Fits true to size.' },
  { product: 'boAt Airdopes 141 TWS Earbuds', user: 'demo@cloudkart.com', rating: 4, title: 'Great value', comment: 'Battery backup is amazing at this price. Bass is decent for the price range.' },
  { product: 'boAt Airdopes 141 TWS Earbuds', user: 'priya@example.com', rating: 3, title: 'Good but average mic', comment: 'Good for music and movies, but call quality could be better in noisy areas.' },
  { product: 'Atomic Habits by James Clear (Paperback)', user: 'demo@cloudkart.com', rating: 5, title: 'Life changing', comment: 'Simple, practical and easy to read. The habit stacking ideas actually work.' },
  { product: 'Atomic Habits by James Clear (Paperback)', user: 'priya@example.com', rating: 5, title: 'Must read', comment: 'One of the best books on productivity. Print and paper quality are good too.' },
  { product: 'Women Floral Print Anarkali Kurta Set', user: 'priya@example.com', rating: 5, title: 'Beautiful and comfortable', comment: 'Fabric is soft and the print looks even better in person. Got so many compliments!' },
  { product: 'Samsung 55-inch 4K Ultra HD Smart QLED TV', user: 'arjun@example.com', rating: 4, title: 'Stunning picture quality', comment: 'Colours are vibrant and 4K content looks amazing. Smart TV interface is smooth.' },
  { product: 'Fabric 3-Seater Sofa (Grey)', user: 'demo@cloudkart.com', rating: 4, title: 'Comfortable and sturdy', comment: 'Good build quality and easy to assemble. Fits perfectly in our living room.' },
];

async function migrateLegacySchema(client) {
  const exists = await client.query(`SELECT to_regclass('public.products') AS products`);
  if (!exists.rows[0].products) return;
  const hasSlug = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'slug'`
  );
  if (hasSlug.rowCount > 0) return;

  // The old demo app only had a tiny 'products' and 'orders' table with no auth/data model.
  // Keep the old orders for reference in a legacy table and rebuild the catalog tables.
  const hasOldOrders = await client.query(`SELECT to_regclass('public.orders') AS orders`);
  if (hasOldOrders.rows[0].orders) {
    await client.query('DROP TABLE IF EXISTS legacy_orders');
    await client.query('ALTER TABLE orders RENAME TO legacy_orders');
  }
  await client.query('DROP TABLE IF EXISTS products CASCADE');
  console.log('Legacy CloudKart tables migrated (old orders preserved in legacy_orders).');
}

async function seedData(client) {
  await client.query('BEGIN');
  try {
    // Categories
    for (const c of CATEGORIES) {
      await client.query(
        `INSERT INTO categories (name, slug, icon, sort_order) VALUES ($1, $2, $3, $4)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon = EXCLUDED.icon, sort_order = EXCLUDED.sort_order`,
        [c.name, c.slug, c.icon, c.sort_order]
      );
    }
    const catRows = await client.query('SELECT id, slug FROM categories');
    const catMap = new Map(catRows.rows.map((r) => [r.slug, r.id]));

    // Users
    const userRows = await client.query('SELECT id, email FROM users');
    const userMap = new Map(userRows.rows.map((r) => [r.email, r.id]));
    for (const u of USERS) {
      if (userMap.has(u.email)) continue;
      const hash = await bcrypt.hash(u.password, 10);
      const res = await client.query(
        `INSERT INTO users (name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO NOTHING RETURNING id`,
        [u.name, u.email, u.phone, hash, u.role]
      );
      if (res.rows[0]) userMap.set(u.email, res.rows[0].id);
    }

    // Coupons
    for (const c of COUPONS) {
      await client.query(
        `INSERT INTO coupons (code, description, discount_type, discount_value, min_order_value, max_discount)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (code) DO NOTHING`,
        [c.code, c.description, c.discount_type, c.discount_value, c.min_order_value, c.max_discount]
      );
    }

    // Products (only seed once so admin edits are preserved)
    const prodCount = await client.query('SELECT COUNT(*)::int AS count FROM products');
    const productMap = new Map();
    if (prodCount.rows[0].count === 0) {
      const usedSlugs = new Set();
      for (const p of PRODUCTS) {
        let slug = slugify(p.name);
        let suffix = 2;
        while (usedSlugs.has(slug)) {
          slug = `${slugify(p.name)}-${suffix++}`;
        }
        usedSlugs.add(slug);
        const res = await client.query(
          `INSERT INTO products (name, slug, description, category_id, brand, price, original_price, rating, rating_count, stock, image_url, highlights, is_featured)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13) RETURNING id`,
          [
            p.name,
            slug,
            p.description,
            catMap.get(p.category),
            p.brand,
            p.price,
            p.original,
            p.rating,
            p.rating_count,
            p.stock,
            p.image,
            JSON.stringify(p.highlights),
            p.featured,
          ]
        );
        productMap.set(p.name, res.rows[0].id);
      }
      console.log(`Seeded ${PRODUCTS.length} products across ${CATEGORIES.length} categories.`);
    } else {
      const existing = await client.query('SELECT id, name FROM products');
      for (const row of existing.rows) productMap.set(row.name, row.id);
    }

    // Reviews (only seed once)
    const reviewCount = await client.query('SELECT COUNT(*)::int AS count FROM reviews');
    if (reviewCount.rows[0].count === 0) {
      for (const r of REVIEWS) {
        const productId = productMap.get(r.product);
        const userId = userMap.get(r.user);
        if (!productId || !userId) continue;
        await client.query(
          `INSERT INTO reviews (product_id, user_id, rating, title, comment) VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (product_id, user_id) DO NOTHING`,
          [productId, userId, r.rating, r.title, r.comment]
        );
      }
    }

    // Demo addresses
    const demoId = userMap.get('demo@cloudkart.com');
    if (demoId) {
      const addrCount = await client.query('SELECT COUNT(*)::int AS count FROM addresses WHERE user_id = $1', [demoId]);
      if (addrCount.rows[0].count === 0) {
        await client.query(
          `INSERT INTO addresses (user_id, full_name, phone, line1, line2, city, state, pincode, address_type, is_default)
           VALUES
           ($1, 'Rahul Sharma', '9876543210', 'Flat 402, Sai Residency', 'Madhapur', 'Hyderabad', 'Telangana', '500081', 'Home', TRUE),
           ($1, 'Rahul Sharma', '9876543210', 'Survey No. 64, Hitech City', 'Cyber Towers, 5th Floor', 'Hyderabad', 'Telangana', '500081', 'Work', FALSE)`,
          [demoId]
        );
      }
    }

    // Sample orders for the demo user
    const orderCount = await client.query('SELECT COUNT(*)::int AS count FROM orders');
    if (orderCount.rows[0].count === 0 && demoId) {
      await seedSampleOrders(client, demoId, userMap, productMap);
      console.log('Seeded sample orders for demo@cloudkart.com');
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

async function seedSampleOrders(client, demoId, userMap, productMap) {
  const samples = [
    {
      order_number: 'CK100001',
      user_id: demoId,
      customer_name: 'Rahul Sharma',
      address: 'Flat 402, Sai Residency, Madhapur, Hyderabad, Telangana, 500081',
      phone: '9876543210',
      payment_method: 'UPI',
      payment_status: 'PAID',
      order_status: 'DELIVERED',
      transaction_id: 'FLPK_SEED001',
      coupon_code: null,
      discount: 0,
      daysAgo: 12,
      items: [
        { name: 'Sony WH-1000XM5 ANC Wireless Headphones', quantity: 1 },
        { name: 'Nike Air Max Running Sneakers', quantity: 1 },
      ],
    },
    {
      order_number: 'CK100002',
      user_id: demoId,
      customer_name: 'Rahul Sharma',
      address: 'Flat 402, Sai Residency, Madhapur, Hyderabad, Telangana, 500081',
      phone: '9876543210',
      payment_method: 'Credit / Debit Card',
      payment_status: 'PAID',
      order_status: 'SHIPPED',
      transaction_id: 'FLPK_SEED002',
      coupon_code: null,
      discount: 0,
      daysAgo: 3,
      items: [
        { name: 'boAt Airdopes 141 TWS Earbuds', quantity: 2 },
        { name: 'Atomic Habits by James Clear (Paperback)', quantity: 1 },
      ],
    },
    {
      order_number: 'CK100003',
      user_id: demoId,
      customer_name: 'Rahul Sharma',
      address: 'Flat 402, Sai Residency, Madhapur, Hyderabad, Telangana, 500081',
      phone: '9876543210',
      payment_method: 'Cash on Delivery',
      payment_status: 'PENDING',
      order_status: 'PLACED',
      transaction_id: 'FLPK_SEED003',
      coupon_code: null,
      discount: 0,
      daysAgo: 1,
      items: [
        { name: 'Tata Sampann Unpolished Toor Dal (1 kg)', quantity: 2 },
        { name: 'Fortune Sunflower Refined Oil (1L)', quantity: 1 },
      ],
    },
  ];

  for (const s of samples) {
    const productRows = await client.query(
      'SELECT id, name, image_url, price FROM products WHERE name = ANY($1::text[])',
      [s.items.map((i) => i.name)]
    );
    const byName = new Map(productRows.rows.map((r) => [r.name, r]));
    let subtotal = 0;
    const items = [];
    for (const it of s.items) {
      const p = byName.get(it.name);
      if (!p) continue;
      const lineTotal = Number(p.price) * it.quantity;
      subtotal += lineTotal;
      items.push({
        product_id: p.id,
        product_name: p.name,
        product_image: p.image_url,
        price: Number(p.price),
        quantity: it.quantity,
      });
    }
    subtotal = round2(subtotal);
    const discount = round2(s.discount || 0);
    const delivery_fee = subtotal - discount >= 499 ? 0 : 49;
    const total = round2(subtotal - discount + delivery_fee);

    const orderRes = await client.query(
      `INSERT INTO orders (order_number, user_id, customer_name, address, phone, subtotal, discount, delivery_fee, total_amount,
         coupon_code, payment_method, payment_status, order_status, transaction_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW() - ($15 || ' days')::interval, NOW() - ($15 || ' days')::interval)
       RETURNING id`,
      [
        s.order_number,
        s.user_id,
        s.customer_name,
        s.address,
        s.phone,
        subtotal,
        discount,
        delivery_fee,
        total,
        s.coupon_code,
        s.payment_method,
        s.payment_status,
        s.order_status,
        s.transaction_id,
        String(s.daysAgo),
      ]
    );
    const orderId = orderRes.rows[0].id;
    for (const it of items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, product_image, price, quantity)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, it.product_id, it.product_name, it.product_image, it.price, it.quantity]
      );
    }
  }
}

async function initDB(retries = 30) {
  while (retries > 0) {
    let client;
    try {
      client = await pool.connect();
      await migrateLegacySchema(client);
      await client.query(schemaSql);
      await seedData(client);
      client.release();
      console.log('PostgreSQL schema ready and data seeded.');
      return;
    } catch (err) {
      if (client) {
        try { client.release(); } catch (_) { /* ignore */ }
      }
      retries -= 1;
      console.error(`Waiting for PostgreSQL... (${retries} retries left): ${err.message}`);
      if (retries <= 0) throw err;
      await new Promise((res) => setTimeout(res, 3000));
    }
  }
}

module.exports = { initDB };
