import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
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

export const SHARED_WORKSPACE_ID = 'fleet-main';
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

/**
 * Ensures the shared team workspace ('fleet-main') and the current verified user's
 * membership doc exist. Safe for concurrent first-time sign-ins by multiple users.
 */
export async function ensureSharedWorkspace(uid: string): Promise<void> {
  const wsRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID);
  const wsPath = `workspaces/${SHARED_WORKSPACE_ID}`;
  const memberRef = doc(
    db,
    'workspaces',
    SHARED_WORKSPACE_ID,
    'members',
    uid
  );
  const memberPath = `workspaces/${SHARED_WORKSPACE_ID}/members/${uid}`;

  try {
    const wsSnap = await getDoc(wsRef);
    if (!wsSnap.exists()) {
      try {
        await setDoc(wsRef, {
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          accessMode: 'shared',
          migratedFromLegacy: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (createErr) {
        if (isQuotaExceededError(createErr)) throw createErr;
        // Another user may have created the shared workspace at the exact same moment
        const recheck = await getDoc(wsRef);
        if (!recheck.exists()) throw createErr;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }

  try {
    const memSnap = await getDoc(memberRef);
    if (!memSnap.exists()) {
      await setDoc(memberRef, {
        workspaceId: SHARED_WORKSPACE_ID,
        memberId: uid,
        role: 'editor',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, memberPath);
  }
}

export async function markSharedWorkspaceMigrated(): Promise<void> {
  const wsRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID);
  try {
    await updateDoc(wsRef, {
      migratedFromLegacy: true,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal metadata flag update
  }
}

export interface LegacyWorkspaceData<U, I, M, O> {
  units: U[];
  inventory: I[];
  mounting: M[];
  orders: O[];
}

/**
 * Checks whether the current user has previously saved private workspace data
 * under /users/{uid}/... so it can be migrated safely to the shared live workspace
 * with zero data loss. Costs only 1 read when no legacy workspace exists.
 */
export async function fetchLegacyUserData<U, I, M, O>(
  uid: string,
  unitsLimit: number,
  reportLimit: number
): Promise<LegacyWorkspaceData<U, I, M, O> | null> {
  try {
    const rootSnap = await getDoc(doc(db, 'users', uid));
    if (!rootSnap.exists()) {
      return null;
    }
    const [uSnap, iSnap, mSnap, oSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'users', uid, 'units'),
          where('ownerId', '==', uid),
          limit(unitsLimit)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', uid, 'inventory'),
          where('ownerId', '==', uid),
          limit(reportLimit)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', uid, 'mounting'),
          where('ownerId', '==', uid),
          limit(reportLimit)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', uid, 'orders'),
          where('ownerId', '==', uid),
          limit(reportLimit)
        )
      ),
    ]);

    const units = uSnap.docs.map((d) => d.data() as U);
    const inventory = iSnap.docs.map((d) => d.data() as I);
    const mounting = mSnap.docs.map((d) => d.data() as M);
    const orders = oSnap.docs.map((d) => d.data() as O);

    if (
      units.length === 0 &&
      inventory.length === 0 &&
      mounting.length === 0 &&
      orders.length === 0
    ) {
      return null;
    }

    return { units, inventory, mounting, orders };
  } catch (error) {
    if (isQuotaExceededError(error)) {
      throw error;
    }
    console.warn('Legacy workspace check skipped:', error);
    return null;
  }
}

/**
 * Manual server fetch (invoked on "Sync Now" or after a concurrent edit collision)
 * to guarantee fresh server state across all users and devices.
 */
export async function fetchSharedCollectionFromServer<T>(
  subcollection: SyncCollectionName,
  maxDocs: number
): Promise<T[]> {
  const colPath = `workspaces/${SHARED_WORKSPACE_ID}/${subcollection}`;
  try {
    const q = query(
      collection(db, 'workspaces', SHARED_WORKSPACE_ID, subcollection),
      where('workspaceId', '==', SHARED_WORKSPACE_ID),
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
 * only created, modified, or deleted docs in chunked batches (max 400 ops) to the
 * shared team workspace. Preserves original creator `ownerId` and records `updatedBy`
 * for every edit so any team member can update any record seamlessly.
 */
export async function syncSharedCollectionDiff<T extends { id: string }>(
  uid: string,
  subcollection: SyncCollectionName,
  prevJsonMap: Map<string, string>,
  nextItems: T[],
  sanitize: (item: T) => Record<string, unknown> & { id: string }
): Promise<Map<string, string>> {
  const colPath = `workspaces/${SHARED_WORKSPACE_ID}/${subcollection}`;
  const colRef = collection(db, 'workspaces', SHARED_WORKSPACE_ID, subcollection);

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
            workspaceId: SHARED_WORKSPACE_ID,
            ownerId: uid,
            updatedBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (op.kind === 'update') {
          batch.update(ref, {
            ...op.mutable,
            updatedBy: uid,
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
        // Multi-user / multi-device conflict fallback: reconcile each doc against server existence
        await ensureSharedWorkspace(uid);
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
                updatedBy: uid,
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(ref, {
                ...op.payload,
                workspaceId: SHARED_WORKSPACE_ID,
                ownerId: uid,
                updatedBy: uid,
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
