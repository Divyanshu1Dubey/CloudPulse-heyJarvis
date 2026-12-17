import { CloudWatchClient, GetMetricStatisticsCommand } from '@aws-sdk/client-cloudwatch';
import { awsClientConfig } from './awsCredentials.js';

const METRICS_CACHE_TTL_MS = 5 * 60 * 1000;

function extractElbDimension(arn = '', fallbackId = '') {
  const idx = String(arn).indexOf('loadbalancer/');
  if (idx !== -1) {
    return String(arn).slice(idx + 'loadbalancer/'.length);
  }
  return fallbackId;
}

function buildMetricSpecs(resource) {
  const svc = String(resource?.service || '').toLowerCase();
  const id = resource?.id || '';
  const meta = resource?.metadata || {};

  switch (svc) {
    case 'ec2':
      return [
        {
          key: 'cpu',
          label: 'CPU Utilization',
          namespace: 'AWS/EC2',
          metricName: 'CPUUtilization',
          dimensions: [{ Name: 'InstanceId', Value: id }],
          stat: 'Average',
          unitSuffix: '%',
          windowHours: 3,
          period: 300,
        },
        {
          key: 'network_in',
          label: 'Network In',
          namespace: 'AWS/EC2',
          metricName: 'NetworkIn',
          dimensions: [{ Name: 'InstanceId', Value: id }],
          stat: 'Sum',
          unitSuffix: ' B',
          windowHours: 3,
          period: 300,
        },
      ];
    case 'ecs': {
      const clusterName = meta.clusterName || id.split('/')[0];
      const serviceName = meta.serviceName || resource.name || id.split('/')[1];
      if (!clusterName || !serviceName) return [];
      const dims = [
        { Name: 'ClusterName', Value: clusterName },
        { Name: 'ServiceName', Value: serviceName },
      ];
      return [
        {
          key: 'cpu',
          label: 'CPU Utilization',
          namespace: 'AWS/ECS',
          metricName: 'CPUUtilization',
          dimensions: dims,
          stat: 'Average',
          unitSuffix: '%',
          windowHours: 3,
          period: 300,
        },
        {
          key: 'memory',
          label: 'Memory Utilization',
          namespace: 'AWS/ECS',
          metricName: 'MemoryUtilization',
          dimensions: dims,
          stat: 'Average',
          unitSuffix: '%',
          windowHours: 3,
          period: 300,
        },
      ];
    }
    case 'rds':
      return [
        {
          key: 'cpu',
          label: 'CPU Utilization',
          namespace: 'AWS/RDS',
          metricName: 'CPUUtilization',
          dimensions: [{ Name: 'DBInstanceIdentifier', Value: id }],
          stat: 'Average',
          unitSuffix: '%',
          windowHours: 3,
          period: 300,
        },
        {
          key: 'connections',
          label: 'DB Connections',
          namespace: 'AWS/RDS',
          metricName: 'DatabaseConnections',
          dimensions: [{ Name: 'DBInstanceIdentifier', Value: id }],
          stat: 'Average',
          unitSuffix: '',
          windowHours: 3,
          period: 300,
        },
      ];
    case 'elasticache':
      return [
        {
          key: 'cpu',
          label: 'Engine CPU',
          namespace: 'AWS/ElastiCache',
          metricName: 'EngineCPUUtilization',
          dimensions: [{ Name: 'CacheClusterId', Value: id }],
          stat: 'Average',
          unitSuffix: '%',
          windowHours: 3,
          period: 300,
        },
        {
          key: 'memory',
          label: 'Memory Usage',
          namespace: 'AWS/ElastiCache',
          metricName: 'DatabaseMemoryUsagePercentage',
          dimensions: [{ Name: 'CacheClusterId', Value: id }],
          stat: 'Average',
          unitSuffix: '%',
          windowHours: 3,
          period: 300,
        },
      ];
    case 'elb': {
      const lbDim = extractElbDimension(meta.arn, id);
      const isNlb = String(meta.lbType || '').toLowerCase() === 'network';
      return [
        {
          key: 'requests',
          label: isNlb ? 'Active Flows' : 'Request Count',
          namespace: isNlb ? 'AWS/NetworkELB' : 'AWS/ApplicationELB',
          metricName: isNlb ? 'ActiveFlowCount' : 'RequestCount',
          dimensions: [{ Name: 'LoadBalancer', Value: lbDim }],
          stat: isNlb ? 'Average' : 'Sum',
          unitSuffix: '',
          windowHours: 3,
          period: 300,
        },
        {
          key: 'latency',
          label: isNlb ? 'New Flows' : 'Target Response Time',
          namespace: isNlb ? 'AWS/NetworkELB' : 'AWS/ApplicationELB',
          metricName: isNlb ? 'NewFlowCount' : 'TargetResponseTime',
          dimensions: [{ Name: 'LoadBalancer', Value: lbDim }],
          stat: isNlb ? 'Sum' : 'Average',
          unitSuffix: isNlb ? '' : 's',
          windowHours: 3,
          period: 300,
        },
      ];
    }
    case 'lambda':
      return [
        {
          key: 'invocations',
          label: 'Invocations (24h)',
          namespace: 'AWS/Lambda',
          metricName: 'Invocations',
          dimensions: [{ Name: 'FunctionName', Value: id }],
          stat: 'Sum',
          unitSuffix: '',
          windowHours: 24,
          period: 3600,
        },
        {
          key: 'duration',
          label: 'Avg Duration',
          namespace: 'AWS/Lambda',
          metricName: 'Duration',
          dimensions: [{ Name: 'FunctionName', Value: id }],
          stat: 'Average',
          unitSuffix: ' ms',
          windowHours: 24,
          period: 3600,
        },
      ];
    case 'nat':
      return [
        {
          key: 'bytes_out',
          label: 'Bytes Out (3h)',
          namespace: 'AWS/NATGateway',
          metricName: 'BytesOutToDestination',
          dimensions: [{ Name: 'NatGatewayId', Value: id }],
          stat: 'Sum',
          unitSuffix: ' B',
          windowHours: 3,
          period: 300,
        },
        {
          key: 'connections',
          label: 'Active Connections',
          namespace: 'AWS/NATGateway',
          metricName: 'ActiveConnectionCount',
          dimensions: [{ Name: 'NatGatewayId', Value: id }],
          stat: 'Maximum',
          unitSuffix: '',
          windowHours: 3,
          period: 300,
        },
      ];
    case 's3':
      return [
        {
          key: 'bucket_size',
          label: 'Bucket Size',
          namespace: 'AWS/S3',
          metricName: 'BucketSizeBytes',
          dimensions: [
            { Name: 'BucketName', Value: id },
            { Name: 'StorageType', Value: 'StandardStorage' },
          ],
          stat: 'Average',
          unitSuffix: ' B',
          windowHours: 72,
          period: 86400,
        },
        {
          key: 'object_count',
          label: 'Object Count',
          namespace: 'AWS/S3',
          metricName: 'NumberOfObjects',
          dimensions: [
            { Name: 'BucketName', Value: id },
            { Name: 'StorageType', Value: 'AllStorageTypes' },
          ],
          stat: 'Average',
          unitSuffix: '',
          windowHours: 72,
          period: 86400,
        },
      ];
    default:
      return [];
  }
}

