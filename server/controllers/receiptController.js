const { Sale, SaleItem, Customer, ReceiptPrint, sequelize } = require('../models');

const todayDateTime = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

const renderReceiptHtml = (sale, opts = {}) => {
  const { printer_size = '58mm', show_logo = true, include_qr = true } = opts;
  const shopName = process.env.COMPANY_NAME || 'Talexx';
  const address = process.env.COMPANY_ADDRESS || 'Talex, Mogadishu';
  const phone = process.env.COMPANY_PHONE || '17049800';
  const logo = process.env.COMPANY_LOGO || '';
  const qrData = encodeURIComponent(`Invoice:${sale.invoice_no} Amount:${sale.total}`);
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${qrData}`;

  const itemsHtml = (sale.items || []).map(i => `
    <tr>
      <td style="text-align:left">${i.product_name}</td>
      <td style="text-align:center">${i.qty}</td>
      <td style="text-align:right">${Number(i.price).toFixed(2)}</td>
      <td style="text-align:right">${Number(i.total).toFixed(2)}</td>
    </tr>`).join('');

  // Width in mm
  const width = printer_size === '80mm' ? '80mm' : '58mm';

  const html = `<!doctype html>
  <html>
  <head><meta charset="utf-8"><title>Receipt ${sale.invoice_no}</title>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    body { font-family: 'Courier New', monospace; margin:0; padding:0; }
    .ticket { width: ${width}; max-width: ${width}; margin: 0 auto; padding:8px; color:#000; }
    .center { text-align:center }
    .bold { font-weight:700 }
    .muted { color:#444; font-size:12px }
    h1 { font-size:18px; margin:6px 0 }
    .ref { font-size:20px; letter-spacing:1px; margin:6px 0 }
    table { width:100%; border-collapse:collapse; margin-top:6px }
    td { padding:4px 0; font-size:12px }
    .sep { border-top:1px dashed #000; margin:6px 0 }
    .total { font-size:16px; font-weight:700 }
    .small { font-size:11px }
    .qr { margin:10px auto; display:block }
    @media print { body { margin:0 } .ticket { box-shadow:none } }
  </style>
  </head>
  <body>
    <div class="ticket">
      <div class="center">
        ${show_logo && logo ? `<img src="${logo}" style="max-height:60px;display:block;margin:0 auto 6px"/>` : ''}
        <div class="bold" style="font-size:16px">${shopName}</div>
        <div class="muted">${address}</div>
        <div class="muted">Tel: ${phone}</div>
        <div class="ref bold">Ref:${sale.invoice_no}</div>
      </div>

      <div style="margin-top:6px">
        <div class="small">Date: ${sale.sale_date} ${sale.createdAt ? new Date(sale.createdAt).toLocaleTimeString() : ''}</div>
        <div class="small">Cashier: ${sale.user_id || 'POS'}</div>
        <div class="small">Customer: ${sale.customer?.name || 'Walking Customer'}</div>
      </div>

      <div class="sep"></div>

      <table>
        <thead>
          <tr><td style="text-align:left">Item Name</td><td style="text-align:center">Qty</td><td style="text-align:right">Rate</td><td style="text-align:right">Amount</td></tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div class="sep"></div>

      <div style="text-align:right">
        <div>VAT ${Number(sale.tax || 0).toFixed(2)}</div>
        <div class="total">Grand Total ${Number(sale.total || 0).toFixed(2)}</div>
      </div>

      <div class="sep"></div>
      <div class="center small">Mahadsanid!</div>

      ${include_qr ? `<div class="center"><img class="qr" src="${qrUrl}" alt="QR" width="120" height="120"/></div>` : ''}

      <div class="sep"></div>
      <div class="center small">Thank you! | Powered by www.yooltech.com</div>
    </div>
  </body>
  </html>`;

  return html;
};

exports.preview = async (req, res) => {
  try {
    const sale = await Sale.findByPk(req.params.id, { include: [{ model: SaleItem, as: 'items' }, { model: Customer, as: 'customer' }] });
    if (!sale) return res.status(404).json({ message: 'Sale not found' });
    const html = renderReceiptHtml(sale);
    res.send(html);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

exports.print = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { sale_id, copies = 1, printer_size = '58mm', is_original = true, notes, show_logo = true, include_qr = true } = req.body;
    const sale = await Sale.findByPk(sale_id, { include: [{ model: SaleItem, as: 'items' }, { model: Customer, as: 'customer' }] });
    if (!sale) { await t.rollback(); return res.status(404).json({ message: 'Sale not found' }); }

    // Create print log
    const print = await ReceiptPrint.create({ sale_id: sale.id, user_id: req.user?.id || null, copies: copies || 1, printer_size, is_original: !!is_original, notes }, { transaction: t });

    await t.commit();
    
    const html = renderReceiptHtml(sale, { printer_size, show_logo: !!show_logo, include_qr: !!include_qr });

    // In a real environment we'd send to a server-side printer driver or push to WebSocket to a local print agent.
    // For now return HTML and the print log id so client can trigger client-side printing and call mark endpoint if needed.
    res.json({ message: 'Print ready', print_id: print.id, html });
  } catch (err) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};

exports.history = async (req, res) => {
  try {
    const saleId = req.params.id;
    const rows = await ReceiptPrint.findAll({ where: { sale_id: saleId }, order: [['printed_at','DESC']] });
    res.json({ data: rows });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err.message }); }
};

module.exports = exports;
