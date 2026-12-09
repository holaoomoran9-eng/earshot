// Two fake devices, end to end (SPEC §11). Filled in during Milestone 1.
const base = process.env.SIM_BASE_URL ?? 'http://localhost:8080';
const res = await fetch(`${base}/v1/health`);
console.log(`health: ${res.status} ${await res.text()}`);
console.log('The full simulation (register, publish, resolve, react) arrives in Milestone 1.');
