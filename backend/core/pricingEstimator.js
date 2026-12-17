/**
 * Standard AWS On-Demand hourly & monthly estimates (USD) for resource inventory display
 * alongside live AWS Cost Explorer & Budgets totals.
 */
const EC2_HOURLY_USD = {
  't3.micro': 0.0104,
  't3.small': 0.0208,
  't3.medium': 0.0416,
  't3.large': 0.0832,
  't3.xlarge': 0.1664,
  't3a.small': 0.0188,
  't3a.medium': 0.0376,
  't3a.large': 0.0752,
  't4g.micro': 0.0084,
  't4g.small': 0.0168,
  't4g.medium': 0.0336,
  't4g.large': 0.0672,
  'c6a.large': 0.0765,
  'c6i.large': 0.085,
  'c6i.xlarge': 0.17,
  'c6i.2xlarge': 0.34,
  'c7g.medium': 0.0363,
  'c7g.large': 0.0725,
  'm6i.large': 0.096,
  'm6i.xlarge': 0.192,
  'g5.xlarge': 1.006,
};

const RDS_HOURLY_USD = {
  'db.t4g.micro': 0.016,
  'db.t4g.small': 0.032,
  'db.t4g.medium': 0.065,
  'db.t3.micro': 0.017,
  'db.t3.small': 0.034,
  'db.t3.medium': 0.068,
  'db.r6g.large': 0.24,
  'db.r6g.xlarge': 0.48,
  'db.m6g.large': 0.171,
};

const ELASTICACHE_HOURLY_USD = {
  'cache.t4g.micro': 0.016,
  'cache.t4g.small': 0.032,
  'cache.t4g.medium': 0.064,
  'cache.t3.micro': 0.017,
  'cache.t3.small': 0.034,
  'cache.t3.medium': 0.068,
  'cache.m6g.large': 0.146,
  'cache.r6g.large': 0.228,
};

const EBS_GB_MONTHLY_USD = {
  gp3: 0.08,
  gp2: 0.1,
  io1: 0.125,
  io2: 0.125,
  st1: 0.045,
  sc1: 0.015,
  standard: 0.05,
};

const HOURS_PER_MONTH = 730;

