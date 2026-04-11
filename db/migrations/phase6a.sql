-- Phase 6A: Personalized card generation
-- Run in the Supabase SQL editor.
--
-- Adds two columns to the profiles table:
--   subjects          — list of subjects the user studies (e.g. ['Physics', 'Chemistry'])
--   onboarding_complete — false until the user completes the profile questionnaire

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS subjects TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS onboarding_complete BOOLEAN DEFAULT FALSE;
