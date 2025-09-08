import { 
    auth,
    db,
    onAuthStateChanged,
    doc,
    getDoc,
    updateDoc,
    arrayUnion,
    arrayRemove,
    serverTimestamp
} from './firebase.js';

import { getAllPosts, getPostById } from './posts.js';

// DOM Elements
const postsContainer = document.getElementById('user-posts-container');
const searchProductInput = document.getElementById('search-product');
const categorySelect = document.getElementById('category');
const searchLocationInput = document.getElementById('search-location');
const locationDropdown = document.getElementById('location-dropdown');
const sortSelect = document.getElementById('sort');
const minPriceInput = document.getElementById('min-price');
const maxPriceInput = document.getElementById('max-price');

// Debounce function to limit how often a function is called
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Global variables
let allPosts = [];
let filteredPosts = [];

// Initialize page
document.addEventListener('DOMContentLoaded', async () => {
    // Check auth state
    onAuthStateChanged(auth, (user) => {
        const authButtons = document.querySelector('.auth-buttons');
        const userMenu = document.querySelector('.user-menu');
        
        if (user) {
            // User is signed in
            authButtons.style.display = 'none';
            userMenu.style.display = 'flex';
            
            // Update user name
            const userName = document.querySelector('.user-name');
            userName.textContent = user.displayName || user.email;
            
            // Add dropdown functionality
            userMenu.addEventListener('click', () => {
                // Toggle dropdown menu
                const dropdown = document.createElement('div');
                dropdown.className = 'user-dropdown';
                
                // Check if dropdown already exists
                if (document.querySelector('.user-dropdown')) {
                    document.querySelector('.user-dropdown').remove();
                    return;
                }
                
                dropdown.innerHTML = `
                    <a href="user-profile.html"><i class="fas fa-user"></i> Profile</a>
                    <a href="settings.html"><i class="fas fa-cog"></i> Settings</a>
                    <a href="#" id="logout-btn"><i class="fas fa-sign-out-alt"></i> Logout</a>
                `;
                
                userMenu.appendChild(dropdown);
                
                // Add logout functionality
                document.getElementById('logout-btn').addEventListener('click', async (e) => {
                    e.preventDefault();
                    try {
                        await auth.signOut();
                        window.location.href = 'index.html';
                    } catch (error) {
                        console.error('Error signing out: ', error);
                    }
                });
            });
            
            // Close dropdown when clicking outside
            document.addEventListener('click', (e) => {
                if (!userMenu.contains(e.target) && document.querySelector('.user-dropdown')) {
                    document.querySelector('.user-dropdown').remove();
                }
            });
        } else {
            // User is signed out
            authButtons.style.display = 'flex';
            userMenu.style.display = 'none';
        }
    });
    
    // Load all posts
    await loadPosts();
    
    // Add event listeners for filters
    searchProductInput.addEventListener('input', debounce(applyFilters, 300));
    categorySelect.addEventListener('change', applyFilters);
    searchLocationInput.addEventListener('input', debounce(applyFilters, 300));
    locationDropdown.addEventListener('change', handleLocationDropdown);
    sortSelect.addEventListener('change', applyFilters);
    
    // Add event listeners for price range inputs
    minPriceInput.addEventListener('input', debounce(applyFilters, 300));
    maxPriceInput.addEventListener('input', debounce(applyFilters, 300));
    
    // Prevent negative numbers in price inputs
    [minPriceInput, maxPriceInput].forEach(input => {
        input.addEventListener('blur', (e) => {
            if (e.target.value && parseFloat(e.target.value) < 0) {
                e.target.value = '';
                applyFilters();
            }
        });
    });
    
    // Add event listener for clear filters button
    const clearFiltersBtn = document.getElementById('clear-filters');
    if (clearFiltersBtn) {
        clearFiltersBtn.addEventListener('click', clearAllFilters);
    }
});

