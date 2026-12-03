console.log("child sees:", JSON.stringify({E: process.env.BUN_ENABLE_CRASH_REPORTING ?? null, D: process.env.DO_NOT_TRACK ?? null, U: process.env.BUN_CRASH_REPORT_URL ?? null}))
