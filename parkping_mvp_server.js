// ParkPing MVP - single-file Express app
// What this MVP does:
// 1) Stores users and sticker IDs in memory
// 2) Lets a blocked person scan a QR link like /s/STICKER123
// 3) Shows buttons to send a masked-style alert by SMS or trigger a voice call
// 4) Uses Twilio for SMS/calls if environment variables are set
// 5) Falls back to console logs if Twilio is not configured yet
//
// Run:
//   npm init -y
//   npm install express dotenv twilio qrcode
//   node parkping_mvp_server.js
//
// Then open:
//   http://localhost:3000
//
// Optional .env file:
//   PORT=3000
//   BASE_URL=http://localhost:3000
//   TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
//   TWILIO_AUTH_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
//   TWILIO_PHONE_NUMBER=+1xxxxxxxxxx
//
// IMPORTANT:
// - This is an MVP. Data is stored in memory and resets on restart.
// - In production, move users/stickers to a database.
// - For Canada/US phone numbers, always store numbers in E.164 format.

require('dotenv').config();

const express = require('express');
const QRCode = require('qrcode');
const twilio = require('twilio');

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const hasTwilio = !!(
  process.env.TWILIO_ACCOUNT_SID &&
  process.env.TWILIO_AUTH_TOKEN &&
  process.env.TWILIO_PHONE_NUMBER
);

const twilioClient = hasTwilio
  ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
  : null;

// ------------------------------------------------------------
// Fake database for MVP
// ------------------------------------------------------------
const users = {
  user_1: {
    id: 'user_1',
    name: 'Naman',
    phone: '+14039297209',
    carLabel: 'Black Mustang GT'
  }
};

const stickers = {
  STICKER123: {
    stickerId: 'STICKER123',
    ownerUserId: 'user_1',
    active: true
  }
};

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------
function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function pageTemplate(title, body) {
  return `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <style>
      body {
        font-family: Arial, sans-serif;
        background: #f5f7fb;
        margin: 0;
        padding: 24px;
        color: #1e293b;
      }
      .wrap {
        max-width: 720px;
        margin: 0 auto;
      }
      .card {
        background: white;
        border-radius: 18px;
        padding: 24px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.08);
      }
      h1, h2, h3 { margin-top: 0; }
      .muted { color: #64748b; }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 12px;
      }
      .btn, button {
        border: none;
        border-radius: 12px;
        padding: 14px 16px;
        cursor: pointer;
        font-weight: 700;
        width: 100%;
      }
      .btn-primary { background: #2563eb; color: white; }
      .btn-secondary { background: #0f172a; color: white; }
      .btn-light { background: #e2e8f0; color: #0f172a; }
      .input, select, textarea {
        width: 100%;
        padding: 12px;
        border-radius: 10px;
        border: 1px solid #cbd5e1;
        box-sizing: border-box;
      }
      .row { margin-bottom: 14px; }
      .tag {
        display: inline-block;
        background: #dbeafe;
        color: #1d4ed8;
        border-radius: 999px;
        padding: 6px 10px;
        font-size: 13px;
        font-weight: 700;
      }
      .notice {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 14px;
      }
      .qr {
        max-width: 260px;
        width: 100%;
        display: block;
        margin: 12px auto;
      }
      a { color: #2563eb; text-decoration: none; }
      .topbar {
        margin-bottom: 18px;
      }
      .mono {
        font-family: monospace;
      }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="topbar"><a href="/">← Home</a></div>
      ${body}
    </div>
  </body>
  </html>`;
}

async function sendSms(to, message) {
  if (!hasTwilio) {
    console.log('[SMS fallback]', { to, message });
    return { sid: 'demo-sms-fallback' };
  }

  return twilioClient.messages.create({
    from: process.env.TWILIO_PHONE_NUMBER,
    to,
    body: message
  });
}

async function makeVoiceCall(to, message) {
  if (!hasTwilio) {
    console.log('[VOICE fallback]', { to, message });
    return { sid: 'demo-call-fallback' };
  }

  const twiml = new twilio.twiml.VoiceResponse();
  twiml.say({ voice: 'alice' }, message);

  return twilioClient.calls.create({
    from: process.env.TWILIO_PHONE_NUMBER,
    to,
    twiml: twiml.toString()
  });
}

function getOwnerBySticker(stickerId) {
  const sticker = stickers[stickerId];
  if (!sticker || !sticker.active) return null;
  return users[sticker.ownerUserId] || null;
}

// ------------------------------------------------------------
// Routes
// ------------------------------------------------------------
app.get('/', async (req, res) => {
  const stickerId = 'STICKER123';
  const stickerUrl = `${BASE_URL}/s/${stickerId}`;
  const qrDataUrl = await QRCode.toDataURL(stickerUrl);

  res.send(pageTemplate('ParkPing MVP', `
    <div class="card">
      <span class="tag">ParkPing MVP</span>
      <h1>QR sticker alerts for parked cars</h1>
      <p class="muted">This demo lets someone scan a sticker and alert the owner without seeing the owner's real phone number.</p>

      <div class="notice">
        <strong>Demo sticker ID:</strong> <span class="mono">${stickerId}</span><br />
        <strong>Scan URL:</strong> <span class="mono">${escapeHtml(stickerUrl)}</span>
      </div>

      <img class="qr" src="${qrDataUrl}" alt="QR code" />

      <div class="grid">
        <a href="/s/${stickerId}"><button class="btn btn-primary">Open scanned page</button></a>
        <a href="/admin"><button class="btn btn-secondary">Open admin demo</button></a>
      </div>
    </div>
  `));
});

