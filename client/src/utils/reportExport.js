import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import toast from 'react-hot-toast';

export function exportToExcel(columns, data, filename) {
  let csvContent = "";
  
  // Headers
  csvContent += columns.map(c => `"${c.header}"`).join(",") + "\n";
  
  // Body
  data.forEach(row => {
    if (row.isGroupHeader) {
      csvContent += `"${row.title}",` + columns.slice(1).map(() => '""').join(",") + "\n";
    } else if (row.isSubtotal) {
      csvContent += `"${row.title || 'Total'} :",` + columns.slice(1).map(c => c.isNumeric ? `"${row[c.key] || ''}"` : '""').join(",") + "\n";
    } else if (row.isGrandTotal) {
      csvContent += `"Grand Total",` + columns.slice(1).map(c => c.isNumeric ? `"${row[c.key] || ''}"` : '""').join(",") + "\n";
    } else {
      csvContent += columns.map(c => `"${row[c.key] !== undefined && row[c.key] !== null ? String(row[c.key]).replace(/"/g, '""') : ''}"`).join(",") + "\n";
    }
  });

  const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' }); // Added BOM for Excel UTF-8 support
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${filename}.csv`);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  setTimeout(() => URL.revokeObjectURL(url), 100);
  toast.success('Excel (CSV) exported successfully');
}

export function exportToPDF(title, columns, data, dateRange, companyName = 'Hiilsan Inventory Company') {
  const doc = new jsPDF('l', 'pt', 'a4'); // Landscape for better table fit
  
  // Branding Header
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text(companyName, 40, 40);
  
  doc.setFontSize(12);
  doc.setFont("helvetica", "normal");
  doc.text(title, 40, 60);
  
  if (dateRange) {
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(dateRange, 40, 75);
  }

  // Map data to rows handling grouping
  const rows = [];
  data.forEach(row => {
    if (row.isGroupHeader) {
      rows.push([{ content: row.title, colSpan: columns.length, styles: { fontStyle: 'bold', fillColor: [243, 244, 246], textColor: [0,0,0] } }]);
    } else if (row.isSubtotal) {
      const subRow = columns.map((c, i) => {
        if (i === 0) return { content: row.title || 'Total', styles: { fontStyle: 'bold' } };
        return { content: c.isNumeric && row[c.key] !== undefined ? String(row[c.key]) : '', styles: { fontStyle: 'bold', halign: c.isNumeric ? 'right' : 'left' } };
      });
      rows.push(subRow);
    } else if (row.isGrandTotal) {
      const grandRow = columns.map((c, i) => {
        if (i === 0) return { content: 'Grand Total', styles: { fontStyle: 'bold' } };
        return { content: c.isNumeric && row[c.key] !== undefined ? String(row[c.key]) : '', styles: { fontStyle: 'bold', halign: c.isNumeric ? 'right' : 'left' } };
      });
      rows.push(grandRow);
    } else {
      rows.push(columns.map(c => {
        return { 
          content: row[c.key] !== undefined && row[c.key] !== null ? String(row[c.key]) : '', 
          styles: { halign: c.isNumeric ? 'right' : 'left' } 
        };
      }));
    }
  });

  autoTable(doc, {
    startY: 90,
    head: [columns.map(c => ({ content: c.header, styles: { halign: c.isNumeric ? 'right' : 'left' } }))],
    body: rows,
    theme: 'plain',
    styles: { fontSize: 8, cellPadding: 4, lineColor: [229, 231, 235], lineWidth: 0.5 },
    headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold', lineWidth: { bottom: 1 }, lineColor: [0,0,0] },
    footStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold', lineWidth: { top: 1 }, lineColor: [0,0,0] }
  });

  doc.save(`${title.toLowerCase().replace(/ /g, '_')}.pdf`);
  toast.success('PDF exported successfully');
}
