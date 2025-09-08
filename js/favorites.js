import { 
    collection, query, where, getDocs, doc, deleteDoc, 
    onSnapshot, serverTimestamp, setDoc, getDoc, updateDoc 
} from './firebase.js';
import { auth, db } from './firebase.js';

// DOM Elements
const favoritesContainer = document.getElementById('favorites-container');
const emptyState = document.getElementById('empty-favorites');
const errorState = document.getElementById('error-state');
const sortSelect = document.getElementById('sort-favorites');
const clearButton = document.getElementById('clear-favorites');

// State
let favorites = [];
let unsubscribe = null;

// Initialize the page
document.addEventListener('DOMContentLoaded', () => {
    checkAuthState();
    
    // Set up event listeners
    if (sortSelect) {
        sortSelect.addEventListener('change', handleSortChange);
        // Load saved sort preference
        const savedSort = localStorage.getItem('favoritesSort');
        if (savedSort) {
            sortSelect.value = savedSort;
        }
    }
    
    if (clearButton) {
        clearButton.addEventListener('click', handleClearFavorites);
    }
});

// Check authentication state
async function checkAuthState() {
    try {
        console.log('Checking auth state...');
        console.log('Auth object:', auth);
        
        // Wait for auth state to be initialized
        await new Promise(resolve => {
            const unsubscribe = auth.onAuthStateChanged(user => {
                console.log('Auth state changed. User:', user);
                resolve();
                unsubscribe();
            });
        });

        const user = auth.currentUser;
        console.log('Current user:', user);
        
        if (!user) {
            console.log('No user found, redirecting to login...');
            window.location.href = 'login.html';
            return;
        }
        
        console.log('User is authenticated, setting up favorites listener...');
        setupFavoritesListener(user.uid);
    } catch (error) {
        console.error('Auth state error:', error);
        showErrorState('Failed to verify authentication. Please refresh the page.');
    }
}

// Set up real-time listener for favorites
function setupFavoritesListener(userId) {
    showLoadingState();
    
    const q = query(collection(db, 'users', userId, 'favorites'));
    
    // Unsubscribe from previous listener if exists
    if (unsubscribe) {
        unsubscribe();
    }
    
    unsubscribe = onSnapshot(q, 
        async (snapshot) => {
            try {
                favorites = [];
                const productPromises = [];
                
                // Get all favorite products
                for (const doc of snapshot.docs) {
                    const favData = doc.data();
                    productPromises.push(
                        getProductDetails(favData.productId, doc.id)
                    );
                }
                
                // Wait for all product details to load
                const results = await Promise.allSettled(productPromises);
                favorites = results
                    .filter(result => result.status === 'fulfilled' && result.value)
                    .map(result => result.value);
                
                // Apply current sort
                const currentSort = sortSelect ? sortSelect.value : 'recent';
                sortFavorites(currentSort);
                
            } catch (error) {
                console.error('Error loading favorites:', error);
                showErrorState('Failed to load favorites. Please try again.');
            }
        },
        (error) => {
            console.error('Favorites listener error:', error);
            showErrorState('Error updating favorites. Please refresh the page.');
        }
    );
}

// Get product details for a favorite
async function getProductDetails(productId, favoriteId) {
    try {
        const productDoc = await getDoc(doc(db, 'posts', productId));
        if (productDoc.exists()) {
            return {
                id: favoriteId,
                productId,
                ...productDoc.data(),
                // Ensure timestamps are properly handled
                createdAt: productDoc.data().createdAt?.toDate() || new Date(),
                updatedAt: productDoc.data().updatedAt?.toDate() || new Date()
            };
        }
        return null;
    } catch (error) {
        console.error('Error getting product details:', error);
        return null;
    }
}

// Render favorites to the DOM
function renderFavorites() {
    if (!favorites.length) {
        showEmptyState();
        return;
    }
    
    // Clear previous content
    favoritesContainer.innerHTML = '';
    
    // Create product cards
    favorites.forEach(product => {
        const productCard = createProductCard(product);
        favoritesContainer.appendChild(productCard);
    });
    
    // Show the container and hide other states
    favoritesContainer.style.display = 'grid';
    emptyState.style.display = 'none';
    errorState.style.display = 'none';
}

