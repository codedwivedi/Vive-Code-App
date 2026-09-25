import { FormDefinition } from '../types';

/**
 * Creates a clean blank form starting from scratch with no pre-filled samples.
 */
export function createBlankForm(title?: string): FormDefinition {
  const timestamp = Date.now();
  return {
    id: `form_${timestamp}_${Math.random().toString(36).substring(2, 6)}`,
    title: title?.trim() || 'Untitled Form',
    description: 'Add your questions using the Form Builder.',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    themeGradient: 'indigo-slate',
    fields: [
      {
        id: `field_${timestamp}_1`,
        label: 'Question 1',
        type: 'text',
        required: false,
        placeholder: 'Type your question or answer here...',
      },
    ],
  };
}

// No sample forms per user specification: "No need to have sample"
export const DEFAULT_TEMPLATES: FormDefinition[] = [];
export const OPTIONAL_TEMPLATES: FormDefinition[] = [];
