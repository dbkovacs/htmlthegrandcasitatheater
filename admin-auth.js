/* /admin-auth.js */
// Admin check without putting any admin email address in the page code.
// The database rules (isAdmin()) hold the only copy of the admin address. Here we simply try a
// read that only an admin is allowed to make: if the database allows it, this account is an admin.
import { db } from './firebase-config.js';
import { collection, query, limit, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export async function isAdminAccount(user) {
    if (!user || user.isAnonymous) return false;
    try {
        await getDocs(query(collection(db, 'accessRequests'), limit(1)));
        return true;
    } catch (err) {
        if (err.code !== 'permission-denied') console.error('Admin check failed:', err);
        return false;
    }
}

/* Build Timestamp: 12/28/2026, 1:30:00 PM MST */
