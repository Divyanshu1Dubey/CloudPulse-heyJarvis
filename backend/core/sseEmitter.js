/**
 * Server-Sent Events (SSE) broadcaster for real-time resource state transitions,
 * inventory sync notifications, and mode changes, with optional SQLite/Postgres event persistence.
 */
export class SseEmitter {
  constructor({ maxHistory = 50, heartbeatMs = 15_000, database = null } = {}) {
    this.clients = new Set();
    this.history = [];
    this.maxHistory = maxHistory;
    this.heartbeatMs = heartbeatMs;
    this.heartbeatTimer = null;
    this.database = database;
  }

  startHeartbeat() {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      const payload = JSON.stringify({
        timestamp: new Date().toISOString(),
        clients: this.clients.size,
      });
      for (const res of this.clients) {
        this.#writeFrame(res, 'heartbeat', payload);
      }
    }, this.heartbeatMs);

    this.heartbeatTimer.unref?.();
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  addClient(req, res, initialPayload = {}) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    this.clients.add(res);
    this.startHeartbeat();

    const connectData = JSON.stringify({
      event: 'connected',
      timestamp: new Date().toISOString(),
      clients: this.clients.size,
      ...initialPayload,
    });
    this.#writeFrame(res, 'connected', connectData);

    req.on('close', () => {
      this.clients.delete(res);
      if (this.clients.size === 0) {
        this.stopHeartbeat();
      }
    });
  }

  emit(eventName, data = {}) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      event: eventName,
      timestamp: new Date().toISOString(),
      ...data,
    };

    this.history.unshift(entry);
    if (this.history.length > this.maxHistory) {
      this.history.length = this.maxHistory;
    }

    if (this.database) {
      this.database.appendEvent(entry, data.accountId || 'default').catch(() => {});
    }

    const serialized = JSON.stringify(entry);
    for (const res of this.clients) {
      this.#writeFrame(res, eventName, serialized);
    }
    return entry;
  }

  async getRecentEvents(limit = 25) {
    if (this.history.length > 0) {
      return this.history.slice(0, limit);
    }
    if (this.database) {
      const dbEvents = await this.database.getRecentEvents(limit).catch(() => []);
      if (dbEvents.length > 0) {
        this.history = dbEvents.slice(0, this.maxHistory);
        return dbEvents;
      }
    }
    return [];
  }

  getClientCount() {
    return this.clients.size;
  }

  #writeFrame(res, eventName, jsonString) {
    try {
      res.write(`event: ${eventName}\ndata: ${jsonString}\n\n`);
    } catch {
      this.clients.delete(res);
    }
  }
}

export const sseEmitter = new SseEmitter();
