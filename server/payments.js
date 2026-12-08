'use strict';

const crypto = require('node:crypto');

const PLANS = {
  mensuel: { amount: 500, currency: 'XOF', label: 'Premium mensuel' },
  annuel: { amount: 5000, currency: 'XOF', label: 'Premium annuel' },
};

const BASE_URL = process.env.FEDAPAY_BASE_URL || 'https://api.fedapay.com';
const SECRET_KEY = process.env.FEDAPAY_SECRET_KEY || '';
const WEBHOOK_SECRET = process.env.FEDAPAY_WEBHOOK_SECRET || '';
const CALLBACK_URL = process.env.FEDAPAY_CALLBACK_URL || '';

function isConfigured() {
  return Boolean(SECRET_KEY);
}

async function createCheckout({ subscriptionId, plan, email, phone, origin }) {
  const planInfo = PLANS[plan];
  if (!planInfo) {
    const err = new Error('Formule inconnue');
    err.status = 400;
    throw err;
  }
  const transactionRes = await fetch(`${BASE_URL}/v1/transactions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SECRET_KEY}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      description: `Crispy Bassoon — ${planInfo.label}`,
      amount: planInfo.amount,
      currency: { iso: planInfo.currency },
      callback_url: CALLBACK_URL || `${origin}/`,
      custom_metadata: { subscription_id: String(subscriptionId) },
      customer: { email, phone_number: phone },
    }),
  });
  if (!transactionRes.ok) {
    const body = await transactionRes.text();
    const err = new Error(`FedaPay : création de transaction échouée (${transactionRes.status})`);
    err.status = 502;
    err.detail = body;
    throw err;
  }
  const { transaction } = await transactionRes.json();

  const tokenRes = await fetch(`${BASE_URL}/v1/transactions/${transaction.id}/tokens`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SECRET_KEY}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  });
  if (!tokenRes.ok) {
    const err = new Error('FedaPay : génération du lien de paiement échouée');
    err.status = 502;
    throw err;
  }
  const { url, token } = await tokenRes.json();
  return { checkoutUrl: url || `https://checkout.fedapay.com/${token}`, transactionRef: String(transaction.id) };
}

function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!WEBHOOK_SECRET) return false;
  if (typeof signatureHeader !== 'string') return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => kv.trim().split('=').map((s) => s.trim()))
  );
  if (!parts.t || !parts.s) return false;
  const expected = crypto
    .createHmac('sha256', WEBHOOK_SECRET)
    .update(`${parts.t}.${rawBody}`)
    .digest('hex');
  const actual = Buffer.from(parts.s, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  return actual.length === expectedBuf.length && crypto.timingSafeEqual(actual, expectedBuf);
}

module.exports = { PLANS, isConfigured, createCheckout, verifyWebhookSignature };
