import React from 'react';
import api from '../../services/api';
import { Button, Card } from '../ui';
import { formatCurrency, formatDate } from '../../utils/helpers';

export default function SaleSuccessModal({ sale, onClose, onNewSale }) {
  if (!sale) return null;
  const [copies, setCopies] = React.useState(1);
  const [printerSize, setPrinterSize] = React.useState('58mm');
  const [showLogo, setShowLogo] = React.useState(true);

  const handlePreview = async () => {
    try {
      const url = `/api/receipts/${sale.id}/preview`;
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      if (!w) alert('Popup blocked — allow popups to preview receipt');
    } catch (e) {
      alert('Failed to open preview');
    }
  };

  const handlePrint = async () => {
    try {
      const res = await api.post('/receipts/print', { sale_id: sale.id, copies, printer_size: printerSize, is_original: true, show_logo: showLogo, include_qr: true });
      if (res.data?.html) {
        const w = window.open('', '_blank');
        w.document.write(res.data.html);
        w.document.close();
        w.focus();
        w.print();
        // leave window open so user can save as PDF if needed
      } else {
        alert('Print ready but no HTML returned');
      }
    } catch (e) { alert('Failed to print receipt'); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <Card className="w-full max-w-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">✅ Sale Completed Successfully</h3>
          <div className="text-right text-sm text-gray-500">{formatDate(sale.sale_date)} {new Date(sale.createdAt).toLocaleTimeString()}</div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-gray-500">Sale Number</div>
            <div className="font-medium">{sale.id}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Invoice</div>
            <div className="font-medium">{sale.invoice_no}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Customer</div>
            <div className="font-medium">{sale.customer?.name || 'Walk-in'}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Cashier</div>
            <div className="font-medium">{sale.user_id || 'POS'}</div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-gray-500">Total Amount</div>
            <div className="font-bold text-xl">{formatCurrency(sale.total)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Amount Paid</div>
            <div className="font-bold text-xl">{formatCurrency(sale.paid)}</div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 items-center">
          <div>
            <label className="text-xs">Copies</label>
            <input type="number" min="1" value={copies} onChange={(e)=>setCopies(Number(e.target.value)||1)} className="w-full rounded-md border px-2 py-1" />
          </div>
          <div>
            <label className="text-xs">Receipt Size</label>
            <select value={printerSize} onChange={(e)=>setPrinterSize(e.target.value)} className="w-full rounded-md border px-2 py-1">
              <option value="58mm">58mm</option>
              <option value="80mm">80mm</option>
            </select>
          </div>
          <div className="flex items-end">
            <label className="text-xs inline-flex items-center gap-2"><input type="checkbox" checked={showLogo} onChange={(e)=>setShowLogo(e.target.checked)} /> Show logo</label>
          </div>
        </div>

        <div className="mt-6 flex justify-between">
          <div className="flex gap-2">
            <Button variant="primary" onClick={handlePrint}>Print Receipt</Button>
            <Button variant="secondary" onClick={handlePreview}>Preview Receipt</Button>
          </div>
          <div className="flex gap-2">
            <Button variant="primary" onClick={() => { onNewSale(); }}>New Sale</Button>
            <Button variant="secondary" onClick={onClose}>Close</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
