import { db } from './firebase.js';
import {
  collection, doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc,
  query, where, orderBy, onSnapshot, serverTimestamp, writeBatch
} from 'firebase/firestore';

// ============ STRATEGIES ============
export async function saveStrategy(uid, strategy) {
  const id = strategy._id || doc(collection(db, 'tmp')).id;
  await setDoc(doc(db, 'users', uid, 'strategies', id), {
    ...strategy, _id: id, updatedAt: serverTimestamp()
  });
  return id;
}

export async function loadStrategies(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'strategies'));
  return snap.docs.map(d => ({ ...d.data(), _id: d.id }));
}

export async function deleteStrategy(uid, id) {
  await deleteDoc(doc(db, 'users', uid, 'strategies', id));
}

// ============ PROBLEM SETS ============
export async function saveProblemSet(uid, ps) {
  const id = ps._id || doc(collection(db, 'tmp')).id;
  await setDoc(doc(db, 'users', uid, 'problemSets', id), {
    ...ps, _id: id, updatedAt: serverTimestamp()
  });
  return id;
}

export async function loadProblemSets(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'problemSets'));
  return snap.docs.map(d => ({ ...d.data(), _id: d.id }));
}

export async function deleteProblemSet(uid, id) {
  await deleteDoc(doc(db, 'users', uid, 'problemSets', id));
}

// ============ RESULTS ============
export async function saveResults(uid, results) {
  const batch = writeBatch(db);
  for (const r of results) {
    const id = r._id || doc(collection(db, 'tmp')).id;
    batch.set(doc(db, 'users', uid, 'results', id), { ...r, _id: id, savedAt: serverTimestamp() });
  }
  await batch.commit();
}

export async function loadResults(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'results'));
  return snap.docs.map(d => ({ ...d.data(), _id: d.id }));
}

export async function clearResults(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'results'));
  const batch = writeBatch(db);
  snap.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
}

// ============ TEAMS ============
export async function createTeam(name, courseSection) {
  const id = doc(collection(db, 'tmp')).id;
  await setDoc(doc(db, 'teams', id), {
    name, courseSection, members: [], createdAt: serverTimestamp()
  });
  return id;
}

export async function loadTeams(courseSection) {
  const q = query(collection(db, 'teams'), where('courseSection', '==', courseSection));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ ...d.data(), _id: d.id }));
}

export async function deleteTeam(teamId) {
  await deleteDoc(doc(db, 'teams', teamId));
}

export async function joinTeam(teamId, uid, displayName, email, playerRole) {
  const ref = doc(db, 'teams', teamId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const members = snap.data().members.filter(m => m.uid !== uid);
  members.push({ uid, displayName, email, playerRole });
  await updateDoc(ref, { members });
  // Update user profile
  await updateDoc(doc(db, 'users', uid), { teamId, playerRole });
}

export async function leaveTeam(teamId, uid) {
  const ref = doc(db, 'teams', teamId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const members = snap.data().members.filter(m => m.uid !== uid);
  await updateDoc(ref, { members });
  await updateDoc(doc(db, 'users', uid), { teamId: null, playerRole: null });
}

// ============ COMPETITION ============
export function listenCompState(callback) {
  return onSnapshot(doc(db, 'competition', 'state'), (snap) => {
    callback(snap.exists() ? snap.data() : null);
  });
}

export async function setCompState(state) {
  await setDoc(doc(db, 'competition', 'state'), {
    ...state, updatedAt: serverTimestamp()
  });
}

export async function submitCompEntry(uid, entry) {
  const id = `${entry.round}_${entry.playerRole}_${uid}`;
  await setDoc(doc(db, 'compSubmissions', id), {
    ...entry, uid, submittedAt: serverTimestamp()
  });
}

export function listenCompSubmissions(round, callback) {
  const q = query(
    collection(db, 'compSubmissions'),
    where('round', '==', round)
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ ...d.data(), _id: d.id })));
  });
}

export async function loadAllCompSubmissions() {
  const snap = await getDocs(collection(db, 'compSubmissions'));
  return snap.docs.map(d => ({ ...d.data(), _id: d.id }));
}

export async function clearAllCompSubmissions() {
  const snap = await getDocs(collection(db, 'compSubmissions'));
  const batch = writeBatch(db);
  snap.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
}

export async function loadMyCompSubmissions(uid) {
  const q = query(collection(db, 'compSubmissions'), where('uid', '==', uid));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ ...d.data(), _id: d.id }));
}

export function listenAllCompSubmissions(callback) {
  return onSnapshot(collection(db, 'compSubmissions'), (snap) => {
    callback(snap.docs.map(d => ({ ...d.data(), _id: d.id })));
  });
}
