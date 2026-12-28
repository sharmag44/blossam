const examples = {
  quickstart: {
    file: 'quick-start.ts',
    code: `import { Blossam } from 'blossam';

const payment = Blossam.create({
  name: 'payment-api',
  circuitBreaker: true, // production defaults
  retry: 3,             // exp backoff + full jitter; skips non-retryable errors
  timeout: 3000,        // cooperative AbortSignal timeout
  bulkhead: 20,         // max 20 concurrent calls
  fallback: () => ({ status: 'temporarily_unavailable' }),
});

// Built-in fetch helper
export const getPaymentStatus = (orderId: string) =>
  payment
    .fetch(\`https://api.example.com/payments/\${orderId}\`)
    .then((r) => r.json());`,
  },
  axios: {
    file: 'axios-client.ts',
    code: `import axios from 'axios';
import { Blossam } from 'blossam';

const api = Blossam.create({
  name: 'orders-axios',
  circuitBreaker: true,
  retry: 3,
  timeout: 3000,
});

export async function getOrder(id: string) {
  const { data } = await api.execute((signal) =>
    axios.get(\`https://api.example.com/orders/\${id}\`, { signal })
  );
  return data;
}`,
  },
  nestjs: {
    file: 'payment.service.ts',
    code: `import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { Blossam } from 'blossam';

const paymentPolicy = Blossam.create({
  name: 'payment-service',
  circuitBreaker: true,
  retry: 3,
  timeout: 3000,
});

@Injectable()
export class PaymentService {
  constructor(private readonly http: HttpService) {}

  async getStatus(orderId: string) {
    const { data } = await paymentPolicy.execute((signal) =>
      firstValueFrom(this.http.get(\`https://api.example.com/payments/\${orderId}\`, { signal }))
    );
    return data;
  }
}`,
  },
  stripe: {
    file: 'stripe-client.ts',
    code: `import Stripe from 'stripe';
import { Blossam } from 'blossam';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const stripePolicy = Blossam.create({
  name: 'stripe',
  circuitBreaker: true,
  retry: 2,
  timeout: 5000,
  bulkhead: 10,
});

export const createPaymentIntent = (amount: number) =>
  stripePolicy.execute(() =>
    stripe.paymentIntents.create({ amount, currency: 'usd' })
  );`,
  },
  compose: {
    file: 'compose.ts',
    code: `import {
  Fallback,
  RateLimiter,
  Retry,
  handleType,
  handleWhen,
  wrap,
} from 'blossam';

const retry = new Retry({
  maxAttempts: 3,
  respectRetryAfter: true,
  maxRetryBudget: 100,
  shouldRetry: handleWhen((err) => (err as { status?: number })?.status === 503),
});

const limiter = new RateLimiter({
  algorithm: 'sliding-window', // or 'token-bucket' (default)
  capacity: 25,
  refillInterval: 1000,
});

const fallback = new Fallback({
  shouldFallback: handleType(Error),
  handler: () => ({ status: 'cached' }),
});

const policy = wrap(fallback, retry, limiter);
const data = await policy.execute(() => callUpstream());`,
  },
  redis: {
    file: 'distributed.ts',
    code: `import { RedisStateStore } from '@blossam/redis';

const store = new RedisStateStore({
  client: redisClient,
  prefix: 'blossam:',
  defaultTtlMs: 60_000,
});

// Exclusive distributed half-open probe lease
const acquired = await store.acquireProbeLease('payment-api', 'pod-1', 5000);
if (acquired) {
  try {
    await probePaymentService();
    await store.setState('payment-api', 'CLOSED');
  } finally {
    await store.releaseProbeLease('payment-api', 'pod-1');
  }
}`,
  },
};

// Code tabs
const tabButtons = document.querySelectorAll('.tab');
const tabFilename = document.getElementById('tabFilename');
const tabCode = document.getElementById('tabCode');

function setActiveTab(key) {
  const entry = examples[key];
  if (!entry) return;
  tabFilename.textContent = entry.file;
  tabCode.textContent = entry.code;
  tabButtons.forEach((btn) => {
    const isActive = btn.dataset.tab === key;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
}

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
});
setActiveTab('quickstart');

