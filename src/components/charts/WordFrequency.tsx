import React, { useState } from 'react';
import { Search, MessageSquareQuote } from 'lucide-react';

interface WordFrequencyProps {
  texts: string[];
}

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are', 'aren',
  'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'doing', 'down', 'during', 'each', 'few', 'for', 'from',
  'further', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'herself', 'him', 'himself',
  'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'me', 'more', 'most',
  'my', 'myself', 'no', 'nor', 'not', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'ought',
  'our', 'ours', 'ourselves', 'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such',
  'than', 'that', 'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they',
  'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were',
  'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'with', 'would', 'you', 'your',
]);

export const WordFrequency: React.FC<WordFrequencyProps> = ({ texts }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterWord, setFilterWord] = useState<string | null>(null);

  const validTexts = texts.filter((t) => t && t.trim().length > 0);

  if (validTexts.length === 0) {
    return <div className="py-8 text-center text-sm text-slate-400">No written answers yet</div>;
  }

  // Count words
  const wordCounts: Record<string, number> = {};
  validTexts.forEach((text) => {
    const tokens = text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/);

    tokens.forEach((token) => {
      const clean = token.trim();
      if (clean.length > 2 && !STOP_WORDS.has(clean)) {
        wordCounts[clean] = (wordCounts[clean] || 0) + 1;
      }
    });
  });

  const topWords = Object.entries(wordCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  // Filtered comments
  const filteredComments = validTexts.filter((c) => {
    const matchesSearch = searchQuery === '' || c.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesWord = filterWord === null || c.toLowerCase().includes(filterWord.toLowerCase());
    return matchesSearch && matchesWord;
  });

  return (
    <div className="space-y-4 pt-2">
      {/* Top Keywords Cloud (Zero-pill discipline: quiet text buttons with count) */}
      {topWords.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-600">Frequent Topics & Words</span>
            {filterWord && (
              <button
                onClick={() => setFilterWord(null)}
                className="text-xs text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
              >
                Clear filter ({filterWord})
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {topWords.map(([word, count]) => {
              const isSelected = filterWord === word;
              return (
                <button
                  key={word}
                  onClick={() => setFilterWord(isSelected ? null : word)}
                  className={`text-xs px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span className="capitalize font-medium">{word}</span>
                  <span
                    className={`text-[10px] font-mono ${
                      isSelected ? 'text-indigo-200' : 'text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Search Comments */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search within text responses..."
          className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
        />
      </div>

      {/* Responses Feed */}
      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
        {filteredComments.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">No matching feedback found</p>
        ) : (
          filteredComments.map((text, idx) => (
            <div
              key={idx}
              className="p-2.5 bg-slate-50 rounded-lg border border-slate-100 text-xs text-slate-700 flex gap-2.5 items-start"
            >
              <MessageSquareQuote className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{text}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