function summarizeDatapoints(datapoints = [], stat = 'Average') {
  const sorted = [...datapoints]
    .filter((d) => d[stat] !== undefined && d[stat] !== null)
    .sort((a, b) => new Date(a.Timestamp).getTime() - new Date(b.Timestamp).getTime())
    .slice(-16);

  if (sorted.length === 0) {
    return { latestValue: null, avgValue: null, maxValue: null, datapoints: [] };
  }

  const values = sorted.map((d) => Number(d[stat]));
  const latestValue = Number(values[values.length - 1].toFixed(2));
  const avgValue = Number((values.reduce((s, v) => s + v, 0) / values.length).toFixed(2));
  const maxValue = Number(Math.max(...values).toFixed(2));

  return {
    latestValue,
    avgValue,
    maxValue,
    datapoints: sorted.map((d) => ({
      timestamp: new Date(d.Timestamp).toISOString(),
      value: Number(Number(d[stat]).toFixed(2)),
    })),
  };
}

export class TelemetryService {
  constructor({ database = null, cwClientFactory = null } = {}) {
    this.database = database;
    this.cwClientFactory = cwClientFactory || ((region) => new CloudWatchClient(awsClientConfig(region)));
  }

  async getResourceMetrics({
    resource,
    accountId = 'default',
    demoMode = true,
    forceRefresh = false,
  }) {
    const specs = buildMetricSpecs(resource);
    if (specs.length === 0) {
      return {
        supported: false,
        source: demoMode ? 'demo-simulated' : 'aws-cloudwatch',
        metrics: [],
        fetchedAt: new Date().toISOString(),
      };
    }

    if (demoMode) {
      const active = ['running', 'available', 'active'].includes(
        String(resource?.status || '').toLowerCase()
      );
      return {
        supported: true,
        source: 'demo-simulated',
        metrics: specs.map((spec, idx) => {
          const base = active ? (idx === 0 ? 34 : 48) : 0;
          const pts = active
            ? [0.85, 0.92, 1.05, 0.97, 1.12, 1.01, 0.95, 1.0].map((m, i) => ({
                timestamp: new Date(Date.now() - (7 - i) * 300_000).toISOString(),
                value: Number((base * m).toFixed(1)),
              }))
            : [];
          return {
            key: spec.key,
            label: spec.label,
            namespace: spec.namespace,
            metricName: spec.metricName,
            unitSuffix: spec.unitSuffix,
            latestValue: active ? base : 0,
            avgValue: active ? base : 0,
            maxValue: active ? Number((base * 1.12).toFixed(1)) : 0,
            datapoints: pts,
          };
        }),
        fetchedAt: new Date().toISOString(),
      };
    }

    const region = resource.region || process.env.AWS_REGION || 'us-east-2';
    const now = Date.now();

    if (!forceRefresh && this.database) {
      const cachedRows = await this.database.getResourceMetrics({
        accountId,
        service: resource.service,
        region,
        resourceId: resource.id,
      });
      if (
        cachedRows.length === specs.length &&
        cachedRows.every((r) => Number(r.expiresAt) > now)
      ) {
        return {
          supported: true,
          source: 'aws-cloudwatch (cached)',
          metrics: specs.map((spec) => {
            const row = cachedRows.find((r) => r.metricKey === spec.key);
            return {
              key: spec.key,
              label: spec.label,
              namespace: spec.namespace,
              metricName: spec.metricName,
              unitSuffix: spec.unitSuffix,
              latestValue: row?.latestValue ?? null,
              avgValue: row?.avgValue ?? null,
              maxValue: row?.maxValue ?? null,
              datapoints: row?.datapoints || [],
            };
          }),
          fetchedAt: new Date(cachedRows[0].fetchedAt).toISOString(),
        };
      }
    }

    const cw = this.cwClientFactory(region);
    const endTime = new Date(now);
    const results = await Promise.all(
      specs.map(async (spec) => {
        const startTime = new Date(now - spec.windowHours * 3600_000);
        try {
          const resp = await cw.send(
            new GetMetricStatisticsCommand({
              Namespace: spec.namespace,
              MetricName: spec.metricName,
              Dimensions: spec.dimensions,
              StartTime: startTime,
              EndTime: endTime,
              Period: spec.period,
              Statistics: [spec.stat],
            }),
            { abortSignal: AbortSignal.timeout(5000) }
          );
          const summary = summarizeDatapoints(resp.Datapoints || [], spec.stat);
          if (this.database) {
            await this.database.saveResourceMetric({
              accountId,
              service: resource.service,
              region,
              resourceId: resource.id,
              metricKey: spec.key,
              namespace: spec.namespace,
              metricName: spec.metricName,
              unit: spec.unitSuffix,
              ...summary,
              fetchedAt: now,
              expiresAt: now + METRICS_CACHE_TTL_MS,
            });
          }
          return {
            key: spec.key,
            label: spec.label,
            namespace: spec.namespace,
            metricName: spec.metricName,
            unitSuffix: spec.unitSuffix,
            ...summary,
          };
        } catch (err) {
          return {
            key: spec.key,
            label: spec.label,
            namespace: spec.namespace,
            metricName: spec.metricName,
            unitSuffix: spec.unitSuffix,
            latestValue: null,
            avgValue: null,
            maxValue: null,
            datapoints: [],
            error: err?.message || 'Unable to query CloudWatch',
          };
        }
      })
    );

    return {
      supported: true,
      source: 'aws-cloudwatch',
      metrics: results,
      fetchedAt: new Date(now).toISOString(),
    };
  }
}
