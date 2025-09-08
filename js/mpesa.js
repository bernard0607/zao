import { 
  db, 
  collection, 
  addDoc, 
  doc, 
  updateDoc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  serverTimestamp 
} from './firebase.js';

import { auth } from './firebase.js';

const MPESA_CONFIG = {
  businessShortCode: 'YOUR_BUSINESS_SHORT_CODE',
  passKey: 'YOUR_PASS_KEY',
  consumerKey: 'YOUR_CONSUMER_KEY',
  consumerSecret: 'YOUR_CONSUMER_SECRET',
  callbackUrl: 'https://yourdomain.com/mpesa-callback',
  transactionType: 'CustomerPayBillOnline',
  accountReference: 'ZAOLINK',
  transactionDesc: 'Payment for Zaolink Service'
};

const generateTimestamp = () => {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
};

const generatePassword = (shortCode, passKey, timestamp) => {
  return btoa(`${shortCode}${passKey}${timestamp}`);
};

export const getMpesaAccessToken = async () => {
  const encodedAuth = btoa(`${MPESA_CONFIG.consumerKey}:${MPESA_CONFIG.consumerSecret}`);
  const response = await fetch('https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials', {
    method: 'GET',
    headers: {
      'Authorization': `Basic ${encodedAuth}`
    }
  });
  const data = await response.json();
  return data.access_token;
};

export const initiateStkPush = async (phoneNumber, amount, postId, promotionType, isVerification = false) => {
  try {
    if (!phoneNumber || !amount || (!postId && !isVerification)) {
      throw new Error('Missing required parameters');
    }

    const formattedPhone = phoneNumber.startsWith('0') ? `254${phoneNumber.substring(1)}` : 
                           phoneNumber.startsWith('+254') ? phoneNumber.substring(1) : 
                           phoneNumber;

    const timestamp = generateTimestamp();
    const password = generatePassword(MPESA_CONFIG.businessShortCode, MPESA_CONFIG.passKey, timestamp);
    const accessToken = await getMpesaAccessToken();

    const paymentData = {
      userId: auth.currentUser?.uid || null,
      phoneNumber: formattedPhone,
      amount: amount,
      status: 'pending',
      initiatedAt: serverTimestamp(),
      businessShortCode: MPESA_CONFIG.businessShortCode,
      accountReference: MPESA_CONFIG.accountReference,
      transactionDesc: isVerification ? 'Verification Badge Payment' : MPESA_CONFIG.transactionDesc,
      isVerification: isVerification || false
    };

    if (postId) paymentData.postId = postId;
    if (promotionType) paymentData.promotionType = promotionType;

    const paymentRef = await addDoc(collection(db, "mpesaTransactions"), paymentData);

    const response = await fetch('https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        BusinessShortCode: MPESA_CONFIG.businessShortCode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: MPESA_CONFIG.transactionType,
        Amount: amount,
        PartyA: formattedPhone,
        PartyB: MPESA_CONFIG.businessShortCode,
        PhoneNumber: formattedPhone,
        CallBackURL: MPESA_CONFIG.callbackUrl,
        AccountReference: MPESA_CONFIG.accountReference,
        TransactionDesc: isVerification ? 'Verification Badge Payment' : MPESA_CONFIG.transactionDesc
      })
    });

    const data = await response.json();

    await updateDoc(doc(db, "mpesaTransactions", paymentRef.id), {
      mpesaResponse: data,
      merchantRequestId: data.MerchantRequestID,
      checkoutRequestId: data.CheckoutRequestID,
      responseCode: data.ResponseCode,
      responseDescription: data.ResponseDescription
    });

    return {
      success: true,
      message: 'Payment initiated successfully',
      paymentId: paymentRef.id,
      checkoutRequestId: data.CheckoutRequestID,
      merchantRequestId: data.MerchantRequestID
    };
  } catch (error) {
    console.error('STK Push Error:', error);
    return { success: false, error: error.message };
  }
};

export const verifyPaymentStatus = async (paymentId) => {
  try {
    const paymentDoc = await getDoc(doc(db, "mpesaTransactions", paymentId));
    if (!paymentDoc.exists()) throw new Error('Payment not found');

    const paymentData = paymentDoc.data();
    if (paymentData.status === 'completed') {
      return { success: true, status: 'completed', paymentData };
    }

    return { success: true, status: paymentData.status || 'pending', paymentData };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

export const processMpesaCallback = async (callbackData) => {
  try {
    const q = query(
      collection(db, "mpesaTransactions"),
      where("checkoutRequestId", "==", callbackData.CheckoutRequestID)
    );
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) throw new Error('Payment record not found');

    const paymentDoc = querySnapshot.docs[0];
    const paymentId = paymentDoc.id;
    const paymentData = paymentDoc.data();

    await updateDoc(doc(db, "mpesaTransactions", paymentId), {
      callbackData: callbackData,
      status: callbackData.ResultCode === '0' ? 'completed' : 'failed',
      resultCode: callbackData.ResultCode,
      resultDesc: callbackData.ResultDesc,
      mpesaReceiptNumber: callbackData.MpesaReceiptNumber,
      transactionDate: callbackData.TransactionDate,
      phoneNumber: callbackData.PhoneNumber,
      amount: callbackData.Amount,
      completedAt: serverTimestamp()
    });

    if (paymentData.promotionType === 'verify') {
      await updateDoc(doc(db, "users", paymentData.userId), {
        verified: true,
        verifiedAt: serverTimestamp()
      });
    }
    


    if (callbackData.ResultCode === '0') {
      if (paymentData.isVerification === true) {
        await updateDoc(doc(db, "users", paymentData.userId), {
          verified: true,
          verificationPaymentId: paymentId
        });
      } else if (paymentData.postId) {
        await updateDoc(doc(db, "posts", paymentData.postId), {
          promotion: {
            type: paymentData.promotionType,
            paid: true,
            expiresAt: calculatePromotionExpiry(paymentData.promotionType),
            paymentId: paymentId
          }
        });
      }
    }

    return { success: true, paymentId };
  } catch (error) {
    console.error('Callback Error:', error);
    return { success: false, error: error.message };
  }
};

const calculatePromotionExpiry = (promotionType) => {
  const expiresAt = new Date();
  switch (promotionType) {
    case "daily": expiresAt.setDate(expiresAt.getDate() + 1); break;
    case "weekly": expiresAt.setDate(expiresAt.getDate() + 7); break;
    case "monthly": expiresAt.setMonth(expiresAt.getMonth() + 1); break;
    default: expiresAt.setDate(expiresAt.getDate() + 1);
  }
  return expiresAt;
};

export const getUserPaymentHistory = async (userId) => {
  try {
    const q = query(
      collection(db, "mpesaTransactions"),
      where("userId", "==", userId),
      orderBy("initiatedAt", "desc")
    );
    const querySnapshot = await getDocs(q);
    const payments = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      initiatedAt: doc.data().initiatedAt?.toDate() || new Date(),
      completedAt: doc.data().completedAt?.toDate() || null
    }));
    return { success: true, payments };
  } catch (error) {
    return { success: false, error: error.message };
  }
};
