import { checkAuthState, redirectBasedOnAuth } from './auth.js';
import { getAllPosts } from './posts.js';
import { getActiveAds } from './admin.js';

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', async () => {
    // Check auth state and update UI accordingly
    const authState = await checkAuthState();
    updateAuthUI(authState);

    // Load posts on the posts page
    if (window.location.pathname.includes('posts.html')) {
        loadPosts();
    }

    // Initialize ads
    await initAds(); // Changed from loadAds() to initAds() to respect dismissal cookie
});

// Update UI based on authentication state
function updateAuthUI(authState) {
    const authButtons = document.querySelector('.auth-buttons');
    const userMenu = document.querySelector('.user-menu');
    const userAvatar = document.querySelector('.user-avatar');
    const userName = document.querySelector('.user-name');
    
    if (authState.loggedIn) {
        // User is logged in
        if (authButtons) authButtons.style.display = 'none';
        if (userMenu) {
            userMenu.style.display = 'flex';
            if (userAvatar) {
                userAvatar.src = authState.user.photoUrl || 'images/default-avatar.jpg';
            }
            if (userName) {
                userName.textContent = authState.user.name || 'User';
            }
        }
    } else {
        // User is not logged in
        if (authButtons) authButtons.style.display = 'flex';
        if (userMenu) userMenu.style.display = 'none';
    }
}

// Load and display posts
async function loadPosts() {
    const postsContainer = document.getElementById('posts-container');
    if (!postsContainer) return;

    const loadingIndicator = document.createElement('div');
    loadingIndicator.className = 'loading';
    loadingIndicator.textContent = 'Loading posts...';
    postsContainer.appendChild(loadingIndicator);

    const result = await getAllPosts();
    postsContainer.removeChild(loadingIndicator);

    if (result.success) {
        if (result.posts.length === 0) {
            postsContainer.innerHTML = '<p class="no-posts">No posts found. Be the first to create one!</p>';
            return;
        }

        result.posts.forEach(post => {
            const postElement = createPostElement(post);
            postsContainer.appendChild(postElement);
        });
    } else {
        postsContainer.innerHTML = `<p class="error">Error loading posts: ${result.error}</p>`;
    }
}

// Create HTML element for a post
function createPostElement(post) {
    const postElement = document.createElement('div');
    postElement.className = 'post-card';
    
    const promotionBadge = post.promotion.paid && post.promotion.expiresAt > new Date() 
        ? `<span class="post-card-promoted">Promoted</span>` 
        : '';

    postElement.innerHTML = `
        <div class="post-card-img">
            <img src="${post.imageUrl || 'images/default-post.jpg'}" alt="${post.title}">
        </div>
        <div class="post-card-body">
            ${promotionBadge}
            <h3 class="post-card-title">${post.title}</h3>
            <p class="post-card-description">${post.description}</p>
            <div class="post-card-price">KES ${post.price}</div>
            <div class="post-card-location">
                <i class="fas fa-map-marker-alt"></i>
                <span>${post.location}</span>
            </div>
            <div class="post-card-footer">
                <div class="post-card-user">
                    <img src="images/default-avatar.jpg" alt="User">
                    <span>${post.userName || 'User'}</span>
                </div>
                <div class="post-card-actions">
                    <i class="far fa-heart"></i>
                    <i class="far fa-comment"></i>
                </div>
            </div>
        </div>
    `;

    return postElement;
}

