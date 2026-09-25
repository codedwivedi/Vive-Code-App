import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, deleteDoc, writeBatch, doc } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const FIRESTORE_DATABASE_ID = 'ai-studio-peppyformformbui-63a94055-f1a5-4685-88d5-fe1d95baaab1';

async function wipeAllData() {
  console.log('Connecting to Firebase Firestore...');
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app, FIRESTORE_DATABASE_ID);

  console.log('--- 1. Deleting all Responses ---');
  const responsesSnap = await getDocs(collection(db, 'responses'));
  console.log(`Found ${responsesSnap.size} responses to delete.`);
  let respBatch = writeBatch(db);
  let respCount = 0;
  for (const d of responsesSnap.docs) {
    respBatch.delete(d.ref);
    respCount++;
    if (respCount % 400 === 0) {
      await respBatch.commit();
      respBatch = writeBatch(db);
    }
  }
  if (respCount % 400 !== 0) {
    await respBatch.commit();
  }
  console.log(`Successfully deleted ${respCount} responses.`);

  console.log('--- 2. Deleting all Saved Forms ---');
  const formsSnap = await getDocs(collection(db, 'forms'));
  console.log(`Found ${formsSnap.size} forms to delete.`);
  const formBatch = writeBatch(db);
  for (const d of formsSnap.docs) {
    console.log(`Deleting form: ${d.id}`);
    formBatch.delete(d.ref);
  }
  await formBatch.commit();
  console.log('Successfully deleted all existing forms.');

  console.log('--- 3. Deleting Linked Google Sheet Configuration ---');
  const sheetConfigRef = doc(db, 'settings', 'sheets_config');
  try {
    await deleteDoc(sheetConfigRef);
    console.log('Deleted sheets_config from Firestore.');
  } catch (e) {
    console.warn('Could not delete sheets_config or it does not exist:', e);
  }

  // Create a single clean blank form to start completely from scratch
  console.log('--- 4. Creating a Clean Blank Form (Starting from Scratch) ---');
  const cleanForm = {
    id: `form-${Date.now()}`,
    title: 'Untitled Form',
    description: 'Fresh form started from scratch. Click Build Form to customize questions.',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    themeGradient: 'indigo-slate',
    fields: [
      {
        id: `field_1`,
        label: 'Question 1',
        type: 'text',
        required: false,
        placeholder: 'Type your answer here...',
      },
    ],
  };

  const newFormRef = doc(db, 'forms', cleanForm.id);
  const singleBatch = writeBatch(db);
  singleBatch.set(newFormRef, cleanForm);
  await singleBatch.commit();
  console.log(`Created clean starting form: ${cleanForm.id} ("${cleanForm.title}")`);

  console.log('\nAll previous saved data, old forms, responses, and Google Sheet connections have been completely removed!');
  process.exit(0);
}

wipeAllData().catch((err) => {
  console.error('Error during wipe:', err);
  process.exit(1);
});
