import { EC2Client, DescribeRegionsCommand, DescribeInstancesCommand } from '@aws-sdk/client-ec2';
import { ResourceGroupsTaggingAPIClient, GetResourcesCommand } from '@aws-sdk/client-resource-groups-tagging-api';
import { S3Client, ListBucketsCommand, GetBucketLocationCommand } from '@aws-sdk/client-s3';
import { awsClientConfig } from './awsCredentials.js';

const CANDIDATE_FALLBACK_REGIONS = [
  'us-east-1',
  'us-east-2',
  'us-west-1',
  'us-west-2',
  'ap-south-1',
  'ap-southeast-1',
  'ap-southeast-2',
  'ap-northeast-1',
  'eu-west-1',
  'eu-west-2',
  'eu-central-1',
  'ca-central-1',
];

/**
 * Discovers AWS regions that currently hold active workloads or S3 buckets,
 * always keeping configured seed regions included.
 */
export async function discoverActiveRegions({
  demoMode = true,
  seedRegions = [],
  primaryRegion = process.env.AWS_REGION || 'us-east-2',
} = {}) {
  if (demoMode) {
    return Array.from(new Set(['us-east-1', 'us-west-2', 'eu-west-1', 'ap-south-1', ...seedRegions]));
  }

  const found = new Set([primaryRegion, ...seedRegions].filter(Boolean));
  let regionsToProbe = [...CANDIDATE_FALLBACK_REGIONS];

  try {
    const ec2 = new EC2Client(awsClientConfig(primaryRegion));
    const regResp = await ec2.send(new DescribeRegionsCommand({ AllRegions: false }), {
      abortSignal: AbortSignal.timeout(5000),
    });
    const enabled = (regResp.Regions || []).map((r) => r.RegionName).filter(Boolean);
    if (enabled.length > 0) {
      regionsToProbe = enabled;
    }
  } catch {
    // Keep candidate fallback regions
  }

  // Probe EC2 + Resource Tagging API across enabled regions in parallel
  await Promise.allSettled(
    regionsToProbe.map(async (region) => {
      try {
        const ec2 = new EC2Client(awsClientConfig(region));
        const inst = await ec2.send(new DescribeInstancesCommand({ MaxResults: 5 }), {
          abortSignal: AbortSignal.timeout(3500),
        });
        const hasLiveEc2 = (inst.Reservations || []).some((res) =>
          (res.Instances || []).some((i) => i.State?.Name !== 'terminated')
        );
        if (hasLiveEc2) {
          found.add(region);
          return;
        }
      } catch {
        // Ignore regional EC2 timeout/permission
      }

      try {
        const tagApi = new ResourceGroupsTaggingAPIClient(awsClientConfig(region));
        const tagged = await tagApi.send(new GetResourcesCommand({ ResourcesPerPage: 5 }), {
          abortSignal: AbortSignal.timeout(3500),
        });
        const nonTerminated = (tagged.ResourceTagMappingList || []).some((entry) => {
          const arn = String(entry.ResourceARN || '');
          // Ignore stale terminated EC2 ARN entries if EC2 DescribeInstances showed none
          return !/:instance\/i-/.test(arn);
        });
        if (nonTerminated) {
          found.add(region);
        }
      } catch {
        // Ignore regional Tagging API timeout/permission
      }
    })
  );

  // Also check S3 bucket locations globally
  try {
    const s3 = new S3Client(awsClientConfig('us-east-1'));
    const buckets = (await s3.send(new ListBucketsCommand({}), {
      abortSignal: AbortSignal.timeout(4000),
    })).Buckets || [];
    await Promise.allSettled(
      buckets.slice(0, 25).map(async (b) => {
        try {
          const loc = await s3.send(new GetBucketLocationCommand({ Bucket: b.Name }));
          const region = !loc.LocationConstraint
            ? 'us-east-1'
            : loc.LocationConstraint === 'EU'
              ? 'eu-west-1'
              : loc.LocationConstraint;
          found.add(region);
        } catch {
          // Ignore bucket location check failure
        }
      })
    );
  } catch {
    // Ignore global S3 list failure
  }

  return Array.from(found).sort();
}
