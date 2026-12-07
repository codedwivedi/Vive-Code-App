import { FormDefinition } from '../types';

export const DEFAULT_PEOPLE = ['Tanya', 'Samriddhi', 'Shashank'];

/**
 * Creates the primary form where the first field is "Name" with Tanya, Samriddhi, and Shashank.
 */
export function createBlankForm(title?: string): FormDefinition {
  const timestamp = Date.now();
  const nameFieldId = `field_${timestamp}_name`;

  return {
    id: `form_${timestamp}_${Math.random().toString(36).substring(2, 6)}`,
    title: title?.trim() || 'Daily Shift Activity Log',
    description: 'Select your name first, then record your entries and shift tasks.',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    themeGradient: 'indigo-slate',
    dailyReportPersonFieldId: nameFieldId,
    fields: [
      {
        id: nameFieldId,
        label: 'Name',
        type: 'single-choice',
        required: true,
        options: ['Tanya', 'Samriddhi', 'Shashank'],
        helpText: 'Select who is entering this record',
      },
      {
        id: `field_${timestamp}_details`,
        label: 'Record / Activity Details',
        type: 'textarea',
        required: true,
        placeholder: 'Enter details of the work completed or record submitted...',
      },
      {
        id: `field_${timestamp}_status`,
        label: 'Status',
        type: 'single-choice',
        required: false,
        options: ['Completed', 'In Progress', 'Follow-up Needed'],
      },
      {
        id: `field_${timestamp}_notes`,
        label: 'Remarks / Notes',
        type: 'text',
        required: false,
        placeholder: 'Optional remarks or client reference...',
      },
    ],
  };
}

export const DEFAULT_TEMPLATES: FormDefinition[] = [];
export const OPTIONAL_TEMPLATES: FormDefinition[] = [];
