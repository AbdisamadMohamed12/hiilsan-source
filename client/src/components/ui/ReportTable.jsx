import { formatCurrency } from '../../utils/helpers';
import { useNavigate } from 'react-router-dom';

export default function ReportTable({ columns, data, emptyMessage = "No data found for this report." }) {
  const navigate = useNavigate();

  const handleRowClick = (row, col) => {
    // If the column specifies a drillDown URL generator and it's a normal row
    if (col.drillDown && !row.isGroupHeader && !row.isSubtotal && !row.isGrandTotal) {
      const url = col.drillDown(row);
      if (url) navigate(url);
    }
  };

  return (
    <div className="w-full">
      <table className="qb-table print-table">
        <thead>
          <tr>
            {columns.map((col, idx) => (
              <th 
                key={idx} 
                className={`${col.isNumeric ? 'text-right' : 'text-left'} ${col.width || ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="text-center py-8 text-dark-400 italic">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, rIdx) => {
              if (row.isGroupHeader) {
                return (
                  <tr key={`gh-${rIdx}`} className="group-header">
                    <td colSpan={columns.length}>{row.title}</td>
                  </tr>
                );
              }

              if (row.isSubtotal) {
                return (
                  <tr key={`st-${rIdx}`} className="subtotal-row">
                    {columns.map((col, cIdx) => (
                      <td key={cIdx} className={col.isNumeric ? 'num' : ''}>
                        {cIdx === 0 ? (row.title || 'Total') : (col.isNumeric && row[col.key] !== undefined ? formatCurrency(row[col.key]) : '')}
                      </td>
                    ))}
                  </tr>
                );
              }

              if (row.isGrandTotal) {
                return (
                  <tr key={`gt-${rIdx}`} className="total-row">
                    {columns.map((col, cIdx) => (
                      <td key={cIdx} className={col.isNumeric ? 'num' : ''}>
                        {cIdx === 0 ? 'TOTAL' : (col.isNumeric && row[col.key] !== undefined ? formatCurrency(row[col.key]) : '')}
                      </td>
                    ))}
                  </tr>
                );
              }

              // Normal row
              return (
                <tr key={`r-${rIdx}`}>
                  {columns.map((col, cIdx) => {
                    const val = row[col.key];
                    const isLink = !!col.drillDown;
                    return (
                      <td 
                        key={cIdx} 
                        className={`${col.isNumeric ? 'num' : ''} ${isLink ? 'text-primary-600 hover:text-primary-800 hover:underline cursor-pointer font-medium' : ''}`}
                        onClick={() => handleRowClick(row, col)}
                      >
                        {col.render ? col.render(row) : (col.isNumeric && val !== undefined && val !== null ? formatCurrency(val) : (val || ''))}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
