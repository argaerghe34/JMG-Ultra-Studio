// Time limits in unit tests, scaled for slower machines: TEST_SLOW=2 node dev/tests/run.js doubles them
// (Windows doubles them by default – antivirus scans every file the tests touch).
const factor = Number(process.env.TEST_SLOW) || (process.platform === 'win32' ? 2 : 1);
module.exports = { factor, limit: ms => Math.round(ms * factor) };
