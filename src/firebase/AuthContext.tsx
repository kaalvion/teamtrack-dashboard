import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  User, 
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  onAuthStateChanged
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  collection, 
  query, 
  where, 
  getDocs, 
  serverTimestamp 
} from 'firebase/firestore';
import { auth, db, UserDocument, AccountLockDocument } from './firebase';
import { ALLOWED_GOOGLE_ACCOUNTS } from '../utils/teamConstants';
import { subscribeToMyAccountLock } from './leaves';
import { isAccountCurrentlyLocked } from '../utils/leaveUtils';

export interface AuthContextType {
  currentUser: User | null;
  userProfile: UserDocument | null;
  accountLock: AccountLockDocument | null;
  isLocked: boolean;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserDocument | null>(null);
  const [accountLock, setAccountLock] = useState<AccountLockDocument | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [loading, setLoading] = useState(true);

  // Helper to sync or create /users/{uid} document with migration check
  const syncUserDoc = async (user: User, allowedInfo: { name: string; role: 'admin' | 'member' }) => {
    const userDocRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userDocRef);

    if (userSnap.exists()) {
      const existingData = userSnap.data() as UserDocument;
      // Always enforce the authoritative role from ALLOWED_GOOGLE_ACCOUNTS
      // so stale /users docs (e.g. historical admin role) can never elevate privileges.
      const enforcedProfile: UserDocument = {
        ...existingData,
        role: allowedInfo.role,
      };
      setUserProfile(enforcedProfile);
      return enforcedProfile;
    }

    // New Google UID document doesn't exist yet. Check if an old /users doc exists with the same email
    let mergedData: Partial<UserDocument> = {};
    try {
      const usersRef = collection(db, 'users');
      const emailQuery = query(usersRef, where('email', '==', user.email?.toLowerCase()));
      const querySnap = await getDocs(emailQuery);

      querySnap.forEach((d) => {
        if (d.id !== user.uid) {
          console.log(`Found previous user document for ${user.email} with UID ${d.id}. Merging into new Google UID ${user.uid}.`);
          mergedData = { ...d.data() as UserDocument };
        }
      });
    } catch (migErr) {
      console.warn("Could not query previous user docs for migration:", migErr);
    }

    const newUserData: UserDocument = {
      ...mergedData,
      name: allowedInfo.name || user.displayName || 'Team Member',
      email: (user.email || '').toLowerCase(),
      photoURL: user.photoURL || mergedData.photoURL || null,
      role: allowedInfo.role,
      status: 'active',
      createdAt: mergedData.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userDocRef, newUserData, { merge: true });
    setUserProfile(newUserData);
    return newUserData;
  };

  useEffect(() => {
    // Check for redirect result if signInWithRedirect was used
    getRedirectResult(auth).catch((err) => {
      console.error("Redirect sign-in error:", err);
    });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setCurrentUser(null);
        setUserProfile(null);
        setLoading(false);
        return;
      }

      const email = user.email?.toLowerCase().trim();
      const allowedInfo = email ? ALLOWED_GOOGLE_ACCOUNTS[email] : undefined;

      // Strict allowlist validation
      if (!allowedInfo) {
        console.warn(`Unauthorized login attempt by: ${user.email}. Signing out immediately.`);
        try {
          await firebaseSignOut(auth);
        } catch (e) {
          console.error("Error signing out unallowed user:", e);
        }
        setCurrentUser(null);
        setUserProfile(null);
        setLoading(false);
        return;
      }

      setCurrentUser(user);

      // Set baseline profile immediately for smooth UI transition
      setUserProfile({
        name: allowedInfo.name || user.displayName || 'Team Member',
        email: email || '',
        photoURL: user.photoURL || null,
        role: allowedInfo.role,
        status: 'active',
        createdAt: null,
      });

      setLoading(false);

      // Async Firestore user document synchronization & migration
      try {
        await syncUserDoc(user, allowedInfo);
      } catch (err) {
        console.warn("Could not synchronize user document in Firestore:", err);
      }
    });

    return () => unsubscribe();
  }, []);

  // Real-time subscription to current user's account lock status
  useEffect(() => {
    const email = currentUser?.email?.toLowerCase().trim();
    if (!email || userProfile?.role === 'admin') {
      setAccountLock(null);
      return;
    }

    const unsubLock = subscribeToMyAccountLock(
      email,
      (lockDoc) => {
        setAccountLock(lockDoc);
      },
      (err) => {
        console.warn('Could not subscribe to account lock status:', err);
      }
    );

    // Periodically re-evaluate lock expiry so expired locks clear automatically
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);

    return () => {
      unsubLock();
      clearInterval(timer);
    };
  }, [currentUser?.email, userProfile?.role]);

  const isLocked =
    userProfile?.role !== 'admin' && isAccountCurrentlyLocked(accountLock, nowMs);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      const result = await signInWithPopup(auth, provider);
      const email = result.user.email?.toLowerCase().trim();
      if (!email || !ALLOWED_GOOGLE_ACCOUNTS[email]) {
        await firebaseSignOut(auth);
        throw new Error('NOT_ALLOWED');
      }
    } catch (err: any) {
      if (err.message === 'NOT_ALLOWED') {
        throw new Error('Access not granted. Contact admin.');
      }

      // If popup was blocked or closed by user with popup-blocked error, attempt redirect fallback
      if (
        err?.code === 'auth/popup-blocked' ||
        err?.code === 'auth/cancelled-popup-request'
      ) {
        console.log("Popup blocked/cancelled. Falling back to redirect...");
        await signInWithRedirect(auth, provider);
        return;
      }

      throw err;
    }
  };

  const logout = async () => {
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider value={{ currentUser, userProfile, accountLock, isLocked, loading, signInWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
