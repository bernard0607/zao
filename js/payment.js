import { 
    initiateStkPush, 
    verifyPaymentStatus,
    getUserPaymentHistory 
} from './mpesa.js';
import { auth, db, doc, getDoc } from './firebase.js';

// Payment configuration
const PAYMENT_CONFIG = {
    promotionPrices: {
        daily: 50,
        weekly: 200,
        monthly: 500
    },
    verificationFee: 500,
    defaultCurrency: 'KES',
    maxRetries: 5,
    retryDelay: 3000
};

// DOM Elements
let paymentForm;
let paymentStatusContainer;
let paymentHistoryContainer;

export const initPaymentSystem = async () => {
    cacheDOMElements();
    setupEventListeners();
    
    if (await checkAuthState()) {
        await loadPaymentHistory();
    }
};

function cacheDOMElements() {
    paymentForm = document.getElementById('payment-form');
    paymentStatusContainer = document.getElementById('payment-status');
    paymentHistoryContainer = document.getElementById('payment-history');
}

function setupEventListeners() {
    if (paymentForm) {
        paymentForm.addEventListener('submit', handlePaymentSubmit);
    }

    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('retry-payment')) {
            handleRetryPayment(e.target.dataset.paymentId);
        }
        if (e.target.classList.contains('view-receipt')) {
            viewPaymentReceipt(e.target.dataset.paymentId);
        }
    });
}

async function handlePaymentSubmit(e) {
    e.preventDefault();

    const formData = new FormData(paymentForm);
    const paymentData = {
        phone: formatPhoneNumber(formData.get('phone')),
        amount: formData.get('amount'),
        postId: formData.get('postId'),
        promotionType: formData.get('promotionType'),
        userId: auth.currentUser?.uid,
        isVerification: formData.get('isVerification') === 'true'
    };

    if (!validatePaymentData(paymentData)) return;

    showPaymentLoading();

    try {
        const result = await initiateStkPush(
            paymentData.phone,
            paymentData.amount,
            paymentData.postId,
            paymentData.promotionType,
            paymentData.isVerification
        );

        if (result.success) {
            showPaymentPending(result.paymentId);
            await monitorPaymentStatus(result.paymentId);
        } else {
            showPaymentError(result.error);
        }
    } catch (error) {
        console.error('Payment error:', error);
        showPaymentError('Failed to initiate payment. Please try again.');
    }
}

function formatPhoneNumber(phone) {
    const digits = phone.replace(/\D/g, '');
    if (digits.startsWith('0') && digits.length === 10) {
        return `254${digits.substring(1)}`;
    }
    return digits;
}

function validatePaymentData(data) {
    if (!data.phone.match(/^254[17]\d{8}$/)) {
        showFormError('Please enter a valid Kenyan phone number (e.g. 0712345678)');
        return false;
    }

    if (!data.amount || isNaN(data.amount)) {
        showFormError('Please enter a valid amount');
        return false;
    }

    if (!data.isVerification && !data.postId) {
        showFormError('No post selected for promotion');
        return false;
    }

    return true;
}

function showPaymentLoading() {
    paymentStatusContainer.innerHTML = `
        <div class="payment-status loading">
            <div class="spinner"></div>
            <p>Initializing payment...</p>
        </div>
    `;
    paymentStatusContainer.style.display = 'block';
}

function showPaymentPending(paymentId) {
    paymentStatusContainer.innerHTML = `
        <div class="payment-status pending">
            <div class="pending-icon"></div>
            <h4>Payment Initiated</h4>
            <p>Check your phone to complete the M-Pesa payment</p>
            <p class="payment-id">Transaction ID: ${paymentId}</p>
            <div class="progress-bar">
                <div class="progress"></div>
            </div>
            <button class="btn retry-payment" data-payment-id="${paymentId}">
                Not Received? Retry
            </button>
        </div>
    `;
}

async function monitorPaymentStatus(paymentId, attempt = 0) {
    if (attempt >= PAYMENT_CONFIG.maxRetries) {
        showPaymentError('Payment verification timeout. Please check your M-Pesa messages.');
        return;
    }

    const result = await verifyPaymentStatus(paymentId);

    if (result.success) {
        if (result.status === 'completed') {
            showPaymentSuccess(result.paymentData);
            await loadPaymentHistory();
        } else if (result.status === 'failed') {
            showPaymentError(result.paymentData?.resultDesc || 'Payment failed');
        } else {
            setTimeout(() => monitorPaymentStatus(paymentId, attempt + 1), PAYMENT_CONFIG.retryDelay);
        }
    } else {
        showPaymentError(result.error || 'Failed to verify payment status');
    }
}

function showPaymentSuccess(paymentData) {
    paymentStatusContainer.innerHTML = `
        <div class="payment-status success">
            <div class="success-icon">✓</div>
            <h4>Payment Successful!</h4>
            <div class="receipt-details">
                <p><strong>Amount:</strong> ${PAYMENT_CONFIG.defaultCurrency} ${paymentData.amount}</p>
                <p><strong>Receipt:</strong> ${paymentData.mpesaReceiptNumber || 'N/A'}</p>
                <p><strong>Date:</strong> ${paymentData.completedAt?.toLocaleString() || new Date().toLocaleString()}</p>
            </div>
            <button class="btn view-receipt" data-payment-id="${paymentData.id}">
                View Full Receipt
            </button>
        </div>
    `;
}

