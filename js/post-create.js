import { checkAuthState } from './js/auth.js';
import { createPost } from './js/posts.js';

document.addEventListener('DOMContentLoaded', async () => {
    // Check auth state and show/hide appropriate elements
    const authState = await checkAuthState();
    if (!authState.loggedIn) {
        window.location.href = 'login.html';
        return;
    } else {
        // User is logged in, hide auth buttons and show user menu
        const authButtons = document.querySelector('.auth-buttons');
        const userMenu = document.querySelector('.user-menu');
        
        if (authButtons) authButtons.style.display = 'none';
        if (userMenu) {
            userMenu.style.display = 'flex';
            const userName = userMenu.querySelector('.user-name');
            if (userName) userName.textContent = authState.user.email || 'User';
        }
    }

    // Image upload functionality
    const imageInput = document.getElementById('images');
    const imagePreview = document.getElementById('image-preview');
    let selectedImages = []; // To store File objects

    if (imageInput) {
        imageInput.addEventListener('change', (event) => {
            const files = event.target.files;
            selectedImages = Array.from(files).slice(0, 3); // Limit to 3 images

            if(imagePreview) imagePreview.innerHTML = ''; // Clear previous previews

            if (selectedImages.length > 0) {
                selectedImages.forEach((file, index) => {
                    const reader = new FileReader();
                    reader.onload = (e) => {
                        const previewItem = document.createElement('div');
                        previewItem.className = 'preview-item';
                        
                        const img = document.createElement('img');
                        img.src = e.target.result;
                        img.alt = 'Preview ' + (index + 1);
                        
                        const removeBtn = document.createElement('button');
                        removeBtn.className = 'remove-image-btn';
                        removeBtn.innerHTML = '&times;';
                        removeBtn.onclick = () => {
                            selectedImages.splice(index, 1);
                            // Create a new DataTransfer object to hold the remaining files
                            const dataTransfer = new DataTransfer();
                            selectedImages.forEach(file => dataTransfer.items.add(file));
                            imageInput.files = dataTransfer.files; // Assign the new FileList
                            // Manually trigger change again to re-render previews
                            imageInput.dispatchEvent(new Event('change', { bubbles: true }));
                        };
                        
                        previewItem.appendChild(img);
                        previewItem.appendChild(removeBtn);
                        if(imagePreview) imagePreview.appendChild(previewItem);
                    };
                    reader.readAsDataURL(file);
                });
            } else {
                if(imagePreview) {
                    imagePreview.innerHTML = `
                        <div class="upload-placeholder">
                            <i class="fas fa-camera"></i>
                            <span>Click to upload images</span>
                        </div>
                    `;
                }
            }
        });
    }
    
    if (imagePreview) { // Ensure imagePreview exists
        imagePreview.addEventListener('click', (e) => {
            // Only trigger if the click is on the placeholder or the container itself, not on a remove button
            if (e.target.classList.contains('upload-placeholder') || 
                e.target.id === 'image-preview' || 
                (e.target.tagName === 'I' || e.target.tagName === 'SPAN' && e.target.parentElement.classList.contains('upload-placeholder'))) {
                if(imageInput) imageInput.click();
            }
        });
    }
    
    // Form validation
    const validateForm = () => {
        const title = document.getElementById('title').value.trim();
        const description = document.getElementById('description').value.trim();
        const price = document.getElementById('price').value.trim();
        const location = document.getElementById('location').value.trim();
        const category = document.getElementById('category').value;
        
        if (!title) return 'Please enter a product title.';
        if (title.length > 100) return 'Title cannot exceed 100 characters.';
        if (!description) return 'Please provide a product description.';
        if (description.length > 1000) return 'Description cannot exceed 1000 characters.';
        if (!price) return 'Please enter a price.';
        if (isNaN(price) || parseFloat(price) <= 0) return 'Please enter a valid positive price.';
        if (!location) return 'Please specify a location.';
        if (!category) return 'Please select a category.';
        if (selectedImages.length === 0) return 'Please upload at least one image of your product.';
        if (selectedImages.length > 3) return 'You can upload a maximum of 3 images.';
        
        return null; // No errors
    };
    
    // Form submission
    const postForm = document.getElementById('post-form');
    const alertMessage = document.getElementById('alert-message');
    
    if (postForm) {
        postForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const submitBtn = document.getElementById('submit-btn');
            if (!submitBtn) return; // Guard against missing button
            if (submitBtn.disabled) return;
            
            const originalBtnText = submitBtn.innerHTML; // Store original HTML content
            const resetButton = () => {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalBtnText; // Restore original HTML
            };
            
            if(alertMessage) alertMessage.style.display = 'none';
            
            const validationError = validateForm();
            if (validationError) {
                if(alertMessage) {
                    alertMessage.style.display = 'block';
                    alertMessage.className = 'alert alert-danger';
                    alertMessage.textContent = validationError;
                }
                return;
            }
            
            const title = document.getElementById('title').value;
            const description = document.getElementById('description').value;
            const price = document.getElementById('price').value;
            const priceUnit = document.getElementById('priceUnit').value;
            const category = document.getElementById('category').value;
            const location = document.getElementById('location').value;
            const phone = document.getElementById('phone').value;
            
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating Post...';
            if(alertMessage) {
                alertMessage.style.display = 'block';
                alertMessage.className = 'alert alert-info';
                alertMessage.textContent = 'Creating your post and uploading images...';
            }
            
            try {
                const timeoutId = setTimeout(() => {
                    if(alertMessage) {
                        alertMessage.style.display = 'block';
                        alertMessage.className = 'alert alert-warning';
                        alertMessage.textContent = 'The request is taking longer than expected. Please check your internet connection.';
                    }
                    resetButton();
                }, 20000); // 20 seconds timeout
                
                const result = await createPost(title, description, price, priceUnit, category, location, phone, selectedImages);
                
                clearTimeout(timeoutId);
                
                if (result.success) {
                    if(alertMessage) {
                        alertMessage.style.display = 'block';
                        alertMessage.className = 'alert alert-success';
                        alertMessage.textContent = 'Post created successfully! Redirecting...';
                    }
                    postForm.reset();
                    if(imagePreview) {
                        imagePreview.innerHTML = `
                            <div class="upload-placeholder">
                                <i class="fas fa-camera"></i>
                                <span>Click to upload images</span>
                            </div>
                        `;
                    }
                    selectedImages = [];
                    if(imageInput) { // Clear the file input after successful post
                        const dataTransfer = new DataTransfer();
                        imageInput.files = dataTransfer.files;
                    }
                    clearDraft();
                    updateCharCounts(); // Reset char counts
                    
                    setTimeout(() => {
                        window.location.href = 'user-profile.html';
                    }, 2000);
                } else {
                    throw new Error(result.error || 'Failed to create post. Please try again.');
                }
            } catch (error) {
                console.error('Error creating post:', error);
                if(alertMessage) {
                    alertMessage.style.display = 'block';
                    alertMessage.className = 'alert alert-danger';
                    alertMessage.textContent = error.message || 'An error occurred while creating your post. Please try again.';
                }
                resetButton();
            }
        });
    }
    
    // Character counters
    const titleInput = document.getElementById('title');
    const descInput = document.getElementById('description');
    const titleCounter = document.getElementById('title-char-count');
    const descCounter = document.getElementById('desc-char-count');

    function updateCharCount(input, counter, max) {
        if (!input || !counter) return;
        const count = input.value.length;
        counter.textContent = count;
        counter.classList.toggle('limit-reached', count > max);
    }

    if (titleInput) titleInput.addEventListener('input', () => updateCharCount(titleInput, titleCounter, 100));
    if (descInput) descInput.addEventListener('input', () => updateCharCount(descInput, descCounter, 1000));

    function updateCharCounts() { // To call on load and after form reset
        updateCharCount(titleInput, titleCounter, 100);
        updateCharCount(descInput, descCounter, 1000);
    }
    updateCharCounts(); // Initial call

    // Draft functionality
    const DRAFT_KEY = 'zaolink_post_draft_v2';
    const DRAFT_SAVE_INTERVAL = 3000; 
    const saveDraftBtn = document.getElementById('save-draft-btn');
    const draftStatus = document.getElementById('draft-status');
    const formElementsForDraft = postForm ? Array.from(postForm.querySelectorAll('input[type="text"], input[type="number"], input[type="tel"], textarea, select')) : [];
    let draftTimeout;

    function saveDraft() {
        if (!postForm || !draftStatus) return;
        const formData = {
            title: document.getElementById('title').value,
            description: document.getElementById('description').value,
            price: document.getElementById('price').value,
            priceUnit: document.getElementById('priceUnit').value,
            category: document.getElementById('category').value,
            location: document.getElementById('location').value,
            phone: document.getElementById('phone').value,
            timestamp: new Date().getTime()
        };

        draftStatus.textContent = 'Saving draft...';
        draftStatus.className = 'draft-status saving';
        draftStatus.style.display = 'block';

        try {
            localStorage.setItem(DRAFT_KEY, JSON.stringify(formData));
            showDraftStatus('Draft saved successfully!', 'saved');
        } catch (e) {
            console.error('Error saving draft:', e);
            showDraftStatus('Error saving draft. Storage might be full.', 'error');
        }
    }

    function showDraftStatus(message, type = 'info') {
        if (!draftStatus) return;
        draftStatus.textContent = message;
        draftStatus.className = 'draft-status ' + type;
        draftStatus.style.display = 'block';
        
        setTimeout(() => {
            draftStatus.style.opacity = '0';
            setTimeout(() => {
                draftStatus.style.display = 'none';
                draftStatus.style.opacity = '1'; 
            }, 300);
        }, 3000);
    }

    function clearDraft() {
        localStorage.removeItem(DRAFT_KEY);
    }

    function loadDraft() {
        if (!postForm) return false;
        try {
            const draft = localStorage.getItem(DRAFT_KEY);
            if (!draft) return false;
            
            const formData = JSON.parse(draft);
            const oneWeekAgo = new Date().getTime() - (7 * 24 * 60 * 60 * 1000);
            if (formData.timestamp < oneWeekAgo) {
                clearDraft();
                showDraftStatus('Old draft cleared.', 'info');
                return false;
            }
            
            if (confirm('You have a saved draft. Would you like to load it?')) {
                Object.keys(formData).forEach(key => {
                    if (key !== 'timestamp') {
                        const element = document.getElementById(key);
                        if (element) element.value = formData[key];
                    }
                });
                updateCharCounts();
                showDraftStatus('Draft loaded successfully!', 'saved');
                return true;
            } else {
                clearDraft();
                showDraftStatus('Draft discarded by user.', 'info');
            }
        } catch (e) {
            console.error('Error loading draft:', e);
            showDraftStatus('Error loading draft. Draft cleared.', 'error');
            clearDraft();
        }
        return false;
    }

    function setupAutoSave() {
        formElementsForDraft.forEach(input => {
            input.addEventListener('input', () => {
                clearTimeout(draftTimeout);
                draftTimeout = setTimeout(saveDraft, DRAFT_SAVE_INTERVAL);
            });
        });
    }

    if (saveDraftBtn) {
        saveDraftBtn.addEventListener('click', (e) => {
            e.preventDefault();
            const originalText = saveDraftBtn.innerHTML;
            saveDraftBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
            saveDraftBtn.disabled = true;
            saveDraft(); // Call saveDraft directly
            setTimeout(() => {
                saveDraftBtn.innerHTML = originalText;
                saveDraftBtn.disabled = false;
            }, 1500); // Delay to show saving state
        });
    }

    setupAutoSave();
    loadDraft(); // Load draft on page load
    
    // Preview functionality
    const previewBtn = document.getElementById('preview-btn');
    const previewModal = document.getElementById('preview-modal');
    
    const previewTitleEl = previewModal ? previewModal.querySelector('#preview-title') : null;
    const previewPriceEl = previewModal ? previewModal.querySelector('#preview-price') : null;
    const previewCategoryEl = previewModal ? previewModal.querySelector('#preview-category') : null;
    const previewDescriptionEl = previewModal ? previewModal.querySelector('#preview-description') : null;
    const previewLocationEl = previewModal ? previewModal.querySelector('#preview-location') : null;
    const previewContactEl = previewModal ? previewModal.querySelector('#preview-phone') : null;
    const previewDateEl = previewModal ? previewModal.querySelector('#preview-date') : null;
    const previewImagesContainer = previewModal ? previewModal.querySelector('#preview-images') : null;

    function formatPriceForPreview(price, unit) {
        if (!price) return 'Price not set';
        return `KES ${parseFloat(price).toLocaleString('en-KE')} per ${unit}`;
    }

    function formatCategoryForPreview(categoryValue) {
        const selectElement = document.getElementById('category');
        if (selectElement) {
            const selectedOption = selectElement.options[selectElement.selectedIndex];
            if (selectedOption && selectedOption.value === categoryValue) return selectedOption.text;
        }
        // Fallback if direct match not found or element is missing
        const categoryMap = {
            'vegetables': 'Vegetables', 'fruits': 'Fruits', 'herbs': 'Herbs & Spices',
            'dairy': 'Dairy & Eggs', 'poultry': 'Poultry', 'meat': 'Meat (Red/White)',
            'seafood': 'Seafood', 'livestock': 'Live Animals', 'grains': 'Grains & Cereals',
            'pulses': 'Pulses & Legumes', 'flour': 'Flour & Meals', 'oils': 'Oils & Fats',
            'beverages': 'Beverages', 'processed': 'Other Processed Foods',
            'seeds': 'Seeds & Seedlings', 'equipment': 'Farming Equipment', 'other': 'Other Products'
        };
        return categoryMap[categoryValue] || 'Uncategorized';
    }

    function formatDateForPreview(date) {
        return new Date(date).toLocaleDateString('en-US', {
            year: 'numeric', month: 'long', day: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    }

    function updatePreviewModal() {
        if (!previewModal) return;
        
        const titleVal = document.getElementById('title').value.trim() || 'No title provided';
        const priceVal = document.getElementById('price').value.trim();
        const priceUnitVal = document.getElementById('priceUnit').value;
        const categoryVal = document.getElementById('category').value;
        const descriptionVal = document.getElementById('description').value.trim() || 'No description provided.';
        const locationVal = document.getElementById('location').value.trim() || 'Location not specified';
        const phoneVal = document.getElementById('phone').value.trim() || 'Not provided';
        
        if(previewTitleEl) previewTitleEl.textContent = titleVal;
        if(previewPriceEl) previewPriceEl.textContent = formatPriceForPreview(priceVal, priceUnitVal);
        if(previewCategoryEl) previewCategoryEl.textContent = formatCategoryForPreview(categoryVal);
        if(previewDescriptionEl) previewDescriptionEl.textContent = descriptionVal;
        if(previewLocationEl) previewLocationEl.textContent = locationVal;
        if(previewContactEl) previewContactEl.textContent = phoneVal;
        if(previewDateEl) previewDateEl.textContent = `Posted on ${formatDateForPreview(new Date())}`;
        
        if (previewImagesContainer) {
            previewImagesContainer.innerHTML = ''; 
            if (selectedImages.length > 0) {
                selectedImages.forEach((file) => {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        const img = document.createElement('img');
                        img.src = e.target.result;
                        img.alt = 'Product image';
                        img.className = 'preview-image-item';
                        previewImagesContainer.appendChild(img);
                    };
                    reader.readAsDataURL(file);
                });
            } else {
                previewImagesContainer.innerHTML = '<p class="no-images-preview">No images selected for preview</p>';
            }
        }
        
        previewModal.style.display = 'block';
        document.body.style.overflow = 'hidden'; 
        void previewModal.offsetWidth; 
        previewModal.classList.add('show');
    }
    
    function closePreviewModal() {
        if (previewModal) {
            previewModal.classList.remove('show');
            setTimeout(() => {
                previewModal.style.display = 'none';
            }, 300); 
            document.body.style.overflow = ''; 
        }
    }

    if (previewBtn) {
        previewBtn.addEventListener('click', (e) => {
            e.preventDefault();
            const validationError = validateForm();
            if (validationError) {
                if(alertMessage) {
                    alertMessage.style.display = 'block';
                    alertMessage.className = 'alert alert-danger';
                    alertMessage.textContent = validationError;
                }
                return;
            }
            updatePreviewModal();
        });
    }
    
    const closePreviewBtn = document.getElementById('close-preview');
    if (closePreviewBtn) closePreviewBtn.addEventListener('click', closePreviewModal);
    
    if (previewModal) {
        previewModal.addEventListener('click', (e) => {
            if (e.target === previewModal) closePreviewModal();
        });
    }
    
    const submitFromPreviewBtn = document.getElementById('submit-from-preview');
    if (submitFromPreviewBtn) {
        submitFromPreviewBtn.addEventListener('click', (e) => {
            e.preventDefault();
            closePreviewModal();
            if(postForm) postForm.dispatchEvent(new Event('submit'));
        });
    }
    
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && previewModal && previewModal.style.display === 'block') {
            closePreviewModal();
        }
    });
});
