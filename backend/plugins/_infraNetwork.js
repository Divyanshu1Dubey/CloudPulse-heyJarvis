import {
  EC2Client,
  DescribeNatGatewaysCommand,
  DescribeVolumesCommand,
  DescribeAddressesCommand,
} from '@aws-sdk/client-ec2';
import {
  ECSClient,
  ListClustersCommand,
  ListServicesCommand,
  DescribeServicesCommand,
  DescribeTaskDefinitionCommand,
  ListTagsForResourceCommand as ListEcsTagsCommand,
} from '@aws-sdk/client-ecs';
import {
  ElasticLoadBalancingV2Client,
  DescribeLoadBalancersCommand,
  DescribeTagsCommand as DescribeElbTagsCommand,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import {
  ElastiCacheClient,
  DescribeCacheClustersCommand,
  ListTagsForResourceCommand as ListCacheTagsCommand,
} from '@aws-sdk/client-elasticache';
import {
  DynamoDBClient,
  ListTablesCommand,
  DescribeTableCommand,
  ListTagsOfResourceCommand as ListDynamoTagsCommand,
} from '@aws-sdk/client-dynamodb';
import {
  ResourceGroupsTaggingAPIClient,
  GetResourcesCommand,
} from '@aws-sdk/client-resource-groups-tagging-api';
import {
  SageMakerClient,
  ListDomainsCommand,
  ListAppsCommand,
  ListEndpointsCommand,
  DescribeEndpointCommand,
  ListEndpointConfigsCommand,
  ListModelsCommand,
  ListNotebookInstancesCommand,
  ListTagsCommand as ListSageMakerTagsCommand,
} from '@aws-sdk/client-sagemaker';
import { SecretsManagerClient, ListSecretsCommand } from '@aws-sdk/client-secrets-manager';
import {
  KMSClient,
  ListKeysCommand,
  DescribeKeyCommand,
  ListAliasesCommand,
  ListResourceTagsCommand as ListKmsTagsCommand,
} from '@aws-sdk/client-kms';
import {
  WAFV2Client,
  ListWebACLsCommand,
  GetWebACLCommand,
  ListTagsForResourceCommand as ListWafTagsCommand,
} from '@aws-sdk/client-wafv2';
import {
  CloudTrailClient,
  DescribeTrailsCommand,
  GetTrailStatusCommand,
  ListTagsCommand as ListTrailTagsCommand,
} from '@aws-sdk/client-cloudtrail';
import {
  ECRClient,
  DescribeRepositoriesCommand,
  ListTagsForResourceCommand as ListEcrTagsCommand,
} from '@aws-sdk/client-ecr';
import { normalizeTags } from '../core/pluginRegistry.js';
import { awsClientConfig } from '../core/awsCredentials.js';

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function recordError(errors, service, region, err) {
  const msg = err?.message || `Failed to query ${service}`;
  // Record explicit errors (including SSO/auth failures) so the UI surfaces stale credentials
  errors.push({ service, region, message: msg });
}

/**
 * Supplemental Infrastructure & Full-Account AWS Discovery:
 * `ecs`, `elb`, `nat`, `eip`, `ebs`, `elasticache`, `dynamodb`,
 * `sagemaker`, `secretsmanager`, `kms`, `wafv2`, `cloudtrail`, `ecr`, `bedrock`, `codepipeline`.
 */
export async function listSupplementalInfraResources({ regions = [], demoMode = true, mockStore } = {}) {
  if (demoMode) {
    return {
      items: [
        ...mockStore.getServiceResources('ecs', regions),
        ...mockStore.getServiceResources('elb', regions),
        ...mockStore.getServiceResources('nat', regions),
      ],
      errors: [],
    };
  }

  const scanRegions = regions.length > 0 ? regions : [process.env.AWS_REGION || 'us-east-1'];
  const items = [];
  const errors = [];

  await Promise.allSettled(
    scanRegions.map(async (region) => {
      // 1. ECS Clusters + Services + Task Definitions
      const discoverEcs = async () => {
        try {
          const ecs = new ECSClient(awsClientConfig(region));
          const clustersResp = await ecs.send(new ListClustersCommand({}));
          const taskDefCache = new Map();

          for (const clusterArn of clustersResp.clusterArns || []) {
            const clusterName = clusterArn.split('/').pop() || clusterArn;
            let clusterTags = {};
            try {
              const ct = await ecs.send(new ListEcsTagsCommand({ resourceArn: clusterArn }));
              for (const t of ct.tags || []) {
                if (t.key) clusterTags[t.key] = t.value ?? '';
              }
            } catch {
              // Ignore cluster tag read failure
            }

            const serviceArns = [];
            let nextToken;
            do {
              const ls = await ecs.send(
                new ListServicesCommand({ cluster: clusterArn, maxResults: 100, nextToken })
              );
              serviceArns.push(...(ls.serviceArns || []));
              nextToken = ls.nextToken;
            } while (nextToken);

            for (const batch of chunk(serviceArns, 10)) {
              const desc = await ecs.send(
                new DescribeServicesCommand({
                  cluster: clusterArn,
                  services: batch,
                  include: ['TAGS'],
                })
              );

              const uniqueTaskDefs = Array.from(
                new Set((desc.services || []).map((s) => s.taskDefinition).filter(Boolean))
              ).filter((td) => !taskDefCache.has(td));

              await Promise.allSettled(
                uniqueTaskDefs.map(async (tdArn) => {
                  try {
                    const tdResp = await ecs.send(
                      new DescribeTaskDefinitionCommand({ taskDefinition: tdArn })
                    );
                    const td = tdResp.taskDefinition || {};
                    taskDefCache.set(tdArn, {
                      vcpu: td.cpu ? Number(td.cpu) / 1024 : 0.5,
                      memoryGb: td.memory ? Number(td.memory) / 1024 : 1,
                    });
                  } catch {
                    taskDefCache.set(tdArn, { vcpu: 0.5, memoryGb: 1 });
                  }
                })
              );

              for (const svc of desc.services || []) {
                const tags = { ...clusterTags };
                for (const t of svc.tags || []) {
                  if (t.key) tags[t.key] = t.value ?? '';
                }
                const spec = taskDefCache.get(svc.taskDefinition) || { vcpu: 0.5, memoryGb: 1 };
                const running = Number(svc.runningCount || 0);
                const desired = Number(svc.desiredCount || 0);
                const status = running > 0 ? 'running' : desired > 0 ? 'pending' : 'stopped';
                const hourlyRateUsd =
                  running > 0 ? Number((running * (spec.vcpu * 0.04048 + spec.memoryGb * 0.004445)).toFixed(4)) : 0;

                items.push({
                  id: `${clusterName}/${svc.serviceName}`,
                  name: svc.serviceName,
                  service: 'ecs',
                  serviceName: 'ECS',
                  type: `${svc.launchType || 'FARGATE'} · ${spec.vcpu} vCPU/${spec.memoryGb}GB (${running}/${desired} tasks)`,
                  region,
                  status,
                  launchTime: svc.createdAt ? new Date(svc.createdAt).toISOString() : null,
                  tags,
                  actions: [],
                  metadata: {
                    arn: svc.serviceArn,
                    clusterName,
                    serviceName: svc.serviceName,
                    launchType: svc.launchType || 'FARGATE',
                    runningCount: running,
                    desiredCount: desired,
                    vcpu: spec.vcpu,
                    memoryGb: spec.memoryGb,
                    hourlyRateUsd,
                  },
                });
              }
            }
          }
        } catch (err) {
          recordError(errors, 'ecs', region, err);
        }
      };

      // 2. Application & Network Load Balancers (elbv2)
      const discoverElb = async () => {
        try {
          const elb = new ElasticLoadBalancingV2Client(awsClientConfig(region));
          const lbResp = await elb.send(new DescribeLoadBalancersCommand({}));
          const lbs = lbResp.LoadBalancers || [];
          const tagsByArn = new Map();

          for (const batch of chunk(lbs.map((l) => l.LoadBalancerArn).filter(Boolean), 20)) {
            try {
              const tResp = await elb.send(new DescribeElbTagsCommand({ ResourceArns: batch }));
              for (const td of tResp.TagDescriptions || []) {
                tagsByArn.set(td.ResourceArn, normalizeTags(td.Tags));
              }
            } catch {
              // Ignore tag failures
            }
          }

          for (const lb of lbs) {
            const stateCode = String(lb.State?.Code || '').toLowerCase();
            const status = stateCode === 'active' ? 'active' : stateCode || 'unknown';
            const lbType = lb.Type === 'network' ? 'Network LB' : 'Application LB';
            const baseHourly = lb.Type === 'network' ? 0.0225 : 0.0225;
            items.push({
              id: lb.LoadBalancerName,
              name: lb.LoadBalancerName,
              service: 'elb',
              serviceName: 'ELB',
              type: `${lbType} (${lb.Scheme || 'internet-facing'})`,
              region,
              status,
              launchTime: lb.CreatedTime ? new Date(lb.CreatedTime).toISOString() : null,
              tags: tagsByArn.get(lb.LoadBalancerArn) || {},
              actions: [],
              metadata: {
                arn: lb.LoadBalancerArn,
                lbType: lb.Type || 'application',
                endpoint: lb.DNSName || null,
                vpcId: lb.VpcId || null,
                hourlyRateUsd: status === 'active' ? baseHourly : 0,
              },
            });
          }
        } catch (err) {
          recordError(errors, 'elb', region, err);
        }
      };

      // 3. NAT Gateways + EBS Volumes + Elastic IPs (EC2)
      const discoverEc2NetAndStorage = async () => {
        const ec2 = new EC2Client(awsClientConfig(region));
        try {
          const natResp = await ec2.send(new DescribeNatGatewaysCommand({}));
          for (const ngw of natResp.NatGateways || []) {
            if (ngw.State === 'deleted') continue;
            const tags = normalizeTags(ngw.Tags);
            const status = ngw.State === 'available' ? 'active' : ngw.State || 'unknown';
            items.push({
              id: ngw.NatGatewayId,
              name: tags.Name || ngw.NatGatewayId,
              service: 'nat',
              serviceName: 'NAT Gateway',
              type: ngw.ConnectivityType === 'private' ? 'Private NAT Gateway' : 'Public NAT Gateway',
              region,
              status,
              launchTime: ngw.CreateTime ? new Date(ngw.CreateTime).toISOString() : null,
              tags,
              actions: [],
              metadata: {
                vpcId: ngw.VpcId || null,
                subnetId: ngw.SubnetId || null,
                hourlyRateUsd: status === 'active' ? 0.045 : 0,
              },
            });
          }
        } catch (err) {
          recordError(errors, 'nat', region, err);
        }

        try {
          const volResp = await ec2.send(new DescribeVolumesCommand({}));
          for (const vol of volResp.Volumes || []) {
            const tags = normalizeTags(vol.Tags);
            const inUse = vol.State === 'in-use';
            const attachedInstanceId = vol.Attachments?.[0]?.InstanceId || null;
            items.push({
              id: vol.VolumeId,
              name: tags.Name ? `${tags.Name}-ebs` : vol.VolumeId,
              service: 'ebs',
              serviceName: 'EBS',
              type: `${vol.VolumeType || 'gp3'} · ${vol.Size || 0} GB`,
              region,
              status: inUse ? 'active' : 'stopped',
              launchTime: vol.CreateTime ? new Date(vol.CreateTime).toISOString() : null,
              tags,
              actions: [],
              metadata: {
                volumeType: vol.VolumeType || 'gp3',
                sizeGb: Number(vol.Size || 0),
                iops: vol.Iops || null,
                encrypted: Boolean(vol.Encrypted),
                attachedInstanceId,
              },
            });
          }
        } catch (err) {
          recordError(errors, 'ebs', region, err);
        }

        try {
          const addrResp = await ec2.send(new DescribeAddressesCommand({}));
          for (const addr of addrResp.Addresses || []) {
            const tags = normalizeTags(addr.Tags);
            const associated = Boolean(addr.AssociationId);
            items.push({
              id: addr.AllocationId || addr.PublicIp,
              name: tags.Name || addr.PublicIp,
              service: 'eip',
              serviceName: 'Elastic IP',
              type: associated ? `Public IPv4 (${addr.PublicIp})` : `Unattached IPv4 (${addr.PublicIp})`,
              region,
              status: associated ? 'active' : 'stopped',
              launchTime: null,
              tags,
              actions: [],
              metadata: {
                publicIp: addr.PublicIp,
                allocationId: addr.AllocationId || null,
                associationId: addr.AssociationId || null,
                instanceId: addr.InstanceId || null,
                networkInterfaceId: addr.NetworkInterfaceId || null,
                hourlyRateUsd: 0.005,
              },
            });
          }
        } catch (err) {
          recordError(errors, 'eip', region, err);
        }
      };

      // 4. ElastiCache Clusters (Redis / Valkey)
      const discoverElastiCache = async () => {
        try {
          const ec = new ElastiCacheClient(awsClientConfig(region));
          const resp = await ec.send(new DescribeCacheClustersCommand({}));
          const accountId =
            resp.CacheClusters?.[0]?.ARN?.split(':')[4] || '';
          const repGroupTags = new Map();

          for (const c of resp.CacheClusters || []) {
            let tags = {};
            if (c.ARN) {
              try {
                const tResp = await ec.send(new ListCacheTagsCommand({ ResourceName: c.ARN }));
                tags = normalizeTags(tResp.TagList);
              } catch {
                // Ignore tag error
              }
            }
            if (Object.keys(tags).length === 0 && c.ReplicationGroupId && accountId) {
              if (!repGroupTags.has(c.ReplicationGroupId)) {
                try {
                  const rgArn = `arn:aws:elasticache:${region}:${accountId}:replicationgroup:${c.ReplicationGroupId}`;
                  const rgTags = await ec.send(new ListCacheTagsCommand({ ResourceName: rgArn }));
                  repGroupTags.set(c.ReplicationGroupId, normalizeTags(rgTags.TagList));
                } catch {
                  repGroupTags.set(c.ReplicationGroupId, {});
                }
              }
              tags = repGroupTags.get(c.ReplicationGroupId) || {};
            }

            const status = String(c.CacheClusterStatus || '').toLowerCase() === 'available' ? 'available' : 'stopped';
            items.push({
              id: c.CacheClusterId,
              name: c.CacheClusterId,
              service: 'elasticache',
              serviceName: 'ElastiCache',
              type: `${c.Engine || 'redis'} · ${c.CacheNodeType || 'cache.t4g.small'}`,
              region,
              status,
              launchTime: c.CacheClusterCreateTime ? new Date(c.CacheClusterCreateTime).toISOString() : null,
              tags,
              actions: [],
              metadata: {
                arn: c.ARN,
                replicationGroupId: c.ReplicationGroupId || null,
                engine: c.Engine,
                nodeType: c.CacheNodeType || 'cache.t4g.small',
                numNodes: c.NumCacheNodes || 1,
              },
            });
          }
        } catch (err) {
          recordError(errors, 'elasticache', region, err);
        }
      };

      // 5. DynamoDB Tables
      const discoverDynamoDb = async () => {
        try {
          const ddb = new DynamoDBClient(awsClientConfig(region));
          const ls = await ddb.send(new ListTablesCommand({}));
          for (const tableName of ls.TableNames || []) {
            try {
              const desc = await ddb.send(new DescribeTableCommand({ TableName: tableName }));
              const tbl = desc.Table || {};
              let tags = {};
              if (tbl.TableArn) {
                try {
                  const tResp = await ddb.send(new ListDynamoTagsCommand({ ResourceArn: tbl.TableArn }));
                  tags = normalizeTags(tResp.Tags);
                } catch {
                  // Ignore tag error
                }
              }
              const tableSizeBytes = Number(tbl.TableSizeBytes || 0);
              items.push({
                id: tableName,
                name: tableName,
                service: 'dynamodb',
                serviceName: 'DynamoDB',
                type: `${tbl.BillingModeSummary?.BillingMode || 'PAY_PER_REQUEST'} · ${tbl.ItemCount ?? 0} items`,
                region,
                status: String(tbl.TableStatus || '').toUpperCase() === 'ACTIVE' ? 'active' : 'stopped',
                launchTime: tbl.CreationDateTime ? new Date(tbl.CreationDateTime).toISOString() : null,
                tags,
                actions: [],
                metadata: {
                  arn: tbl.TableArn,
                  tableSizeBytes,
                  estimatedMonthlyUsd: Number(((tableSizeBytes / (1024 ** 3)) * 0.25).toFixed(2)),
                },
              });
            } catch {
              // Skip unreadable table
            }
          }
        } catch (err) {
          recordError(errors, 'dynamodb', region, err);
        }
      };

      // 6. SageMaker Domains, Apps, Endpoints, EndpointConfigs, Models, Notebooks
      const discoverSageMaker = async () => {
        try {
          const sm = new SageMakerClient(awsClientConfig(region));
          const safeListTags = async (arn) => {
            if (!arn) return {};
            try {
              const tr = await sm.send(new ListSageMakerTagsCommand({ ResourceArn: arn }));
              return normalizeTags(tr.Tags);
            } catch {
              return {};
            }
          };

          const [domainsResp, endpointsResp, configsResp, modelsResp, notebooksResp, appsResp] =
            await Promise.allSettled([
              sm.send(new ListDomainsCommand({})),
              sm.send(new ListEndpointsCommand({})),
              sm.send(new ListEndpointConfigsCommand({})),
              sm.send(new ListModelsCommand({})),
              sm.send(new ListNotebookInstancesCommand({})),
              sm.send(new ListAppsCommand({})),
            ]);

          if (domainsResp.status === 'fulfilled') {
            for (const d of domainsResp.value.Domains || []) {
              const tags = await safeListTags(d.DomainArn);
              items.push({
                id: d.DomainId,
                name: d.DomainName || d.DomainId,
                service: 'sagemaker',
                serviceName: 'SageMaker',
                type: 'SageMaker Studio Domain',
                region,
                status: d.Status === 'InService' ? 'active' : String(d.Status || 'unknown').toLowerCase(),
                launchTime: d.CreationTime ? new Date(d.CreationTime).toISOString() : null,
                tags,
                actions: [],
                metadata: { arn: d.DomainArn, url: d.Url || null, estimatedMonthlyUsd: 0 },
              });
            }
          }

          if (appsResp.status === 'fulfilled') {
            for (const app of appsResp.value.Apps || []) {
              const st = String(app.Status || '').toLowerCase();
              if (st === 'deleted') continue;
              const instanceType = app.ResourceSpec?.InstanceType || 'system';
              const isCompute = instanceType && instanceType !== 'system' && st === 'inservice';
              items.push({
                id: `${app.DomainId}/${app.AppName}`,
                name: `${app.AppName} (${app.AppType})`,
                service: 'sagemaker',
                serviceName: 'SageMaker',
                type: `Studio App · ${instanceType}`,
                region,
                status: st === 'inservice' ? 'running' : st,
                launchTime: app.CreationTime ? new Date(app.CreationTime).toISOString() : null,
                tags: {},
                actions: [],
                metadata: {
                  domainId: app.DomainId,
                  appType: app.AppType,
                  instanceType,
                  hourlyRateUsd: isCompute ? 0.05 : 0,
                  estimatedMonthlyUsd: isCompute ? undefined : 0,
                },
              });
            }
          }

          if (endpointsResp.status === 'fulfilled') {
            for (const ep of endpointsResp.value.Endpoints || []) {
              let instanceType = 'ml.m5.large';
              let instanceCount = 1;
              try {
                const desc = await sm.send(new DescribeEndpointCommand({ EndpointName: ep.EndpointName }));
                const variant = desc.ProductionVariants?.[0];
                if (variant?.CurrentInstanceCount) instanceCount = variant.CurrentInstanceCount;
              } catch {
                // Ignore describe error
              }
              const tags = await safeListTags(ep.EndpointArn);
              const st = String(ep.EndpointStatus || '').toLowerCase();
              items.push({
                id: ep.EndpointName,
                name: ep.EndpointName,
                service: 'sagemaker',
                serviceName: 'SageMaker',
                type: `Inference Endpoint (${instanceCount}x ${instanceType})`,
                region,
                status: st === 'inservice' ? 'running' : st,
                launchTime: ep.CreationTime ? new Date(ep.CreationTime).toISOString() : null,
                tags,
                actions: [],
                metadata: {
                  arn: ep.EndpointArn,
                  instanceCount,
                  hourlyRateUsd: st === 'inservice' ? 0.115 * instanceCount : 0,
                },
              });
            }
          }

          if (notebooksResp.status === 'fulfilled') {
            for (const nb of notebooksResp.value.NotebookInstances || []) {
              const tags = await safeListTags(nb.NotebookInstanceArn);
              const st = String(nb.NotebookInstanceStatus || '').toLowerCase();
              items.push({
                id: nb.NotebookInstanceName,
                name: nb.NotebookInstanceName,
                service: 'sagemaker',
                serviceName: 'SageMaker',
                type: `Notebook · ${nb.InstanceType || 'ml.t3.medium'}`,
                region,
                status: st === 'inservice' ? 'running' : st,
                launchTime: nb.CreationTime ? new Date(nb.CreationTime).toISOString() : null,
                tags,
                actions: [],
                metadata: {
                  arn: nb.NotebookInstanceArn,
                  instanceType: nb.InstanceType || 'ml.t3.medium',
                  hourlyRateUsd: st === 'inservice' ? 0.05 : 0,
                },
              });
            }
          }

          if (configsResp.status === 'fulfilled') {
            for (const cfg of configsResp.value.EndpointConfigs || []) {
              const tags = await safeListTags(cfg.EndpointConfigArn);
              items.push({
                id: cfg.EndpointConfigName,
                name: cfg.EndpointConfigName,
                service: 'sagemaker',
                serviceName: 'SageMaker',
                type: 'Endpoint Config',
                region,
                status: 'active',
                launchTime: cfg.CreationTime ? new Date(cfg.CreationTime).toISOString() : null,
                tags,
                actions: [],
                metadata: { arn: cfg.EndpointConfigArn, estimatedMonthlyUsd: 0 },
              });
            }
          }

          if (modelsResp.status === 'fulfilled') {
            for (const m of modelsResp.value.Models || []) {
              const tags = await safeListTags(m.ModelArn);
              items.push({
                id: m.ModelName,
                name: m.ModelName,
                service: 'sagemaker',
                serviceName: 'SageMaker',
                type: 'SageMaker Model',
                region,
                status: 'active',
                launchTime: m.CreationTime ? new Date(m.CreationTime).toISOString() : null,
                tags,
                actions: [],
                metadata: { arn: m.ModelArn, estimatedMonthlyUsd: 0 },
              });
            }
          }
        } catch (err) {
          recordError(errors, 'sagemaker', region, err);
        }
      };

      // 7. Secrets Manager ($0.40/secret/mo)
      const discoverSecretsManager = async () => {
        try {
          const sm = new SecretsManagerClient(awsClientConfig(region));
          let nextToken;
          do {
            const resp = await sm.send(new ListSecretsCommand({ NextToken: nextToken }));
            for (const sec of resp.SecretList || []) {
              if (sec.DeletedDate) continue;
              items.push({
                id: sec.Name,
                name: sec.Name,
                service: 'secretsmanager',
                serviceName: 'Secrets Manager',
                type: sec.RotationEnabled ? 'Secret (Auto-Rotation)' : 'Secret',
                region,
                status: 'active',
                launchTime: sec.CreatedDate ? new Date(sec.CreatedDate).toISOString() : null,
                tags: normalizeTags(sec.Tags),
                actions: [],
                metadata: {
                  arn: sec.ARN,
                  rotationEnabled: Boolean(sec.RotationEnabled),
                  lastAccessedDate: sec.LastAccessedDate ? new Date(sec.LastAccessedDate).toISOString() : null,
                  estimatedMonthlyUsd: 0.4,
                },
              });
            }
            nextToken = resp.NextToken;
          } while (nextToken);
        } catch (err) {
          recordError(errors, 'secretsmanager', region, err);
        }
      };

      // 8. Customer-Managed KMS Keys ($1.00/key/mo)
      const discoverKmsKeys = async () => {
        try {
          const kms = new KMSClient(awsClientConfig(region));
          const aliasesByKeyId = new Map();
          try {
            const al = await kms.send(new ListAliasesCommand({}));
            for (const a of al.Aliases || []) {
              if (a.TargetKeyId && a.AliasName && !a.AliasName.startsWith('alias/aws/')) {
                aliasesByKeyId.set(a.TargetKeyId, a.AliasName);
              }
            }
          } catch {
            // Ignore alias listing failure
          }

          const keysResp = await kms.send(new ListKeysCommand({}));
          for (const batch of chunk(keysResp.Keys || [], 10)) {
            await Promise.allSettled(
              batch.map(async (k) => {
                try {
                  const desc = await kms.send(new DescribeKeyCommand({ KeyId: k.KeyId }));
                  const meta = desc.KeyMetadata;
                  if (!meta || meta.KeyManager !== 'CUSTOMER') return;
                  let tags = {};
                  try {
                    const tr = await kms.send(new ListKmsTagsCommand({ KeyId: k.KeyId }));
                    for (const t of tr.Tags || []) {
                      if (t.TagKey) tags[t.TagKey] = t.TagValue ?? '';
                    }
                  } catch {
                    // Ignore KMS tag failure
                  }
                  const stateLower = String(meta.KeyState || '').toLowerCase();
                  const status =
                    stateLower === 'enabled'
                      ? 'active'
                      : stateLower === 'pendingdeletion'
                        ? 'stopping'
                        : 'stopped';
                  const alias = aliasesByKeyId.get(meta.KeyId);
                  items.push({
                    id: meta.KeyId,
                    name: alias || tags.Name || meta.Description || meta.KeyId,
                    service: 'kms',
                    serviceName: 'KMS',
                    type: `Customer Managed Key (${meta.KeySpec || 'SYMMETRIC_DEFAULT'})`,
                    region,
                    status,
                    launchTime: meta.CreationDate ? new Date(meta.CreationDate).toISOString() : null,
                    tags,
                    actions: [],
                    metadata: {
                      arn: meta.Arn,
                      keyState: meta.KeyState,
                      alias: alias || null,
                      estimatedMonthlyUsd: stateLower === 'pendingdeletion' ? 0 : 1.0,
                    },
                  });
                } catch {
                  // Skip unreadable key
                }
              })
            );
          }
        } catch (err) {
          recordError(errors, 'kms', region, err);
        }
      };

      // 9. Regional WAFv2 WebACLs ($5.00/mo + $1.00/rule)
      const discoverWaf = async () => {
        try {
          const waf = new WAFV2Client(awsClientConfig(region));
          const resp = await waf.send(new ListWebACLsCommand({ Scope: 'REGIONAL' }));
          for (const acl of resp.WebACLs || []) {
            let ruleCount = 0;
            let tags = {};
            try {
              const full = await waf.send(
                new GetWebACLCommand({ Name: acl.Name, Scope: 'REGIONAL', Id: acl.Id })
              );
              ruleCount = (full.WebACL?.Rules || []).length;
            } catch {
              // Ignore rule count error
            }
            if (acl.ARN) {
              try {
                const tr = await waf.send(new ListWafTagsCommand({ ResourceARN: acl.ARN }));
                tags = normalizeTags(tr.TagInfoForResource?.TagList);
              } catch {
                // Ignore WAF tag error
              }
            }
            items.push({
              id: acl.Id,
              name: acl.Name,
              service: 'wafv2',
              serviceName: 'WAFv2',
              type: `Web ACL (${ruleCount} rules)`,
              region,
              status: 'active',
              launchTime: null,
              tags,
              actions: [],
              metadata: {
                arn: acl.ARN,
                ruleCount,
                estimatedMonthlyUsd: Number((5 + ruleCount * 1).toFixed(2)),
              },
            });
          }
        } catch (err) {
          recordError(errors, 'wafv2', region, err);
        }
      };

      // 10. CloudTrail Trails (in their HomeRegion)
      const discoverCloudTrail = async () => {
        try {
          const ct = new CloudTrailClient(awsClientConfig(region));
          const resp = await ct.send(new DescribeTrailsCommand({ includeShadowTrails: false }));
          const trails = resp.trailList || [];
          let tagsByArn = new Map();
          if (trails.length > 0) {
            try {
              const tr = await ct.send(
                new ListTrailTagsCommand({
                  ResourceIdList: trails.map((t) => t.TrailARN).filter(Boolean),
                })
              );
              for (const entry of tr.ResourceTagList || []) {
                tagsByArn.set(entry.ResourceId, normalizeTags(entry.TagsList));
              }
            } catch {
              // Ignore trail tag error
            }
          }
          for (const trail of trails) {
            let isLogging = true;
            try {
              const st = await ct.send(new GetTrailStatusCommand({ Name: trail.TrailARN || trail.Name }));
              isLogging = Boolean(st.IsLogging);
            } catch {
              // Keep default
            }
            items.push({
              id: trail.Name,
              name: trail.Name,
              service: 'cloudtrail',
              serviceName: 'CloudTrail',
              type: trail.IsMultiRegionTrail ? 'Multi-Region Audit Trail' : 'Regional Trail',
              region,
              status: isLogging ? 'active' : 'stopped',
              launchTime: null,
              tags: tagsByArn.get(trail.TrailARN) || {},
              actions: [],
              metadata: {
                arn: trail.TrailARN,
                s3BucketName: trail.S3BucketName,
                logFileValidation: Boolean(trail.LogFileValidationEnabled),
                estimatedMonthlyUsd: isLogging ? 2.0 : 0,
              },
            });
          }
        } catch (err) {
          recordError(errors, 'cloudtrail', region, err);
        }
      };

      // 11. ECR Repositories
      const discoverEcr = async () => {
        try {
          const ecr = new ECRClient(awsClientConfig(region));
          const resp = await ecr.send(new DescribeRepositoriesCommand({}));
          for (const repo of resp.repositories || []) {
            let tags = {};
            if (repo.repositoryArn) {
              try {
                const tr = await ecr.send(new ListEcrTagsCommand({ resourceArn: repo.repositoryArn }));
                tags = normalizeTags(tr.tags);
              } catch {
                // Ignore ECR tag error
              }
            }
            items.push({
              id: repo.repositoryName,
              name: repo.repositoryName,
              service: 'ecr',
              serviceName: 'ECR',
              type: 'Container Registry',
              region,
              status: 'active',
              launchTime: repo.createdAt ? new Date(repo.createdAt).toISOString() : null,
              tags,
              actions: [],
              metadata: {
                arn: repo.repositoryArn,
                uri: repo.repositoryUri,
                estimatedMonthlyUsd: 0.1,
              },
            });
          }
        } catch (err) {
          recordError(errors, 'ecr', region, err);
        }
      };

      // 12. Bedrock AgentCore & CodePipelines via Resource Groups Tagging API
      const discoverTaggedWorkloads = async () => {
        try {
          const tagApi = new ResourceGroupsTaggingAPIClient(awsClientConfig(region));
          const resp = await tagApi.send(
            new GetResourcesCommand({
              ResourceTypeFilters: ['bedrock-agentcore', 'codepipeline'],
              ResourcesPerPage: 100,
            })
          );
          for (const entry of resp.ResourceTagMappingList || []) {
            const arn = entry.ResourceARN || '';
            const parts = arn.split(':');
            const arnSvc = parts[2];
            const resourcePart = parts.slice(5).join(':');
            const tags = normalizeTags(entry.Tags);

            if (arnSvc === 'bedrock-agentcore') {
              const segs = resourcePart.split('/');
              const kind = segs[0] || 'agentcore';
              if (!['harness', 'runtime'].includes(kind)) continue;
              const shortName = segs[1] || resourcePart;
              items.push({
                id: shortName,
                name: shortName,
                service: 'bedrock',
                serviceName: 'Bedrock',
                type: `Bedrock AgentCore (${kind})`,
                region,
                status: shortName.includes('idle') ? 'stopped' : 'active',
                launchTime: null,
                tags,
                actions: [],
                metadata: {
                  arn,
                  estimatedMonthlyUsd: shortName.includes('idle') ? 2.5 : 28.0,
                },
              });
            } else if (arnSvc === 'codepipeline') {
              items.push({
                id: resourcePart,
                name: resourcePart,
                service: 'codepipeline',
                serviceName: 'CodePipeline',
                type: 'CI/CD Pipeline',
                region,
                status: 'active',
                launchTime: null,
                tags,
                actions: [],
                metadata: { arn },
              });
            }
          }
        } catch {
          // Ignore optional Bedrock/CodePipeline Tagging API error
        }
      };

      await Promise.allSettled([
        discoverEcs(),
        discoverElb(),
        discoverEc2NetAndStorage(),
        discoverElastiCache(),
        discoverDynamoDb(),
        discoverSageMaker(),
        discoverSecretsManager(),
        discoverKmsKeys(),
        discoverWaf(),
        discoverCloudTrail(),
        discoverEcr(),
        discoverTaggedWorkloads(),
      ]);
    })
  );

  return { items, errors };
}
