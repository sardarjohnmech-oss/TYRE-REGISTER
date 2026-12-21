import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  OperationType,
  handleFirestoreError,
} from '../utils/firestoreErrors';

const BATCH_LIMIT = 400;

export async function ensureUserWorkspace(uid: string): Promise<boolean> {
  const ref = doc(db, 'users', uid);
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        sampleLoaded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markWorkspaceSampleLoaded(uid: string): Promise<void> {
  const ref = doc(db, 'users', uid);
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(ref, {
      sampleLoaded: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Computes a minimal diff between previous and next sanitized maps and writes
 * only created, modified, or deleted docs in chunked batches (max 400 ops).
 * Uses `update` on existing documents so immutable `createdAt`/`ownerId`/`id` remain intact.
 */
export async function syncCollectionDiff<T extends { id: string }>(
  uid: string,
  subcollection: 'units' | 'inventory' | 'mounting' | 'orders',
  prevJsonMap: Map<string, string>,
  nextItems: T[],
  sanitize: (item: T) => Record<string, unknown> & { id: string }
): Promise<Map<string, string>> {
  const colPath = `users/${uid}/${subcollection}`;
  const colRef = collection(db, 'users', uid, subcollection);

  const nextJsonMap = new Map<string, string>();
  const ops: Array<
    | { kind: 'create'; id: string; payload: Record<string, unknown> }
    | { kind: 'update'; id: string; payload: Record<string, unknown> }
    | { kind: 'delete'; id: string }
  > = [];

  for (const raw of nextItems) {
    const sanitized = sanitize(raw);
    const id = sanitized.id;
    const serialized = JSON.stringify(sanitized);
    nextJsonMap.set(id, serialized);

    const prevSerialized = prevJsonMap.get(id);
    if (prevSerialized === undefined) {
      ops.push({ kind: 'create', id, payload: sanitized });
    } else if (prevSerialized !== serialized) {
      const { id: _ignoreId, ...mutableFields } = sanitized;
      void _ignoreId;
      ops.push({ kind: 'update', id, payload: mutableFields });
    }
  }

  for (const prevId of prevJsonMap.keys()) {
    if (!nextJsonMap.has(prevId)) {
      ops.push({ kind: 'delete', id: prevId });
    }
  }

  if (ops.length === 0) {
    return nextJsonMap;
  }

  try {
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const chunk = ops.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const ref = doc(colRef, op.id);
        if (op.kind === 'create') {
          batch.set(ref, {
            ...op.payload,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (op.kind === 'update') {
          batch.update(ref, {
            ...op.payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.delete(ref);
        }
      }
      await batch.commit();
    }
    return nextJsonMap;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}
