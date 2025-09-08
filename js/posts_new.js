import { 
    db, 
    collection, 
    addDoc, 
    getDocs, 
    query, 
    where, 
    orderBy, 
    serverTimestamp,
    doc,
    getDoc,
    updateDoc,
    deleteDoc,
    storage,
    ref,
    uploadBytes,
    getDownloadURL,
    auth
} from './firebase.js'; // Single import for all required Firebase functions

// Create a new post
export const createPost = async (title, description, price, location, imageFile) => {
    try {
        // Upload image to Firebase Storage
        let imageUrl = "";
        if (imageFile) {
            const storageRef = ref(storage, `posts/${auth.currentUser.uid}/${Date.now()}_${imageFile.name}`);
            await uploadBytes(storageRef, imageFile);
            imageUrl = await getDownloadURL(storageRef);
        }

        // Add post to Firestore
        const postRef = await addDoc(collection(db, "posts"), {
            title,
            description,
            price,
            location,
            imageUrl,
            userId: auth.currentUser.uid,
            createdAt: serverTimestamp(),
            promotion: {
                type: "none",
                paid: false,
                expiresAt: null
            }
        });

        console.log("Post created with ID:", postRef.id);
        return { success: true, postId: postRef.id };
    } catch (error) {
        console.error("Error creating post:", error);
        return { success: false, error: error.message };
    }
};

// Get all posts (promoted first)
export const getAllPosts = async () => {
    try {
        // First get promoted posts
        const promotedQuery = query(
            collection(db, "posts"),
            where("promotion.paid", "==", true),
            where("promotion.expiresAt", ">", new Date()),
            orderBy("promotion.expiresAt", "desc")
        );
        const promotedSnapshot = await getDocs(promotedQuery);
        const promotedPosts = promotedSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Then get regular posts
        const regularQuery = query(
            collection(db, "posts"),
            where("promotion.paid", "==", false),
            orderBy("createdAt", "desc")
        );
        const regularSnapshot = await getDocs(regularQuery);
        const regularPosts = regularSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Combine and return
        return { success: true, posts: [...promotedPosts, ...regularPosts] };
    } catch (error) {
        console.error("Error getting all posts:", error);
        return { success: false, error: error.message };
    }
};

// Get posts by user
export const getUserPosts = async (userId) => {
    try {
        const q = query(
            collection(db, "posts"),
            where("userId", "==", userId),
            orderBy("createdAt", "desc")
        );
        const querySnapshot = await getDocs(q);
        const posts = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        return { success: true, posts };
    } catch (error) {
        console.error("Error getting user posts:", error);
        return { success: false, error: error.message };
    }
};

// Update post promotion
export const updatePostPromotion = async (postId, promotionType) => {
    try {
        // Calculate expiration date based on promotion type
        let expiresAt = new Date();
        switch(promotionType) {
            case "daily":
                expiresAt.setDate(expiresAt.getDate() + 1); // 1 day
                break;
            case "weekly":
                expiresAt.setDate(expiresAt.getDate() + 7); // 7 days
                break;
            case "monthly":
                expiresAt.setMonth(expiresAt.getMonth() + 1); // 1 month
                break;
            default:
                expiresAt = null;
        }
        
        // Update post with promotion details
        await updateDoc(doc(db, "posts", postId), {
            "promotion.type": promotionType,
            "promotion.paid": promotionType !== "none",
            "promotion.expiresAt": expiresAt
        });
        
        return { success: true };
    } catch (error) {
        console.error("Error updating post promotion:", error);
        return { success: false, error: error.message };
    }
};

// Get a single post by ID
export const getPostById = async (postId) => {
    try {
        const postDoc = await getDoc(doc(db, "posts", postId));
        if (postDoc.exists()) {
            return { success: true, post: { id: postDoc.id, ...postDoc.data() } };
        } else {
            return { success: false, error: "Post not found" };
        }
    } catch (error) {
        console.error("Error getting post by ID:", error);
        return { success: false, error: error.message };
    }
};

// Delete a post
export const deletePost = async (postId) => {
    try {
        await deleteDoc(doc(db, "posts", postId));
        return { success: true };
    } catch (error) {
        console.error("Error deleting post:", error);
        return { success: false, error: error.message };
    }
};
