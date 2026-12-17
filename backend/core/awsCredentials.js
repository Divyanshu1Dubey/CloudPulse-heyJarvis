import { defaultProvider } from '@aws-sdk/credential-provider-node';
import { STSClient, GetCallerIdentityCommand } from '@aws-sdk/client-sts';

let cachedIdentity = null;
let cachedAt = 0;
const CREDENTIAL_PROBE_TTL_MS = 30_000;

let cachedCredentials = null;
let cachedCredsExpiresAt = 0;
let inFlightCredentials = null;

/**
 * Infers the most likely credential source from standard AWS environment hints
 * without ever reading or exposing secret key material.
 */
function inferCredentialSource() {
  if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
    return 'Environment Variables';
  }
  if (process.env.AWS_WEB_IDENTITY_TOKEN_FILE) {
    return 'IAM Role (Web Identity / IRSA)';
  }
  if (
    process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI ||
    process.env.AWS_CONTAINER_CREDENTIALS_FULL_URI
  ) {
    return 'IAM Task Role (ECS/Container)';
  }
  if (process.env.AWS_PROFILE) {
    return `AWS Profile (${process.env.AWS_PROFILE} · SSO / ~/.aws/config)`;
  }
  return 'AWS SDK Default Chain (~/.aws/credentials or Instance Role)';
}

function withTimeout(promise, timeoutMs, message) {
  let timerId;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timerId = setTimeout(() => reject(new Error(message)), timeoutMs);
      timerId.unref?.();
    }),
  ]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
}

/**
 * Process-wide memoized AWS credential resolver so dozens of parallel AWS SDK clients
 * share a single SSO / STS resolution instead of hammering ~/.aws/sso & OIDC per client.
 */
export async function resolveSharedAwsCredentials({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedCredentials && now < cachedCredsExpiresAt - 120_000) {
    return cachedCredentials;
  }

  if (inFlightCredentials && !forceRefresh) {
    return inFlightCredentials;
  }

  inFlightCredentials = (async () => {
    const provider = defaultProvider({ timeout: 1000, maxRetries: 0 });
    const creds = await withTimeout(
      provider(),
      12_000,
      'Credential provider timed out.'
    );
    if (!creds?.accessKeyId) {
      throw new Error('No AWS credentials resolved from default provider chain.');
    }

    const expMs = creds.expiration
      ? new Date(creds.expiration).getTime()
      : Date.now() + 15 * 60_000;
    cachedCredentials = creds;
    cachedCredsExpiresAt = Number.isFinite(expMs) ? expMs : Date.now() + 15 * 60_000;
    return cachedCredentials;
  })().finally(() => {
    inFlightCredentials = null;
  });

  return inFlightCredentials;
}

export function getSharedAwsCredentialProvider() {
  return () => resolveSharedAwsCredentials();
}

export function awsClientConfig(region, extra = {}) {
  return {
    region,
    credentials: getSharedAwsCredentialProvider(),
    ...extra,
  };
}

/**
 * Probes the standard AWS SDK v3 default credential provider chain and validates
 * identity via STS GetCallerIdentity. Never uses or returns raw secret keys.
 */
export async function detectAwsCredentials({
  forceCheck = false,
  region = process.env.AWS_REGION || 'us-east-1',
} = {}) {
  const now = Date.now();
  if (!forceCheck && cachedIdentity && now - cachedAt < CREDENTIAL_PROBE_TTL_MS) {
    return cachedIdentity;
  }

  try {
    await resolveSharedAwsCredentials({ forceRefresh: forceCheck });

    const sts = new STSClient(awsClientConfig(region, { maxAttempts: 1 }));
    const identity = await sts.send(new GetCallerIdentityCommand({}), {
      abortSignal: AbortSignal.timeout(8_000),
    });

    cachedIdentity = {
      detected: true,
      accountId: identity.Account,
      arn: identity.Arn,
      userId: identity.UserId,
      source: inferCredentialSource(),
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    cachedIdentity = {
      detected: false,
      accountId: null,
      arn: null,
      userId: null,
      source: 'None detected',
      error: err?.message || 'Unable to resolve AWS credentials.',
      checkedAt: new Date().toISOString(),
    };
  }

  cachedAt = now;
  return cachedIdentity;
}

export function clearCredentialCache() {
  cachedIdentity = null;
  cachedAt = 0;
  cachedCredentials = null;
  cachedCredsExpiresAt = 0;
  inFlightCredentials = null;
}
