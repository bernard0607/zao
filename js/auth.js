// Import authentication and database functions from firebase.js
import { 
    auth, 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword, 
    sendPasswordResetEmail,
    onAuthStateChanged,
    signOut,
    db,
    doc,
    setDoc,
    getDoc
} from './firebase.js';

// ✅ Sign Up Function
export const signUp = async (email, password, name, location, phone) => {
    try {
        // Create user with email and password
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        
        // Create user document in Firestore
        await setDoc(doc(db, "users", user.uid), {
            name,
            email,
            location,
            phone,
            photoUrl: "",
            verified: false,
            isAdmin: false, // Default to regular user
            createdAt: new Date()
        });

        return { success: true, user };
    } catch (error) {
        console.error("Sign-up Error:", error.message);
        return { success: false, error: error.message };
    }
};

// ✅ Login Function (Updated to Redirect Users Based on Role)
export const login = async (email, password) => {
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // Fetch user data from Firestore
        // Redirection will be handled by the calling page or redirectBasedOnAuth
        return { success: true, user };
    } catch (error) {
        console.error("Login Error:", error.message);
        return { success: false, error: error.message };
    }
};

// ✅ Password Reset Function
export const resetPassword = async (email) => {
    try {
        await sendPasswordResetEmail(auth, email);
        return { success: true };
    } catch (error) {
        console.error("Password Reset Error:", error.message);
        return { success: false, error: error.message };
    }
};

// ✅ Logout Function
export const logout = async () => {
    try {
        await signOut(auth);
        return { success: true };
    } catch (error) {
        console.error("Logout Error:", error.message);
        return { success: false, error: error.message };
    }
};

// ✅ Check if user is logged in and admin status
export const checkAuthState = () => {
    return new Promise((resolve) => {
        onAuthStateChanged(auth, async (user) => {
            if (user) {
                // Check user role in Firestore
                const userDoc = await getDoc(doc(db, "users", user.uid));
                const userData = userDoc.data();
                resolve({ 
                    loggedIn: true, 
                    user: { 
                        uid: user.uid, 
                        email: user.email,
                        isAdmin: userData?.isAdmin || false 
                    } 
                });
            } else {
                resolve({ loggedIn: false });
            }
        });
    });
};

// ✅ Redirect based on auth state
export const redirectBasedOnAuth = async () => {
    try {
        // Check if there's a redirect parameter in the URL
        const urlParams = new URLSearchParams(window.location.search);
        const redirectUrl = urlParams.get('redirect');
        
        const authState = await checkAuthState();
        if (authState.loggedIn) {
            // If a specific redirect URL is provided and it's a valid internal page, use it
            if (redirectUrl && !redirectUrl.includes('://') && !redirectUrl.startsWith('//')) {
                window.location.href = redirectUrl;
                return;
            }
            
            // Otherwise, use default redirects based on role
            if (authState.user.isAdmin) {
                window.location.href = "admin.html"; // Redirect Admins
            } else {
                window.location.href = "user-profile.html"; // Redirect Regular Users
            }
        }
    } catch (error) {
        console.error("Redirect error:", error);
        // Don't redirect on error, stay on current page
    }
};

export { auth }; // ✅ Explicit named export