export function enrichResourceWithCost(resource) {
  const statusLower = String(resource.status || '').toLowerCase();
  const isRunning = ['running', 'available', 'active'].includes(statusLower);
  const tagCount = Object.keys(resource.tags || {}).length;

  let hourlyUsd = 0;
  let monthlyUsd = 0;

  if (resource.service === 'ec2') {
    const rate = EC2_HOURLY_USD[resource.type] ?? 0.065;
    if (isRunning) {
      hourlyUsd = rate;
      monthlyUsd = rate * HOURS_PER_MONTH;
    } else {
      // Stopped EC2 compute is $0; attached EBS volumes are tracked under `ebs` to avoid double-counting.
      // Fall back to baseline only when standalone EC2 volume count isn't discovered separately.
      hourlyUsd = 0;
      monthlyUsd = resource.metadata?.ebsVolumeCount !== undefined ? 0 : 2.4;
    }
  } else if (resource.service === 'rds') {
    const instanceClass = String(resource.type || '').split(' ')[0];
    const baseRate = RDS_HOURLY_USD[instanceClass] ?? 0.09;
    const multiAzMultiplier = resource.metadata?.multiAZ ? 2 : 1;
    const storageMonthly = Number(resource.metadata?.allocatedStorageGb || 20) * 0.115;
    if (isRunning) {
      hourlyUsd = baseRate * multiAzMultiplier;
      monthlyUsd = hourlyUsd * HOURS_PER_MONTH + storageMonthly;
    } else {
      hourlyUsd = 0;
      monthlyUsd = storageMonthly;
    }
  } else if (resource.service === 's3') {
    monthlyUsd = Number(resource.metadata?.estimatedStorageMonthlyUsd ?? 0.02);
    hourlyUsd = monthlyUsd / HOURS_PER_MONTH;
  } else if (resource.service === 'lambda') {
    monthlyUsd = isRunning ? Number(resource.metadata?.estimatedMonthlyUsd ?? 0) : 0;
    hourlyUsd = monthlyUsd / HOURS_PER_MONTH;
  } else if (resource.service === 'nat') {
    hourlyUsd = isRunning ? Number(resource.metadata?.hourlyRateUsd ?? 0.045) : 0;
    monthlyUsd = hourlyUsd * HOURS_PER_MONTH;
  } else if (resource.service === 'eip') {
    hourlyUsd = Number(resource.metadata?.hourlyRateUsd ?? 0.005);
    monthlyUsd = hourlyUsd * HOURS_PER_MONTH;
  } else if (resource.service === 'elb') {
    hourlyUsd = isRunning ? Number(resource.metadata?.hourlyRateUsd ?? 0.0225) : 0;
    monthlyUsd = hourlyUsd * HOURS_PER_MONTH;
  } else if (resource.service === 'ecs') {
    const vcpu = Number(resource.metadata?.vcpu || 0.5);
    const memGb = Number(resource.metadata?.memoryGb || 1);
    const runningTasks = Number(resource.metadata?.runningCount ?? (isRunning ? 1 : 0));
    const derivedHourly = runningTasks > 0 ? runningTasks * (vcpu * 0.04048 + memGb * 0.004445) : 0;
    hourlyUsd =
      resource.metadata?.hourlyRateUsd !== undefined
        ? isRunning
          ? Number(resource.metadata.hourlyRateUsd)
          : 0
        : derivedHourly;
    monthlyUsd = hourlyUsd * HOURS_PER_MONTH;
  } else if (resource.service === 'elasticache') {
    const nodeType = resource.metadata?.nodeType || String(resource.type || '').split('·')[1]?.trim() || '';
    const rate = ELASTICACHE_HOURLY_USD[nodeType] ?? EC2_HOURLY_USD[nodeType.replace(/^cache\./, '')] ?? 0.016;
    hourlyUsd = isRunning ? rate * Number(resource.metadata?.numNodes || 1) : 0;
    monthlyUsd = hourlyUsd * HOURS_PER_MONTH;
  } else if (resource.service === 'dynamodb') {
    monthlyUsd = Number(resource.metadata?.estimatedMonthlyUsd ?? 0);
    hourlyUsd = monthlyUsd / HOURS_PER_MONTH;
  } else if (resource.service === 'sagemaker') {
    if (resource.metadata?.hourlyRateUsd !== undefined) {
      hourlyUsd = isRunning ? Number(resource.metadata.hourlyRateUsd) : 0;
      monthlyUsd = hourlyUsd * HOURS_PER_MONTH;
    } else {
      monthlyUsd = Number(resource.metadata?.estimatedMonthlyUsd ?? 0);
      hourlyUsd = monthlyUsd / HOURS_PER_MONTH;
    }
  } else if (
    ['secretsmanager', 'kms', 'wafv2', 'cloudtrail', 'ecr', 'bedrock'].includes(resource.service)
  ) {
    monthlyUsd = Number(resource.metadata?.estimatedMonthlyUsd ?? 0);
    hourlyUsd = monthlyUsd / HOURS_PER_MONTH;
  } else if (resource.service === 'codepipeline') {
    monthlyUsd = 1.0;
    hourlyUsd = monthlyUsd / HOURS_PER_MONTH;
  } else if (resource.service === 'ebs') {
    const volType = String(resource.metadata?.volumeType || 'gp3').toLowerCase();
    const ratePerGb = EBS_GB_MONTHLY_USD[volType] ?? 0.08;
    monthlyUsd = Number(resource.metadata?.sizeGb || 50) * ratePerGb;
    hourlyUsd = monthlyUsd / HOURS_PER_MONTH;
  }

  return {
    ...resource,
    untagged: tagCount === 0,
    estimatedHourlyUsd: Number(hourlyUsd.toFixed(4)),
    estimatedMonthlyUsd: Number(monthlyUsd.toFixed(2)),
  };
}