// Ad rotation and management
const adManager = {
    currentAdIndex: 0,
    rotationInterval: null,
    rotationDelay: 15000, // 15 seconds between ad rotations
    maxAdsToShow: 3, // Maximum number of different ads to show in rotation
    
    // Initialize ad manager
    init: async function() {
        // Clear any existing intervals
        if (this.rotationInterval) {
            clearInterval(this.rotationInterval);
        }
        
        // Load ads
        const result = await getActiveAds();
        if (result.success && result.ads.length > 0) {
            this.ads = result.ads;
            this.setupAdContainer();
            this.startRotation();
        }
    },
    
    // Set up the ad container
    setupAdContainer: function() {
        // Create or get container
        let container = document.getElementById('floating-ad-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'floating-ad-container';
            document.body.appendChild(container);
        }
        this.container = container;
        
        // Add navigation controls
        if (this.ads.length > 1) {
            container.innerHTML = `
                <div class="ad-nav">
                    <button class="ad-prev" aria-label="Previous ad">❮</button>
                    <span class="ad-counter">1/${this.ads.length}</span>
                    <button class="ad-next" aria-label="Next ad">❯</button>
                </div>
                <div class="ad-content-wrapper"></div>
            `;
            
            // Add event listeners for navigation
            container.querySelector('.ad-prev').addEventListener('click', () => this.showPreviousAd());
            container.querySelector('.ad-next').addEventListener('click', () => this.showNextAd());
        } else {
            container.innerHTML = '<div class="ad-content-wrapper"></div>';
        }
        
        this.contentWrapper = container.querySelector('.ad-content-wrapper');
    },
    
    // Start rotating through ads
    startRotation: function() {
        // Show first ad immediately
        this.showAd(0);
        
        // Set up rotation if multiple ads
        if (this.ads.length > 1) {
            this.rotationInterval = setInterval(() => {
                this.showNextAd();
            }, this.rotationDelay);
            
            // Pause rotation when hovering over ad
            this.container.addEventListener('mouseenter', () => {
                if (this.rotationInterval) {
                    clearInterval(this.rotationInterval);
                }
            });
            
            // Resume rotation when mouse leaves
            this.container.addEventListener('mouseleave', () => {
                if (this.ads.length > 1) {
                    this.rotationInterval = setInterval(() => {
                        this.showNextAd();
                    }, this.rotationDelay);
                }
            });
        }
    },
    
    // Show specific ad by index
    showAd: function(index) {
        if (index < 0 || index >= this.ads.length) return;
        
        this.currentAdIndex = index;
        const ad = this.ads[index];
        
        // Update counter if it exists
        const counter = this.container.querySelector('.ad-counter');
        if (counter) {
            counter.textContent = `${index + 1}/${this.ads.length}`;
        }
        
        // Create and show the ad
        this.contentWrapper.innerHTML = this.createAdHTML(ad);
        
        // Add click tracking
        const link = this.contentWrapper.querySelector('a');
        if (link && ad.id) {
            link.addEventListener('click', () => {
                incrementAdClicks(ad.id).catch(console.error);
            });
        }
        
        // Track impression
        if (ad.id) {
            incrementAdImpressions(ad.id).catch(console.error);
        }
        
        // Add close button functionality
        const closeBtn = this.contentWrapper.querySelector('.ad-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.closeAd();
            });
        }
    },
    
    // Show next ad in rotation
    showNextAd: function() {
        const nextIndex = (this.currentAdIndex + 1) % this.ads.length;
        this.showAd(nextIndex);
    },
    
    // Show previous ad
    showPreviousAd: function() {
        const prevIndex = (this.currentAdIndex - 1 + this.ads.length) % this.ads.length;
        this.showAd(prevIndex);
    },
    
    // Close the ad
    closeAd: function() {
        if (this.rotationInterval) {
            clearInterval(this.rotationInterval);
        }
        this.container.style.animation = 'fadeOut 0.3s ease forwards';
        setTimeout(() => {
            if (this.container.parentNode) {
                this.container.remove();
                setAdDismissed();
            }
        }, 300);
    },
    
    // Create HTML for an ad
    createAdHTML: function(ad) {
        return `
            <div class="ad-container">
                <button class="ad-close" aria-label="Close ad">&times;</button>
                <span class="ad-badge">Sponsored</span>
                ${ad.imageUrl ? `<img src="${ad.imageUrl}" alt="${ad.title}" loading="lazy">` : ''}
                <div class="ad-text">
                    <h4>${ad.title}</h4>
                    ${ad.content ? `<p>${ad.content}</p>` : ''}
                    ${ad.targetUrl ? `<a href="${ad.targetUrl}" target="_blank" class="btn btn-primary" style="margin-top: 10px; display: inline-block;">Learn More</a>` : ''}
                </div>
            </div>
        `;
    }
};

