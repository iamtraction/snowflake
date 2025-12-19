/**
 * Snoww
 *
 * Generates unique 64-bit IDs at high scale with some simple guarantees.
 *
 * Based on Discord's implementation of Twitter's Snowflake ID format.
 * @see https://blog.x.com/engineering/en_us/a/2010/announcing-snowflake
 * @see https://discord.com/developers/docs/reference#snowflakes
 *
 * @author TRACTION <https://traction.one>
 * @copyright Copyright 2025 TRACTION
 */
import { z } from "zod";

export const MAX_WORKER_ID = 0b11111;
export const MAX_PROCESS_ID = 0b11111;
export const MAX_INCREMENT = 0b111111111111;

/**
 * Options for creating a Snoww instance.
 */
export interface SnowwOptions {
    /**
     * Epoch timestamp in milliseconds.
     * Can be provided as {@link Number}, {@link BigInt}, or {@link Date}.
     */
    epoch: number | bigint | Date;
    /**
     * Worker ID (0-31).
     * @default 0
     */
    workerId?: number;
    /**
     * Process ID (0-31).
     * @default 0
     */
    processId?: number;
}

export const SnowwOptionsSchema = z.object({
    epoch: z.number().or(z.bigint()).or(z.date())
        .describe("Epoch timestamp in milliseconds."),
    workerId: z.number().min(0).max(MAX_WORKER_ID).default(0)
        .describe(`Worker ID must be between 0 and ${ MAX_WORKER_ID }.`),
    processId: z.number().min(0).max(MAX_PROCESS_ID).default(0)
        .describe(`Process ID must be between 0 and ${ MAX_PROCESS_ID }.`),
}) satisfies z.ZodType<SnowwOptions>;

export interface DeconstructedSnowflake {
    id: bigint;
    epoch: number;
    timestamp: number;
    workerId: number;
    processId: number;
    increment: number;
}

/**
 * Snowflake ID is a 64-bit unsigned integer:
 * - timestamp - 42 bits
 * - worker - 5 bits
 * - process - 5 bits
 * - increment - 12 bits
 */
type Snowflake = bigint;

/**
 * Snoww
 *
 * Use this to generate and deconstruct Snowflake IDs.
 */
export class Snoww {
    private readonly epoch: bigint;
    private readonly workerId: bigint;
    private readonly processId: bigint;

    private lastTimestamp: number = -1;
    private increment: number = 0;

    /**
     * Creates a new Snowflake ID generator instance
     * @param options - Snowflake options
     * @param options.epoch - Epoch timestamp in milliseconds (number, bigint, or Date)
     * @param options.workerId - Worker ID (0-31)
     * @param options.processId - Process ID (0-31)
     */
    constructor(options: SnowwOptions) {
        const validatedOptions = SnowwOptionsSchema.parse(options);
        this.epoch = BigInt(validatedOptions.epoch instanceof Date ? validatedOptions.epoch.getTime() : validatedOptions.epoch);
        this.workerId = BigInt(validatedOptions.workerId ?? 0);
        this.processId = BigInt(validatedOptions.processId ?? 0);
    }

    /**
     * Wait for the next millisecond
     * @param lastTimestamp - Last timestamp
     * @returns Next timestamp
     */
    private waitNextMillis(lastTimestamp: number): number {
        let timestamp = Date.now();
        while (timestamp <= lastTimestamp) {
            timestamp = Date.now();
        }
        return timestamp;
    }

    /**
     * Generate a new Snowflake ID
     * @returns Snowflake ID
     */
    generate(): Snowflake {
        let timestamp = Date.now();

        if (timestamp < this.lastTimestamp) {
            throw new Error(
                `Clock moved backwards. Refusing to generate ID for ${ this.lastTimestamp - timestamp }ms.`
            );
        }

        if (timestamp === this.lastTimestamp) {
            this.increment = (this.increment + 1) & MAX_INCREMENT;

            if (this.increment === 0) {
                timestamp = this.waitNextMillis(this.lastTimestamp);
            }
        } else {
            this.increment = 0;
        }

        this.lastTimestamp = timestamp;

        const relativeTimestamp = BigInt(timestamp) - this.epoch;

        return (relativeTimestamp << 22n) | (this.workerId << 17n) | (this.processId << 12n) | BigInt(this.increment);
    }

    /**
     * Deconstruct a snowflake ID into its components
     * @param id - Snowflake ID
     * @returns Deconstructed snowflake with all fields
     */
    deconstruct(id: string | bigint): DeconstructedSnowflake {
        const idBigInt = typeof id === "bigint" ? id : BigInt(id);

        const timestamp = Number((idBigInt >> 22n) + this.epoch);
        const workerId = Number((idBigInt >> 17n) & BigInt(MAX_WORKER_ID));
        const processId = Number((idBigInt >> 12n) & BigInt(MAX_PROCESS_ID));
        const increment = Number(idBigInt & BigInt(MAX_INCREMENT));

        return {
            id: idBigInt,
            epoch: Number(this.epoch),
            timestamp,
            workerId,
            processId,
            increment,
        };
    }

    /**
     * Compare two Snowflake IDs
     *
     * See if one comes after, before, or is same as the other.
     * Can be used to Snowflake IDs.
     * @param a - First snowflake ID
     * @param b - Second snowflake ID
     * @returns -1 if a < b, 0 if a === b, 1 if a > b
     */
    static compare(a: string | bigint, b: string | bigint): -1 | 0 | 1 {
        const aBigInt = typeof a === "bigint" ? a : BigInt(a);
        const bBigInt = typeof b === "bigint" ? b : BigInt(b);

        if (aBigInt === bBigInt) return 0;
        return aBigInt < bBigInt ? -1 : 1;
    }

    /**
     * Extract the timestamp from a Snowflake ID
     * @param id - Snowflake ID as string or BigInt
     * @returns Timestamp in milliseconds
     */
    timestamp(id: string | bigint): number {
        const idBigInt = typeof id === "bigint" ? id : BigInt(id);
        const timestamp = (idBigInt >> 22n) + this.epoch;
        return Number(timestamp);
    }

    /**
     * Create a Snowflake ID from a specific timestamp
     * Useful for pagination queries, e.g., "get messages after this timestamp".
     * @param timestamp - Unix timestamp in milliseconds or Date object
     * @param increment - Optional increment value (0-4095)
     * @returns Snowflake ID
     */
    fromTimestamp(timestamp: number | Date, increment: number = 0): Snowflake {
        const timestampMs = timestamp instanceof Date ? timestamp.getTime() : timestamp;
        const relativeTimestamp = BigInt(timestampMs) - this.epoch;
        const inc = BigInt(increment & MAX_INCREMENT);

        return (relativeTimestamp << 22n) | (this.workerId << 17n) | (this.processId << 12n) | inc;
    }
}