// Create a product card element
function createProductCard(product) {
    const card = document.createElement('div');
    card.className = 'post-card';
    
    // Format price
    const price = product.price ? `KES ${product.price.toLocaleString()}` : 'Price on request';
    
    // Format date
    const date = product.createdAt?.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    }) || '';
    
    // Create card HTML
    card.innerHTML = `
        <div class="post-card-img">
            <img src="${product.imageUrl || 'images/default-post.jpg'}" 
                 alt="${product.title}"
                 onerror="this.src='images/default-post.jpg'">
            <button class="favorite-btn active" 
                    data-id="${product.productId}"
                    data-favorite-id="${product.id}"
                    title="Remove from favorites">
                <i class="fas fa-heart"></i>
            </button>
        </div>
        <div class="post-card-body">
            <h3 class="post-card-title">${product.title || 'Untitled Product'}</h3>
            <p class="post-card-description">
                ${product.description ? product.description.substring(0, 100) : 'No description available'}
                ${product.description && product.description.length > 100 ? '...' : ''}
            </p>
            <div class="post-card-price">${price}</div>
            <div class="post-card-location">
                <i class="fas fa-map-marker-alt"></i>
                <span>${product.location || 'Location not specified'}</span>
            </div>
            <div class="post-card-footer">
                <div class="post-card-date">
                    <i class="far fa-calendar-alt"></i> ${date}
                </div>
                <a href="post-detail.html?id=${product.productId}" class="btn btn-primary btn-sm">
                    View Details
                </a>
            </div>
        </div>
    `;
    
    // Add click handler for the favorite button
    const favoriteBtn = card.querySelector('.favorite-btn');
    favoriteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeFromFavorites(product.productId, product.id);
    });
    
    // Make the whole card clickable
    card.addEventListener('click', (e) => {
        if (!e.target.closest('.favorite-btn') && !e.target.closest('.btn')) {
            window.location.href = `post-detail.html?id=${product.productId}`;
        }
    });
    
    return card;
}

// Remove item from favorites
async function removeFromFavorites(productId, favoriteId) {
    if (!auth.currentUser) {
        showToast('Please log in to manage favorites', 'info');
        return;
    }
    
    const confirmed = await showConfirmationDialog(
        'Remove from Favorites',
        'Are you sure you want to remove this item from your favorites?',
        'Remove',
        'Cancel'
    );
    
    if (!confirmed) return;
    
    try {
        // Optimistic UI update
        const previousFavorites = [...favorites];
        favorites = favorites.filter(f => f.id !== favoriteId);
        
        if (favorites.length === 0) {
            showEmptyState();
        } else {
            renderFavorites();
        }
        
        // Update in database
        await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'favorites', favoriteId));
        
        // Show success message
        showToast('Removed from favorites', 'success');
        
    } catch (error) {
        console.error('Error removing favorite:', error);
        // Revert UI on error
        favorites = previousFavorites;
        renderFavorites();
        showToast('Failed to remove from favorites', 'error');
    }
}

// Clear all favorites
async function handleClearFavorites() {
    if (!favorites.length) return;
    
    const confirmed = await showConfirmationDialog(
        'Clear All Favorites',
        'Are you sure you want to remove all items from your favorites?',
        'Clear All',
        'Cancel'
    );
    
    if (!confirmed) return;
    
    const button = clearButton;
    const originalText = button.innerHTML;
    
    try {
        // Disable button and show loading state
        button.disabled = true;
        button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Removing...';
        
        // Delete all favorites
        const batch = favorites.map(fav => 
            deleteDoc(doc(db, 'users', auth.currentUser.uid, 'favorites', fav.id))
        );
        
        await Promise.all(batch);
        
        // Show empty state
        showEmptyState();
        
        // Show success message
        showToast('All favorites removed', 'success');
        
    } catch (error) {
        console.error('Error clearing favorites:', error);
        showToast('Failed to clear favorites', 'error');
    } finally {
        // Reset button state
        button.disabled = false;
        button.innerHTML = originalText;
    }
}

