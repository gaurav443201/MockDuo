-- MockDuo AI Interview, AI Answer Check, Speaking Metrics, Mark Disputes & Daily AI Limits
-- Run this script in your Supabase SQL Editor AFTER 001, 002, 003, and 004.

-- ============================================================================
-- 1. UPDATE INTERVIEW SESSIONS FOR AI + HUMAN PEER MODES
-- ============================================================================
ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS session_mode TEXT NOT NULL DEFAULT 'peer'
    CHECK (session_mode IN ('peer', 'ai'));

ALTER TABLE public.interview_sessions
  ALTER COLUMN p2_id DROP NOT NULL;

ALTER TABLE public.interview_sessions
  DROP CONSTRAINT IF EXISTS chk_different_participants;

ALTER TABLE public.interview_sessions
  DROP CONSTRAINT IF EXISTS chk_session_mode_participants;

ALTER TABLE public.interview_sessions
  ADD CONSTRAINT chk_session_mode_participants CHECK (
    (session_mode = 'ai' AND p2_id IS NULL)
    OR
    (session_mode = 'peer' AND p2_id IS NOT NULL AND p1_id <> p2_id)
  );

DROP POLICY IF EXISTS "Participants can view their own interview sessions" ON public.interview_sessions;
CREATE POLICY "Participants can view their own interview sessions"
  ON public.interview_sessions FOR SELECT
  TO authenticated
  USING (
    auth.uid() = p1_id
    OR (p2_id IS NOT NULL AND auth.uid() = p2_id)
  );

-- ============================================================================
-- 2. UPDATE SESSION QUESTIONS (Follow-up, AI Check, Speaking Metrics, Disputes)
-- ============================================================================
-- NOTE: Direct browser access to session_questions remains completely revoked
-- (from 003_phase2_schema.sql) so P1 can never read model answers or marks
-- during an active interview.
ALTER TABLE public.session_questions
  ADD COLUMN IF NOT EXISTS follow_up_prompt TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS follow_up_transcript TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS follow_up_asked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ai_mark TEXT
    CHECK (ai_mark IN ('correct', 'partial', 'wrong', 'skipped')),
  ADD COLUMN IF NOT EXISTS ai_feedback JSONB,
  ADD COLUMN IF NOT EXISTS speech_metrics JSONB,
  ADD COLUMN IF NOT EXISTS dispute_status TEXT NOT NULL DEFAULT 'none'
    CHECK (dispute_status IN ('none', 'disputed', 'resolved')),
  ADD COLUMN IF NOT EXISTS dispute_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS dispute_resolution TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMPTZ;

REVOKE ALL ON TABLE public.session_questions FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 3. UPDATE INTERVIEW REPORTS (Topics, Study Plan, Speaking Feedback)
-- ============================================================================
ALTER TABLE public.interview_reports
  ADD COLUMN IF NOT EXISTS session_mode TEXT NOT NULL DEFAULT 'peer'
    CHECK (session_mode IN ('peer', 'ai')),
  ADD COLUMN IF NOT EXISTS strong_topics TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS weak_topics TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS study_plan TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS speaking_feedback JSONB;

ALTER TABLE public.interview_reports
  ALTER COLUMN p2_id DROP NOT NULL;

DROP POLICY IF EXISTS "Participants can view their own interview reports" ON public.interview_reports;
CREATE POLICY "Participants can view their own interview reports"
  ON public.interview_reports FOR SELECT
  TO authenticated
  USING (
    auth.uid() = p1_id
    OR (p2_id IS NOT NULL AND auth.uid() = p2_id)
  );

-- ============================================================================
-- 4. DAILY AI INTERVIEW & SAFETY CALL LIMIT TABLE + ATOMIC RPCS (WITH RLS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL DEFAULT (TIMEZONE('utc', NOW()))::DATE,
  ai_session_count INTEGER NOT NULL DEFAULT 0,
  ai_call_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, usage_date)
);

ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own daily AI usage" ON public.ai_usage_logs;
CREATE POLICY "Users can view their own daily AI usage"
  ON public.ai_usage_logs FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Atomic gate for starting a NEW AI interview:
-- 3 new AI interviews/day, and blocks starting a new interview if the 50-call safety cap is already reached.
CREATE OR REPLACE FUNCTION public.consume_daily_ai_session(
  p_user_id UUID,
  p_session_limit INTEGER DEFAULT 3,
  p_call_cap INTEGER DEFAULT 50
)
RETURNS TABLE (
  allowed BOOLEAN,
  block_reason TEXT,
  sessions_used INTEGER,
  session_limit INTEGER,
  calls_used INTEGER,
  call_cap INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (TIMEZONE('utc', NOW()))::DATE;
  v_sessions INTEGER := 0;
  v_calls INTEGER := 0;
BEGIN
  INSERT INTO public.ai_usage_logs (user_id, usage_date, ai_session_count, ai_call_count)
  VALUES (p_user_id, v_today, 0, 0)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  SELECT ai_session_count, ai_call_count
  INTO v_sessions, v_calls
  FROM public.ai_usage_logs
  WHERE user_id = p_user_id AND usage_date = v_today
  FOR UPDATE;

  IF v_sessions >= p_session_limit THEN
    RETURN QUERY SELECT FALSE, 'session_limit_reached'::TEXT, v_sessions, p_session_limit, v_calls, p_call_cap;
    RETURN;
  END IF;

  IF v_calls >= p_call_cap THEN
    RETURN QUERY SELECT FALSE, 'call_cap_reached'::TEXT, v_sessions, p_session_limit, v_calls, p_call_cap;
    RETURN;
  END IF;

  UPDATE public.ai_usage_logs
  SET ai_session_count = v_sessions + 1,
      updated_at = NOW()
  WHERE user_id = p_user_id AND usage_date = v_today;

  RETURN QUERY SELECT TRUE, ''::TEXT, v_sessions + 1, p_session_limit, v_calls, p_call_cap;
END;
$$;

-- Atomic counter for individual OpenAI API calls up to the daily safety cap (default 50).
CREATE OR REPLACE FUNCTION public.consume_daily_ai_call(
  p_user_id UUID,
  p_call_cap INTEGER DEFAULT 50
)
RETURNS TABLE (
  allowed BOOLEAN,
  calls_used INTEGER,
  call_cap INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (TIMEZONE('utc', NOW()))::DATE;
  v_calls INTEGER := 0;
BEGIN
  INSERT INTO public.ai_usage_logs (user_id, usage_date, ai_session_count, ai_call_count)
  VALUES (p_user_id, v_today, 0, 0)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  SELECT ai_call_count
  INTO v_calls
  FROM public.ai_usage_logs
  WHERE user_id = p_user_id AND usage_date = v_today
  FOR UPDATE;

  IF v_calls >= p_call_cap THEN
    RETURN QUERY SELECT FALSE, v_calls, p_call_cap;
    RETURN;
  END IF;

  UPDATE public.ai_usage_logs
  SET ai_call_count = v_calls + 1,
      updated_at = NOW()
  WHERE user_id = p_user_id AND usage_date = v_today;

  RETURN QUERY SELECT TRUE, v_calls + 1, p_call_cap;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_daily_ai_session(UUID, INTEGER, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_daily_ai_session(UUID, INTEGER, INTEGER)
  TO service_role;

REVOKE ALL ON FUNCTION public.consume_daily_ai_call(UUID, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_daily_ai_call(UUID, INTEGER)
  TO service_role;
