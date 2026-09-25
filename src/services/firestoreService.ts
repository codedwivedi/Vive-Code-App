import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  getDocFromServer,
  writeBatch,
  query,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { FormDefinition, FormResponse, LinkedSheetConfig } from '../types';
import { createBlankForm } from '../data/templates';

const FIRESTORE_DATABASE_ID = 'ai-studio-peppyformformbui-63a94055-f1a5-4685-88d5-fe1d95baaab1';
const SETTING_SHEETS_CONFIG_DOC = 'sheets_config';
const SETTING_ACTIVE_FORM_DOC = 'active_form';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, FIRESTORE_DATABASE_ID);

// Verify Firestore connectivity on initialization
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline or checking connection:', error);
    }
    return false;
  }
}

// Subscribe to forms in real time across all browsers and devices
export function subscribeToForms(
  onUpdate: (forms: FormDefinition[]) => void,
  onError?: (err: Error) => void
): () => void {
  const formsRef = collection(db, 'forms');

  return onSnapshot(
    formsRef,
    (snapshot) => {
      if (snapshot.empty) {
        onUpdate([]);
        return;
      }

      const formsList: FormDefinition[] = [];
      snapshot.forEach((d) => {
        formsList.push(d.data() as FormDefinition);
      });

      // Sort newest created first
      formsList.sort((a, b) => {
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });

      onUpdate(formsList);
    },
    (err) => {
      console.error('Firestore forms subscription error:', err);
      if (onError) onError(err);
    }
  );
}

// Subscribe to the globally active form ID in Firestore so all browsers view the active form
export function subscribeToActiveFormId(
  onUpdate: (activeFormId: string | null) => void,
  onError?: (err: Error) => void
): () => void {
  const docRef = doc(db, 'settings', SETTING_ACTIVE_FORM_DOC);
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        onUpdate(data?.activeFormId || null);
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      console.warn('Firestore active form subscription error:', err);
      if (onError) onError(err);
    }
  );
}

// Persist the globally active form ID to Firestore
export async function saveActiveFormIdToFirestore(activeFormId: string): Promise<void> {
  const docRef = doc(db, 'settings', SETTING_ACTIVE_FORM_DOC);
  if (!activeFormId) {
    try {
      await deleteDoc(docRef);
    } catch {
      // ignore
    }
    return;
  }
  const clean = cleanForFirestore({
    activeFormId,
    updatedAt: new Date().toISOString(),
  });
  await setDoc(docRef, clean, { merge: true });
}

// Subscribe to responses in real time across all devices and browsers
export function subscribeToResponses(
  onUpdate: (responses: FormResponse[]) => void,
  onError?: (err: Error) => void
): () => void {
  const responsesRef = collection(db, 'responses');

  return onSnapshot(
    responsesRef,
    (snapshot) => {
      const respList: FormResponse[] = [];
      snapshot.forEach((d) => {
        respList.push(d.data() as FormResponse);
      });

      // Sort newest submissions first
      respList.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
      onUpdate(respList);
    },
    (err) => {
      console.error('Firestore responses subscription error:', err);
      if (onError) onError(err);
    }
  );
}

// Helper to cleanly sanitize objects for Firestore (removes any undefined properties)
function cleanForFirestore<T>(data: T): T {
  return JSON.parse(JSON.stringify(data));
}

// Save response to Firestore
export async function saveResponseToFirestore(response: FormResponse): Promise<void> {
  const docRef = doc(db, 'responses', response.id);
  const clean = cleanForFirestore(response);
  await setDoc(docRef, clean);
}

// Save form definition to Firestore
export async function saveFormToFirestore(form: FormDefinition): Promise<void> {
  const docRef = doc(db, 'forms', form.id);
  const clean = cleanForFirestore({
    ...form,
    updatedAt: new Date().toISOString(),
  });
  await setDoc(docRef, clean);
}

// Delete form from Firestore and also clean up its responses
export async function deleteFormFromFirestore(formId: string): Promise<void> {
  await deleteDoc(doc(db, 'forms', formId));

  try {
    const q = query(collection(db, 'responses'), where('formId', '==', formId));
    const respSnap = await getDocs(q);
    if (!respSnap.empty) {
      const batch = writeBatch(db);
      respSnap.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (e) {
    console.warn('Error deleting associated responses for form:', e);
  }
}

// Delete single response from Firestore
export async function deleteResponseFromFirestore(responseId: string): Promise<void> {
  await deleteDoc(doc(db, 'responses', responseId));
}

// Clear all responses from Firestore
export async function clearAllFirestoreResponses(): Promise<void> {
  const snapshot = await getDocs(collection(db, 'responses'));
  const batch = writeBatch(db);
  snapshot.forEach((d) => {
    batch.delete(d.ref);
  });
  await batch.commit();
}

// Subscribe to globally linked Google Sheet configuration in Firestore
export function subscribeToLinkedSheetConfig(
  onUpdate: (config: LinkedSheetConfig | null) => void,
  onError?: (err: Error) => void
): () => void {
  const docRef = doc(db, 'settings', SETTING_SHEETS_CONFIG_DOC);
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as LinkedSheetConfig;
        onUpdate(data);
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      console.warn('Firestore settings subscription error:', err);
      if (onError) onError(err);
    }
  );
}

// Persist the linked Google Sheet to Firestore so it is permanently linked for all users/incognito
export async function saveLinkedSheetConfig(config: LinkedSheetConfig | null): Promise<void> {
  const docRef = doc(db, 'settings', SETTING_SHEETS_CONFIG_DOC);
  if (!config) {
    try {
      await deleteDoc(docRef);
    } catch {
      // ignore
    }
  } else {
    const clean = cleanForFirestore(config);
    await setDoc(docRef, clean, { merge: true });
  }
}

// Unlink and delete Google Sheets config from Firestore
export async function unlinkAndClearGoogleSheetConfig(): Promise<void> {
  const docRef = doc(db, 'settings', SETTING_SHEETS_CONFIG_DOC);
  try {
    await deleteDoc(docRef);
  } catch (e) {
    console.warn('Error deleting sheet config from Firestore:', e);
  }
}

// Update single response sheet sync status in Firestore
export async function updateResponseSheetSyncStatus(
  responseId: string,
  syncedToSheet: boolean
): Promise<void> {
  const docRef = doc(db, 'responses', responseId);
  await setDoc(docRef, { syncedToSheet }, { merge: true });
}

// Complete wipe: delete all responses, all forms, unlinks Google Sheet, and creates a clean starting form
export async function wipeAllDataFromScratch(): Promise<FormDefinition> {
  // 1. Delete all responses
  const respSnap = await getDocs(collection(db, 'responses'));
  let b = writeBatch(db);
  let count = 0;
  for (const d of respSnap.docs) {
    b.delete(d.ref);
    count++;
    if (count % 300 === 0) {
      await b.commit();
      b = writeBatch(db);
    }
  }
  if (count % 300 !== 0) await b.commit();

  // 2. Delete all forms
  const formsSnap = await getDocs(collection(db, 'forms'));
  const fb = writeBatch(db);
  for (const d of formsSnap.docs) {
    fb.delete(d.ref);
  }
  await fb.commit();

  // 3. Delete Google Sheets configuration
  await unlinkAndClearGoogleSheetConfig();

  // 4. Create one clean scratch starting form
  const scratchForm = createBlankForm('Untitled Form');
  await setDoc(doc(db, 'forms', scratchForm.id), scratchForm);
  await saveActiveFormIdToFirestore(scratchForm.id);

  return scratchForm;
}
