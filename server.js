const http = require('node:http');

const workerSlots = 2;
const mode = process.argv[2] ?? 'fixed';

if (!['none', 'fixed', 'adaptive'].includes(mode)) {
  console.error('Use one of these modes: none, fixed, adaptive');
  process.exit(1);
}

let limit = mode === 'none' ? Infinity : 5;
let reachedLimit = false;
let running = 0;
const queue = [];

function startQueuedJobs() {
  while (running < workerSlots && queue.length > 0) {
    const { response } = queue.shift();
    running += 1;

    // Simulate a job that takes one second.
    setTimeout(() => {
      response.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
      });
      response.end('Work completed');

      running -= 1;
      startQueuedJobs();
    }, 1000);
  }
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' || req.url !== '/process') {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  // The limit counts both running jobs and queued jobs.
  if (running + queue.length >= limit) {
    reachedLimit = true;
    res.writeHead(503, {
      'Content-Type': 'text/plain; charset=utf-8',
    });
    res.end('Server busy. Try again later.');
    return;
  }

  queue.push({ response: res, queuedAt: Date.now() });
  startQueuedJobs();
});

if (mode === 'adaptive') {
  setInterval(() => {
    const oldestJob = queue[0];
    const waitMs = oldestJob ? Date.now() - oldestJob.queuedAt : 0;
    const previousLimit = limit;

    if (waitMs > 700 && limit > workerSlots) {
      limit -= 1;
    } else if (waitMs < 200 && reachedLimit && limit < 8) {
      limit += 1;
    }

    reachedLimit = false;

    if (limit !== previousLimit) {
      console.log(
        `Limit: ${previousLimit} → ${limit} | Queue wait: ${waitMs} ms`
      );
    }
  }, 500);
}

const port = Number(process.env.PORT ?? 3000);
const host = process.env.PORT ? '0.0.0.0' : '127.0.0.1';

server.listen(port, host, () => {
  console.log(`API running in ${mode} mode on ${host}:${port}`);
});