// Load and manage ads with rotation
async function loadAds() {
    const result = await getActiveAds();
    if (result.success && result.ads.length > 0) {
        // Limit number of ads to show
        const adsToShow = result.ads.slice(0, adManager.maxAdsToShow);
        
        // Shuffle ads for variety
        const shuffledAds = [...adsToShow].sort(() => 0.5 - Math.random());
        
        // Initialize ad manager with filtered ads
        adManager.ads = shuffledAds;
        adManager.init();
        
        // Add styles if not already added
        if (!document.getElementById('ad-styles')) {
                const style = document.createElement('style');
                style.id = 'ad-styles';
                style.textContent = `
                    #floating-ad-container {
                        position: fixed;
                        bottom: 20px;
                        right: 20px;
                        z-index: 9999;
                        max-width: 350px;
                        width: 90%;
                        transition: all 0.3s ease;
                        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', sans-serif;
                    }
                    
                    .ad-nav {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        background: rgba(255, 255, 255, 0.95);
                        padding: 8px 12px;
                        border-radius: 20px 20px 0 0;
                        box-shadow: 0 -2px 10px rgba(0,0,0,0.1);
                    }
                    
                    .ad-nav button {
                        background: #f0f0f0;
                        border: none;
                        border-radius: 50%;
                        width: 28px;
                        height: 28px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        font-size: 14px;
                        color: #555;
                        transition: all 0.2s ease;
                    }
                    
                    .ad-nav button:hover {
                        background: #4CAF50;
                        color: white;
                    }
                    
                    .ad-counter {
                        font-size: 12px;
                        color: #666;
                        font-weight: 500;
                    }
                    
                    .ad-content-wrapper {
                        position: relative;
                    }
                    
                    .ad-container {
                        background: white;
                        border-radius: 0 0 12px 12px;
                        box-shadow: 0 4px 20px rgba(0,0,0,0.15);
                        overflow: hidden;
                        transform: translateY(0);
                        opacity: 1;
                        animation: slideIn 0.3s ease forwards;
                        position: relative;
                    }
                    
                    @keyframes slideIn {
                        from {
                            opacity: 0;
                            transform: translateY(10px);
                        }
                        to {
                            opacity: 1;
                            transform: translateY(0);
                        }
                    }`;
                    
                    @keyframes slideUp {
                        to {
                            transform: translateY(0);
                            opacity: 1;
                        }
                    }
                    
                    .ad-close {
                        position: absolute;
                        top: 8px;
                        right: 8px;
                        width: 24px;
                        height: 24px;
                        border-radius: 50%;
                        background: rgba(0,0,0,0.6);
                        color: white;
                        border: none;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        z-index: 2;
                        padding: 0;
                        font-size: 16px;
                        line-height: 1;
                    }
                    
                    .ad-close:hover {
                        background: rgba(0,0,0,0.8);
                    }
                    
                    .ad-content {
                        padding: 0;
                        position: relative;
                    }
                    
                    .ad-content img {
                        width: 100%;
                        height: auto;
                        display: block;
                    }
                    
                    .ad-text {
                        padding: 15px;
                    }
                    
                    .ad-text h4 {
                        margin: 0 0 8px 0;
                        color: #1a1a1a;
                        font-size: 16px;
                    }
                    
                    .ad-text p {
                        margin: 0;
                        color: #666;
                        font-size: 14px;
                        line-height: 1.4;
                    }
                    
                    .ad-badge {
                        position: absolute;
                        top: 8px;
                        left: 8px;
                        background: rgba(0,0,0,0.7);
                        color: white;
                        font-size: 10px;
                        padding: 2px 8px;
                        border-radius: 10px;
                        font-weight: 500;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                    }
                    
                    @media (max-width: 480px) {
                        #floating-ad-container {
                            left: 50%;
                            right: auto;
                            transform: translateX(-50%);
                            max-width: 90%;
                        }
                        
                        .ad-container {
                            width: 100%;
                        }
                    }
                `;
                document.head.appendChild(style);
            }
        }
        
        // Clear previous ads
        adContainer.innerHTML = '';
        
        // Get a random ad from the active ads
        const ad = result.ads[Math.floor(Math.random() * result.ads.length)];
        
        // Create ad element
        const adElement = document.createElement('div');
        adElement.className = 'ad-container';
        adElement.innerHTML = `
            <div class="ad-content">
                <button class="ad-close" aria-label="Close ad">&times;</button>
                <span class="ad-badge">Sponsored</span>
                ${ad.imageUrl ? `<img src="${ad.imageUrl}" alt="${ad.title}" loading="lazy">` : ''}
                <div class="ad-text">
                    <h4>${ad.title}</h4>
                    ${ad.content ? `<p>${ad.content}</p>` : ''}
                    ${ad.targetUrl ? `<a href="${ad.targetUrl}" class="btn btn-primary" style="margin-top: 10px; display: inline-block;">Learn More</a>` : ''}
                </div>
            </div>
        `;
        
        adContainer.appendChild(adElement);
        
        // Add click tracking if target URL exists
        if (ad.id && ad.targetUrl) {
            const link = adElement.querySelector('a');
            if (link) {
                link.addEventListener('click', () => {
                    // Track the click
                    incrementAdClicks(ad.id).catch(console.error);
                    
                    // Open in new tab after a small delay to ensure tracking completes
                    setTimeout(() => {
                        window.open(ad.targetUrl, '_blank');
                    }, 100);
                });
            }
        }
        
        // Track impression
        if (ad.id) {
            incrementAdImpressions(ad.id).catch(console.error);
        }
        
        // Close functionality
        const closeBtn = adElement.querySelector('.ad-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.preventDefault();
                adElement.style.animation = 'fadeOut 0.3s ease forwards';
                setTimeout(() => {
                    adElement.remove();
                    // Optionally set a cookie to not show ads for a while
                    setAdDismissed();
                }, 300);
            });
        }
        
        // Auto-dismiss after 30 seconds
        const dismissTimeout = setTimeout(() => {
            if (adElement.parentNode) {
                adElement.style.animation = 'fadeOut 0.3s ease forwards';
                setTimeout(() => adElement.remove(), 300);
            }
        }, 30000);
        
        // Clear timeout if user interacts with the ad
        adElement.addEventListener('mouseenter', () => clearTimeout(dismissTimeout));
    }
}

// Set a cookie when ad is dismissed
function setAdDismissed() {
    const now = new Date();
    const time = now.getTime();
    const expireTime = time + 1000 * 60 * 60 * 4; // 4 hours
    now.setTime(expireTime);
    document.cookie = `adDismissed=true; expires=${now.toUTCString()}; path=/`;
}

// Check if ad was recently dismissed
function wasAdDismissed() {
    return document.cookie.split(';').some((item) => item.trim().startsWith('adDismissed='));
}

// Modified initialization to check if ad was dismissed
async function initAds() {
    if (!wasAdDismissed()) {
        await loadAds();
    }
}


// Mobile menu toggle
document.addEventListener('DOMContentLoaded', () => {
    const menuToggle = document.querySelector('.mobile-menu');
    const navLinks = document.querySelector('.nav-links');
  
    if (menuToggle && navLinks) {
      menuToggle.addEventListener('click', function () {
        this.classList.toggle('active');
        navLinks.classList.toggle('active');
      });
    }
  });