// Copy buttons
document.querySelectorAll('[data-copy-target]').forEach((button) => {
  button.addEventListener('click', async () => {
    const target = document.getElementById(button.dataset.copyTarget);
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target.textContent ?? '');
      const original = button.textContent;
      button.textContent = 'Copied!';
      setTimeout(() => {
        button.textContent = original;
      }, 1200);
    } catch {
      button.textContent = 'Failed';
    }
  });
});

// Theme toggle
const themeToggle = document.getElementById('themeToggle');
const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
let currentTheme = 'auto';

themeToggle.addEventListener('click', () => {
  if (currentTheme === 'auto' || currentTheme === 'light') {
    currentTheme = 'dark';
    document.documentElement.style.colorScheme = 'dark';
    colorSchemeMeta.setAttribute('content', 'dark');
  } else {
    currentTheme = 'light';
    document.documentElement.style.colorScheme = 'light';
    colorSchemeMeta.setAttribute('content', 'light');
  }
});

// Interactive Circuit Breaker Simulator
const sim = {
  state: 'CLOSED',
  success: 0,
  failureStreak: 0,
  rejected: 0,
  threshold: 3,
};

const simStateEl = document.getElementById('simState');
const simSuccessEl = document.getElementById('simSuccess');
const simFailuresEl = document.getElementById('simFailures');
const simRejectedEl = document.getElementById('simRejected');
const simThresholdEl = document.getElementById('simThreshold');
const simThresholdValEl = document.getElementById('simThresholdVal');
const simLogEl = document.getElementById('simLog');

function addLog(message) {
  const li = document.createElement('li');
  const time = new Date().toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  li.innerHTML = `<span class="log-time">${time}</span> ${message}`;
  simLogEl.prepend(li);
}

function renderSim() {
  simSuccessEl.textContent = String(sim.success);
  simFailuresEl.textContent = String(sim.failureStreak);
  simRejectedEl.textContent = String(sim.rejected);
  simStateEl.textContent = sim.state;
  simStateEl.className = `state-pill ${
    sim.state === 'CLOSED'
      ? 'state-closed'
      : sim.state === 'OPEN'
        ? 'state-open'
        : 'state-half'
  }`;
}

simThresholdEl.addEventListener('input', () => {
  sim.threshold = Number(simThresholdEl.value);
  simThresholdValEl.textContent = String(sim.threshold);
});

document.getElementById('btnSuccess').addEventListener('click', () => {
  if (sim.state === 'OPEN') {
    sim.rejected += 1;
    addLog('Request rejected — circuit is OPEN (CircuitOpenError)');
  } else if (sim.state === 'HALF_OPEN') {
    sim.success += 1;
    sim.failureStreak = 0;
    sim.state = 'CLOSED';
    addLog('Trial request succeeded — circuit recovered (HALF_OPEN -> CLOSED)');
  } else {
    sim.success += 1;
    sim.failureStreak = 0;
    addLog('Request succeeded (CLOSED)');
  }
  renderSim();
});

document.getElementById('btnFailure').addEventListener('click', () => {
  if (sim.state === 'OPEN') {
    sim.rejected += 1;
    addLog('Request rejected — circuit is OPEN (CircuitOpenError)');
  } else if (sim.state === 'HALF_OPEN') {
    sim.failureStreak += 1;
    sim.state = 'OPEN';
    addLog('Trial request failed — circuit re-opened (HALF_OPEN -> OPEN)');
  } else {
    sim.failureStreak += 1;
    if (sim.failureStreak >= sim.threshold) {
      sim.state = 'OPEN';
      addLog(`Failure threshold (${sim.threshold}) reached — circuit tripped (CLOSED -> OPEN)`);
    } else {
      addLog(`Request failed (streak ${sim.failureStreak}/${sim.threshold})`);
    }
  }
  renderSim();
});

document.getElementById('btnCooldown').addEventListener('click', () => {
  if (sim.state !== 'OPEN') {
    addLog('Cooldown ignored — circuit is not OPEN');
    return;
  }
  sim.state = 'HALF_OPEN';
  addLog('Cooldown elapsed — entering recovery probe (OPEN -> HALF_OPEN)');
  renderSim();
});

document.getElementById('btnReset').addEventListener('click', () => {
  sim.state = 'CLOSED';
  sim.success = 0;
  sim.failureStreak = 0;
  sim.rejected = 0;
  simLogEl.innerHTML = '<li><span class="log-time">reset</span> Circuit reset to CLOSED state</li>';
  renderSim();
});

renderSim();
