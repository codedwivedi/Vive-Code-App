import React, { useState } from 'react';
import { FormDefinition, FormResponse, FormField } from '../../types';
import { GitFork, Sliders, ArrowRight, Grid3X3 } from 'lucide-react';

interface CorrelationMatrixProps {
  form: FormDefinition;
  responses: FormResponse[];
}

export const CorrelationMatrix: React.FC<CorrelationMatrixProps> = ({ form, responses }) => {
  // Eligible categorical fields (choice, bubble, rating, or text with options/few distinct values)
  const eligibleFields = form.fields.filter(
    (f) =>
      f.type === 'single-choice' ||
      f.type === 'multi-choice' ||
      f.type === 'bubble-select' ||
      f.type === 'rating' ||
      f.type === 'text'
  );

  // Field X (Rows) and Field Y (Columns)
  const [fieldXId, setFieldXId] = useState<string>(eligibleFields[0]?.id || '');
  const [fieldYId, setFieldYId] = useState<string>(
    eligibleFields[1]?.id || eligibleFields[0]?.id || ''
  );
  const [hoveredCell, setHoveredCell] = useState<{ xVal: string; yVal: string; count: number } | null>(
    null
  );

  if (eligibleFields.length < 2) {
    return (
      <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl text-center text-xs text-slate-500">
        Requires at least 2 questions to generate a cross-tabulation correlation heatmap.
      </div>
    );
  }

  const fieldX = eligibleFields.find((f) => f.id === fieldXId) || eligibleFields[0];
  const fieldY = eligibleFields.find((f) => f.id === fieldYId) || eligibleFields[1];

  // Collect distinct values for X
  const getDistinctValues = (field: FormField): string[] => {
    const set = new Set<string>();
    if (field.options) {
      field.options.forEach((opt) => set.add(opt));
    }
    responses.forEach((r) => {
      const val = r.answers[field.id];
      if (val !== undefined && val !== null && val !== '') {
        if (Array.isArray(val)) {
          val.forEach((item) => set.add(String(item)));
        } else {
          set.add(String(val));
        }
      }
    });
    return Array.from(set).filter(Boolean).slice(0, 10); // cap for display
  };

  const xValues = getDistinctValues(fieldX);
  const yValues = getDistinctValues(fieldY);

  // Compute intersection matrix
  // rows: xValues, cols: yValues
  const matrix: Record<string, Record<string, number>> = {};
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};

  xValues.forEach((x) => {
    matrix[x] = {};
    rowTotals[x] = 0;
    yValues.forEach((y) => {
      matrix[x][y] = 0;
      colTotals[y] = 0;
    });
  });

  responses.forEach((r) => {
    const rawX = r.answers[fieldX.id];
    const rawY = r.answers[fieldY.id];

    if (rawX !== undefined && rawX !== null && rawY !== undefined && rawY !== null) {
      const xList = Array.isArray(rawX) ? rawX.map(String) : [String(rawX)];
      const yList = Array.isArray(rawY) ? rawY.map(String) : [String(rawY)];

      xList.forEach((xv) => {
        if (matrix[xv]) {
          yList.forEach((yv) => {
            if (matrix[xv][yv] !== undefined) {
              matrix[xv][yv] += 1;
              rowTotals[xv] = (rowTotals[xv] || 0) + 1;
              colTotals[yv] = (colTotals[yv] || 0) + 1;
            }
          });
        }
      });
    }
  });

  let maxCell = 1;
  xValues.forEach((x) => {
    yValues.forEach((y) => {
      if (matrix[x][y] > maxCell) {
        maxCell = matrix[x][y];
      }
    });
  });

  const getCellShade = (count: number) => {
    if (count === 0) return 'bg-slate-50 text-slate-400 border-slate-100 hover:bg-slate-100';
    const ratio = count / maxCell;
    if (ratio > 0.7) return 'bg-indigo-600 text-white border-indigo-700 shadow-2xs hover:bg-indigo-700';
    if (ratio > 0.4) return 'bg-indigo-500 text-white border-indigo-600 hover:bg-indigo-600';
    if (ratio > 0.2) return 'bg-indigo-300 text-indigo-950 border-indigo-400 hover:bg-indigo-400';
    return 'bg-indigo-100 text-indigo-900 border-indigo-200 hover:bg-indigo-200';
  };

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-6 space-y-6 shadow-xs">
      {/* Header & Axis Selectors */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Grid3X3 className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              Cross-Question Correlation Heatmap
            </h4>
            <p className="text-xs text-slate-500">
              2D cross-tabulation matrix mapping answer intersections between any two fields
            </p>
          </div>
        </div>

        {/* Axis Selectors */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            <span className="text-slate-400 font-semibold uppercase text-[10px]">Row (Y):</span>
            <select
              value={fieldXId}
              onChange={(e) => setFieldXId(e.target.value)}
              className="bg-transparent font-medium text-slate-800 focus:outline-none cursor-pointer max-w-[140px] truncate"
            >
              {eligibleFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <span className="text-slate-400 font-bold">×</span>

          <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            <span className="text-slate-400 font-semibold uppercase text-[10px]">Col (X):</span>
            <select
              value={fieldYId}
              onChange={(e) => setFieldYId(e.target.value)}
              className="bg-transparent font-medium text-slate-800 focus:outline-none cursor-pointer max-w-[140px] truncate"
            >
              {eligibleFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2D Heatmap Grid Table */}
      <div className="overflow-x-auto pb-2">
        <table className="w-full text-xs text-left border-collapse min-w-[560px]">
          <thead>
            <tr>
              <th className="p-2.5 bg-slate-50 border border-slate-200 text-slate-400 uppercase font-semibold text-[10px] w-36">
                {fieldX.label} ↓ \ {fieldY.label} →
              </th>
              {yValues.map((y) => (
                <th
                  key={y}
                  className="p-2.5 bg-slate-50 border border-slate-200 text-center font-bold text-slate-700 min-w-[80px]"
                  title={y}
                >
                  <span className="truncate block max-w-[100px] mx-auto">{y}</span>
                </th>
              ))}
              <th className="p-2.5 bg-slate-100/80 border border-slate-200 text-center font-bold text-slate-600 text-[11px] w-20">
                Row Total
              </th>
            </tr>
          </thead>
          <tbody>
            {xValues.map((x) => (
              <tr key={x}>
                {/* Row Header */}
                <td className="p-2.5 font-semibold text-slate-800 border border-slate-200 bg-slate-50/50">
                  <span className="truncate block max-w-[140px]" title={x}>
                    {x}
                  </span>
                </td>

                {/* Cells */}
                {yValues.map((y) => {
                  const count = matrix[x]?.[y] || 0;
                  const isHovered =
                    hoveredCell?.xVal === x && hoveredCell?.yVal === y;

                  return (
                    <td
                      key={y}
                      onMouseEnter={() =>
                        setHoveredCell({ xVal: x, yVal: y, count })
                      }
                      onMouseLeave={() => setHoveredCell(null)}
                      className={`p-2.5 text-center font-mono font-bold border transition-all cursor-pointer select-none ${getCellShade(
                        count
                      )} ${isHovered ? 'ring-2 ring-indigo-500 scale-105 z-10' : ''}`}
                      title={`${x} + ${y}: ${count} matches`}
                    >
                      <div>{count}</div>
                    </td>
                  );
                })}

                {/* Row Marginal Total */}
                <td className="p-2.5 text-center font-mono font-bold text-slate-700 bg-slate-100/60 border border-slate-200">
                  {rowTotals[x] || 0}
                </td>
              </tr>
            ))}

            {/* Column Marginal Totals Row */}
            <tr className="bg-slate-100/80 font-bold border-t-2 border-slate-300">
              <td className="p-2.5 text-slate-600 uppercase text-[10px] tracking-wider border border-slate-200">
                Col Totals:
              </td>
              {yValues.map((y) => (
                <td
                  key={y}
                  className="p-2.5 text-center font-mono text-slate-700 border border-slate-200"
                >
                  {colTotals[y] || 0}
                </td>
              ))}
              <td className="p-2.5 text-center font-mono text-slate-900 border border-slate-200">
                {Object.values(rowTotals).reduce((a, b) => a + b, 0)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Heatmap Footer Legend */}
      <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs border-t border-slate-100">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400 text-[11px] uppercase font-semibold mr-1">Co-occurrence:</span>
          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-400 font-mono text-[10px]">
            0
          </span>
          <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-mono text-[10px]">
            Low
          </span>
          <span className="px-2 py-0.5 rounded bg-indigo-300 text-indigo-950 font-mono text-[10px]">
            Medium
          </span>
          <span className="px-2 py-0.5 rounded bg-indigo-500 text-white font-mono text-[10px]">
            High
          </span>
          <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-mono text-[10px]">
            Dominant
          </span>
        </div>

        {hoveredCell && (
          <div className="text-xs text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            Intersection: <strong className="text-indigo-700">{hoveredCell.xVal}</strong> +{' '}
            <strong className="text-indigo-700">{hoveredCell.yVal}</strong> →{' '}
            <span className="font-mono font-bold text-slate-900">{hoveredCell.count}</span> occurrences
          </div>
        )}
      </div>
    </div>
  );
};
