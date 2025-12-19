import assert from "node:assert";
import { test, describe } from "node:test";

import {
    Snoww,
    MAX_WORKER_ID,
    MAX_PROCESS_ID,
    MAX_INCREMENT,
} from "./snoww.js";

const TEST_EPOCH = Date.UTC(2020, 0, 1);

describe("Snoww", () => {
    describe("Constructor", () => {
        test("should create instance with required epoch", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            assert.ok(snowflake instanceof Snoww);
        });

        test("should create instance with epoch as Date", () => {
            const epochDate = new Date(TEST_EPOCH);
            const snowflake = new Snoww({ epoch: epochDate });
            assert.ok(snowflake instanceof Snoww);
        });

        test("should create instance with epoch as bigint", () => {
            const snowflake = new Snoww({ epoch: BigInt(TEST_EPOCH) });
            assert.ok(snowflake instanceof Snoww);
        });

        test("should use default workerId and processId when not provided", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.generate();
            const parts = snowflake.deconstruct(id);
            assert.strictEqual(parts.workerId, 0);
            assert.strictEqual(parts.processId, 0);
        });

        test("should accept custom workerId and processId", () => {
            const snowflake = new Snoww({
                epoch: TEST_EPOCH,
                workerId: 15,
                processId: 20
            });
            const id = snowflake.generate();
            const parts = snowflake.deconstruct(id);
            assert.strictEqual(parts.workerId, 15);
            assert.strictEqual(parts.processId, 20);
        });

        test("should throw error when epoch is missing", () => {
            assert.throws(
                () => new Snoww({} as any),
                (err: any) => err.name === "ZodError"
            );
        });

        test("should throw error when epoch is null", () => {
            assert.throws(
                () => new Snoww({ epoch: null as any }),
                (err: any) => err.name === "ZodError"
            );
        });

        test("should throw error when workerId is out of range (negative)", () => {
            assert.throws(
                () => new Snoww({ epoch: TEST_EPOCH, workerId: -1 }),
                (err: any) => err.name === "ZodError"
            );
        });

        test("should throw error when workerId is out of range (too large)", () => {
            assert.throws(
                () => new Snoww({ epoch: TEST_EPOCH, workerId: MAX_WORKER_ID + 1 }),
                (err: any) => err.name === "ZodError"
            );
        });

        test("should throw error when processId is out of range (negative)", () => {
            assert.throws(
                () => new Snoww({ epoch: TEST_EPOCH, processId: -1 }),
                (err: any) => err.name === "ZodError"
            );
        });

        test("should throw error when processId is out of range (too large)", () => {
            assert.throws(
                () => new Snoww({ epoch: TEST_EPOCH, processId: MAX_PROCESS_ID + 1 }),
                (err: any) => err.name === "ZodError"
            );
        });

        test("should handle maximum worker ID", () => {
            const snowflake = new Snoww({
                epoch: TEST_EPOCH,
                workerId: MAX_WORKER_ID
            });
            const id = snowflake.generate();
            const parts = snowflake.deconstruct(id);
            assert.strictEqual(parts.workerId, MAX_WORKER_ID);
        });

        test("should handle maximum process ID", () => {
            const snowflake = new Snoww({
                epoch: TEST_EPOCH,
                processId: MAX_PROCESS_ID
            });
            const id = snowflake.generate();
            const parts = snowflake.deconstruct(id);
            assert.strictEqual(parts.processId, MAX_PROCESS_ID);
        });
    });

    describe("generate()", () => {
        test("should generate a bigint ID", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.generate();
            assert.strictEqual(typeof id, "bigint");
            assert.ok(id > 0n);
        });

        test("should generate unique IDs", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const ids = new Set<bigint>();
            for (let i = 0; i < 1000; i++) {
                const id = snowflake.generate();
                assert.ok(!ids.has(id), `Duplicate ID found: ${id}`);
                ids.add(id);
            }
            assert.strictEqual(ids.size, 1000);
        });

        test("should generate monotonically increasing IDs", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const ids: bigint[] = [];
            for (let i = 0; i < 100; i++) {
                ids.push(snowflake.generate());
            }
            for (let i = 1; i < ids.length; i++) {
                assert.ok(
                    Snoww.compare(ids[i - 1], ids[i]) < 0,
                    `ID ${i - 1} should be less than ID ${i}`
                );
            }
        });

        test("should handle rapid generation", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const start = Date.now();
            const ids: bigint[] = [];
            for (let i = 0; i < 10000; i++) {
                ids.push(snowflake.generate());
            }
            const duration = Date.now() - start;
            assert.ok(duration < 1000, `Should generate 10k IDs quickly, took ${duration}ms`);
            assert.strictEqual(new Set(ids).size, 10000);
        });

        test("should increment sequence for same timestamp", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id1 = snowflake.generate();
            const id2 = snowflake.generate();
            const parts1 = snowflake.deconstruct(id1);
            const parts2 = snowflake.deconstruct(id2);

            if (parts1.timestamp === parts2.timestamp) {
                assert.strictEqual(parts2.increment, parts1.increment + 1);
            }
        });

        test("should reset sequence when timestamp changes", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id1 = snowflake.generate();
            const parts1 = snowflake.deconstruct(id1);

            // Wait for next millisecond
            const waitTime = Date.now();
            while (Date.now() === waitTime) {
                // Busy wait
            }

            const id2 = snowflake.generate();
            const parts2 = snowflake.deconstruct(id2);

            if (parts2.timestamp > parts1.timestamp) {
                assert.strictEqual(parts2.increment, 0);
            }
        });
    });


    describe("deconstruct()", () => {
        test("should deconstruct ID correctly", () => {
            const snowflake = new Snoww({
                epoch: TEST_EPOCH,
                workerId: 10,
                processId: 5
            });
            const id = snowflake.generate();
            const parts = snowflake.deconstruct(id);

            assert.ok(parts.id > 0n);
            assert.strictEqual(typeof parts.timestamp, "number");
            assert.ok(parts.timestamp > 0);
            assert.strictEqual(typeof parts.epoch, "number");
            assert.strictEqual(parts.epoch, TEST_EPOCH);
            assert.strictEqual(parts.workerId, 10);
            assert.strictEqual(parts.processId, 5);
            assert.ok(parts.increment >= 0);
            assert.ok(parts.increment <= MAX_INCREMENT);
        });

        test("should deconstruct string ID", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.generate();
            const parts = snowflake.deconstruct(id.toString());
            assert.strictEqual(parts.id, id);
        });

        test("should deconstruct BigInt ID", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.generate();
            const parts = snowflake.deconstruct(id);
            assert.strictEqual(parts.id, id);
        });

        test("should reconstruct same ID from deconstructed parts", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.generate();
            const parts = snowflake.deconstruct(id);
            const reconstructed = snowflake.fromTimestamp(
                parts.timestamp,
                parts.increment
            );
            assert.strictEqual(reconstructed, id);
        });

        test("should handle maximum increment value", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.fromTimestamp(Date.now(), MAX_INCREMENT);
            const parts = snowflake.deconstruct(id);
            assert.strictEqual(parts.increment, MAX_INCREMENT);
        });
    });

    describe("fromTimestamp()", () => {
        test("should create ID from timestamp", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const timestamp = Date.now();
            const id = snowflake.fromTimestamp(timestamp);
            const parts = snowflake.deconstruct(id);
            assert.ok(Math.abs(parts.timestamp - timestamp) < 1000);
            assert.strictEqual(typeof id, "bigint");
        });

        test("should create ID from Date object", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const date = new Date();
            const id = snowflake.fromTimestamp(date);
            const parts = snowflake.deconstruct(id);
            assert.ok(Math.abs(parts.timestamp - date.getTime()) < 1000);
            assert.strictEqual(typeof id, "bigint");
        });

        test("should use custom increment", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const timestamp = Date.now();
            const increment = 100;
            const id = snowflake.fromTimestamp(timestamp, increment);
            const parts = snowflake.deconstruct(id);
            assert.strictEqual(parts.increment, increment);
        });

        test("should mask increment to valid range", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.fromTimestamp(Date.now(), 10000);
            const parts = snowflake.deconstruct(id);
            assert.strictEqual(parts.increment, 10000 & MAX_INCREMENT);
        });

        test("should create IDs suitable for pagination", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const timestamp1 = Date.now();
            const timestamp2 = timestamp1 + 1000;

            const id1 = snowflake.fromTimestamp(timestamp1, 0);
            const id2 = snowflake.fromTimestamp(timestamp2, 0);

            assert.strictEqual(Snoww.compare(id1, id2), -1);
        });
    });

    describe("timestamp()", () => {
        test("should extract timestamp from ID", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const before = Date.now();
            const id = snowflake.generate();
            const after = Date.now();
            const timestamp = snowflake.timestamp(id);

            assert.ok(timestamp >= before);
            assert.ok(timestamp <= after);
        });

        test("should work with string ID", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.generate();
            const timestamp = snowflake.timestamp(id.toString());
            assert.strictEqual(typeof timestamp, "number");
        });

        test("should work with BigInt ID", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.generate();
            const timestamp = snowflake.timestamp(id);
            assert.strictEqual(typeof timestamp, "number");
        });

        test("should match deconstructed timestamp", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.generate();
            const timestamp = snowflake.timestamp(id);
            const parts = snowflake.deconstruct(id);
            assert.strictEqual(timestamp, parts.timestamp);
        });
    });


    describe("compare()", () => {
        test("should return -1 when first ID is less than second", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id1 = snowflake.generate();
            const id2 = snowflake.generate();
            assert.strictEqual(Snoww.compare(id1, id2), -1);
        });

        test("should return 1 when first ID is greater than second", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id1 = snowflake.generate();
            const id2 = snowflake.generate();
            assert.strictEqual(Snoww.compare(id2, id1), 1);
        });

        test("should return 0 when IDs are equal", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id = snowflake.generate();
            assert.strictEqual(Snoww.compare(id, id), 0);
        });

        test("should work with BigInt IDs", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id1 = snowflake.generate();
            const id2 = snowflake.generate();
            assert.ok(Snoww.compare(id1, id2) <= 0);
        });

        test("should work with mixed string and BigInt", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const id1 = snowflake.generate();
            const id2 = snowflake.generate();
            assert.ok(Snoww.compare(id1, id2.toString()) <= 0);
        });
    });

    describe("Edge Cases", () => {
        test("should handle increment overflow", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });

            // Generate IDs rapidly to fill increment
            const ids: bigint[] = [];
            for (let i = 0; i < MAX_INCREMENT + 10; i++) {
                ids.push(snowflake.generate());
            }

            // All IDs should be unique
            assert.strictEqual(new Set(ids).size, ids.length);

            // Should handle overflow by waiting for next millisecond
            const lastParts = snowflake.deconstruct(ids[ids.length - 1]);
            assert.ok(lastParts.increment <= MAX_INCREMENT);
        });

        test("should handle different epochs", () => {
            const epoch1 = Date.UTC(2020, 0, 1);
            const epoch2 = Date.UTC(2021, 0, 1);

            const snowflake1 = new Snoww({ epoch: epoch1 });
            const snowflake2 = new Snoww({ epoch: epoch2 });

            const id1 = snowflake1.generate();
            const id2 = snowflake2.generate();

            // Both should generate valid IDs
            assert.strictEqual(typeof id1, "bigint");
            assert.strictEqual(typeof id2, "bigint");

            // IDs from different epochs should be different
            assert.notStrictEqual(id1, id2);
        });

        test("should handle very old timestamps", () => {
            const oldEpoch = Date.UTC(1970, 0, 1);
            const snowflake = new Snoww({ epoch: oldEpoch });
            const id = snowflake.generate();
            const parts = snowflake.deconstruct(id);
            assert.ok(parts.timestamp > 0);
        });

        test("should handle future timestamps", () => {
            const futureEpoch = Date.UTC(2100, 0, 1);
            const snowflake = new Snoww({ epoch: futureEpoch });
            // When epoch is in future, current timestamp will be negative relative to epoch
            // This results in a smaller ID, but still valid
            const id = snowflake.fromTimestamp(Date.now(), 0);
            const parts = snowflake.deconstruct(id);
            // ID should be a valid bigint (can be small or zero)
            assert.strictEqual(typeof parts.id, "bigint");
            // The timestamp should match what we passed
            const expectedTimestamp = Date.now();
            assert.ok(Math.abs(parts.timestamp - expectedTimestamp) < 1000);
        });
    });

    describe("Multiple Instances", () => {
        test("should generate IDs from different instances with same config", () => {
            const config = { epoch: TEST_EPOCH, workerId: 1, processId: 1 };
            const snowflake1 = new Snoww(config);
            const snowflake2 = new Snoww(config);

            // Generate IDs with small delay to ensure different timestamps
            const id1 = snowflake1.generate();
            const id2 = snowflake2.generate();

            // Both should be valid IDs
            assert.strictEqual(typeof id1, "bigint");
            assert.strictEqual(typeof id2, "bigint");

            // They may be the same if generated at exact same millisecond with same sequence
            // but typically will be different due to timing
            const parts1 = snowflake1.deconstruct(id1);
            const parts2 = snowflake2.deconstruct(id2);

            // Both should have same worker and process IDs
            assert.strictEqual(parts1.workerId, parts2.workerId);
            assert.strictEqual(parts1.processId, parts2.processId);
        });

        test("should generate unique IDs from different worker IDs", () => {
            const snowflake1 = new Snoww({ epoch: TEST_EPOCH, workerId: 1 });
            const snowflake2 = new Snoww({ epoch: TEST_EPOCH, workerId: 2 });

            const id1 = snowflake1.generate();
            const id2 = snowflake2.generate();

            const parts1 = snowflake1.deconstruct(id1);
            const parts2 = snowflake2.deconstruct(id2);

            assert.notStrictEqual(parts1.workerId, parts2.workerId);
        });

        test("should generate unique IDs from different process IDs", () => {
            const snowflake1 = new Snoww({ epoch: TEST_EPOCH, processId: 1 });
            const snowflake2 = new Snoww({ epoch: TEST_EPOCH, processId: 2 });

            const id1 = snowflake1.generate();
            const id2 = snowflake2.generate();

            const parts1 = snowflake1.deconstruct(id1);
            const parts2 = snowflake2.deconstruct(id2);

            assert.notStrictEqual(parts1.processId, parts2.processId);
        });
    });

    describe("Performance", () => {
        test("should generate IDs efficiently", () => {
            const snowflake = new Snoww({ epoch: TEST_EPOCH });
            const iterations = 100000;
            const start = Date.now();

            for (let i = 0; i < iterations; i++) {
                snowflake.generate();
            }

            const duration = Date.now() - start;
            const idsPerSecond = Math.round(iterations / duration * 1000);

            // Should generate at least 100k IDs per second
            assert.ok(idsPerSecond > 100000, `Performance: ${idsPerSecond} IDs/sec`);
        });
    });
});

