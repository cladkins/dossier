-- This fork signs people in through Authentik, so it keeps no failed sign-ins.
DROP INDEX IF EXISTS "LoginThrottle_updatedAt_idx";
DROP TABLE IF EXISTS "LoginThrottle";