// Load all posts
async function loadPosts() {
    console.log('Starting to load posts...');
    postsContainer.innerHTML = '<div class="loading">Loading posts...</div>';
    
    try {
        console.log('Calling getAllPosts()...');
        const result = await getAllPosts();
        console.log('getAllPosts result:', result);
        
        if (result.success) {
            console.log(`Found ${result.posts ? result.posts.length : 0} posts`);
            allPosts = result.posts || [];
            filteredPosts = [...allPosts];
            
            if (allPosts.length === 0) {
                console.log('No posts found in the database');
                postsContainer.innerHTML = `
                    <div class="no-posts">
                        <i class="fas fa-seedling"></i>
                        <p>No products found. Be the first to <a href="post-create.html">add a product</a>!</p>
                    </div>
                `;
            } else {
                console.log('Rendering posts...');
                renderPosts(filteredPosts);
            }
        } else {
            console.error('Error in getAllPosts:', result.error);
            postsContainer.innerHTML = `
                <div class="error">
                    <i class="fas fa-exclamation-triangle"></i>
                    <p>Error loading products: ${result.error || 'Unknown error'}</p>
                </div>
            `;
        }
    } catch (error) {
        console.error('Error in loadPosts:', error);
        postsContainer.innerHTML = `
            <div class="error">
                <i class="fas fa-exclamation-triangle"></i>
                <p>Failed to load products. Please try again later.</p>
                <p><small>${error.message || ''}</small></p>
            </div>
        `;
    }
}

