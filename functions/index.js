const functions = require('firebase-functions');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');

admin.initializeApp();

// Configure the email transporter
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'info.zaolink@gmail.com', // Your primary email
    pass: 'your-app-password-here' // Use an app password, not your regular password
  }
});

exports.sendEmail = functions.firestore
  .document('mail/{mailId}')
  .onCreate(async (snapshot, context) => {
    // Get the mail data
    const mailData = snapshot.data();
    
    // Set up email options
    const mailOptions = {
      from: `"Zaolink Contact Form" <info.zaolink@gmail.com>`, // Sender address
      to: mailData.to, // Recipient (will be either of your two emails)
      replyTo: mailData.message.replyTo || mailData.to, // To allow direct reply to sender
      subject: mailData.message.subject,
      html: mailData.message.html
    };
    
    try {
      // Send the email
      const info = await transporter.sendMail(mailOptions);
      console.log('Email sent:', info.messageId);
      
      // Update the mail document with sent status
      await admin.firestore().collection('mail').doc(context.params.mailId).update({
        status: 'sent',
        sentAt: admin.firestore.FieldValue.serverTimestamp()
      });
      
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error('Error sending email:', error);
      
      // Update the mail document with error status
      await admin.firestore().collection('mail').doc(context.params.mailId).update({
        status: 'error',
        error: error.message
      });
      
      throw new functions.https.HttpsError('internal', 'Error sending email', error);
    }
  });

// Optionally: Add a function to send notification when new contact messages arrive
exports.notifyNewContactMessage = functions.firestore
  .document('contactMessages/{messageId}')
  .onCreate(async (snapshot, context) => {
    const messageData = snapshot.data();
    
    // Create mail options for notification
    const mailOptions = {
      from: `"Zaolink Notifications" <info.zaolink@gmail.com>`,
      to: messageData.recipient, // This will be one of your two emails based on subject
      subject: `New Contact Message: ${messageData.subject}`,
      html: `
        <h2>New Contact Message</h2>
        <p><strong>From:</strong> ${messageData.name} (${messageData.email})</p>
        <p><strong>Subject:</strong> ${messageData.subject}</p>
        <p><strong>Message:</strong></p>
        <p>${messageData.message.replace(/\n/g, '<br>')}</p>
        <hr>
        <p><small>This notification was sent from Zaolink.</small></p>
      `
    };
    
    try {
      const info = await transporter.sendMail(mailOptions);
      console.log('Notification email sent:', info.messageId);
      return { success: true };
    } catch (error) {
      console.error('Error sending notification:', error);
      return { success: false, error: error.message };
    }
  });
