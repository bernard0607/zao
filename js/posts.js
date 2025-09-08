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
        // Check if user is authenticated
        if (!auth.currentUser) {
            console.error("User not authenticated");
            return { success: false, error: "You must be logged in to create a post." };
        }

        // Upload image to Firebase Storage
        let imageUrl = "";
        if (imageFile) {
            try {
                const storageRef = ref(storage, `posts/${auth.currentUser.uid}/${Date.now()}_${imageFile.name}`);
                const uploadResult = await uploadBytes(storageRef, imageFile);
                console.log("Image uploaded successfully", uploadResult);
                imageUrl = await getDownloadURL(storageRef);
                console.log("Image URL obtained", imageUrl);
            } catch (uploadError) {
                console.error("Error uploading image:", uploadError);
                return { success: false, error: `Error uploading image: ${uploadError.message}` };
            }
        }

        // Add post to Firestore
        try {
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
        } catch (firestoreError) {
            console.error("Error adding post to Firestore:", firestoreError);
            return { success: false, error: `Error saving post data: ${firestoreError.message}` };
        }
    } catch (error) {
        console.error("Error creating post:", error);
        return { success: false, error: error.message || "An unknown error occurred" };
    }
};

// Get all posts (promoted first)
export const getAllPosts = async () => {
    try {
        // Just get all posts without complex filtering to avoid index requirements
        const postsQuery = query(
            collection(db, "posts"),
            orderBy("createdAt", "desc")
        );
        const postsSnapshot = await getDocs(postsQuery);
        const allPosts = postsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        // Filter and sort in memory instead
        const currentDate = new Date();
        
        // Split into promoted and regular posts
        const promotedPosts = allPosts.filter(post => 
            post.promotion?.paid === true && 
            post.promotion?.expiresAt && 
            new Date(post.promotion.expiresAt.seconds * 1000) > currentDate
        );
        
        const regularPosts = allPosts.filter(post => 
            post.promotion?.paid !== true || 
            !post.promotion?.expiresAt || 
            new Date(post.promotion.expiresAt.seconds * 1000) <= currentDate
        );
        
        // Sort promoted posts by expiration date (most recent first)
        promotedPosts.sort((a, b) => {
            const aDate = new Date(a.promotion.expiresAt.seconds * 1000);
            const bDate = new Date(b.promotion.expiresAt.seconds * 1000);
            return bDate - aDate;
        });
        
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

// Update post promotion with payment tracking
export const updatePostPromotion = async (postId, promotionType, paymentId = null) => {
    try {
        // Calculate expiration date based on promotion type
        let expiresAt = new Date();
        let promotionPrice = 0;
        
        switch(promotionType) {
            case "daily":
                expiresAt.setDate(expiresAt.getDate() + 1); // 1 day
                promotionPrice = 50;
                break;
            case "weekly":
                expiresAt.setDate(expiresAt.getDate() + 7); // 7 days
                promotionPrice = 200;
                break;
            case "monthly":
                expiresAt.setMonth(expiresAt.getMonth() + 1); // 1 month
                promotionPrice = 500;
                break;
            case "none":
                expiresAt = null;
                promotionPrice = 0;
                break;
            default:
                expiresAt = null;
                promotionPrice = 0;
        }
        
        // Get current user ID for tracking
        const userId = auth.currentUser?.uid;
        
        // Update post with promotion details
        await updateDoc(doc(db, "posts", postId), {
            "promotion.type": promotionType,
            "promotion.paid": promotionType !== "none",
            "promotion.expiresAt": expiresAt,
            "promotion.price": promotionPrice,
            "promotion.updatedAt": serverTimestamp(),
            "promotion.paymentId": paymentId,
            "promotion.userId": userId
        });
        
        // Also log the promotion in a separate promotions collection for tracking
        if (promotionType !== "none" && userId) {
            await addDoc(collection(db, "promotions"), {
                postId,
                userId,
                type: promotionType,
                price: promotionPrice,
                expiresAt,
                paymentId,
                createdAt: serverTimestamp()
            });
        }
        
        return { success: true, expiresAt, price: promotionPrice };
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