// Render posts to the DOM
function renderPosts(posts) {
    if (posts.length === 0) {
        // Check if any filters are active
        const hasActiveFilters = 
            searchProductInput.value || 
            categorySelect.value !== 'all' || 
            searchLocationInput.value || 
            minPriceInput.value || 
            maxPriceInput.value;
            
        if (hasActiveFilters) {
            // Show message about no results with current filters
            postsContainer.innerHTML = `
                <div class="empty-state" style="text-align: center; padding: 2rem;">
                    <div style="font-size: 3rem; color: #e0e0e0; margin-bottom: 1rem;">
                        <i class="fas fa-search"></i>
                    </div>
                    <h3>No matching products found</h3>
                    <p>We couldn't find any products matching your current filters.</p>
                    <p>Try adjusting your search criteria or <a href="#" id="clear-filters-inline" style="color: var(--primary-color); text-decoration: underline;">clear all filters</a> to see more results.</p>
                </div>
            `;
            
            // Add event listener to the clear filters link
            const clearFiltersLink = document.getElementById('clear-filters-inline');
            if (clearFiltersLink) {
                clearFiltersLink.addEventListener('click', (e) => {
                    e.preventDefault();
                    clearAllFilters();
                });
            }
        } else {
            // Show message about no posts available
            postsContainer.innerHTML = `
                <div class="empty-state" style="text-align: center; padding: 2rem;">
                    <div style="font-size: 3rem; color: #e0e0e0; margin-bottom: 1rem;">
                        <i class="fas fa-seedling"></i>
                    </div>
                    <h3>No products available</h3>
                    <p>There are currently no products listed. Check back later or add your own product!</p>
                    <a href="post-create.html" class="btn" style="margin-top: 1rem; display: inline-block;">
                        <i class="fas fa-plus"></i> Add Product
                    </a>
                </div>
            `;
        }
        return;
    }
    
    postsContainer.innerHTML = '';
    
    posts.forEach(post => {
        const postCard = document.createElement('div');
        postCard.className = 'post-card';
        
        // Determine promotion badge type and text based on promotion type
        let promotionBadge = '';
        if (post.promotion?.paid && post.promotion.expiresAt) {
            const expiryDate = new Date(post.promotion.expiresAt.seconds * 1000);
            if (expiryDate > new Date()) {
                const badgeType = post.promotion.type || 'default';
                let badgeClass = '';
                let badgeText = '';
                
                switch(badgeType) {
                    case 'daily':
                        badgeClass = 'daily-promo';
                        badgeText = 'DAILY PROMO';
                        break;
                    case 'weekly':
                        badgeClass = 'weekly-promo';
                        badgeText = 'MOST POPULAR';
                        break;
                    case 'monthly':
                        badgeClass = 'monthly-promo';
                        badgeText = 'PREMIUM LISTING';
                        break;
                    default:
                        badgeClass = 'promoted';
                        badgeText = 'PROMOTED';
                }
                
                promotionBadge = `<span class="post-card-promoted ${badgeClass}">${badgeText}</span>`;
            }
        }
        
        // Format timestamp if it exists
        const timestamp = post.createdAt ? new Date(post.createdAt.seconds * 1000) : new Date();
        const formattedDate = timestamp.toLocaleDateString();
        
        postCard.innerHTML = `
            <div class="post-card-img">
                <img src="${post.imageUrl || 'images/default-post.jpg'}" alt="${post.title}" onerror="this.src='images/default-post.jpg'">
                ${promotionBadge}
                <button class="favorite-btn" data-id="${post.id}" title="Add to favorites">
                    <i class="far fa-heart"></i>
                </button>
            </div>
            <div class="post-card-body">
                <h3 class="post-card-title">${post.title}</h3>
                <p class="post-card-description">${post.description ? post.description.substring(0, 100) : ''}${post.description && post.description.length > 100 ? '...' : ''}</p>
                <div class="post-card-price">KES ${post.price || 'Price on request'}</div>
                <div class="post-card-location">
                    <i class="fas fa-map-marker-alt"></i>
                    <span>${post.location || 'Location not specified'}</span>
                </div>
                <div class="post-card-footer">
                    <div class="post-card-date"><i class="far fa-calendar-alt"></i> ${formattedDate}</div>
                    <a href="post-detail.html?id=${post.id}" class="btn btn-primary btn-sm">View Details</a>
                </div>
            </div>
        `;
        
        // Add click event to the post card
        postCard.addEventListener('click', (e) => {
            // Exclude clicks on favorite button and view details button
            if (!e.target.closest('.favorite-btn') && !e.target.closest('.btn')) {
                window.location.href = `post-detail.html?id=${post.id}`;
            }
        });
        
        // Add favorite functionality
        const favoriteBtn = postCard.querySelector('.favorite-btn');
        favoriteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFavorite(post.id, favoriteBtn);
        });
        
        postsContainer.appendChild(postCard);
    });
    
    // Check if posts are already in favorites
    checkFavorites();
}

