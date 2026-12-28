// S1–S7 of "send to another device" (CI, computer size). The tests are in tests/e2e/send-device.journeys.cjs;
// factory-e2e runs the same ones on three sizes, plus S8, which needs a build of the 1.8.2 commit.
import { test, expect } from "@playwright/test";
import { define } from "../tests/e2e/send-device.journeys.cjs";

define({ test, expect, factory: false });
