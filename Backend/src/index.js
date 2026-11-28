import { config } from './config.js';
import { createApp } from './app.js';
import { pool } from './db.js';
import { startSimulator } from './simulator/simulator.js';
import { startAutomation } from './automation/engine.js';

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`NEXORA API listening on :${config.port}  (simulator=${config.simulatorEnabled}, automation=${config.automationEnabled})`);
});

if (config.simulatorEnabled) startSimulator(config.simulatorIntervalS);
if (config.automationEnabled) startAutomation(config.automationIntervalS);

const shutdown = async () => { server.close(); await pool.end(); process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
