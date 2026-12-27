-- Add the administrator role without changing existing user roles.
ALTER TYPE "SystemRole" ADD VALUE IF NOT EXISTS 'admin';