// Sort favorites
function handleSortChange(e) {
    const sortBy = e.target.value;
    // Save preference
    localStorage.setItem('favoritesSort', sortBy);
    // Apply sort
    sortFavorites(sortBy);
}

function sortFavorites(sortBy) {
    if (!favorites.length) return;
    
    const sortedFavorites = [...favorites];
    
    switch(sortBy) {
        case 'price-low':
            sortedFavorites.sort((a, b) => (a.price || 0) - (b.price || 0));
            break;
        case 'price-high':
            sortedFavorites.sort((a, b) => (b.price || 0) - (a.price || 0));
            break;
        default: // recent
            sortedFavorites.sort((a, b) => {
                const dateA = a.createdAt ? new Date(a.createdAt) : new Date(0);
                const dateB = b.createdAt ? new Date(b.createdAt) : new Date(0);
                return dateB - dateA;
            });
    }
    
    // Only update if the order has changed
    const orderChanged = JSON.stringify(sortedFavorites) !== JSON.stringify(favorites);
    if (orderChanged) {
        favorites = sortedFavorites;
        renderFavorites();
    }
}

// UI State Helpers
function showLoadingState() {
    favoritesContainer.innerHTML = `
        <div class="loading-state">
            <div class="spinner"></div>
            <p>Loading your favorites...</p>
        </div>
    `;
    emptyState.style.display = 'none';
    errorState.style.display = 'none';
}

function showEmptyState() {
    favoritesContainer.style.display = 'none';
    emptyState.style.display = 'flex';
    errorState.style.display = 'none';
}

function showErrorState(message = 'An error occurred') {
    const messageEl = errorState.querySelector('p');
    if (messageEl) {
        messageEl.textContent = message;
    }
    
    favoritesContainer.style.display = 'none';
    emptyState.style.display = 'none';
    errorState.style.display = 'block';
    
    // Add retry functionality
    const retryButton = errorState.querySelector('button');
    if (retryButton) {
        retryButton.onclick = () => window.location.reload();
    }
}

// Show confirmation dialog
function showConfirmationDialog(title, message, confirmText, cancelText) {
    return new Promise((resolve) => {
        const dialog = document.createElement('div');
        dialog.className = 'confirmation-dialog';
        dialog.innerHTML = `
            <div class="confirmation-content">
                <h3>${title}</h3>
                <p>${message}</p>
                <div class="confirmation-buttons">
                    <button id="confirm-action" class="btn btn-danger">${confirmText}</button>
                    <button id="cancel-action" class="btn btn-outline">${cancelText}</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(dialog);
        
        // Show with animation
        setTimeout(() => {
            dialog.style.opacity = '1';
            dialog.querySelector('.confirmation-content').style.transform = 'translateY(0)';
        }, 10);
        
        // Handle button clicks
        dialog.querySelector('#confirm-action').addEventListener('click', () => {
            closeDialog(true);
        });
        
        dialog.querySelector('#cancel-action').addEventListener('click', () => {
            closeDialog(false);
        });
        
        // Close on backdrop click
        dialog.addEventListener('click', (e) => {
            if (e.target === dialog) {
                closeDialog(false);
            }
        });
        
        function closeDialog(result) {
            dialog.style.opacity = '0';
            dialog.querySelector('.confirmation-content').style.transform = 'translateY(20px)';
            
            setTimeout(() => {
                if (dialog.parentNode) {
                    dialog.parentNode.removeChild(dialog);
                }
                resolve(result);
            }, 200);
        }
    });
}

// Show toast notification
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

// Clean up on page unload
window.addEventListener('beforeunload', () => {
    if (unsubscribe) {
        unsubscribe();
    }
});

// Export for testing if needed
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        setupFavoritesListener,
        sortFavorites,
        showToast,
        showConfirmationDialog
    };
}