app.get('/s/:stickerId', (req, res) => {
  const { stickerId } = req.params;
  const owner = getOwnerBySticker(stickerId);

  if (!owner) {
    return res.status(404).send(pageTemplate('Sticker not found', `
      <div class="card">
        <h1>Sticker not found</h1>
        <p class="muted">This sticker is invalid or inactive.</p>
      </div>
    `));
  }

  res.send(pageTemplate('Notify owner', `
    <div class="card">
      <span class="tag">Need this car moved?</span>
      <h1>Contact the car owner</h1>
      <p class="muted">You are contacting the owner of <strong>${escapeHtml(owner.carLabel)}</strong>. Their real phone number is hidden.</p>

      <form method="POST" action="/alert/${escapeHtml(stickerId)}">
        <div class="row">
          <label><strong>Pick a reason</strong></label>
          <select name="reason" class="input">
            <option value="You are blocking my driveway. Please move your car.">You are blocking my driveway</option>
            <option value="You are parked in my assigned spot. Please move your car.">You are parked in my assigned spot</option>
            <option value="Please move your car a little to the side.">Please move your car a little to the side</option>
            <option value="custom">Custom message</option>
          </select>
        </div>

        <div class="row">
          <label><strong>Custom message (optional)</strong></label>
          <textarea name="customMessage" class="input" rows="4" placeholder="Example: Hi, your car is blocking garage number 12."></textarea>
        </div>

        <div class="grid">
          <button class="btn btn-primary" type="submit" name="channel" value="sms">Send text alert</button>
          <button class="btn btn-secondary" type="submit" name="channel" value="call">Send voice call</button>
        </div>
      </form>

      <p class="muted" style="margin-top: 12px;">For safety, this page does not show the owner's real number.</p>
    </div>
  `));
});

app.post('/alert/:stickerId', async (req, res) => {
  const { stickerId } = req.params;
  const owner = getOwnerBySticker(stickerId);

  if (!owner) {
    return res.status(404).send(pageTemplate('Sticker not found', `
      <div class="card"><h1>Sticker not found</h1></div>
    `));
  }

  const reason = req.body.reason || '';
  const customMessage = (req.body.customMessage || '').trim();
  const channel = req.body.channel || 'sms';

  const finalMessage = customMessage.length > 0 && reason === 'custom'
    ? customMessage
    : customMessage.length > 0
      ? `${reason} Extra details: ${customMessage}`
      : reason;

  const safeMessage = finalMessage || 'Please move your car.';
  const outboundMessage = `ParkPing alert: ${safeMessage}`;

  try {
    let result;
    if (channel === 'call') {
      result = await makeVoiceCall(owner.phone, outboundMessage);
    } else {
      result = await sendSms(owner.phone, outboundMessage);
    }

    res.send(pageTemplate('Alert sent', `
      <div class="card">
        <span class="tag">Success</span>
        <h1>Alert sent</h1>
        <p>The owner has been notified.</p>
        <div class="notice">
          <strong>Channel:</strong> ${escapeHtml(channel.toUpperCase())}<br />
          <strong>Message:</strong> ${escapeHtml(outboundMessage)}<br />
          <strong>Reference:</strong> <span class="mono">${escapeHtml(result.sid || 'demo')}</span>
        </div>
        <p style="margin-top: 16px;"><a href="/s/${escapeHtml(stickerId)}">Send another alert</a></p>
      </div>
    `));
  } catch (error) {
    console.error(error);
    res.status(500).send(pageTemplate('Error', `
      <div class="card">
        <h1>Could not send alert</h1>
        <p class="muted">${escapeHtml(error.message || 'Unknown error')}</p>
      </div>
    `));
  }
});

app.get('/admin', async (req, res) => {
  const cards = await Promise.all(Object.values(stickers).map(async (sticker) => {
    const owner = users[sticker.ownerUserId];
    const url = `${BASE_URL}/s/${sticker.stickerId}`;
    const qrDataUrl = await QRCode.toDataURL(url);

    return `
      <div class="card" style="margin-bottom: 16px;">
        <h2>${escapeHtml(owner.name)} - ${escapeHtml(sticker.stickerId)}</h2>
        <p class="muted">Car: ${escapeHtml(owner.carLabel)}</p>
        <p class="muted">Owner phone: ${escapeHtml(owner.phone)}</p>
        <img class="qr" src="${qrDataUrl}" alt="QR code" />
        <div class="notice">
          <strong>Sticker URL:</strong><br />
          <span class="mono">${escapeHtml(url)}</span>
        </div>
      </div>
    `;
  }));

  res.send(pageTemplate('Admin', `
    <div class="card" style="margin-bottom: 16px;">
      <h1>Admin demo</h1>
      <p class="muted">This is the simple owner/sticker view for the MVP.</p>
      <ul>
        <li>Later, add login</li>
        <li>Later, store users in Firebase, Supabase, or PostgreSQL</li>
        <li>Later, generate sticker IDs automatically</li>
      </ul>
    </div>
    ${cards.join('')}
  `));
});

app.listen(PORT, () => {
  console.log(`ParkPing MVP running on ${BASE_URL}`);
  console.log(`Open demo: ${BASE_URL}`);
});
