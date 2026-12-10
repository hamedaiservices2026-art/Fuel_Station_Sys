import { z } from "zod";

const id = z.guid();
const text = z.string().trim().min(1);
/** The code a person signs in with; their account email is `<code>@okten.local`. */
const code = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9-]{1,30}$/, "Letters, digits and dashes");
const password = z.string().min(8).max(72);

/**
 * Accounts are created by Management (brief: no self sign-up, no SMS). These go through the
 * gateway because they create Supabase Auth users, which only the service role may do. Profile
 * edits (name, phone, active) are plain settings writes under row-level security.
 */
export const userPayloads = {
  CreateUser: z.object({
    code,
    fullName: text,
    role: z.enum(["management", "movement_supervisor", "station_supervisor", "dispatcher"]),
    stationId: id.nullable(),
    carrierId: id.nullable(),
    phone: z.string().trim().nullable(),
    password,
  }),
  ResetPassword: z.object({ profileId: id, password }),
} as const;

export type UserCommandType = keyof typeof userPayloads;

/**
 * Driver accounts (release 2): a carrier's dispatcher makes and retires its own drivers
 * (grilling decision 4). Same sign-in as everyone: code and password.
 */
export const driverPayloads = {
  CreateDriver: z.object({ code, fullName: text, mobile: text, password }),
  ResetDriverPassword: z.object({ profileId: id, password }),
  RetireDriver: z.object({ profileId: id }),
} as const;

export type DriverCommandType = keyof typeof driverPayloads;
