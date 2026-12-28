"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  Loader2,
  Lock,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ACADEMIC_YEARS, type Profile } from "@/types/database";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn, formatDateTimeUtc } from "@/lib/utils";

interface ProfileFormProps {
  userId: string;
  userEmail: string;
  initialProfile: Profile | null;
  fallbackName: string;
}

const MAX_PDF_BYTES = 5 * 1024 * 1024;
const SUGGESTED_SKILLS = [
  "React",
  "TypeScript",
  "Next.js",
  "Python",
  "Java",
  "C++",
  "DSA",
  "SQL",
  "Machine Learning",
  "System Design",
];

async function isValidPdfFile(file: File): Promise<boolean> {
  const isPdfMime = file.type === "application/pdf";
  const hasPdfExt = file.name.toLowerCase().endsWith(".pdf");
  if (!isPdfMime && !hasPdfExt) {
    return false;
  }

  const headerBuffer = await file.slice(0, 4).arrayBuffer();
  const header = new TextDecoder().decode(headerBuffer);
  return header === "%PDF";
}

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.split("@")[0] || "MD";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function ProfileForm({
  userId,
  userEmail,
  initialProfile,
  fallbackName,
}: ProfileFormProps) {
  const router = useRouter();

  const [fullName, setFullName] = useState(
    initialProfile?.full_name || fallbackName || "",
  );
  const [college, setCollege] = useState(initialProfile?.college || "");
  const [year, setYear] = useState(initialProfile?.year || "");
  const [skills, setSkills] = useState<string[]>(initialProfile?.skills || []);
  const [skillInput, setSkillInput] = useState("");
  const [hideLeaderboardName, setHideLeaderboardName] = useState<boolean>(
    Boolean(initialProfile?.hide_leaderboard_name),
  );
  const [resumeScanWarning, setResumeScanWarning] = useState<string | null>(
    null,
  );

  const [resumePath, setResumePath] = useState<string | null>(
    initialProfile?.resume_path || null,
  );
  const [resumeFilename, setResumeFilename] = useState<string | null>(
    initialProfile?.resume_filename || null,
  );
  const [resumeUpdatedAt, setResumeUpdatedAt] = useState<string | null>(
    initialProfile?.resume_updated_at || null,
  );

  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [openingResume, setOpeningResume] = useState(false);
  const [deletingResume, setDeletingResume] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function addSkill(rawSkill: string) {
    const cleaned = rawSkill.trim();
    if (!cleaned) return;
    if (skills.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setSkillInput("");
      return;
    }
    if (skills.length >= 25) {
      setError("You can add up to 25 skills.");
      return;
    }
    setSkills((prev) => [...prev, cleaned]);
    setSkillInput("");
    setError(null);
  }

  function handleSkillKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addSkill(skillInput);
    }
  }

  function removeSkill(skillToRemove: string) {
    setSkills((prev) => prev.filter((item) => item !== skillToRemove));
  }

  async function handleSaveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: upsertError } = await supabase.from("profiles").upsert(
        {
          id: userId,
          email: userEmail,
          full_name: fullName.trim(),
          college: college.trim(),
          year,
          skills,
          hide_leaderboard_name: hideLeaderboardName,
        },
        { onConflict: "id" },
      );

      if (upsertError) {
        setError(upsertError.message);
        return;
      }

      setSuccess("Profile saved successfully.");
      router.refresh();
    } catch {
      setError("Unable to save your profile right now. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadPdfFile(file: File) {
    setError(null);
    setSuccess(null);

    if (file.size > MAX_PDF_BYTES) {
      setError("Resume PDF must be 5 MB or smaller.");
      return;
    }

    const validPdf = await isValidPdfFile(file);
    if (!validPdf) {
      setError("Please upload a valid PDF file (.pdf).");
      return;
    }

    setUploadingResume(true);
    try {
      const supabase = createClient();
      const objectPath = `${userId}/resume.pdf`;

      const { error: uploadError } = await supabase.storage
        .from("resumes")
        .upload(objectPath, file, {
          upsert: true,
          contentType: "application/pdf",
        });

      if (uploadError) {
        setError(uploadError.message);
        return;
      }

      const nowIso = new Date().toISOString();
      const { error: profileError } = await supabase.from("profiles").upsert(
        {
          id: userId,
          email: userEmail,
          full_name: fullName.trim() || fallbackName || "",
          resume_path: objectPath,
          resume_filename: file.name,
          resume_updated_at: nowIso,
        },
        { onConflict: "id" },
      );

      if (profileError) {
        setError(profileError.message);
        return;
      }

      setResumePath(objectPath);
      setResumeFilename(file.name);
      setResumeUpdatedAt(nowIso);
      setResumeScanWarning(null);

      // Verify PDF contains selectable text (warns cleanly if scanned image PDF)
      const checkRes = await fetch("/api/profile/resume-check", {
        method: "POST",
      }).catch(() => null);
      const checkData = (await checkRes?.json().catch(() => null)) as {
        readable?: boolean;
        warning?: string | null;
      } | null;

      if (checkData && checkData.readable === false && checkData.warning) {
        setResumeScanWarning(checkData.warning);
        setSuccess(
          "Resume PDF uploaded privately, but readable text was not detected (see notice below).",
        );
      } else {
        setSuccess(
          "Resume uploaded privately. Personal contact details are automatically stripped before any AI resume questions.",
        );
      }
      router.refresh();
    } catch {
      setError("Failed to upload resume. Please try again.");
    } finally {
      setUploadingResume(false);
    }
  }

  async function handleResumeInputChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      await uploadPdfFile(file);
    }
  }

  async function handleDrop(event: React.DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragOver(false);
    if (uploadingResume) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      await uploadPdfFile(file);
    }
  }

  async function handleOpenResume() {
    if (!resumePath) return;
    setError(null);
    setOpeningResume(true);

    try {
      const supabase = createClient();
      const { data, error: signedError } = await supabase.storage
        .from("resumes")
        .createSignedUrl(resumePath, 60);

      if (signedError || !data?.signedUrl) {
        setError(
          signedError?.message ||
            "Could not generate a private link for your PDF.",
        );
        return;
      }

      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch {
      setError("Unable to open resume right now.");
    } finally {
      setOpeningResume(false);
    }
  }

  async function handleDeleteResume() {
    if (!resumePath) return;
    setError(null);
    setSuccess(null);
    setDeletingResume(true);

    try {
      const supabase = createClient();
      const { error: removeError } = await supabase.storage
        .from("resumes")
        .remove([resumePath]);

      if (removeError) {
        setError(removeError.message);
        return;
      }

      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          resume_path: null,
          resume_filename: null,
          resume_updated_at: null,
        })
        .eq("id", userId);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setResumePath(null);
      setResumeFilename(null);
      setResumeUpdatedAt(null);
      setSuccess("Resume removed from private storage.");
      router.refresh();
    } catch {
      setError("Failed to remove resume. Please try again.");
    } finally {
      setDeletingResume(false);
    }
  }

  const initials = getInitials(fullName, userEmail);

  return (
    <div className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Profile Details */}
        <div className="lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle>Personal &amp; academic details</CardTitle>
              <CardDescription>
                Shared only with your matched interviewer during a live room.
              </CardDescription>
            </CardHeader>

            <form onSubmit={handleSaveProfile}>
              <CardContent className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="profile-name">Full name</Label>
                    <Input
                      id="profile-name"
                      type="text"
                      placeholder="Aarav Sharma"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="profile-email">Account email</Label>
                    <Input
                      id="profile-email"
                      type="email"
                      value={userEmail}
                      disabled
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="profile-college">
                      College / University
                    </Label>
                    <Input
                      id="profile-college"
                      type="text"
                      placeholder="e.g., NIT Trichy / Delhi University"
                      value={college}
                      onChange={(e) => setCollege(e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="profile-year">Current year / status</Label>
                    <Select value={year} onValueChange={setYear}>
                      <SelectTrigger id="profile-year">
                        <SelectValue placeholder="Select your year" />
                      </SelectTrigger>
                      <SelectContent>
                        {ACADEMIC_YEARS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="profile-skill-input">Skills</Label>
                    <span className="text-xs text-muted-foreground">
                      {skills.length} / 25
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <Input
                      id="profile-skill-input"
                      type="text"
                      placeholder="Type a skill (e.g., Next.js) and press Enter"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={handleSkillKeyDown}
                      className="min-w-0 flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => addSkill(skillInput)}
                      className="shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </div>

                  {skills.length > 0 && (
                    <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-muted/25 p-3">
                      {skills.map((skill) => (
                        <Badge
                          key={skill}
                          variant="secondary"
                          className="gap-1.5 py-1 pl-3 pr-2 text-xs"
                        >
                          <span>{skill}</span>
                          <button
                            type="button"
                            onClick={() => removeSkill(skill)}
                            className="rounded-full p-0.5 hover:bg-foreground/10 cursor-pointer"
                            aria-label={`Remove ${skill}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">
                      Quick add:
                    </span>
                    {SUGGESTED_SKILLS.filter(
                      (item) =>
                        !skills.some(
                          (s) => s.toLowerCase() === item.toLowerCase(),
                        ),
                    ).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => addSkill(item)}
                        className="rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground cursor-pointer"
                      >
                        + {item}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-border bg-muted/25 p-3.5 text-sm cursor-pointer">
                  <Checkbox
                    checked={hideLeaderboardName}
                    onCheckedChange={(checked) =>
                      setHideLeaderboardName(checked === true)
                    }
                    className="mt-0.5"
                  />
                  <span>
                    <span className="font-medium text-foreground">
                      Hide my name on leaderboards
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      When enabled, the server displays you as{" "}
                      <strong>Anonymous Student</strong> with no college name on
                      public leaderboards.
                    </span>
                  </span>
                </label>

                <div className="flex justify-end border-t border-border pt-4">
                  <Button
                    type="submit"
                    disabled={saving}
                    className="w-full sm:w-auto"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {saving ? "Saving changes..." : "Save profile"}
                  </Button>
                </div>
              </CardContent>
            </form>
          </Card>
        </div>

        {/* Right column: Preview + Private PDF Resume */}
        <div className="space-y-6 lg:col-span-5">
          {/* Student Card Preview */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Profile card preview</CardTitle>
              <CardDescription>
                How your name and background appear in MockDuo.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">
                    {fullName.trim() || "Your Name"}
                  </p>
                  <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                    <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                    {college.trim() || "Add college"}
                    {year ? ` · ${year}` : ""}
                  </p>
                </div>
              </div>

              {skills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {skills.slice(0, 8).map((skill) => (
                    <Badge key={skill} variant="outline" className="text-[11px]">
                      {skill}
                    </Badge>
                  ))}
                  {skills.length > 8 && (
                    <Badge variant="secondary" className="text-[11px]">
                      +{skills.length - 8} more
                    </Badge>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Add skills to highlight your strengths.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Private Resume Upload Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">Private PDF resume</CardTitle>
                <Badge variant="success" className="text-[11px]">
                  <Lock className="h-3 w-3" />
                  Private
                </Badge>
              </div>
              <CardDescription>
                Stored in an access-controlled bucket (PDF only, max 5 MB).
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {resumeScanWarning && (
                <Alert variant="warning">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs leading-relaxed">
                    {resumeScanWarning}
                  </AlertDescription>
                </Alert>
              )}

              {resumePath && (
                <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {resumeFilename || "resume.pdf"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {resumeUpdatedAt
                          ? `Uploaded ${formatDateTimeUtc(resumeUpdatedAt)}`
                          : "Stored privately"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleOpenResume}
                      disabled={openingResume}
                      className="flex-1"
                    >
                      {openingResume ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ExternalLink className="h-4 w-4" />
                      )}
                      View PDF
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleDeleteResume}
                      disabled={deletingResume}
                      className="text-destructive hover:text-destructive"
                    >
                      {deletingResume ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      Remove
                    </Button>
                  </div>
                </div>
              )}

              <label
                htmlFor="resume-upload"
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={cn(
                  "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer",
                  dragOver
                    ? "border-primary bg-accent/60"
                    : "border-border bg-muted/20 hover:border-primary/50 hover:bg-muted/40",
                )}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-background border border-border text-primary shadow-2xs">
                  {uploadingResume ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Upload className="h-5 w-5" />
                  )}
                </span>
                <p className="mt-3 text-sm font-medium text-foreground">
                  {uploadingResume
                    ? "Uploading private PDF..."
                    : resumePath
                      ? "Click or drag to replace PDF"
                      : "Click or drag your resume PDF"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Only `.pdf` files up to 5 MB are accepted
                </p>
                <input
                  id="resume-upload"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleResumeInputChange}
                  disabled={uploadingResume}
                  className="sr-only"
                />
              </label>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
