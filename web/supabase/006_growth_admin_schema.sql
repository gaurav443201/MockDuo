-- MockDuo Phase 4 (Leaderboards, Ratings, Comments, Mark Flags, Hide Name & Admin Panel)
-- Run this script in your Supabase SQL Editor AFTER 001, 002, 003, 004, and 005.

-- ============================================================================
-- 1. UPDATE PROFILES (Leaderboard Privacy, Admin Flag, Suspension)
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS hide_leaderboard_name BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT FALSE;

-- Prevent browser/authenticated users from granting themselves admin or unsuspending themselves.
CREATE OR REPLACE FUNCTION public.protect_profile_admin_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    NEW.is_admin := OLD.is_admin;
    NEW.is_suspended := OLD.is_suspended;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_admin_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_admin_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_admin_columns();

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND is_admin = FALSE
    AND is_suspended = FALSE
  );

-- ============================================================================
-- 2. INTERVIEWER PUBLIC COMMENT (Distinct from P2's private notes)
-- ============================================================================
ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS interviewer_comment TEXT NOT NULL DEFAULT '';

ALTER TABLE public.interview_reports
  ADD COLUMN IF NOT EXISTS interviewer_comment TEXT NOT NULL DEFAULT '';

-- ============================================================================
-- 3. INTERVIEWER RATINGS TABLE (WITH RLS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interviewer_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  p1_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  p2_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL CHECK (domain IN ('DSA', 'Web Development', 'AI/ML', 'HR')),
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_rating_distinct_users CHECK (p1_id <> p2_id)
);

ALTER TABLE public.interviewer_ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants can view ratings for their sessions" ON public.interviewer_ratings;
CREATE POLICY "Participants can view ratings for their sessions"
  ON public.interviewer_ratings FOR SELECT
  TO authenticated
  USING (auth.uid() IN (p1_id, p2_id));

DROP POLICY IF EXISTS "P1 can rate completed human interview once" ON public.interviewer_ratings;
CREATE POLICY "P1 can rate completed human interview once"
  ON public.interviewer_ratings FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = p1_id
    AND p1_id <> p2_id
    AND EXISTS (
      SELECT 1
      FROM public.interview_sessions s
      WHERE s.id = session_id
        AND s.p1_id = auth.uid()
        AND s.p2_id = interviewer_ratings.p2_id
        AND s.session_mode = 'peer'
        AND s.status = 'completed'
    )
  );

-- ============================================================================
-- 4. MARK DISCREPANCY FLAGS TABLE (ADMIN REVIEW ONLY, NO AUTO-PENALTY)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.mark_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  p1_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  p2_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL CHECK (domain IN ('DSA', 'Web Development', 'AI/ML', 'HR')),
  level TEXT NOT NULL CHECK (level IN ('Easy', 'Medium', 'Hard')),
  total_questions INTEGER NOT NULL DEFAULT 0,
  two_level_gap_count INTEGER NOT NULL DEFAULT 0,
  differing_count INTEGER NOT NULL DEFAULT 0,
  flag_reasons TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'reviewed', 'dismissed')),
  admin_note TEXT NOT NULL DEFAULT '',
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.mark_flags ENABLE ROW LEVEL SECURITY;

-- Strict server-only access via SUPABASE_SERVICE_ROLE_KEY checked by admin APIs
REVOKE ALL ON TABLE public.mark_flags FROM PUBLIC, anon, authenticated;
