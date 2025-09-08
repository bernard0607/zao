import { 
    db, 
    collection, 
    getDocs, 
    query, 
    where, 
    orderBy, 
    doc, 
    updateDoc,
    deleteDoc,
    serverTimestamp,
    addDoc,
    storage,
    ref,
    uploadBytes,
    getDownloadURL
} from './firebase.js';
import { auth, checkAuthState } from './auth.js';
// import { auth } from './auth.js'; // ✅ Ensure it's a named export

// Verify admin status and redirect if not admin
export const verifyAdmin = async () => {
    const authState = await checkAuthState();
    if (!authState.loggedIn || !authState.user.isAdmin) {
        window.location.href = "index.html";
    }
};

// ======================== USER MANAGEMENT ========================
export const getAllUsers = async () => {
    try {
        const querySnapshot = await getDocs(collection(db, "users"));
        const users = querySnapshot.docs.map(doc => ({ 
            id: doc.id, 
            ...doc.data(),
            createdAt: doc.data().createdAt?.toDate() || new Date()
        }));
        return { success: true, users: users };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const verifyFarmer = async (userId) => {
    try {
        await updateDoc(doc(db, "users", userId), {
            verified: true,
            verifiedAt: serverTimestamp()
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const suspendUser = async (userId, status) => {
    try {
        await updateDoc(doc(db, "users", userId), {
            suspended: status,
            suspendedAt: status ? serverTimestamp() : null
        });
        return { success: true };
    } catch (error) {
        console.error("Error updating suspension status:", error);
        return { success: false, error: error.message };
    }
};

export const toggleAdminStatus = async (userId, currentStatus) => {
    try {
        await updateDoc(doc(db, "users", userId), {
            isAdmin: !currentStatus
        });
        return { success: true, newStatus: !currentStatus };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// ======================== PROMOTION MANAGEMENT ========================
export const getAllPromotions = async () => {
    try {
        const q = query(
            collection(db, "posts"),
            where("promotion.paid", "==", true),
            orderBy("promotion.expiresAt", "desc")
        );
        const querySnapshot = await getDocs(q);
        
        const promotions = querySnapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                createdAt: data.createdAt?.toDate() || new Date(),
                promotion: {
                    ...data.promotion,
                    expiresAt: data.promotion.expiresAt?.toDate() || new Date()
                }
            };
        });

        return { success: true, promotions: promotions };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const cancelPromotion = async (postId) => {
    try {
        await updateDoc(doc(db, "posts", postId), {
            "promotion.paid": false,
            "promotion.expiresAt": null,
            "promotion.type": "none"
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// ======================== AD MANAGEMENT ========================
export const createAd = async (title, content, durationHours, imageFile, link = '') => {
    try {
        // Upload image to Firebase Storage
        let imageUrl = "";
        if (imageFile) {
            const storageRef = ref(storage, `ads/${Date.now()}_${imageFile.name}`);
            await uploadBytes(storageRef, imageFile);
            imageUrl = await getDownloadURL(storageRef);
        }

        // Calculate expiration date
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + parseInt(durationHours));

        // Add ad to Firestore
        await addDoc(collection(db, "ads"), {
            title: title,
            content: content,
            imageUrl: imageUrl,
            link: link,
            isActive: true,
            expiresAt: expiresAt,
            createdAt: serverTimestamp(),
            createdBy: auth.currentUser.uid,
            impressions: 0,
            clicks: 0
        });

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const getActiveAds = async () => {
    try {
        // Temporary simplified query while index is building
        // Original query with index:
        // const q = query(
        //     collection(db, "ads"),
        //     where("isActive", "==", true),
        //     where("expiresAt", ">", new Date()),
        //     orderBy("expiresAt", "asc")
        // );
        
        // Simplified query that doesn't need the composite index
        const q = query(
            collection(db, "ads")
        );
        const querySnapshot = await getDocs(q);
        
        const now = new Date();
        
        // Filter in memory instead of in the query
        const ads = querySnapshot.docs
            .map(doc => {
                const data = doc.data();
                return {
                    id: doc.id,
                    ...data,
                    createdAt: data.createdAt?.toDate() || new Date(),
                    expiresAt: data.expiresAt?.toDate() || new Date()
                };
            })
            // Apply filters in JavaScript
            .filter(ad => ad.isActive === true && ad.expiresAt > now)
            // Sort by expiration date
            .sort((a, b) => a.expiresAt - b.expiresAt);

        return { success: true, ads: ads };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// Get expired or deactivated ads
export const getExpiredAds = async () => {
    try {
        const q = query(
            collection(db, "ads"),
            where("isActive", "==", false),
            orderBy("createdAt", "desc")
        );
        const querySnapshot = await getDocs(q);
        
        const ads = querySnapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                createdAt: data.createdAt?.toDate() || new Date(),
                expiresAt: data.expiresAt?.toDate() || new Date()
            };
        });

        return { success: true, ads: ads };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const deactivateExpiredAds = async () => {
    try {
        const q = query(
            collection(db, "ads"),
            where("isActive", "==", true),
            where("expiresAt", "<=", new Date())
        );
        const querySnapshot = await getDocs(q);
        
        const batch = [];
        querySnapshot.forEach(doc => {
            batch.push(updateDoc(doc.ref, { isActive: false }));
        });

        await Promise.all(batch);
        return { success: true, count: batch.length };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const deactivateAd = async (adId) => {
    try {
        await updateDoc(doc(db, "ads", adId), {
            isActive: false,
            deactivatedAt: serverTimestamp()
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// ======================== BLOG MANAGEMENT ========================
export const createBlogPost = async (title, content, imageFile) => {
    try {
        // Upload image to Firebase Storage
        let imageUrl = "";
        if (imageFile) {
            const storageRef = ref(storage, `blogs/${Date.now()}_${imageFile.name}`);
            await uploadBytes(storageRef, imageFile);
            imageUrl = await getDownloadURL(storageRef);
        }

        // Add blog post to Firestore
        const userDoc = await getDoc(doc(db, "users", auth.currentUser.uid));
        const userData = userDoc.data();

        await addDoc(collection(db, "blogs"), {
            title: title,
            content: content,
            imageUrl: imageUrl,
            createdAt: serverTimestamp(),
            authorId: auth.currentUser.uid,
            authorName: userData?.name || "Admin",
            status: "published",
            views: 0
        });

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const getAllBlogPosts = async () => {
    try {
        const q = query(
            collection(db, "blogs"),
            orderBy("createdAt", "desc")
        );
        const querySnapshot = await getDocs(q);
        
        const blogs = querySnapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                createdAt: data.createdAt?.toDate() || new Date()
            };
        });

        return { success: true, blogs: blogs };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const updateBlogPost = async (blogId, title, content, imageFile) => {
    try {
        const updateData = {
            title: title,
            content: content,
            updatedAt: serverTimestamp()
        };

        // Upload new image if provided
        if (imageFile) {
            const storageRef = ref(storage, `blogs/${Date.now()}_${imageFile.name}`);
            await uploadBytes(storageRef, imageFile);
            updateData.imageUrl = await getDownloadURL(storageRef);
        }

        await updateDoc(doc(db, "blogs", blogId), updateData);
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const deleteBlogPost = async (blogId) => {
    try {
        await deleteDoc(doc(db, "blogs", blogId));
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// ======================== SUCCESS STORIES MANAGEMENT ========================
const SUCCESS_STORIES_COLLECTION = "success-stories";

export const addSuccessStory = async (title, content, author, imageFile) => {
    try {
        // Upload image to Firebase Storage
        let imageUrl = "";
        if (imageFile) {
            const storageRef = ref(storage, `${SUCCESS_STORIES_COLLECTION}/${Date.now()}_${imageFile.name}`);
            await uploadBytes(storageRef, imageFile);
            imageUrl = await getDownloadURL(storageRef);
        }

        // Add success story to Firestore
        const docRef = await addDoc(collection(db, SUCCESS_STORIES_COLLECTION), {
            title: title.trim(),
            content: content,
            author: author.trim(),
            imageUrl: imageUrl,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            approved: true,
            featured: false,
            viewCount: 0
        });

        return { 
            success: true,
            storyId: docRef.id
        };
    } catch (error) {
        console.error('Error adding success story:', error);
        // Clean up uploaded image if document creation fails
        if (imageUrl) {
            try {
                const imageRef = ref(storage, imageUrl);
                await deleteObject(imageRef);
            } catch (cleanupError) {
                console.error('Error cleaning up image:', cleanupError);
            }
        }
        return { 
            success: false, 
            error: error.message || 'Failed to add success story' 
        };
    }
};

export const updateSuccessStory = async (id, updates) => {
    if (!id) {
        return { success: false, error: 'Story ID is required' };
    }

    try {
        const updateData = {
            ...updates,
            updatedAt: serverTimestamp()
        };

        // Clean up any string fields
        if (updateData.title) updateData.title = updateData.title.trim();
        if (updateData.author) updateData.author = updateData.author.trim();

        await updateDoc(doc(db, SUCCESS_STORIES_COLLECTION, id), updateData);
        return { success: true };
    } catch (error) {
        console.error(`Error updating story ${id}:`, error);
        return { 
            success: false, 
            error: error.message || 'Failed to update success story' 
        };
    }
};

export const getPaginatedStories = async (options = {}) => {
    const {
        limit = 10,
        lastVisible = null,
        status = 'all', // 'all', 'published', 'draft'
        searchTerm = '',
        featuredOnly = false
    } = options;

    try {
        let q = query(
            collection(db, SUCCESS_STORIES_COLLECTION),
            orderBy("createdAt", "desc")
        );

        // Apply filters
        const filters = [];
        
        if (status === 'published') {
            filters.push(where('approved', '==', true));
        } else if (status === 'draft') {
            filters.push(where('approved', '==', false));
        }

        if (featuredOnly) {
            filters.push(where('featured', '==', true));
        }

        // Apply all filters
        if (filters.length > 0) {
            q = query(q, ...filters);
        }

        // Apply pagination
        if (lastVisible) {
            q = query(q, startAfter(lastVisible));
        }
        q = query(q, limit(limit));

        const querySnapshot = await getDocs(q);
        
        // Get the last visible document for pagination
        const lastVisibleDoc = querySnapshot.docs[querySnapshot.docs.length - 1];
        
        const stories = querySnapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                createdAt: data.createdAt?.toDate() || new Date(),
                updatedAt: data.updatedAt?.toDate()
            };
        });

        // Apply search if needed
        const filteredStories = searchTerm 
            ? stories.filter(story => 
                story.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                story.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
                story.author.toLowerCase().includes(searchTerm.toLowerCase())
            )
            : stories;

        return { 
            success: true, 
            stories: filteredStories,
            hasMore: querySnapshot.docs.length === limit,
            lastVisible: lastVisibleDoc
        };
    } catch (error) {
        console.error('Error fetching stories:', error);
        return { 
            success: false, 
            error: error.message || 'Failed to fetch stories' 
        };
    }
};

// Backward compatibility
export const getAllSuccessStories = async () => {
    return getPaginatedStories({ limit: 100 });
};

export const toggleStoryFeature = async (storyId, currentStatus) => {
    if (!storyId) {
        return { success: false, error: 'Story ID is required' };
    }

    try {
        await updateDoc(doc(db, SUCCESS_STORIES_COLLECTION, storyId), {
            featured: currentStatus,
            updatedAt: serverTimestamp()
        });
        return { 
            success: true, 
            newStatus: currentStatus 
        };
    } catch (error) {
        console.error(`Error toggling feature status for story ${storyId}:`, error);
        return { 
            success: false, 
            error: error.message || 'Failed to update featured status' 
        };
    }
};

export const deleteSuccessStory = async (storyId) => {
    if (!storyId) {
        return { success: false, error: 'Story ID is required' };
    }

    try {
        // First get the story to clean up the image
        const storyDoc = await getDoc(doc(db, SUCCESS_STORIES_COLLECTION, storyId));
        
        if (!storyDoc.exists()) {
            return { success: false, error: 'Story not found' };
        }

        const storyData = storyDoc.data();
        
        // Delete the image from storage if it exists
        if (storyData.imageUrl) {
            try {
                const imageRef = ref(storage, storyData.imageUrl);
                await deleteObject(imageRef);
            } catch (cleanupError) {
                console.error('Error deleting story image:', cleanupError);
                // Continue with story deletion even if image deletion fails
            }
        }
        
        // Delete the story document
        await deleteDoc(doc(db, SUCCESS_STORIES_COLLECTION, storyId));
        
        return { success: true };
    } catch (error) {
        console.error(`Error deleting story ${storyId}:`, error);
        return { 
            success: false, 
            error: error.message || 'Failed to delete story' 
        };
    }
};

export const incrementStoryViews = async (storyId) => {
    if (!storyId) return { success: false, error: 'Story ID is required' };
    
    try {
        const storyRef = doc(db, SUCCESS_STORIES_COLLECTION, storyId);
        await updateDoc(storyRef, {
            viewCount: increment(1),
            updatedAt: serverTimestamp()
        });
        return { success: true };
    } catch (error) {
        console.error(`Error incrementing views for story ${storyId}:`, error);
        return { success: false, error: error.message };
    }
};

// ======================== STATISTICS & DASHBOARD ========================
export const getPlatformStats = async () => {
    try {
        // Get total users
        const usersQuery = await getDocs(collection(db, "users"));
        const totalUsers = usersQuery.size;
        const newUsers = usersQuery.docs.filter(doc => {
            const userDate = doc.data().createdAt?.toDate() || new Date();
            return userDate > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // Last 7 days
        }).length;

        // Get total posts
        const postsQuery = await getDocs(collection(db, "posts"));
        const totalPosts = postsQuery.size;
        const activePromotions = postsQuery.docs.filter(doc => {
            const promotion = doc.data().promotion;
            return promotion?.paid && promotion.expiresAt?.toDate() > new Date();
        }).length;

        // Get total revenue (this would normally come from a payments collection)
        const estimatedRevenue = activePromotions * 200; // Average promotion value

        return {
            success: true,
            stats: {
                totalUsers,
                newUsers,
                totalPosts,
                activePromotions,
                estimatedRevenue
            }
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// ======================== SYSTEM MAINTENANCE ========================
export const runSystemCleanup = async () => {
    try {
        // 1. Deactivate expired ads
        const adsResult = await deactivateExpiredAds();
        
        // 2. Deactivate expired promotions
        const promotionsQuery = query(
            collection(db, "posts"),
            where("promotion.paid", "==", true),
            where("promotion.expiresAt", "<=", new Date())
        );
        const promotionsSnapshot = await getDocs(promotionsQuery);
        
        const promotionUpdates = [];
        promotionsSnapshot.forEach(doc => {
            promotionUpdates.push(
                updateDoc(doc.ref, {
                    "promotion.paid": false,
                    "promotion.expiresAt": null,
                    "promotion.type": "none"
                })
            );
        });
        
        await Promise.all(promotionUpdates);
        
        return { 
            success: true,
            deactivatedAds: adsResult.count || 0,
            deactivatedPromotions: promotionUpdates.length
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
};


// ======================== AD MANAGEMENT ========================

// Add this function to get a single ad by ID
export const getAdById = async (adId) => {
    try {
        const docRef = doc(db, "ads", adId);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
            const data = docSnap.data();
            return {
                success: true,
                ad: {
                    id: docSnap.id,
                    ...data,
                    createdAt: data.createdAt?.toDate() || new Date(),
                    startDate: data.startDate?.toDate(),
                    endDate: data.endDate?.toDate(),
                    updatedAt: data.updatedAt?.toDate()
                }
            };
        } else {
            return { success: false, error: "Ad not found" };
        }
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// Add this function to update an existing ad
export const updateAd = async (adId, adData) => {
    try {
        await updateDoc(doc(db, "ads", adId), adData);
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// Add this function to get all ads (including expired)
export const getAllAds = async () => {
    try {
        const q = query(
            collection(db, "ads"),
            orderBy("createdAt", "desc")
        );
        const querySnapshot = await getDocs(q);
        
        const ads = querySnapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                createdAt: data.createdAt?.toDate() || new Date(),
                expiresAt: data.expiresAt?.toDate(),
                startDate: data.startDate?.toDate(),
                endDate: data.endDate?.toDate()
            };
        });

        return { success: true, ads: ads };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// Add this function to delete an ad
export const deleteAd = async (adId) => {
    try {
        await deleteDoc(doc(db, "ads", adId));
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// Add this function to update ad impressions
export const incrementAdImpressions = async (adId) => {
    try {
        await updateDoc(doc(db, "ads", adId), {
            impressions: increment(1),
            lastImpression: serverTimestamp()
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// Add this function to update ad clicks
export const incrementAdClicks = async (adId) => {
    try {
        await updateDoc(doc(db, "ads", adId), {
            clicks: increment(1),
            lastClick: serverTimestamp()
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

