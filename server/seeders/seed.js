const bcrypt = require('bcryptjs');
const { sequelize, Role, Permission, Branch, User, Category, Brand, Unit, UnitConversion, Product, Customer, Supplier, Sale, SaleItem, Purchase, PurchaseItem, ExpenseCategory, Expense, Payment, BankAccount, BankTransaction, CashTransaction, Account, StockMovement, Setting, Notification, Shareholder, ShareholderTransaction, AssetCategory, FixedAsset, OtherIncome } = require('../models');

const seed = async () => {
  try {
    await sequelize.sync({ force: true });
    console.log('🗑️  Database cleared & synced');

    // ============ ROLES ============
    const roles = await Role.bulkCreate([
      { name: 'Super Admin', slug: 'super_admin', description: 'Full system access' },
      { name: 'Admin', slug: 'admin', description: 'Administrative access' },
      { name: 'Accountant', slug: 'accountant', description: 'Financial management' },
      { name: 'Manager', slug: 'manager', description: 'Operations management' },
      { name: 'Cashier', slug: 'cashier', description: 'POS and sales' },
      { name: 'Staff', slug: 'staff', description: 'Basic access' },
    ]);
    console.log('✅ Roles seeded');

    // ============ PERMISSIONS ============
    const modules = ['dashboard', 'products', 'sales', 'purchases', 'customers', 'suppliers', 'expenses', 'finance', 'reports', 'settings', 'users', 'audit_logs'];
    const permData = [];
    for (const role of roles) {
      for (const mod of modules) {
        const isSA = role.slug === 'super_admin';
        const isAdmin = role.slug === 'admin';
        const isAcct = role.slug === 'accountant';
        const isMgr = role.slug === 'manager';
        const isCashier = role.slug === 'cashier';
        permData.push({
          role_id: role.id, module: mod,
          can_view: true,
          can_create: isSA || isAdmin || (isAcct && ['expenses', 'finance'].includes(mod)) || (isMgr && !['settings', 'users', 'audit_logs'].includes(mod)) || (isCashier && ['sales'].includes(mod)),
          can_edit: isSA || isAdmin || (isAcct && ['expenses', 'finance'].includes(mod)) || (isMgr && !['settings', 'users', 'audit_logs'].includes(mod)),
          can_delete: isSA || isAdmin,
        });
      }
    }
    await Permission.bulkCreate(permData);
    console.log('✅ Permissions seeded');

    // ============ USERS ============
    const pw = await bcrypt.hash('password123', 12);
    await User.bulkCreate([
      { name: 'Super Admin', email: 'admin@hiilsan.com', password: pw, role_id: 1, phone: '0611000001', status: 'active' },
      { name: 'Ahmed Ali', email: 'ahmed@hiilsan.com', password: pw, role_id: 2, phone: '0611000002', status: 'active' },
      { name: 'Fatima Hassan', email: 'fatima@hiilsan.com', password: pw, role_id: 3, phone: '0611000003', status: 'active' },
      { name: 'Mohamed Nur', email: 'mohamed@hiilsan.com', password: pw, role_id: 4, phone: '0611000004', status: 'active' },
      { name: 'Amina Omar', email: 'amina@hiilsan.com', password: pw, role_id: 5, phone: '0611000005', status: 'active' },
      { name: 'Ali Yusuf', email: 'ali@hiilsan.com', password: pw, role_id: 6, phone: '0611000006', status: 'active' },
    ]);
    console.log('✅ Users seeded');

    // ============ CATEGORIES ============
    const cats = await Category.bulkCreate([
      { name: 'Electronics', description: 'Electronic devices and accessories' },
      { name: 'Groceries', description: 'Food and daily essentials' },
      { name: 'Beverages', description: 'Drinks and refreshments' },
      { name: 'Health & Beauty', description: 'Personal care and health products' },
      { name: 'Cleaning', description: 'Cleaning supplies and detergents' },
      { name: 'Stationery', description: 'Office and school supplies' },
      { name: 'Clothing', description: 'Apparel and fashion items' },
      { name: 'Hardware', description: 'Tools and hardware supplies' },
      { name: 'Dairy & Frozen', description: 'Dairy products and frozen foods' },
      { name: 'Snacks', description: 'Chips, candy, and snack items' },
    ]);
    console.log('✅ Categories seeded');

    // ============ BRANDS ============
    const brands = await Brand.bulkCreate([
      { name: 'Samsung', description: 'Korean electronics' },
      { name: 'Apple', description: 'Premium tech products' },
      { name: 'Coca-Cola', description: 'Beverage brand' },
      { name: 'Unilever', description: 'Consumer goods' },
      { name: 'Nestle', description: 'Food and beverages' },
    ]);
    console.log('✅ Brands seeded');

    // ============ SUPPLIERS ============
    const suppliers = await Supplier.bulkCreate([
      { name: 'Global Electronics Ltd', email: 'info@globalelec.com', phone: '0615001001', company: 'Global Electronics', address: 'Mogadishu', city: 'Mogadishu' },
      { name: 'Fresh Foods Import', email: 'orders@freshfoods.com', phone: '0615001002', company: 'Fresh Foods', address: 'Mogadishu', city: 'Mogadishu' },
      { name: 'CleanPro Supplies', email: 'sales@cleanpro.com', phone: '0615001003', company: 'CleanPro', address: 'Hargeisa', city: 'Hargeisa' },
      { name: 'MedPharm Wholesale', email: 'info@medpharm.com', phone: '0615001004', company: 'MedPharm', address: 'Mogadishu', city: 'Mogadishu' },
      { name: 'Office World', email: 'bulk@officeworld.com', phone: '0615001005', company: 'Office World', address: 'Garowe', city: 'Garowe' },
      { name: 'Fashion Hub Dist.', email: 'wholesale@fashionhub.com', phone: '0615001006', company: 'Fashion Hub', address: 'Mogadishu', city: 'Mogadishu' },
      { name: 'TechZone Distributors', email: 'dist@techzone.com', phone: '0615001007', company: 'TechZone', address: 'Mogadishu', city: 'Mogadishu' },
      { name: 'Dairy Fresh Co', email: 'supply@dairyfresh.com', phone: '0615001008', company: 'Dairy Fresh', address: 'Baidoa', city: 'Baidoa' },
      { name: 'Snack Master Inc', email: 'orders@snackmaster.com', phone: '0615001009', company: 'Snack Master', address: 'Kismayo', city: 'Kismayo' },
      { name: 'BuildRight Hardware', email: 'sales@buildright.com', phone: '0615001010', company: 'BuildRight', address: 'Mogadishu', city: 'Mogadishu' },
    ]);
    console.log('✅ Suppliers seeded');

    // ============ PRODUCTS (50) ============
    const productData = [
      { name: 'Samsung Galaxy A15', sku: 'SKU-EL001', barcode: '8991000000001', category_id: 1, brand_id: 1, supplier_id: 1, purchase_price: 120, selling_price: 165, stock_qty: 45, reorder_level: 10, unit: 'pcs' },
      { name: 'iPhone 15 Case', sku: 'SKU-EL002', barcode: '8991000000002', category_id: 1, brand_id: 2, supplier_id: 7, purchase_price: 5, selling_price: 12, stock_qty: 200, reorder_level: 30, unit: 'pcs' },
      { name: 'USB-C Charger', sku: 'SKU-EL003', barcode: '8991000000003', category_id: 1, brand_id: 1, supplier_id: 7, purchase_price: 3, selling_price: 8, stock_qty: 150, reorder_level: 20, unit: 'pcs' },
      { name: 'Wireless Earbuds', sku: 'SKU-EL004', barcode: '8991000000004', category_id: 1, brand_id: 1, supplier_id: 1, purchase_price: 15, selling_price: 28, stock_qty: 60, reorder_level: 10, unit: 'pcs' },
      { name: 'Power Bank 10000mAh', sku: 'SKU-EL005', barcode: '8991000000005', category_id: 1, brand_id: 1, supplier_id: 7, purchase_price: 10, selling_price: 22, stock_qty: 80, reorder_level: 15, unit: 'pcs' },
      { name: 'Basmati Rice 5kg', sku: 'SKU-GR001', barcode: '8991000000006', category_id: 2, brand_id: 5, supplier_id: 2, purchase_price: 8, selling_price: 12, stock_qty: 120, reorder_level: 30, unit: 'bags' },
      { name: 'Cooking Oil 5L', sku: 'SKU-GR002', barcode: '8991000000007', category_id: 2, brand_id: 4, supplier_id: 2, purchase_price: 6, selling_price: 9.5, stock_qty: 90, reorder_level: 20, unit: 'bottles' },
      { name: 'Sugar 1kg', sku: 'SKU-GR003', barcode: '8991000000008', category_id: 2, brand_id: 5, supplier_id: 2, purchase_price: 1.2, selling_price: 1.8, stock_qty: 300, reorder_level: 50, unit: 'packs' },
      { name: 'White Flour 2kg', sku: 'SKU-GR004', barcode: '8991000000009', category_id: 2, brand_id: 5, supplier_id: 2, purchase_price: 1.5, selling_price: 2.5, stock_qty: 200, reorder_level: 40, unit: 'packs' },
      { name: 'Pasta Spaghetti 500g', sku: 'SKU-GR005', barcode: '8991000000010', category_id: 2, brand_id: 5, supplier_id: 2, purchase_price: 0.8, selling_price: 1.4, stock_qty: 250, reorder_level: 50, unit: 'packs' },
      { name: 'Coca-Cola 500ml', sku: 'SKU-BV001', barcode: '8991000000011', category_id: 3, brand_id: 3, supplier_id: 2, purchase_price: 0.5, selling_price: 1, stock_qty: 500, reorder_level: 100, unit: 'bottles' },
      { name: 'Sprite 500ml', sku: 'SKU-BV002', barcode: '8991000000012', category_id: 3, brand_id: 3, supplier_id: 2, purchase_price: 0.5, selling_price: 1, stock_qty: 400, reorder_level: 80, unit: 'bottles' },
      { name: 'Mineral Water 1.5L', sku: 'SKU-BV003', barcode: '8991000000013', category_id: 3, brand_id: 5, supplier_id: 2, purchase_price: 0.3, selling_price: 0.6, stock_qty: 600, reorder_level: 100, unit: 'bottles' },
      { name: 'Orange Juice 1L', sku: 'SKU-BV004', barcode: '8991000000014', category_id: 3, brand_id: 5, supplier_id: 2, purchase_price: 1.5, selling_price: 2.5, stock_qty: 100, reorder_level: 20, unit: 'cartons' },
      { name: 'Energy Drink 250ml', sku: 'SKU-BV005', barcode: '8991000000015', category_id: 3, brand_id: 3, supplier_id: 2, purchase_price: 0.8, selling_price: 1.5, stock_qty: 200, reorder_level: 40, unit: 'cans' },
      { name: 'Shampoo 400ml', sku: 'SKU-HB001', barcode: '8991000000016', category_id: 4, brand_id: 4, supplier_id: 4, purchase_price: 3, selling_price: 5.5, stock_qty: 70, reorder_level: 15, unit: 'bottles' },
      { name: 'Body Lotion 200ml', sku: 'SKU-HB002', barcode: '8991000000017', category_id: 4, brand_id: 4, supplier_id: 4, purchase_price: 2.5, selling_price: 4.5, stock_qty: 80, reorder_level: 15, unit: 'bottles' },
      { name: 'Toothpaste 100ml', sku: 'SKU-HB003', barcode: '8991000000018', category_id: 4, brand_id: 4, supplier_id: 4, purchase_price: 1, selling_price: 2, stock_qty: 150, reorder_level: 30, unit: 'tubes' },
      { name: 'Hand Sanitizer 500ml', sku: 'SKU-HB004', barcode: '8991000000019', category_id: 4, brand_id: 4, supplier_id: 4, purchase_price: 2, selling_price: 3.5, stock_qty: 100, reorder_level: 20, unit: 'bottles' },
      { name: 'Face Mask Box (50)', sku: 'SKU-HB005', barcode: '8991000000020', category_id: 4, brand_id: 4, supplier_id: 4, purchase_price: 3, selling_price: 5, stock_qty: 50, reorder_level: 10, unit: 'boxes' },
      { name: 'Bleach 1L', sku: 'SKU-CL001', barcode: '8991000000021', category_id: 5, brand_id: 4, supplier_id: 3, purchase_price: 1, selling_price: 1.8, stock_qty: 120, reorder_level: 25, unit: 'bottles' },
      { name: 'Dish Soap 750ml', sku: 'SKU-CL002', barcode: '8991000000022', category_id: 5, brand_id: 4, supplier_id: 3, purchase_price: 1.2, selling_price: 2, stock_qty: 100, reorder_level: 20, unit: 'bottles' },
      { name: 'Laundry Detergent 3kg', sku: 'SKU-CL003', barcode: '8991000000023', category_id: 5, brand_id: 4, supplier_id: 3, purchase_price: 4, selling_price: 6.5, stock_qty: 60, reorder_level: 15, unit: 'bags' },
      { name: 'Floor Cleaner 1L', sku: 'SKU-CL004', barcode: '8991000000024', category_id: 5, brand_id: 4, supplier_id: 3, purchase_price: 1.5, selling_price: 2.5, stock_qty: 80, reorder_level: 15, unit: 'bottles' },
      { name: 'Trash Bags (30pcs)', sku: 'SKU-CL005', barcode: '8991000000025', category_id: 5, brand_id: 4, supplier_id: 3, purchase_price: 1, selling_price: 1.8, stock_qty: 90, reorder_level: 20, unit: 'rolls' },
      { name: 'A4 Paper Ream', sku: 'SKU-ST001', barcode: '8991000000026', category_id: 6, supplier_id: 5, purchase_price: 4, selling_price: 6, stock_qty: 50, reorder_level: 10, unit: 'reams' },
      { name: 'Ball Pens (12 pack)', sku: 'SKU-ST002', barcode: '8991000000027', category_id: 6, supplier_id: 5, purchase_price: 1, selling_price: 2, stock_qty: 100, reorder_level: 20, unit: 'packs' },
      { name: 'Notebook A5', sku: 'SKU-ST003', barcode: '8991000000028', category_id: 6, supplier_id: 5, purchase_price: 0.5, selling_price: 1.2, stock_qty: 200, reorder_level: 40, unit: 'pcs' },
      { name: 'Stapler', sku: 'SKU-ST004', barcode: '8991000000029', category_id: 6, supplier_id: 5, purchase_price: 2, selling_price: 3.5, stock_qty: 30, reorder_level: 10, unit: 'pcs' },
      { name: 'Marker Set (5 colors)', sku: 'SKU-ST005', barcode: '8991000000030', category_id: 6, supplier_id: 5, purchase_price: 1.5, selling_price: 3, stock_qty: 60, reorder_level: 10, unit: 'sets' },
      { name: 'Men T-Shirt', sku: 'SKU-CL001B', barcode: '8991000000031', category_id: 7, supplier_id: 6, purchase_price: 5, selling_price: 12, stock_qty: 100, reorder_level: 15, unit: 'pcs' },
      { name: 'Women Hijab', sku: 'SKU-CL002B', barcode: '8991000000032', category_id: 7, supplier_id: 6, purchase_price: 3, selling_price: 7, stock_qty: 150, reorder_level: 20, unit: 'pcs' },
      { name: 'Kids Shoes', sku: 'SKU-CL003B', barcode: '8991000000033', category_id: 7, supplier_id: 6, purchase_price: 8, selling_price: 15, stock_qty: 50, reorder_level: 10, unit: 'pairs' },
      { name: 'Socks (3 pairs)', sku: 'SKU-CL004B', barcode: '8991000000034', category_id: 7, supplier_id: 6, purchase_price: 1.5, selling_price: 3, stock_qty: 200, reorder_level: 30, unit: 'packs' },
      { name: 'Belt Leather', sku: 'SKU-CL005B', barcode: '8991000000035', category_id: 7, supplier_id: 6, purchase_price: 4, selling_price: 8, stock_qty: 40, reorder_level: 10, unit: 'pcs' },
      { name: 'Hammer', sku: 'SKU-HW001', barcode: '8991000000036', category_id: 8, supplier_id: 10, purchase_price: 5, selling_price: 9, stock_qty: 25, reorder_level: 5, unit: 'pcs' },
      { name: 'Screwdriver Set', sku: 'SKU-HW002', barcode: '8991000000037', category_id: 8, supplier_id: 10, purchase_price: 8, selling_price: 14, stock_qty: 20, reorder_level: 5, unit: 'sets' },
      { name: 'Padlock', sku: 'SKU-HW003', barcode: '8991000000038', category_id: 8, supplier_id: 10, purchase_price: 3, selling_price: 6, stock_qty: 40, reorder_level: 10, unit: 'pcs' },
      { name: 'Electrical Tape', sku: 'SKU-HW004', barcode: '8991000000039', category_id: 8, supplier_id: 10, purchase_price: 0.5, selling_price: 1.2, stock_qty: 100, reorder_level: 20, unit: 'rolls' },
      { name: 'Nails 1kg Box', sku: 'SKU-HW005', barcode: '8991000000040', category_id: 8, supplier_id: 10, purchase_price: 2, selling_price: 3.5, stock_qty: 30, reorder_level: 8, unit: 'boxes' },
      { name: 'Fresh Milk 1L', sku: 'SKU-DF001', barcode: '8991000000041', category_id: 9, brand_id: 5, supplier_id: 8, purchase_price: 1.5, selling_price: 2.5, stock_qty: 80, reorder_level: 20, unit: 'cartons', expiry_date: '2026-05-15' },
      { name: 'Yogurt 500g', sku: 'SKU-DF002', barcode: '8991000000042', category_id: 9, brand_id: 5, supplier_id: 8, purchase_price: 1, selling_price: 2, stock_qty: 60, reorder_level: 15, unit: 'cups', expiry_date: '2026-04-30' },
      { name: 'Cheese Slice (10)', sku: 'SKU-DF003', barcode: '8991000000043', category_id: 9, brand_id: 5, supplier_id: 8, purchase_price: 2, selling_price: 3.5, stock_qty: 40, reorder_level: 10, unit: 'packs', expiry_date: '2026-06-01' },
      { name: 'Ice Cream 1L', sku: 'SKU-DF004', barcode: '8991000000044', category_id: 9, brand_id: 5, supplier_id: 8, purchase_price: 3, selling_price: 5, stock_qty: 30, reorder_level: 8, unit: 'tubs', expiry_date: '2026-07-01' },
      { name: 'Butter 250g', sku: 'SKU-DF005', barcode: '8991000000045', category_id: 9, brand_id: 5, supplier_id: 8, purchase_price: 1.5, selling_price: 2.8, stock_qty: 50, reorder_level: 10, unit: 'packs', expiry_date: '2026-05-20' },
      { name: 'Potato Chips 150g', sku: 'SKU-SN001', barcode: '8991000000046', category_id: 10, supplier_id: 9, purchase_price: 0.8, selling_price: 1.5, stock_qty: 200, reorder_level: 40, unit: 'packs' },
      { name: 'Chocolate Bar', sku: 'SKU-SN002', barcode: '8991000000047', category_id: 10, brand_id: 5, supplier_id: 9, purchase_price: 0.5, selling_price: 1, stock_qty: 300, reorder_level: 50, unit: 'pcs' },
      { name: 'Biscuits Pack', sku: 'SKU-SN003', barcode: '8991000000048', category_id: 10, brand_id: 5, supplier_id: 9, purchase_price: 0.6, selling_price: 1.2, stock_qty: 250, reorder_level: 40, unit: 'packs' },
      { name: 'Candy Bag 200g', sku: 'SKU-SN004', barcode: '8991000000049', category_id: 10, supplier_id: 9, purchase_price: 0.7, selling_price: 1.3, stock_qty: 180, reorder_level: 30, unit: 'bags' },
      { name: 'Peanuts 250g', sku: 'SKU-SN005', barcode: '8991000000050', category_id: 10, supplier_id: 9, purchase_price: 1, selling_price: 2, stock_qty: 120, reorder_level: 25, unit: 'packs' },
    ];
    await Product.bulkCreate(productData);
    console.log('✅ 50 Products seeded');

    // ============ CUSTOMERS ============
    await Customer.bulkCreate([
      { name: 'Abdi Mohamed', email: 'abdi@email.com', phone: '0617001001', address: 'Hodan District', city: 'Mogadishu', credit_limit: 500 },
      { name: 'Halimo Ali', email: 'halimo@email.com', phone: '0617001002', address: 'Wadajir District', city: 'Mogadishu', credit_limit: 300 },
      { name: 'Omar Hassan', email: 'omar@email.com', phone: '0617001003', address: 'Karan District', city: 'Mogadishu', credit_limit: 1000 },
      { name: 'Fadumo Yusuf', email: 'fadumo@email.com', phone: '0617001004', address: 'Hamar Weyne', city: 'Mogadishu', credit_limit: 200 },
      { name: 'Ibrahim Said', email: 'ibrahim@email.com', phone: '0617001005', address: 'Dharkenley', city: 'Mogadishu', credit_limit: 750 },
      { name: 'Nasra Ahmed', email: 'nasra@email.com', phone: '0617001006', address: 'Yaqshid', city: 'Mogadishu', credit_limit: 400 },
      { name: 'Guled Aden', email: 'guled@email.com', phone: '0617001007', address: 'Bondhere', city: 'Mogadishu', credit_limit: 600 },
      { name: 'Sahra Mohamed', email: 'sahra@email.com', phone: '0617001008', address: 'Warta Nabada', city: 'Mogadishu', credit_limit: 350 },
      { name: 'Cabdi Warsame', email: 'cabdi@email.com', phone: '0617001009', address: 'Shangani', city: 'Mogadishu', credit_limit: 800 },
      { name: 'Hodan Abdirahman', email: 'hodan@email.com', phone: '0617001010', address: 'Howl Wadag', city: 'Mogadishu', credit_limit: 250 },
      { name: 'Yusuf Bile', email: 'yusuf@email.com', phone: '0617001011', address: 'Shibis', city: 'Mogadishu', credit_limit: 500 },
      { name: 'Khadija Nur', email: 'khadija@email.com', phone: '0617001012', address: 'Heliwa', city: 'Mogadishu', credit_limit: 300 },
      { name: 'Dayah Store', email: 'dayah@email.com', phone: '0617001013', address: 'Bakara Market', city: 'Mogadishu', credit_limit: 2000 },
      { name: 'Barwaaqo Shop', email: 'barwaaqo@email.com', phone: '0617001014', address: 'Suuq Bacad', city: 'Mogadishu', credit_limit: 1500 },
      { name: 'Iftin Supermarket', email: 'iftin@email.com', phone: '0617001015', address: 'KM4', city: 'Mogadishu', credit_limit: 3000 },
      { name: 'Deeq Electronics', email: 'deeq@email.com', phone: '0617001016', address: 'KM5', city: 'Mogadishu', credit_limit: 2500 },
      { name: 'Zamzam Pharmacy', email: 'zamzam@email.com', phone: '0617001017', address: 'Medina', city: 'Mogadishu', credit_limit: 1000 },
      { name: 'Tawakal Mini Market', email: 'tawakal@email.com', phone: '0617001018', address: 'Mogadishu', city: 'Mogadishu', credit_limit: 800 },
      { name: 'Amal Trading', email: 'amal@email.com', phone: '0617001019', address: 'Mogadishu', city: 'Mogadishu', credit_limit: 1200 },
      { name: 'Nuur General Store', email: 'nuur@email.com', phone: '0617001020', address: 'Mogadishu', city: 'Mogadishu', credit_limit: 600 },
    ]);
    console.log('✅ 20 Customers seeded');

    // ============ EXPENSE CATEGORIES ============
    await ExpenseCategory.bulkCreate([
      { name: 'Rent', description: 'Monthly rent payments' },
      { name: 'Salary', description: 'Employee salaries' },
      { name: 'Utility', description: 'Electricity, water, etc.' },
      { name: 'Fuel', description: 'Transportation fuel' },
      { name: 'Internet', description: 'Internet service' },
      { name: 'Marketing', description: 'Advertising and marketing' },
      { name: 'Maintenance', description: 'Repairs and maintenance' },
      { name: 'Miscellaneous', description: 'Other expenses' },
    ]);
    console.log('✅ Expense categories seeded');

    // ============ BANK ACCOUNTS ============
    await BankAccount.bulkCreate([
      { name: 'Main Business Account', bank_name: 'Dahabshiil Bank', account_number: '1001-2345-6789', balance: 25000 },
      { name: 'Salary Account', bank_name: 'Premier Bank', account_number: '2001-5678-9012', balance: 8000 },
      { name: 'Savings Account', bank_name: 'IBS Bank', account_number: '3001-3456-7890', balance: 15000 },
    ]);
    console.log('✅ Bank accounts seeded');

    // ============ CHART OF ACCOUNTS ============
    await Account.bulkCreate([
      { code: '1000', name: 'Cash', type: 'asset', balance: 5000, is_system: true },
      { code: '1010', name: 'Bank', type: 'asset', balance: 48000, is_system: true },
      { code: '1020', name: 'Accounts Receivable', type: 'asset', balance: 0, is_system: true },
      { code: '1030', name: 'Inventory', type: 'asset', balance: 0, is_system: true },
      { code: '2000', name: 'Accounts Payable', type: 'liability', balance: 0, is_system: true },
      { code: '2010', name: 'Tax Payable', type: 'liability', balance: 0, is_system: true },
      { code: '3000', name: 'Owner Equity', type: 'equity', balance: 50000, is_system: true },
      { code: '3010', name: 'Retained Earnings', type: 'equity', balance: 0, is_system: true },
      { code: '4000', name: 'Sales Revenue', type: 'income', balance: 0, is_system: true },
      { code: '4010', name: 'Service Income', type: 'income', balance: 0, is_system: true },
      { code: '4020', name: 'Other Income', type: 'income', balance: 0, is_system: true },
      { code: '5000', name: 'Cost of Goods Sold', type: 'expense', balance: 0, is_system: true },
      { code: '5010', name: 'Rent Expense', type: 'expense', balance: 0, is_system: true },
      { code: '5020', name: 'Salary Expense', type: 'expense', balance: 0, is_system: true },
      { code: '5030', name: 'Utility Expense', type: 'expense', balance: 0, is_system: true },
      { code: '5040', name: 'Marketing Expense', type: 'expense', balance: 0, is_system: true },
      { code: '5050', name: 'General Expense', type: 'expense', balance: 0, is_system: true },
    ]);
    console.log('✅ Chart of Accounts seeded');

    // ============ GENERATE SAMPLE SALES ============
    const today = new Date();
    for (let i = 0; i < 100; i++) {
      const daysAgo = Math.floor(Math.random() * 90);
      const saleDate = new Date(today);
      saleDate.setDate(saleDate.getDate() - daysAgo);
      const dateStr = saleDate.toISOString().split('T')[0];
      const numItems = Math.floor(Math.random() * 4) + 1;
      const customerId = Math.random() > 0.3 ? Math.floor(Math.random() * 20) + 1 : null;
      const userId = Math.floor(Math.random() * 4) + 1;
      const invoiceNo = 'INV-' + String(i + 1).padStart(6, '0');
      let subtotal = 0;
      const items = [];
      const usedProducts = new Set();
      for (let j = 0; j < numItems; j++) {
        let pId;
        do { pId = Math.floor(Math.random() * 50) + 1; } while (usedProducts.has(pId));
        usedProducts.add(pId);
        const p = productData[pId - 1];
        const qty = Math.floor(Math.random() * 5) + 1;
        const itemTotal = p.selling_price * qty;
        subtotal += itemTotal;
        items.push({ product_id: pId, product_name: p.name, qty, price: p.selling_price, cost_price: p.purchase_price, discount: 0, tax: 0, total: itemTotal });
      }
      const discount = Math.random() > 0.8 ? Math.floor(subtotal * 0.05) : 0;
      const total = subtotal - discount;
      const paidFull = Math.random() > 0.2;
      const paid = paidFull ? total : Math.floor(total * 0.6);
      const due = total - paid;
      const methods = ['cash', 'card', 'bank', 'mobile_money'];
      const method = methods[Math.floor(Math.random() * methods.length)];
      const sale = await Sale.create({
        invoice_no: invoiceNo, customer_id: customerId, user_id: userId,
        subtotal, discount, total, paid, due: Math.max(0, due),
        payment_method: method, payment_status: due <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
        status: 'completed', sale_date: dateStr,
      });
      for (const item of items) {
        await SaleItem.create({ ...item, sale_id: sale.id });
      }
      if (paid > 0) {
        await CashTransaction.create({ type: 'in', amount: paid, description: `Sale ${invoiceNo}`, reference: invoiceNo, date: dateStr, category: 'sales' });
      }
    }
    console.log('✅ 100 Sales seeded');

    // ============ GENERATE SAMPLE PURCHASES ============
    for (let i = 0; i < 30; i++) {
      const daysAgo = Math.floor(Math.random() * 90);
      const purchDate = new Date(today);
      purchDate.setDate(purchDate.getDate() - daysAgo);
      const dateStr = purchDate.toISOString().split('T')[0];
      const refNo = 'PO-' + String(i + 1).padStart(6, '0');
      const supplierId = Math.floor(Math.random() * 10) + 1;
      const numItems = Math.floor(Math.random() * 3) + 1;
      let subtotal = 0;
      const items = [];
      const usedProducts = new Set();
      for (let j = 0; j < numItems; j++) {
        let pId;
        do { pId = Math.floor(Math.random() * 50) + 1; } while (usedProducts.has(pId));
        usedProducts.add(pId);
        const p = productData[pId - 1];
        const qty = Math.floor(Math.random() * 20) + 5;
        const itemTotal = p.purchase_price * qty;
        subtotal += itemTotal;
        items.push({ product_id: pId, product_name: p.name, qty, price: p.purchase_price, discount: 0, tax: 0, total: itemTotal });
      }
      const total = subtotal;
      const paid = Math.random() > 0.3 ? total : Math.floor(total * 0.5);
      const due = total - paid;
      const purchase = await Purchase.create({
        reference_no: refNo, supplier_id: supplierId, user_id: 1,
        subtotal, discount: 0, tax: 0, total, paid, due: Math.max(0, due),
        status: 'received', payment_status: due <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
        purchase_date: dateStr,
      });
      for (const item of items) {
        await PurchaseItem.create({ ...item, purchase_id: purchase.id });
      }
      if (paid > 0) {
        await CashTransaction.create({ type: 'out', amount: paid, description: `Purchase ${refNo}`, reference: refNo, date: dateStr, category: 'purchases' });
      }
    }
    console.log('✅ 30 Purchases seeded');

    // ============ SAMPLE EXPENSES ============
    const expenseDescs = [
      { cat: 1, desc: 'Monthly shop rent', amount: 500 },
      { cat: 2, desc: 'Staff salary - January', amount: 1200 },
      { cat: 2, desc: 'Staff salary - February', amount: 1200 },
      { cat: 2, desc: 'Staff salary - March', amount: 1200 },
      { cat: 3, desc: 'Electricity bill', amount: 80 },
      { cat: 3, desc: 'Water bill', amount: 30 },
      { cat: 4, desc: 'Delivery vehicle fuel', amount: 150 },
      { cat: 5, desc: 'Internet subscription', amount: 50 },
      { cat: 6, desc: 'Facebook ads', amount: 100 },
      { cat: 6, desc: 'Flyers printing', amount: 40 },
      { cat: 7, desc: 'AC unit repair', amount: 120 },
      { cat: 7, desc: 'Store renovation', amount: 300 },
      { cat: 8, desc: 'Office supplies', amount: 25 },
      { cat: 8, desc: 'Staff lunch', amount: 60 },
      { cat: 1, desc: 'Monthly shop rent - Feb', amount: 500 },
      { cat: 1, desc: 'Monthly shop rent - Mar', amount: 500 },
      { cat: 3, desc: 'Electricity bill - Feb', amount: 90 },
      { cat: 4, desc: 'Fuel - March', amount: 120 },
      { cat: 5, desc: 'Internet - March', amount: 50 },
      { cat: 8, desc: 'Courier charges', amount: 35 },
    ];
    for (let i = 0; i < expenseDescs.length; i++) {
      const daysAgo = Math.floor(Math.random() * 90);
      const d = new Date(today);
      d.setDate(d.getDate() - daysAgo);
      await Expense.create({
        expense_category_id: expenseDescs[i].cat, amount: expenseDescs[i].amount,
        description: expenseDescs[i].desc, date: d.toISOString().split('T')[0],
        user_id: 1, payment_method: 'cash', status: 'approved',
      });
      await CashTransaction.create({
        type: 'out', amount: expenseDescs[i].amount, description: expenseDescs[i].desc,
        reference: `EXP-${i + 1}`, date: d.toISOString().split('T')[0], category: 'expense',
      });
    }
    console.log('✅ 20 Expenses seeded');

    // ============ SETTINGS ============
    await Setting.bulkCreate([
      { key: 'company_name', value: 'Hiilsan Business Solutions', group: 'company' },
      { key: 'company_address', value: 'Mogadishu, Somalia', group: 'company' },
      { key: 'company_phone', value: '+252 61 1000000', group: 'company' },
      { key: 'company_email', value: 'info@hiilsan.com', group: 'company' },
      { key: 'currency', value: 'USD', group: 'general' },
      { key: 'currency_symbol', value: '$', group: 'general' },
      { key: 'timezone', value: 'Africa/Mogadishu', group: 'general' },
      { key: 'tax_rate', value: '5', group: 'general' },
      { key: 'invoice_prefix', value: 'INV-', group: 'invoice' },
      { key: 'purchase_prefix', value: 'PO-', group: 'invoice' },
      { key: 'low_stock_threshold', value: '10', group: 'inventory' },
      { key: 'dark_mode', value: 'false', group: 'ui' },
    ]);
    console.log('✅ Settings seeded');

    // ============ SAMPLE NOTIFICATIONS ============
    await Notification.bulkCreate([
      { type: 'low_stock', title: 'Low Stock Alert', message: 'Screwdriver Set has only 20 units left', data: '{"product_id":37}' },
      { type: 'low_stock', title: 'Low Stock Alert', message: 'Hammer has only 25 units left', data: '{"product_id":36}' },
      { type: 'info', title: 'System Ready', message: 'Hiilsan Inventory System is fully set up and ready to use.' },
    ]);
    console.log('✅ Notifications seeded');

    // ============ UNITS ============
    const units = await Unit.bulkCreate([
      { name: 'Piece', short_name: 'pcs' },
      { name: 'Box', short_name: 'box' },
      { name: 'Carton', short_name: 'ctn' },
      { name: 'Kilogram', short_name: 'kg' },
      { name: 'Gram', short_name: 'g' },
      { name: 'Liter', short_name: 'L' },
      { name: 'Meter', short_name: 'm' },
      { name: 'Pack', short_name: 'pack' },
      { name: 'Dozen', short_name: 'dz' },
      { name: 'Bag', short_name: 'bag' },
      { name: 'Roll', short_name: 'roll' },
      { name: 'Set', short_name: 'set' },
      { name: 'Pair', short_name: 'pair' },
      { name: 'Bottle', short_name: 'btl' },
      { name: 'Can', short_name: 'can' },
    ]);
    console.log('✅ Units seeded');

    // ============ UNIT CONVERSIONS ============
    await UnitConversion.bulkCreate([
      { from_unit_id: 3, to_unit_id: 1, factor: 12 },   // 1 Carton = 12 Pieces
      { from_unit_id: 2, to_unit_id: 1, factor: 6 },    // 1 Box = 6 Pieces
      { from_unit_id: 9, to_unit_id: 1, factor: 12 },   // 1 Dozen = 12 Pieces
      { from_unit_id: 4, to_unit_id: 5, factor: 1000 },  // 1 KG = 1000 Grams
    ]);
    console.log('✅ Unit conversions seeded');

    // ============ BRANCHES ============
    await Branch.bulkCreate([
      { name: 'Main Branch', address: 'Bakara Market, Mogadishu', phone: '0611000001', email: 'main@hiilsan.com', manager: 'Super Admin', status: 'active' },
      { name: 'Hodan Branch', address: 'Hodan District, Mogadishu', phone: '0611000010', email: 'hodan@hiilsan.com', manager: 'Ahmed Ali', status: 'active' },
      { name: 'KM5 Branch', address: 'KM5 Road, Mogadishu', phone: '0611000011', email: 'km5@hiilsan.com', manager: 'Mohamed Nur', status: 'active' },
    ]);
    console.log('✅ Branches seeded');

    // ============ SHAREHOLDERS ============
    const sh1 = await Shareholder.create({ name: 'Abdullahi Hassan', phone: '0612000001', email: 'abdullahi@email.com', address: 'Mogadishu', share_percentage: 40, total_invested: 20000, total_withdrawn: 2000, status: 'active' });
    const sh2 = await Shareholder.create({ name: 'Maryan Abdi', phone: '0612000002', email: 'maryan@email.com', address: 'Mogadishu', share_percentage: 35, total_invested: 17500, total_withdrawn: 1500, status: 'active' });
    const sh3 = await Shareholder.create({ name: 'Ismail Yusuf', phone: '0612000003', email: 'ismail@email.com', address: 'Hargeisa', share_percentage: 25, total_invested: 12500, total_withdrawn: 1000, status: 'active' });

    await ShareholderTransaction.bulkCreate([
      { shareholder_id: sh1.id, type: 'investment', amount: 20000, method: 'bank', description: 'Initial capital', date: '2026-01-01', user_id: 1 },
      { shareholder_id: sh2.id, type: 'investment', amount: 17500, method: 'bank', description: 'Initial capital', date: '2026-01-01', user_id: 1 },
      { shareholder_id: sh3.id, type: 'investment', amount: 12500, method: 'bank', description: 'Initial capital', date: '2026-01-01', user_id: 1 },
      { shareholder_id: sh1.id, type: 'withdrawal', amount: 2000, method: 'cash', description: 'Monthly drawing', date: '2026-02-01', user_id: 1 },
      { shareholder_id: sh2.id, type: 'withdrawal', amount: 1500, method: 'cash', description: 'Monthly drawing', date: '2026-02-01', user_id: 1 },
      { shareholder_id: sh3.id, type: 'withdrawal', amount: 1000, method: 'cash', description: 'Monthly drawing', date: '2026-02-01', user_id: 1 },
    ]);
    console.log('✅ Shareholders & transactions seeded');

    // ============ ASSET CATEGORIES ============
    const assetCats = await AssetCategory.bulkCreate([
      { name: 'Vehicles', description: 'Company vehicles', depreciation_rate: 20 },
      { name: 'Furniture', description: 'Office and store furniture', depreciation_rate: 10 },
      { name: 'Equipment', description: 'Business equipment', depreciation_rate: 15 },
      { name: 'Electronics', description: 'Computers and electronics', depreciation_rate: 25 },
      { name: 'Building', description: 'Company buildings', depreciation_rate: 5 },
    ]);
    console.log('✅ Asset categories seeded');

    // ============ FIXED ASSETS ============
    await FixedAsset.bulkCreate([
      { name: 'Delivery Van - Toyota HiAce', asset_category_id: 1, purchase_date: '2025-06-01', purchase_cost: 15000, useful_life_years: 8, salvage_value: 3000, accumulated_depreciation: 1500, current_value: 13500, location: 'Main Branch', serial_number: 'VEH-001' },
      { name: 'Office Desk Set (5 units)', asset_category_id: 2, purchase_date: '2025-01-15', purchase_cost: 2000, useful_life_years: 10, salvage_value: 200, accumulated_depreciation: 180, current_value: 1820, location: 'Main Office' },
      { name: 'POS Terminal System', asset_category_id: 3, purchase_date: '2025-03-01', purchase_cost: 3500, useful_life_years: 5, salvage_value: 500, accumulated_depreciation: 600, current_value: 2900, location: 'Main Branch', serial_number: 'POS-001' },
      { name: 'Laptop - Dell Latitude', asset_category_id: 4, purchase_date: '2025-02-10', purchase_cost: 800, useful_life_years: 4, salvage_value: 100, accumulated_depreciation: 175, current_value: 625, location: 'Office', serial_number: 'LAP-001' },
      { name: 'Display Shelving (10 units)', asset_category_id: 2, purchase_date: '2025-01-01', purchase_cost: 3000, useful_life_years: 10, salvage_value: 300, accumulated_depreciation: 270, current_value: 2730, location: 'Store' },
      { name: 'Security Camera System', asset_category_id: 3, purchase_date: '2025-04-01', purchase_cost: 1200, useful_life_years: 5, salvage_value: 100, accumulated_depreciation: 220, current_value: 980, location: 'All Branches', serial_number: 'SEC-001' },
    ]);
    console.log('✅ Fixed assets seeded');

    // ============ OTHER INCOME ============
    await OtherIncome.bulkCreate([
      { description: 'Delivery charge - wholesale order', amount: 50, category: 'Service Income', date: '2026-03-15', payment_method: 'cash', user_id: 1 },
      { description: 'Commission from partner store', amount: 200, category: 'Commission', date: '2026-03-20', payment_method: 'bank', user_id: 1 },
      { description: 'Scrap material sold', amount: 75, category: 'Miscellaneous', date: '2026-04-01', payment_method: 'cash', user_id: 1 },
      { description: 'Training workshop fee', amount: 150, category: 'Service Income', date: '2026-04-05', payment_method: 'bank', user_id: 1 },
    ]);
    console.log('✅ Other income seeded');

    // ============ STOCK MOVEMENTS (for existing products) ============
    for (const p of productData) {
      const product = await Product.findOne({ where: { sku: p.sku } });
      if (product) {
        await StockMovement.create({
          product_id: product.id, type: 'opening',
          qty_in: p.stock_qty, qty_out: 0, balance: p.stock_qty,
          reference: 'OPENING', user_id: 1, notes: 'Opening stock balance',
          date: '2026-01-01',
        });
      }
    }
    console.log('✅ Stock movements seeded');

    console.log('\n🎉 All seed data created successfully!');
    console.log('📧 Login: admin@hiilsan.com / password123');
    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding error:', error);
    process.exit(1);
  }
};

seed();
