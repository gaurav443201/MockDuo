-- MockDuo Phase 2 Database Schema, Row Level Security (RLS), and Atomic Matching
-- Run this script in your Supabase SQL Editor AFTER 001_schema.sql and 002_seed_questions.sql.

-- ============================================================================
-- 1. INTERVIEW SESSIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  p1_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  p2_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL CHECK (domain IN ('DSA', 'Web Development', 'AI/ML', 'HR')),
  level TEXT NOT NULL CHECK (level IN ('Easy', 'Medium', 'Hard')),
  livekit_room_name TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused_disconnect', 'completed', 'abandoned')),
  p1_transcription_consent BOOLEAN NOT NULL DEFAULT FALSE,
  p1_last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  p2_last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  disconnected_user_id UUID,
  disconnect_hold_until TIMESTAMPTZ,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_different_participants CHECK (p1_id <> p2_id)
);

ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants can view their own interview sessions" ON public.interview_sessions;
CREATE POLICY "Participants can view their own interview sessions"
  ON public.interview_sessions FOR SELECT
  TO authenticated
  USING (auth.uid() IN (p1_id, p2_id));

-- ============================================================================
-- 2. MATCH QUEUE TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.match_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  setup_id UUID REFERENCES public.session_setups(id) ON DELETE SET NULL,
  role TEXT NOT NULL CHECK (role IN ('P1', 'P2')),
  domain TEXT NOT NULL CHECK (domain IN ('DSA', 'Web Development', 'AI/ML', 'HR')),
  level TEXT NOT NULL CHECK (level IN ('Easy', 'Medium', 'Hard')),
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'matched', 'cancelled')),
  matched_session_id UUID REFERENCES public.interview_sessions(id) ON DELETE SET NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- At most one active waiting row per user at a time
CREATE UNIQUE INDEX IF NOT EXISTS uq_match_queue_waiting_user
  ON public.match_queue (user_id)
  WHERE status = 'waiting';

-- FIFO lookup index per (domain, level, role)
CREATE INDEX IF NOT EXISTS idx_match_queue_lookup
  ON public.match_queue (domain, level, role, joined_at)
  WHERE status = 'waiting';

ALTER TABLE public.match_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own queue rows" ON public.match_queue;
CREATE POLICY "Users can view their own queue rows"
  ON public.match_queue FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own queue rows" ON public.match_queue;
CREATE POLICY "Users can insert their own queue rows"
  ON public.match_queue FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own queue rows" ON public.match_queue;
CREATE POLICY "Users can update their own queue rows"
  ON public.match_queue FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own queue rows" ON public.match_queue;
CREATE POLICY "Users can delete their own queue rows"
  ON public.match_queue FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 3. SESSION QUESTIONS TABLE (Model answers, transcripts, marks, private notes)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.session_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  question_order INTEGER NOT NULL,
  source_question_id UUID REFERENCES public.questions(id) ON DELETE SET NULL,
  domain TEXT NOT NULL CHECK (domain IN ('DSA', 'Web Development', 'AI/ML', 'HR')),
  level TEXT NOT NULL CHECK (level IN ('Easy', 'Medium', 'Hard')),
  topic TEXT NOT NULL DEFAULT 'General',
  prompt TEXT NOT NULL,
  model_answer_snapshot TEXT NOT NULL DEFAULT '',
  hints_snapshot TEXT[] NOT NULL DEFAULT '{}',
  p1_transcript TEXT NOT NULL DEFAULT '',
  mark TEXT CHECK (mark IN ('correct', 'partial', 'wrong', 'skipped')),
  points_earned INTEGER NOT NULL DEFAULT 0,
  points_possible INTEGER NOT NULL DEFAULT 10,
  private_note TEXT NOT NULL DEFAULT '',
  asked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  marked_at TIMESTAMPTZ,
  UNIQUE (session_id, question_order)
);

ALTER TABLE public.session_questions ENABLE ROW LEVEL SECURITY;