// Toggle favorite status
async function toggleFavorite(postId, buttonElement) {
    if (!auth.currentUser) {
        showToast('Please log in to save favorites', 'info');
        return;
    }
    
    const icon = buttonElement.querySelector('i');
    const isFavorite = icon.classList.contains('fas');
    
    // Show loading state
    icon.className = 'fas fa-spinner fa-spin';
    buttonElement.disabled = true;
    
    try {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        const userSnap = await getDoc(userRef);
        
        if (!userSnap.exists()) {
            await setDoc(userRef, {
                favorites: [],
                email: auth.currentUser.email,
                displayName: auth.currentUser.displayName || '',
                photoURL: auth.currentUser.photoURL || '',
                createdAt: serverTimestamp(),
                lastActive: serverTimestamp()
            }, { merge: true });
        }
        
        // Get current user data and ensure favorites field exists
        const userData = userSnap.exists() ? userSnap.data() : { favorites: [] };
        let favorites = userData.favorites || [];
        
        if (isFavorite) {
            // Remove from favorites
            favorites = favorites.filter(id => id !== postId);
            await updateDoc(userRef, { 
                favorites: favorites,
                lastActive: serverTimestamp() 
            });
            
            // Update UI
            icon.className = 'far fa-heart';
            buttonElement.title = 'Add to favorites';
            buttonElement.classList.remove('active');
            
            // Update all instances of this favorite button
            document.querySelectorAll(`.favorite-btn[data-id="${postId}"]`).forEach(btn => {
                if (btn !== buttonElement) {
                    const btnIcon = btn.querySelector('i');
                    btnIcon.className = 'far fa-heart';
                    btn.title = 'Add to favorites';
                    btn.classList.remove('active');
                }
            });
            
            showToast('Removed from favorites', 'success');
        } else {
            // Add to favorites
            if (!favorites.includes(postId)) {
                favorites.push(postId);
                await updateDoc(userRef, { 
                    favorites: favorites,
                    lastActive: serverTimestamp() 
                });
            }
            
            // Update UI with animation
            icon.className = 'fas fa-heart';
            buttonElement.title = 'Remove from favorites';
            buttonElement.classList.add('active');
            
            // Add pulse animation
            buttonElement.classList.add('pulse');
            setTimeout(() => buttonElement.classList.remove('pulse'), 500);
            
            // Update all instances of this favorite button
            document.querySelectorAll(`.favorite-btn[data-id="${postId}"]`).forEach(btn => {
                if (btn !== buttonElement) {
                    const btnIcon = btn.querySelector('i');
                    btnIcon.className = 'fas fa-heart';
                    btn.title = 'Remove from favorites';
                    btn.classList.add('active');
                }
            });
            
            showToast('Added to favorites', 'success');
        }
    } catch (error) {
        console.error('Error updating favorites:', error);
        // Revert UI state on error
        icon.className = isFavorite ? 'fas fa-heart' : 'far fa-heart';
        showToast('Failed to update favorites. Please try again.', 'error');
    } finally {
        // Re-enable button
        buttonElement.disabled = false;
    }
}

// Apply filters to posts
function applyFilters() {
    const searchTerm = searchProductInput.value.toLowerCase();
    const category = categorySelect.value;
    const location = searchLocationInput.value.toLowerCase();
    const sortBy = sortSelect.value;
    const minPrice = parseFloat(minPriceInput.value);
    const maxPrice = parseFloat(maxPriceInput.value);
    
    // Validate price range
    if (minPriceInput.value && isNaN(minPrice)) {
        minPriceInput.value = '';
    }
    if (maxPriceInput.value && isNaN(maxPrice)) {
        maxPriceInput.value = '';
    }
    
    filteredPosts = allPosts.filter(post => {
        // Filter by search term
        const titleMatch = post.title?.toLowerCase().includes(searchTerm) || false;
        const descMatch = post.description?.toLowerCase().includes(searchTerm) || false;
        
        // Filter by category (if not 'all')
        const categoryMatch = category === 'all' || post.category === category;
        
        // Filter by location
        const locationMatch = !location || post.location?.toLowerCase().includes(location) || false;
        
        // Filter by price range
        const postPrice = parseFloat(post.price) || 0;
        let priceMatch = true;
        
        if (minPriceInput.value && !isNaN(minPrice)) {
            priceMatch = priceMatch && postPrice >= minPrice;
        }
        if (maxPriceInput.value && !isNaN(maxPrice)) {
            priceMatch = priceMatch && postPrice <= maxPrice;
        }
        
        // If min > max, show no results
        if (minPriceInput.value && maxPriceInput.value && minPrice > maxPrice) {
            priceMatch = false;
        }
        
        return (titleMatch || descMatch) && categoryMatch && locationMatch && priceMatch;
    });
    
    // Sort posts
    sortPosts(sortBy);
    
    // Show no results message if needed
    if (minPriceInput.value && maxPriceInput.value && minPrice > maxPrice) {
        showToast('Minimum price cannot be greater than maximum price', 'error');
    }
    
    // Render filtered posts
    renderPosts(filteredPosts);
}

