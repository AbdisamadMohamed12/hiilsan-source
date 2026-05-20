import { Download, FileText, Printer, Filter } from 'lucide-react';
import { Button } from './index';

export default function ReportLayout({ 
  title, 
  companyName = "Hiilsan Inventory Company",
  dateRange,
  loading,
  onPDF,
  onCSV,
  onPrint,
  onRunReport,
  filters,
  children 
}) {
  return (
    <div className="space-y-4 animate-fadeIn max-w-[1200px] mx-auto pb-10">
      
      {/* TOP FILTER BAR */}
      <div className="bg-white border border-dark-200 rounded-lg p-4 shadow-sm no-print">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3 flex-1">
            <div className="flex items-center gap-2 text-dark-500 font-medium mb-1 w-full text-sm">
              <Filter size={16} /> Filters
            </div>
            {filters}
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <Button onClick={onRunReport} loading={loading} className="px-6">
              Run Report
            </Button>
          </div>
        </div>
      </div>

      {/* ACTION BAR (Export/Print) */}
      <div className="flex justify-end gap-2 no-print">
        {onCSV && <Button icon={Download} variant="secondary" onClick={onCSV} disabled={loading} size="sm">Excel</Button>}
        {onPDF && <Button icon={FileText} variant="secondary" onClick={onPDF} disabled={loading} size="sm">PDF</Button>}
        {onPrint && <Button icon={Printer} variant="secondary" onClick={onPrint} disabled={loading} size="sm">Print</Button>}
      </div>

      {/* REPORT CONTENT AREA (Printable) */}
      <div className="bg-white border border-dark-200 rounded-none md:rounded-lg shadow-sm p-0 md:p-8 print-report-container overflow-hidden">
        
        {/* Report Header */}
        <div className="text-center mb-6 pb-6 border-b border-dark-200">
          <h1 className="text-xl font-bold text-dark-900 uppercase tracking-widest">{companyName}</h1>
          <h2 className="text-2xl font-light text-dark-700 mt-1">{title}</h2>
          {dateRange && <p className="text-sm text-dark-500 mt-2 font-medium">{dateRange}</p>}
        </div>

        {/* Report Body (Tables, Summary rows, etc.) */}
        <div className="w-full overflow-x-auto">
          {children}
        </div>
        
        {/* Report Footer */}
        <div className="mt-12 text-center text-xs text-dark-400 no-print">
          Generated on {new Date().toLocaleString()} by {companyName}
        </div>
      </div>
      
    </div>
  );
}
