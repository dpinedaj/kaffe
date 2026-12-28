// S1–S8 of "send to another device" on computer, tablet and phone (factory-e2e). The tests are in send-device.journeys.cjs.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
require('./send-device.journeys.cjs').define({ test, expect, factory: true })
