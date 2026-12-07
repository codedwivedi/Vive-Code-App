import { FormDefinition, FormField, FormResponse, MergedFieldGroup, FieldOptionMergeRule } from '../types';

/**
 * Extracts all unique values ever submitted or defined for a field,
 * including options that were subsequently removed from the form definition!
 */
export function getAllFieldValues(
  field: FormField,
  responses: FormResponse[]
): { value: string; count: number; isCurrentOption: boolean }[] {
  const counts: Record<string, number> = {};
  const currentOptionsSet = new Set(field.options || []);

  // Initialize with current options so they appear even if count is 0
  if (field.options) {
    field.options.forEach((opt) => {
      counts[opt] = 0;
    });
  }

  // Count occurrences from actual historical responses
  responses.forEach((r) => {
    const raw = r.answers[field.id];
    if (raw !== undefined && raw !== null && raw !== '') {
      const items = Array.isArray(raw) ? raw : [raw];
      items.forEach((item) => {
        const str = String(item).trim();
        if (str) {
          counts[str] = (counts[str] || 0) + 1;
        }
      });
    }
  });

  return Object.entries(counts).map(([value, count]) => ({
    value,
    count,
    isCurrentOption: currentOptionsSet.has(value),
  })).sort((a, b) => b.count - a.count);
}

/**
 * Applies option merge rules to an array of answers for a given field or combined field.
 */
export function applyOptionMergeRules(
  answers: any[],
  fieldId: string,
  rules: FieldOptionMergeRule[]
): any[] {
  const relevantRules = rules.filter((r) => r.fieldId === fieldId);
  if (relevantRules.length === 0) return answers;

  // Build lookup mapping: lowercase sourceValue -> targetLabel
  const mapping: Record<string, string> = {};
  relevantRules.forEach((rule) => {
    rule.sourceValues.forEach((sourceVal) => {
      mapping[sourceVal.trim().toLowerCase()] = rule.targetLabel;
    });
  });

  return answers.map((ans) => {
    if (Array.isArray(ans)) {
      return ans.map((item) => {
        const key = String(item).trim().toLowerCase();
        return mapping[key] !== undefined ? mapping[key] : item;
      });
    } else if (ans !== undefined && ans !== null && ans !== '') {
      const key = String(ans).trim().toLowerCase();
      return mapping[key] !== undefined ? mapping[key] : ans;
    }
    return ans;
  });
}

/**
 * Generates aggregated chart data for a field or combined field,
 * seamlessly respecting both option merges and multi-field merging.
 */
export function getAggregatedChartData(
  field: FormField,
  responses: FormResponse[],
  rules: FieldOptionMergeRule[]
): {
  chartData: { label: string; count: number; percentage: number; isMerged?: boolean; mergedSources?: string[] }[];
  totalSelections: number;
} {
  const rawAnswers = responses.map((r) => r.answers[field.id]).filter(
    (a) => a !== undefined && a !== null && a !== '' && (!Array.isArray(a) || a.length > 0)
  );

  const mappedAnswers = applyOptionMergeRules(rawAnswers, field.id, rules);

  const relevantRules = rules.filter((r) => r.fieldId === field.id);
  const ruleByTarget: Record<string, string[]> = {};
  relevantRules.forEach((r) => {
    ruleByTarget[r.targetLabel] = r.sourceValues;
  });

  const counts: Record<string, number> = {};

  // Pre-seed current options that aren't merged away
  const mergedAwaySources = new Set(
    relevantRules.flatMap((r) => r.sourceValues.map((v) => v.trim().toLowerCase()))
  );

  if (field.options) {
    field.options.forEach((opt) => {
      if (!mergedAwaySources.has(opt.trim().toLowerCase())) {
        counts[opt] = 0;
      }
    });
  }

  // Pre-seed target labels
  relevantRules.forEach((r) => {
    counts[r.targetLabel] = 0;
  });

  // Count mapped answers
  mappedAnswers.forEach((ans) => {
    const items = Array.isArray(ans) ? ans : [ans];
    items.forEach((item) => {
      const str = String(item).trim();
      if (str) {
        counts[str] = (counts[str] || 0) + 1;
      }
    });
  });

  const totalSelections = Object.values(counts).reduce((a, b) => a + b, 0);

  const chartData = Object.entries(counts).map(([label, count]) => ({
    label,
    count,
    percentage: totalSelections > 0 ? Math.round((count / totalSelections) * 100) : 0,
    isMerged: ruleByTarget[label] !== undefined,
    mergedSources: ruleByTarget[label],
  }));

  // Sort by count descending
  chartData.sort((a, b) => b.count - a.count);

  return { chartData, totalSelections };
}

/**
 * Aggregates answers from multiple fields into a single combined chart data set.
 */
export function getCombinedFieldsChartData(
  group: MergedFieldGroup,
  form: FormDefinition,
  responses: FormResponse[],
  rules: FieldOptionMergeRule[]
): {
  chartData: { label: string; count: number; percentage: number; isMerged?: boolean; mergedSources?: string[] }[];
  totalSelections: number;
  totalAnsweredResponses: number;
  sourceFields: FormField[];
} {
  const sourceFields = form.fields.filter((f) => group.sourceFieldIds.includes(f.id));

  // Collect all responses that answered at least one of the source fields
  let totalAnsweredResponses = 0;
  const combinedAnswers: any[] = [];

  responses.forEach((r) => {
    let answeredThisResponse = false;
    sourceFields.forEach((f) => {
      const val = r.answers[f.id];
      if (val !== undefined && val !== null && val !== '' && (!Array.isArray(val) || val.length > 0)) {
        answeredThisResponse = true;
        combinedAnswers.push(val);
      }
    });
    if (answeredThisResponse) {
      totalAnsweredResponses++;
    }
  });

  // Apply option merges configured for this merged group ID or for the source field IDs
  const mappedAnswers = applyOptionMergeRules(combinedAnswers, group.id, rules);

  const relevantRules = rules.filter(
    (r) => r.fieldId === group.id || group.sourceFieldIds.includes(r.fieldId)
  );
  const ruleByTarget: Record<string, string[]> = {};
  relevantRules.forEach((r) => {
    ruleByTarget[r.targetLabel] = r.sourceValues;
  });

  const mergedAwaySources = new Set(
    relevantRules.flatMap((r) => r.sourceValues.map((v) => v.trim().toLowerCase()))
  );

  const counts: Record<string, number> = {};

  // Pre-seed all distinct options across all source fields
  sourceFields.forEach((f) => {
    if (f.options) {
      f.options.forEach((opt) => {
        if (!mergedAwaySources.has(opt.trim().toLowerCase())) {
          counts[opt] = 0;
        }
      });
    }
  });

  // Pre-seed target labels
  relevantRules.forEach((r) => {
    counts[r.targetLabel] = 0;
  });

  // Count mapped answers
  mappedAnswers.forEach((ans) => {
    const items = Array.isArray(ans) ? ans : [ans];
    items.forEach((item) => {
      const str = String(item).trim();
      if (str) {
        counts[str] = (counts[str] || 0) + 1;
      }
    });
  });

  const totalSelections = Object.values(counts).reduce((a, b) => a + b, 0);

  const chartData = Object.entries(counts).map(([label, count]) => ({
    label,
    count,
    percentage: totalSelections > 0 ? Math.round((count / totalSelections) * 100) : 0,
    isMerged: ruleByTarget[label] !== undefined,
    mergedSources: ruleByTarget[label],
  }));

  chartData.sort((a, b) => b.count - a.count);

  return {
    chartData,
    totalSelections,
    totalAnsweredResponses,
    sourceFields,
  };
}
