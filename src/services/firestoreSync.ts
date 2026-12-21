import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocsFromServer,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  OperationType,
  handleFirestoreError,
  isQuotaExceededError,
} from '../utils/firestoreErrors';

const BATCH_LIMIT = 400;

export type SyncCollectionName = 'units' | 'inventory' | 'mounting' | 'orders';

function isConflictError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'not-found' ||
    code === 'already-exists' ||
    code === 'permission-denied' ||
    msg.includes('No document to update') ||
    msg.includes('NOT_FOUND')
  );
}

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
 * Manual server fetch (only invoked on explicit user click of "Sync now")
 * to guarantee fresh server state on any device.
 */
export async function fetchCollectionFromServer<T>(
  uid: string,
  subcollection: SyncCollectionName,
  maxDocs: number
): Promise<T[]> {
  const colPath = `users/${uid}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'users', uid, subcollection),
      where('ownerId', '==', uid),
      limit(maxDocs)
    );
    const snap = await getDocsFromServer(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

/**
 * Computes a minimal diff between previous and next sanitized maps and writes
 * only created, modified, or deleted docs in chunked batches (max 400 ops).
 * Uses `update` on existing documents so immutable `createdAt`/`ownerId`/`id` remain intact.
 * Includes a safe per-doc conflict fallback for concurrent multi-device edits/deletes.
 */
export async function syncCollectionDiff<T extends { id: string }>(
  uid: string,
  subcollection: SyncCollectionName,
  prevJsonMap: Map<string, string>,
  nextItems: T[],
  sanitize: (item: T) => Record<string, unknown> & { id: string }
): Promise<Map<string, string>> {
  const colPath = `users/${uid}/${subcollection}`;
  const colRef = collection(db, 'users', uid, subcollection);

  const nextJsonMap = new Map<string, string>();
  const ops: Array<
    | {
        kind: 'create';
        id: string;
        payload: Record<string, unknown>;
        mutable: Record<string, unknown>;
      }
    | {
        kind: 'update';
        id: string;
        payload: Record<string, unknown>;
        mutable: Record<string, unknown>;
      }
    | { kind: 'delete'; id: string }
  > = [];

  for (const raw of nextItems) {
    const sanitized = sanitize(raw);
    const id = sanitized.id;
    const serialized = JSON.stringify(sanitized);
    nextJsonMap.set(id, serialized);

    const prevSerialized = prevJsonMap.get(id);
    if (prevSerialized === undefined) {
      const { id: _ignoreId, ...mutableFields } = sanitized;
      void _ignoreId;
      ops.push({
        kind: 'create',
        id,
        payload: sanitized,
        mutable: mutableFields,
      });
    } else if (prevSerialized !== serialized) {
      const { id: _ignoreId, ...mutableFields } = sanitized;
      void _ignoreId;
      ops.push({
        kind: 'update',
        id,
        payload: sanitized,
        mutable: mutableFields,
      });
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
            ...op.mutable,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.delete(ref);
        }
      }
      try {
        await batch.commit();
      } catch (batchErr) {
        if (isQuotaExceededError(batchErr) || !isConflictError(batchErr)) {
          throw batchErr;
        }
        // Multi-device conflict fallback: reconcile each doc against server existence
        await ensureUserWorkspace(uid);
        for (const op of chunk) {
          const ref = doc(colRef, op.id);
          if (op.kind === 'delete') {
            const snap = await getDoc(ref);
            if (snap.exists()) {
              await deleteDoc(ref);
            }
          } else {
            const snap = await getDoc(ref);
            if (snap.exists()) {
              await updateDoc(ref, {
                ...op.mutable,
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(ref, {
                ...op.payload,
                ownerId: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      }
    }
    return nextJsonMap;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}
