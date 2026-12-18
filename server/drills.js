import { drillSchema } from './validation.js';

// Both checkout cases have identical observable inputs until the responder investigates.
const checkout = {
  title: 'Checkout failures after deploy',
  service: 'checkout-api',
  severity: 'SEV 1',
  brief: 'Customers are getting 5xx errors at checkout. Find the cause and restore service.',
  change: 'v2.8.0 deployed to 50% of traffic',
  rate: 18.6,
  target: 180,
};

function checkoutCase(id, tag, results, outcomes, answer, comparison) {
  const checks = [
    { label: 'Compare release versions', seconds: 30 },
    { label: 'Inspect database connections', seconds: 45 },
    { label: 'Trace a failed request', seconds: 60 },
  ];
  const fixes = [
    { label: 'Roll back v2.8.0', seconds: 60 },
    { label: 'Pause the reporting job', seconds: 45 },
    { label: 'Scale up checkout replicas', seconds: 90 },
  ];
  return {
    id,
    tag,
    comparison,
    twin: id === 'checkout-a' ? 'checkout-b' : 'checkout-a',
    ...drillSchema.parse({
      ...checkout,
      checks: checks.map((c, i) => ({ ...c, result: results[i] })),
      fixes: fixes.map((f, i) => ({ ...f, result: outcomes[i] })),
      ...answer,
    }),
  };
}

export const drills = [
  checkoutCase(
    'checkout-a',
    'Case A',
    [
      'Both versions fail at nearly the same rate. v2.7.9 shows 18.4% errors and v2.8.0 shows 18.8%.',
      'All 100 database connections are busy. The hourly reporting job holds 92 of them. It started just before errors rose.',
      'A failed checkout waited 5 seconds for a database connection. The request timed out before it could send a query.',
    ],
    [
      'Old code serves all traffic, but errors persist. The shared database is still under pressure.',
      'Reporting released 92 connections. Checkout requests are succeeding again and errors are back to 0.2%.',
      'More replicas request connections from the same pool. Checkouts still time out.',
    ],
    {
      correctFix: 1,
      keyCheck: 1,
      cause:
        'The reporting job occupied 92 of 100 shared database connections. Both versions timed out waiting for the same resource.',
      prevention:
        'Give reporting its own small connection pool and alert on wait time before checkout starts failing.',
    },
    { title: 'Shared database pressure', old: 18.4, current: 18.8 },
  ),
  checkoutCase(
    'checkout-b',
    'Case B',
    [
      'With equal traffic, v2.7.9 shows 0.2% errors and v2.8.0 shows 37.0%. Failures are concentrated in the new release.',
      'Only 24 of 100 connections are busy. The reporting job is idle and no requests are waiting for a connection.',
      'A guest checkout on v2.8.0 failed while reading a missing customer ID. The payment service was never called.',
    ],
    [
      'All requests are now on v2.7.9. Guest checkouts succeed and the error rate is back to 0.2%.',
      'The job was already idle. The same guest requests still fail on the new release.',
      'The extra replicas run the same code. Guest checkouts on v2.8.0 still fail.',
    ],
    {
      correctFix: 0,
      keyCheck: 0,
      cause:
        'The new release assumed every buyer had a customer ID. Only guest checkouts on v2.8.0 failed, while the old version stayed healthy.',
      prevention:
        'Add a guest checkout integration test and stop the rollout automatically if errors diverge by version.',
    },
    { title: 'Release regression', old: 0.2, current: 37.0 },
  ),
  {
    id: 'media',
    tag: 'Storage',
    ...drillSchema.parse({
      title: 'Image uploads are failing',
      service: 'media-api',
      severity: 'SEV 2',
      brief:
        'Sellers can view existing photos, but new uploads are failing. Restore uploads without losing files.',
      change: 'New image compressor enabled',
      rate: 12.4,
      target: 150,
      checks: [
        {
          label: 'Check upload workers',
          seconds: 30,
          result:
            'Workers use 31% CPU. The retry queue is growing, but encoding completes normally.',
        },
        {
          label: 'Compare image formats',
          seconds: 40,
          result: 'PNG, JPEG and WebP requests are failing at similar rates. Small files fail too.',
        },
        {
          label: 'Read storage responses',
          seconds: 35,
          result:
            'The object store rejected every write in the affected tenant with QuotaExceeded. Reads succeed. The tenant is at 100% of its limit.',
        },
      ],
      fixes: [
        {
          label: 'Disable compression',
          seconds: 60,
          result: 'Uploads are larger now. Writes are still rejected by the storage provider.',
        },
        {
          label: 'Add upload workers',
          seconds: 75,
          result: 'More workers pick up jobs, but the storage provider still rejects writes.',
        },
        {
          label: 'Apply approved quota increase',
          seconds: 45,
          result: 'The tenant now has spare capacity. New uploads and retries succeed.',
        },
      ],
      keyCheck: 2,
      correctFix: 2,
      cause:
        'One tenant exhausted its storage allowance. The upload service could still process images, but could no longer save them.',
      prevention:
        'Alert at 80% of each tenant’s quota and agree on an escalation plan with the storage owner.',
    }),
  },
  {
    id: 'product-search',
    tag: 'Search',
    ...drillSchema.parse({
      title: 'Product search times out',
      service: 'product-search',
      severity: 'SEV 2',
      brief:
        'Product searches are timing out after a recommendation service change. Product pages and checkout still work. Restore search.',
      change: 'Recommendation service timeout increased',
      rate: 24.0,
      target: 150,
      checks: [
        {
          label: 'Check search service health',
          seconds: 30,
          result: 'Search nodes are healthy and query latency is normal, but end-to-end search requests are timing out.',
        },
        {
          label: 'Inspect the indexing queue',
          seconds: 40,
          result: 'The indexing queue is caught up and product documents are present. Search requests stall after matching results.',
        },
        {
          label: 'Trace recommendation calls',
          seconds: 45,
          result: 'Search waits synchronously for recommendations. The recommendation service takes 8 seconds, beyond the 2-second search deadline.',
        },
      ],
      fixes: [
        {
          label: 'Scale search nodes',
          seconds: 75,
          result: 'Search nodes have more capacity, but requests still wait on the slow recommendation service and time out.',
        },
        {
          label: 'Increase the request timeout',
          seconds: 90,
          result: 'Requests wait longer, but the slow optional dependency continues to hold up search and ties up workers.',
        },
        {
          label: 'Bypass recommendations',
          seconds: 60,
          result: 'Search returns product matches within its deadline. Recommendations are omitted while the dependency recovers.',
        },
      ],
      keyCheck: 2,
      correctFix: 2,
      cause:
        'Product search synchronously waited on an optional recommendation service that exceeded the search deadline, causing otherwise healthy searches to time out.',
      prevention:
        'Set a strict timeout and circuit breaker for recommendations, keep search independent of optional enrichment, and alert on search latency and dependency timeouts.',
    }),
  },
];