// Handle location dropdown selection
function handleLocationDropdown() {
    const selectedLocation = locationDropdown.value;
    
    if (selectedLocation !== 'all') {
        searchLocationInput.value = selectedLocation;
        // Trigger input event to ensure filter is applied
        const event = new Event('input', { bubbles: true });
        searchLocationInput.dispatchEvent(event);
    } else {
        searchLocationInput.value = '';
        // Trigger input event to ensure filter is applied
        const event = new Event('input', { bubbles: true });
        searchLocationInput.dispatchEvent(event);
    }
    
    // Apply filters immediately
    applyFilters();
}

// Sort posts based on selected option
function sortPosts(sortBy) {
    switch (sortBy) {
        case 'newest':
            filteredPosts.sort((a, b) => {
                const dateA = a.createdAt ? new Date(a.createdAt.seconds * 1000) : new Date(0);
                const dateB = b.createdAt ? new Date(b.createdAt.seconds * 1000) : new Date(0);
                return dateB - dateA;
            });
            break;
        case 'price-low':
            filteredPosts.sort((a, b) => parseFloat(a.price || 0) - parseFloat(b.price || 0));
            break;
        case 'price-high':
            filteredPosts.sort((a, b) => parseFloat(b.price || 0) - parseFloat(a.price || 0));
            break;
        case 'promoted':
            filteredPosts.sort((a, b) => {
                const aPromoted = a.promotion?.paid && new Date(a.promotion.expiresAt) > new Date();
                const bPromoted = b.promotion?.paid && new Date(b.promotion.expiresAt) > new Date();
                return bPromoted - aPromoted;
            });
            break;
    }
}

// Check if posts are in favorites
async function checkFavorites() {
    // Only check favorites if logged in
    if (!auth.currentUser) return;
    
    try {
        const userRef = doc(db, 'users', auth.currentUser.uid);
        const userSnap = await getDoc(userRef);
        
        if (userSnap.exists()) {
            const userData = userSnap.data();
            const favorites = userData.favorites || [];
            
            // Update UI for each favorite
            favorites.forEach(favoriteId => {
                const favoriteButtons = document.querySelectorAll(`.favorite-btn[data-id="${favoriteId}"]`);
                favoriteButtons.forEach(favoriteBtn => {
                    const icon = favoriteBtn.querySelector('i');
                    icon.classList.remove('far');
                    icon.classList.add('fas');
                    favoriteBtn.classList.add('active');
                    favoriteBtn.title = 'Remove from favorites';
                });
            });
        }
    } catch (error) {
        console.error('Error checking favorites:', error);
    }
}

// Clear all filters and reset the view
function clearAllFilters() {
    // Reset all input fields
    searchProductInput.value = '';
    categorySelect.value = 'all';
    searchLocationInput.value = '';
    locationDropdown.value = 'all';
    minPriceInput.value = '';
    maxPriceInput.value = '';
    sortSelect.value = 'newest';
    
    // Re-apply filters to show all posts
    applyFilters();
    
    // Show a toast notification
    showToast('All filters have been cleared', 'success');
}

// Make our toggleFavorite function available globally for use in post-detail.html
window.toggleFavorite = toggleFavorite;

// Toast notification function
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    
    // Style the toast
    Object.assign(toast.style, {
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        padding: '12px 24px',
        borderRadius: '4px',
        backgroundColor: type === 'error' ? '#f44336' : 
                        type === 'success' ? '#4CAF50' :
                        type === 'warning' ? '#FF9800' : '#2196F3',
        color: 'white',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        zIndex: '1000',
        transform: 'translateX(120%)',
        transition: 'transform 0.3s ease-out',
        maxWidth: '300px',
        wordBreak: 'break-word'
    });
    
    document.body.appendChild(toast);
    
    // Animate in
    setTimeout(() => {
        toast.style.transform = 'translateX(0)';
    }, 10);
    
    // Auto remove after delay
    setTimeout(() => {
        toast.style.transform = 'translateX(120%)';
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 300);
    }, 3000);
}

