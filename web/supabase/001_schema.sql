-- MockDuo Phase 1 Database Schema, Row Level Security (RLS), and Private Storage
-- Run this script FIRST in your Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. PROFILES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT NOT NULL DEFAULT '',
  college TEXT NOT NULL DEFAULT '',
  year TEXT NOT NULL DEFAULT '',
  skills TEXT[] NOT NULL DEFAULT '{}',
  resume_path TEXT,
  resume_filename TEXT,
  resume_updated_at TIMESTAMPTZ,
  is_adult_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Create profile row automatically when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, is_adult_confirmed)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE((NEW.raw_user_meta_data->>'is_adult_confirmed')::BOOLEAN, FALSE)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Keep updated_at current on profile updates
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 2. QUESTIONS TABLE (Prompts only — NO model answers stored in this table)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT NOT NULL CHECK (domain IN ('DSA', 'Web Development', 'AI/ML', 'HR')),
  level TEXT NOT NULL CHECK (level IN ('Easy', 'Medium', 'Hard')),
  topic TEXT NOT NULL,
  prompt TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (domain, level, prompt)
);

ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read question prompts" ON public.questions;
CREATE POLICY "Authenticated users can read question prompts"
  ON public.questions FOR SELECT
  TO authenticated
  USING (true);

-- ============================================================================
-- 3. QUESTION SECRETS TABLE (Model answers & hints — blocked from browser)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.question_secrets (
  question_id UUID PRIMARY KEY REFERENCES public.questions(id) ON DELETE CASCADE,
  model_answer TEXT NOT NULL,
  hints TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.question_secrets ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke browser roles + define zero client SELECT/write policies.
-- Only server-side requests using SUPABASE_SERVICE_ROLE_KEY can read this table.
REVOKE ALL ON TABLE public.question_secrets FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 4. SESSION SETUPS TABLE (Phase 1 setup choices + explicit consent log)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.session_setups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('P1', 'P2')),
  domain TEXT NOT NULL CHECK (domain IN ('DSA', 'Web Development', 'AI/ML', 'HR')),
  level TEXT NOT NULL CHECK (level IN ('Easy', 'Medium', 'Hard')),
  camera_checked BOOLEAN NOT NULL DEFAULT FALSE,
  mic_checked BOOLEAN NOT NULL DEFAULT FALSE,
  transcription_consent BOOLEAN NOT NULL DEFAULT FALSE,
  consented_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.session_setups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own session setups" ON public.session_setups;
CREATE POLICY "Users can view their own session setups"
  ON public.session_setups FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own session setups" ON public.session_setups;
CREATE POLICY "Users can insert their own session setups"
  ON public.session_setups FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND transcription_consent = TRUE
  );

-- ============================================================================
-- 5. PRIVATE RESUME STORAGE BUCKET + RLS POLICIES
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'resumes',
  'resumes',
  FALSE,
  5242880, -- 5 MB max
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['application/pdf'];

DROP POLICY IF EXISTS "Users can upload their own resume PDF" ON storage.objects;
CREATE POLICY "Users can upload their own resume PDF"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can read their own resume PDF" ON storage.objects;
CREATE POLICY "Users can read their own resume PDF"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can update their own resume PDF" ON storage.objects;
CREATE POLICY "Users can update their own resume PDF"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can delete their own resume PDF" ON storage.objects;
CREATE POLICY "Users can delete their own resume PDF"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'resumes'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
