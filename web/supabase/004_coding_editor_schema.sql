-- MockDuo Phase 3 (Coding Editor + Judge0 + Daily Limits) Schema & Coding Question Seeds
-- Run this script in your Supabase SQL Editor AFTER 001, 002, and 003.

-- ============================================================================
-- 1. ADD CODING FIELDS TO INTERVIEW SESSIONS
-- ============================================================================
ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS is_code_editor_open BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS code_language TEXT NOT NULL DEFAULT 'javascript'
    CHECK (code_language IN ('javascript', 'typescript', 'python', 'cpp', 'java'));

-- ============================================================================
-- 2. ADD CODING FIELDS TO QUESTIONS & SESSION QUESTIONS
-- ============================================================================
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'spoken'
    CHECK (type IN ('spoken', 'code')),
  ADD COLUMN IF NOT EXISTS starter_code JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS test_cases JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.session_questions
  ADD COLUMN IF NOT EXISTS question_type TEXT NOT NULL DEFAULT 'spoken'
    CHECK (question_type IN ('spoken', 'code')),
  ADD COLUMN IF NOT EXISTS starter_code_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS test_cases_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS p1_code TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS code_language TEXT NOT NULL DEFAULT 'javascript',
  ADD COLUMN IF NOT EXISTS code_test_summary JSONB;

-- ============================================================================
-- 3. DAILY CODE RUN LIMIT TABLE & ATOMIC RPC (WITH RLS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.code_run_logs (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  run_date DATE NOT NULL DEFAULT (TIMEZONE('utc', NOW()))::DATE,
  run_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, run_date)
);

