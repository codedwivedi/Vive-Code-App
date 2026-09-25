import React from 'react';
import { Star, Smile, Meh, Frown } from 'lucide-react';

interface RatingBreakdownProps {
  ratings: number[];
  maxRating?: number;
}

export const RatingBreakdown: React.FC<RatingBreakdownProps> = ({ ratings, maxRating = 5 }) => {
  if (ratings.length === 0) {
    return <div className="py-8 text-center text-sm text-slate-400">No rating responses yet</div>;
  }

  const count = ratings.length;
  const sum = ratings.reduce((a, b) => a + b, 0);
  const average = (sum / count).toFixed(1);

  // Frequency per star
  const starCounts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  ratings.forEach((r) => {
    const rounded = Math.min(Math.max(Math.round(r), 1), 5);
    starCounts[rounded] = (starCounts[rounded] || 0) + 1;
  });

  // Sentiment categories
  const positive = (starCounts[5] || 0) + (starCounts[4] || 0);
  const neutral = starCounts[3] || 0;
  const negative = (starCounts[2] || 0) + (starCounts[1] || 0);

  const posPct = Math.round((positive / count) * 100);
  const neuPct = Math.round((neutral / count) * 100);
  const negPct = Math.round((negative / count) * 100);

  return (
    <div className="space-y-6 pt-2">
      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Average Score */}
        <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-100 flex items-center gap-4">
          <div className="text-center shrink-0">
            <span className="text-4xl font-extrabold text-slate-900 tracking-tight font-mono">
              {average}
            </span>
            <span className="text-xs text-slate-400 block font-medium">out of {maxRating}</span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1 text-amber-400">
              {[1, 2, 3, 4, 5].map((s) => {
                const filled = s <= Math.round(Number(average));
                return (
                  <Star
                    key={s}
                    className={`w-4 h-4 ${
                      filled ? 'fill-amber-400 text-amber-400' : 'text-slate-200 fill-slate-100'
                    }`}
                  />
                );
              })}
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Based on {count} {count === 1 ? 'response' : 'responses'}
            </p>
          </div>
        </div>

        {/* Sentiment breakdown */}
        <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-100 flex flex-col justify-center gap-2">
          <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
            Sentiment Mood
          </span>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-white rounded-lg p-2 border border-slate-100 shadow-2xs">
              <div className="flex items-center justify-center gap-1 text-emerald-600 mb-0.5">
                <Smile className="w-3.5 h-3.5" />
                <span className="text-xs font-bold font-mono">{posPct}%</span>
              </div>
              <span className="text-[10px] text-slate-500 block">Happy</span>
            </div>

            <div className="bg-white rounded-lg p-2 border border-slate-100 shadow-2xs">
              <div className="flex items-center justify-center gap-1 text-amber-600 mb-0.5">
                <Meh className="w-3.5 h-3.5" />
                <span className="text-xs font-bold font-mono">{neuPct}%</span>
              </div>
              <span className="text-[10px] text-slate-500 block">Neutral</span>
            </div>

            <div className="bg-white rounded-lg p-2 border border-slate-100 shadow-2xs">
              <div className="flex items-center justify-center gap-1 text-rose-600 mb-0.5">
                <Frown className="w-3.5 h-3.5" />
                <span className="text-xs font-bold font-mono">{negPct}%</span>
              </div>
              <span className="text-[10px] text-slate-500 block">Needs Care</span>
            </div>
          </div>
        </div>
      </div>

      {/* 5-to-1 Star Distribution Bars */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-slate-600">Star Rating Breakdown</span>
        {[5, 4, 3, 2, 1].map((star) => {
          const starCount = starCounts[star] || 0;
          const pct = Math.round((starCount / count) * 100);

          return (
            <div key={star} className="flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1 w-14 shrink-0 font-medium text-slate-600">
                <span>{star}</span>
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              </div>

              <div className="flex-1 h-3 bg-slate-100 rounded-md overflow-hidden relative">
                <div
                  className="h-full rounded-md bg-amber-400 transition-all duration-500 ease-out"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="w-16 text-right shrink-0 font-mono text-slate-500 text-[11px]">
                {starCount} ({pct}%)
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