-- Block direct browser access completely so P1 can NEVER read model answers,
-- marks, or private notes from Supabase client queries during an interview.
-- Verified Next.js API routes read/write via SUPABASE_SERVICE_ROLE_KEY.
REVOKE ALL ON TABLE public.session_questions FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 4. INTERVIEW REPORTS TABLE (Created only after session completion)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.interview_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  p1_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  p2_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL CHECK (domain IN ('DSA', 'Web Development', 'AI/ML', 'HR')),
  level TEXT NOT NULL CHECK (level IN ('Easy', 'Medium', 'Hard')),
  total_questions INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  points_earned INTEGER NOT NULL DEFAULT 0,
  points_possible INTEGER NOT NULL DEFAULT 0,
  readiness_score INTEGER NOT NULL DEFAULT 0,
  result_band TEXT NOT NULL CHECK (result_band IN ('Needs work', 'Almost ready', 'Interview ready')),
  meets_min_questions BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.interview_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants can view their own interview reports" ON public.interview_reports;
CREATE POLICY "Participants can view their own interview reports"
  ON public.interview_reports FOR SELECT
  TO authenticated
  USING (auth.uid() IN (p1_id, p2_id));

-- ============================================================================
-- 5. ATOMIC ONE-TRANSACTION QUEUE PAIRING FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.join_and_match_queue(
  p_user_id UUID,
  p_setup_id UUID,
  p_role TEXT,
  p_domain TEXT,
  p_level TEXT
)
RETURNS TABLE (
  matched BOOLEAN,
  queue_id UUID,
  session_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_opposite_role TEXT;
  v_partner public.match_queue%ROWTYPE;
  v_session_id UUID;
  v_queue_id UUID;
  v_p1_id UUID;
  v_p2_id UUID;
  v_room_name TEXT;
BEGIN
  IF p_role NOT IN ('P1', 'P2') THEN
    RAISE EXCEPTION 'Invalid role: %', p_role;
  END IF;

  -- Serialize matching strictly within this (domain, level) bucket for this transaction
  PERFORM pg_advisory_xact_lock(hashtext(p_domain || ':' || p_level));

  -- Clear any older waiting row for this user
  UPDATE public.match_queue
  SET status = 'cancelled', updated_at = NOW()
  WHERE user_id = p_user_id AND status = 'waiting';

  v_opposite_role := CASE WHEN p_role = 'P1' THEN 'P2' ELSE 'P1' END;

  -- Find the longest-waiting active opposite user (never the same user)
  SELECT *
  INTO v_partner
  FROM public.match_queue mq
  WHERE mq.domain = p_domain
    AND mq.level = p_level
    AND mq.role = v_opposite_role
    AND mq.status = 'waiting'
    AND mq.user_id <> p_user_id
    AND mq.last_seen_at >= NOW() - INTERVAL '25 seconds'
  ORDER BY mq.joined_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF FOUND THEN
    v_p1_id := CASE WHEN p_role = 'P1' THEN p_user_id ELSE v_partner.user_id END;
    v_p2_id := CASE WHEN p_role = 'P2' THEN p_user_id ELSE v_partner.user_id END;
    v_room_name := 'mockduo-' || replace(gen_random_uuid()::text, '-', '');

    INSERT INTO public.interview_sessions (
      p1_id, p2_id, domain, level, livekit_room_name, status
    )
    VALUES (
      v_p1_id, v_p2_id, p_domain, p_level, v_room_name, 'active'
    )
    RETURNING id INTO v_session_id;

    UPDATE public.match_queue
    SET status = 'matched',
        matched_session_id = v_session_id,
        updated_at = NOW()
    WHERE id = v_partner.id;

    INSERT INTO public.match_queue (
      user_id, setup_id, role, domain, level, status, matched_session_id
    )
    VALUES (
      p_user_id, p_setup_id, p_role, p_domain, p_level, 'matched', v_session_id
    )
    RETURNING id INTO v_queue_id;

    RETURN QUERY SELECT TRUE, v_queue_id, v_session_id;
    RETURN;
  END IF;

  INSERT INTO public.match_queue (
    user_id, setup_id, role, domain, level, status
  )
  VALUES (
    p_user_id, p_setup_id, p_role, p_domain, p_level, 'waiting'
  )
  RETURNING id INTO v_queue_id;

  RETURN QUERY SELECT FALSE, v_queue_id, NULL::UUID;
END;
$$;

CREATE OR REPLACE FUNCTION public.poll_and_match_queue(
  p_queue_id UUID,
  p_user_id UUID
)
RETURNS TABLE (
  matched BOOLEAN,
  status TEXT,
  session_id UUID,
  waiting_opposite_count INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_self public.match_queue%ROWTYPE;
  v_partner public.match_queue%ROWTYPE;
  v_opposite_role TEXT;
  v_session_id UUID;
  v_p1_id UUID;
  v_p2_id UUID;
  v_room_name TEXT;
  v_opp_count INTEGER;
BEGIN
  SELECT * INTO v_self
  FROM public.match_queue mq
  WHERE mq.id = p_queue_id AND mq.user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 'not_found'::TEXT, NULL::UUID, 0;
    RETURN;
  END IF;

  IF v_self.status = 'matched' AND v_self.matched_session_id IS NOT NULL THEN
    RETURN QUERY SELECT TRUE, 'matched'::TEXT, v_self.matched_session_id, 0;
    RETURN;
  END IF;

  IF v_self.status <> 'waiting' THEN
    RETURN QUERY SELECT FALSE, v_self.status, NULL::UUID, 0;
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_self.domain || ':' || v_self.level));

  -- Re-read self inside advisory lock
  SELECT * INTO v_self
  FROM public.match_queue mq
  WHERE mq.id = p_queue_id AND mq.user_id = p_user_id
  FOR UPDATE;

  IF v_self.status = 'matched' AND v_self.matched_session_id IS NOT NULL THEN
    RETURN QUERY SELECT TRUE, 'matched'::TEXT, v_self.matched_session_id, 0;
    RETURN;
  END IF;

  IF v_self.status <> 'waiting' THEN
    RETURN QUERY SELECT FALSE, v_self.status, NULL::UUID, 0;
    RETURN;
  END IF;

  -- Refresh heartbeat for this waiting user
  UPDATE public.match_queue
  SET last_seen_at = NOW(), updated_at = NOW()
  WHERE id = v_self.id;

  v_opposite_role := CASE WHEN v_self.role = 'P1' THEN 'P2' ELSE 'P1' END;

  SELECT *
  INTO v_partner
  FROM public.match_queue mq
  WHERE mq.domain = v_self.domain
    AND mq.level = v_self.level
    AND mq.role = v_opposite_role
    AND mq.status = 'waiting'
    AND mq.user_id <> p_user_id
    AND mq.last_seen_at >= NOW() - INTERVAL '25 seconds'
  ORDER BY mq.joined_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF FOUND THEN
    v_p1_id := CASE WHEN v_self.role = 'P1' THEN p_user_id ELSE v_partner.user_id END;
    v_p2_id := CASE WHEN v_self.role = 'P2' THEN p_user_id ELSE v_partner.user_id END;
    v_room_name := 'mockduo-' || replace(gen_random_uuid()::text, '-', '');

    INSERT INTO public.interview_sessions (
      p1_id, p2_id, domain, level, livekit_room_name, status
    )
    VALUES (
      v_p1_id, v_p2_id, v_self.domain, v_self.level, v_room_name, 'active'
    )
    RETURNING id INTO v_session_id;

    UPDATE public.match_queue
    SET status = 'matched',
        matched_session_id = v_session_id,
        updated_at = NOW()
    WHERE id IN (v_self.id, v_partner.id);

    RETURN QUERY SELECT TRUE, 'matched'::TEXT, v_session_id, 0;
    RETURN;
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_opp_count
  FROM public.match_queue mq
  WHERE mq.domain = v_self.domain
    AND mq.level = v_self.level
    AND mq.role = v_opposite_role
    AND mq.status = 'waiting'
    AND mq.user_id <> p_user_id
    AND mq.last_seen_at >= NOW() - INTERVAL '25 seconds';

  RETURN QUERY SELECT FALSE, 'waiting'::TEXT, NULL::UUID, COALESCE(v_opp_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.join_and_match_queue(UUID, UUID, TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_and_match_queue(UUID, UUID, TEXT, TEXT, TEXT)
  TO service_role;

REVOKE ALL ON FUNCTION public.poll_and_match_queue(UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.poll_and_match_queue(UUID, UUID)
  TO service_role;