function showPaymentError(message) {
    paymentStatusContainer.innerHTML = `
        <div class="payment-status error">
            <div class="error-icon">!</div>
            <h4>Payment Error</h4>
            <p>${message}</p>
            <button class="btn retry-btn">Try Again</button>
        </div>
    `;
}

function showFormError(message) {
    const errorElement = document.createElement('div');
    errorElement.className = 'form-error';
    errorElement.textContent = message;

    const existingError = paymentForm.querySelector('.form-error');
    if (existingError) {
        existingError.replaceWith(errorElement);
    } else {
        paymentForm.prepend(errorElement);
    }

    setTimeout(() => {
        errorElement.classList.add('fade-out');
        setTimeout(() => errorElement.remove(), 500);
    }, 3000);
}

async function handleRetryPayment(paymentId) {
    showPaymentLoading();
    await monitorPaymentStatus(paymentId);
}

async function viewPaymentReceipt(paymentId) {
    const paymentDoc = await getDoc(doc(db, "mpesaTransactions", paymentId));
    if (paymentDoc.exists()) {
        const paymentData = paymentDoc.data();
        console.log('Payment receipt:', paymentData);
        // Future: Show modal or printable receipt
    }
}

export async function loadPaymentHistory() {
    if (!paymentHistoryContainer) return;

    try {
        const result = await getUserPaymentHistory(auth.currentUser.uid);

        if (result.success && result.payments.length > 0) {
            renderPaymentHistory(result.payments);
        } else {
            paymentHistoryContainer.innerHTML = `
                <div class="no-payments">
                    <p>No payment history found</p>
                </div>
            `;
        }
    } catch (error) {
        console.error('Error loading payment history:', error);
        paymentHistoryContainer.innerHTML = `
            <div class="error-message">
                <p>Failed to load payment history</p>
            </div>
        `;
    }
}

function renderPaymentHistory(payments) {
    paymentHistoryContainer.innerHTML = `
        <div class="payment-history-header">
            <h3>Payment History</h3>
            <div class="history-summary">
                <span>Total Payments: ${payments.length}</span>
                <span>Last 30 Days: ${getRecentPaymentsCount(payments)}</span>
            </div>
        </div>
        <div class="payment-history-list">
            ${payments.map(payment => createPaymentHistoryItem(payment)).join('')}
        </div>
    `;
}

function createPaymentHistoryItem(payment) {
    const formattedDate = payment.completedAt?.toLocaleDateString() || 'Pending';
    const statusClass = payment.status === 'completed' ? 'success' : 
                      payment.status === 'failed' ? 'failed' : 'pending';

    return `
        <div class="payment-history-item ${statusClass}">
            <div class="payment-info">
                <div class="payment-amount">${PAYMENT_CONFIG.defaultCurrency} ${payment.amount}</div>
                <div class="payment-date">${formattedDate}</div>
                <div class="payment-type">
                    ${payment.isVerification ? 'Verification Badge' : (payment.promotionType || 'Promotion')}
                </div>
            </div>
            <div class="payment-status">
                <span class="status-badge">${payment.status}</span>
                ${payment.status === 'completed' ? 
                    `<button class="view-receipt" data-payment-id="${payment.id}">Receipt</button>` : 
                    ''}
            </div>
        </div>
    `;
}

function getRecentPaymentsCount(payments) {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    return payments.filter(payment => payment.completedAt && payment.completedAt >= thirtyDaysAgo).length;
}

async function checkAuthState() {
    return auth.currentUser !== null;
}

document.addEventListener('DOMContentLoaded', () => {
    initPaymentSystem();
});



async function updatePromotionStreak(promotionType, userId) {
    if (promotionType === 'monthly') {
        try {
            const userRef = doc(db, "users", userId);
            const userSnap = await getDoc(userRef);
          
            if (userSnap.exists()) {
                const userData = userSnap.data();
                const currentStreak = userData.monthlyPromotionStreak || 0;
                const newStreak = currentStreak + 1;
          
                // Update the promotion streak
                await updateDoc(userRef, {
                    monthlyPromotionStreak: newStreak
                });
                console.log('Promotion streak updated to:', newStreak);
                
                // Auto-verify after 3 consecutive monthly promotions
                if (userData.verified !== true && newStreak >= 3) {
                    await updateDoc(userRef, { verified: true });
                    console.log('User auto-verified after 3 monthly promotions');
                }
                
                return { success: true, newStreak };
            }
            return { success: false, error: 'User document not found' };
        } catch (error) {
            console.error('Error updating promotion streak:', error);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Invalid promotion type' };
}

async function checkVerificationStatus() {
    try {
        if (!auth.currentUser) return;
        
        const userDoc = await getDoc(doc(db, "users", auth.currentUser.uid));
        if (userDoc.exists() && userDoc.data().verified) {
            const verifyButton = document.querySelector('[data-plan="verify"]');
            if (verifyButton) {
                verifyButton.disabled = true;
                verifyButton.innerText = "Already Verified";
            }
        }
    } catch (error) {
        console.error('Error checking verification status:', error);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkVerificationStatus);
} else {
    checkVerificationStatus();
}