ALTER TABLE public.code_run_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own daily code runs" ON public.code_run_logs;
CREATE POLICY "Users can view their own daily code runs"
  ON public.code_run_logs FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.consume_daily_code_run(
  p_user_id UUID,
  p_limit INTEGER DEFAULT 15
)
RETURNS TABLE (
  allowed BOOLEAN,
  used_today INTEGER,
  daily_limit INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (TIMEZONE('utc', NOW()))::DATE;
  v_current INTEGER := 0;
BEGIN
  INSERT INTO public.code_run_logs (user_id, run_date, run_count)
  VALUES (p_user_id, v_today, 0)
  ON CONFLICT (user_id, run_date) DO NOTHING;

  SELECT run_count INTO v_current
  FROM public.code_run_logs
  WHERE user_id = p_user_id AND run_date = v_today
  FOR UPDATE;

  IF v_current >= p_limit THEN
    RETURN QUERY SELECT FALSE, v_current, p_limit;
    RETURN;
  END IF;

  UPDATE public.code_run_logs
  SET run_count = v_current + 1,
      updated_at = NOW()
  WHERE user_id = p_user_id AND run_date = v_today;

  RETURN QUERY SELECT TRUE, v_current + 1, p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_daily_code_run(UUID, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_daily_code_run(UUID, INTEGER)
  TO service_role;

-- ============================================================================
-- 4. SAMPLE DSA CODING QUESTIONS WITH TEST CASES & STARTER CODE
-- ============================================================================
WITH coding_seed (domain, level, topic, type, prompt, starter_code, test_cases, model_answer, hints) AS (
  VALUES
  (
    'DSA',
    'Easy',
    'Coding: Arrays & Hashing',
    'code',
    'Coding Challenge — Two Sum: Read target (line 1) and space-separated integers (line 2) from stdin. Print the two 0-based indices separated by a space (smaller index first).',
    jsonb_build_object(
      'javascript', E'const fs = require("fs");\nconst lines = fs.readFileSync(0, "utf8").trim().split(/\\r?\\n/);\nconst target = Number(lines[0]);\nconst nums = lines[1].trim().split(/\\s+/).map(Number);\n\nfunction twoSum(nums, target) {\n  // Return [i, j]\n  return [0, 1];\n}\n\nconsole.log(twoSum(nums, target).join(" "));\n',
      'typescript', E'import * as fs from "fs";\nconst lines = fs.readFileSync(0, "utf8").trim().split(/\\r?\\n/);\nconst target = Number(lines[0]);\nconst nums = lines[1].trim().split(/\\s+/).map(Number);\n\nfunction twoSum(nums: number[], target: number): [number, number] {\n  // Return [i, j]\n  return [0, 1];\n}\n\nconsole.log(twoSum(nums, target).join(" "));\n',
      'python', E'import sys\nlines = sys.stdin.read().strip().splitlines()\ntarget = int(lines[0])\nnums = list(map(int, lines[1].split()))\n\ndef two_sum(nums, target):\n    # Return (i, j)\n    return 0, 1\n\ni, j = two_sum(nums, target)\nprint(i, j)\n',
      'cpp', E'#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    int target;\n    cin >> target;\n    vector<int> nums;\n    int x;\n    while (cin >> x) nums.push_back(x);\n    // Print i j\n    return 0;\n}\n',
      'java', E'import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int target = Integer.parseInt(sc.nextLine().trim());\n        String[] parts = sc.nextLine().trim().split("\\\\s+");\n        int[] nums = new int[parts.length];\n        for (int i = 0; i < parts.length; i++) nums[i] = Integer.parseInt(parts[i]);\n        // Print i + " " + j\n    }\n}\n'
    ),
    jsonb_build_array(
      jsonb_build_object('id', 'tc1', 'label', 'Sample 1', 'stdin', E'9\n2 7 11 15', 'expected_output', '0 1'),
      jsonb_build_object('id', 'tc2', 'label', 'Sample 2', 'stdin', E'6\n3 2 4', 'expected_output', '1 2'),
      jsonb_build_object('id', 'tc3', 'label', 'Duplicate values', 'stdin', E'6\n3 3', 'expected_output', '0 1')
    ),
    'Maintain a hash map of value -> index while scanning once. For each x at i, if (target - x) is in the map at j, print j and i. Time O(n), Space O(n).',
    ARRAY['Use a hash map for O(1) complement lookup.', 'Check complement before inserting current index so duplicates like [3, 3] work.']
  ),
  (
    'DSA',
    'Easy',
    'Coding: Stacks',
    'code',
    'Coding Challenge — Valid Parentheses: Read a bracket string containing (), {}, [] from stdin and print true if balanced, otherwise false.',
    jsonb_build_object(
      'javascript', E'const fs = require("fs");\nconst s = fs.readFileSync(0, "utf8").trim();\n\nfunction isValid(s) {\n  // Return true or false\n  return false;\n}\n\nconsole.log(isValid(s) ? "true" : "false");\n',
      'typescript', E'import * as fs from "fs";\nconst s = fs.readFileSync(0, "utf8").trim();\n\nfunction isValid(s: string): boolean {\n  // Return true or false\n  return false;\n}\n\nconsole.log(isValid(s) ? "true" : "false");\n',
      'python', E'import sys\ns = sys.stdin.read().strip()\n\ndef is_valid(s: str) -> bool:\n    # Return True or False\n    return False\n\nprint("true" if is_valid(s) else "false")\n',
      'cpp', E'#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    string s;\n    getline(cin, s);\n    // Print true or false\n    return 0;\n}\n',
      'java', E'import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String s = sc.hasNextLine() ? sc.nextLine().trim() : "";\n        // Print true or false\n    }\n}\n'
    ),
    jsonb_build_array(
      jsonb_build_object('id', 'tc1', 'label', 'Single pair', 'stdin', '()', 'expected_output', 'true'),
      jsonb_build_object('id', 'tc2', 'label', 'Nested & sequential', 'stdin', '({[]})[]', 'expected_output', 'true'),
      jsonb_build_object('id', 'tc3', 'label', 'Mismatched order', 'stdin', '([)]', 'expected_output', 'false')
    ),
    'Push opening brackets onto a stack. For each closing bracket, verify the stack is non-empty and its top matches the opening bracket; pop it. Return true iff the stack is empty at the end. Time O(n), Space O(n).',
    ARRAY['Use a stack to track open brackets.', 'Remember to check stack.length === 0 before popping and at the end.']
  ),
  (
    'DSA',
    'Medium',
    'Coding: Sliding Window',
    'code',
    'Coding Challenge — Longest Substring Without Repeating Characters: Read a string from stdin and print the length of its longest substring with all unique characters.',
    jsonb_build_object(
      'javascript', E'const fs = require("fs");\nconst s = fs.readFileSync(0, "utf8").trim();\n\nfunction lengthOfLongestSubstring(s) {\n  // Return max length\n  return 0;\n}\n\nconsole.log(lengthOfLongestSubstring(s));\n',
      'typescript', E'import * as fs from "fs";\nconst s = fs.readFileSync(0, "utf8").trim();\n\nfunction lengthOfLongestSubstring(s: string): number {\n  // Return max length\n  return 0;\n}\n\nconsole.log(lengthOfLongestSubstring(s));\n',
      'python', E'import sys\ns = sys.stdin.read().strip()\n\ndef length_of_longest_substring(s: str) -> int:\n    # Return max length\n    return 0\n\nprint(length_of_longest_substring(s))\n',
      'cpp', E'#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    string s;\n    getline(cin, s);\n    // Print max length\n    return 0;\n}\n',
      'java', E'import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String s = sc.hasNextLine() ? sc.nextLine().trim() : "";\n        // Print max length\n    }\n}\n'
    ),
    jsonb_build_array(
      jsonb_build_object('id', 'tc1', 'label', 'Mixed repeats', 'stdin', 'abcabcbb', 'expected_output', '3'),
      jsonb_build_object('id', 'tc2', 'label', 'All identical', 'stdin', 'bbbbb', 'expected_output', '1'),
      jsonb_build_object('id', 'tc3', 'label', 'Subsequence trap', 'stdin', 'pwwkew', 'expected_output', '3')
    ),
    'Maintain a sliding window [left, right] and a map of char -> lastSeenIndex. If s[right] was seen at >= left, jump left to lastSeenIndex + 1. Update maxLen = max(maxLen, right - left + 1). Time O(n), Space O(min(n, alphabet)).',
    ARRAY['Ensure left never moves backward.', 'Substring must be contiguous (unlike subsequence).']
  ),
  (
    'DSA',
    'Hard',
    'Coding: Two Pointers',
    'code',
    'Coding Challenge — Trapping Rain Water: Read space-separated non-negative bar heights from stdin and print the total trapped water units.',
    jsonb_build_object(
      'javascript', E'const fs = require("fs");\nconst raw = fs.readFileSync(0, "utf8").trim();\nconst heights = raw ? raw.split(/\\s+/).map(Number) : [];\n\nfunction trap(height) {\n  // Return trapped water\n  return 0;\n}\n\nconsole.log(trap(heights));\n',
      'typescript', E'import * as fs from "fs";\nconst raw = fs.readFileSync(0, "utf8").trim();\nconst heights = raw ? raw.split(/\\s+/).map(Number) : [];\n\nfunction trap(height: number[]): number {\n  // Return trapped water\n  return 0;\n}\n\nconsole.log(trap(heights));\n',
      'python', E'import sys\nraw = sys.stdin.read().strip()\nheights = list(map(int, raw.split())) if raw else []\n\ndef trap(height):\n    # Return trapped water\n    return 0\n\nprint(trap(heights))\n',
      'cpp', E'#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    vector<int> h;\n    int x;\n    while (cin >> x) h.push_back(x);\n    // Print trapped water\n    return 0;\n}\n',
      'java', E'import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        List<Integer> h = new ArrayList<>();\n        while (sc.hasNextInt()) h.add(sc.nextInt());\n        // Print trapped water\n    }\n}\n'
    ),
    jsonb_build_array(
      jsonb_build_object('id', 'tc1', 'label', 'Classic elevation', 'stdin', '0 1 0 2 1 0 1 3 2 1 2 1', 'expected_output', '6'),
      jsonb_build_object('id', 'tc2', 'label', 'Deep basin', 'stdin', '4 2 0 3 2 5', 'expected_output', '9'),
      jsonb_build_object('id', 'tc3', 'label', 'Monotonic descending', 'stdin', '5 4 3 2 1', 'expected_output', '0')
    ),
    'Use two pointers l = 0, r = n - 1 with leftMax and rightMax. Advance whichever side has the smaller bar: add (leftMax - h[l]) or (rightMax - h[r]) and update the corresponding max. Time O(n), Space O(1).',
    ARRAY['Water above bar i is bounded by min(maxLeft, maxRight) - height[i].', 'Move the smaller pointer inward each step.']
  )
),
inserted_coding AS (
  INSERT INTO public.questions (domain, level, topic, type, prompt, starter_code, test_cases)
  SELECT domain, level, topic, type, prompt, starter_code, test_cases
  FROM coding_seed
  ON CONFLICT (domain, level, prompt) DO UPDATE
    SET topic = EXCLUDED.topic,
        type = EXCLUDED.type,
        starter_code = EXCLUDED.starter_code,
        test_cases = EXCLUDED.test_cases
  RETURNING id, domain, level, prompt
)
INSERT INTO public.question_secrets (question_id, model_answer, hints)
SELECT ic.id, cs.model_answer, cs.hints
FROM inserted_coding ic
JOIN coding_seed cs
  ON cs.domain = ic.domain
 AND cs.level = ic.level
 AND cs.prompt = ic.prompt
ON CONFLICT (question_id) DO UPDATE
  SET model_answer = EXCLUDED.model_answer,
      hints = EXCLUDED.hints;

SELECT type, COUNT(*) AS question_count
FROM public.questions
GROUP BY type
ORDER BY type;
