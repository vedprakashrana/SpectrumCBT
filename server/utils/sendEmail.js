const nodemailer = require('nodemailer');

function getTransporter() {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!user || !pass) {
    throw new Error(
      'Email service is not configured. Please set EMAIL_USER and EMAIL_PASS in server/.env.'
    );
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user,
      pass,
    },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
}

async function sendEmail({ to, subject, html, text }) {
  const transporter = getTransporter();
  return transporter.sendMail({
    from: `"Spectrum CBT — Spectrum Career Institute" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html,
  });
}

async function sendOtpEmail({ to, name, otpCode }) {
  const safeName = name || 'Aspirant';
  const subject = `${otpCode} is your Spectrum CBT verification code`;
  const text = `Hello ${safeName},\n\nYour one-time verification code for Spectrum CBT (Spectrum Career Institute, Giridih) is: ${otpCode}\n\nThis code is valid for 10 minutes. Please do not share it with anyone.\n\nRegards,\nSpectrum Career Institute, Giridih`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; background: #ffffff;">
      <div style="background: linear-gradient(90deg, #0f172a, #1e3a8a); padding: 20px 24px; color: #ffffff;">
        <h2 style="margin: 0; font-size: 20px; font-weight: 700;">Spectrum CBT</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #67e8f9;">Spectrum Career Institute, Giridih</p>
      </div>
      <div style="padding: 24px; color: #1e293b;">
        <p style="margin: 0 0 12px; font-size: 15px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.5; color: #475569;">
          Use the following 6-digit One-Time Password (OTP) to verify your email address and activate your Spectrum CBT student account:
        </p>
        <div style="text-align: center; margin: 20px 0;">
          <span style="display: inline-block; padding: 12px 28px; font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #0f3460; background: #f0f9ff; border: 1px dashed #0284c7; border-radius: 12px;">
            ${otpCode}
          </span>
        </div>
        <p style="margin: 0; font-size: 12px; color: #64748b;">
          This OTP will expire in <strong>10 minutes</strong>. Once verified, you can sign in anytime with your email and password.
        </p>
      </div>
      <div style="background: #f8fafc; padding: 14px 24px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #94a3b8;">
        © 2026 Spectrum Career Institute, Giridih. All rights reserved.
      </div>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}

module.exports = {
  sendEmail,
  sendOtpEmail,
};
