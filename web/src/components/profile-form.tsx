"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
  "Python",
  "Java",
  "C++",
  "DSA",
  "SQL",
  "Machine Learning",
];

async function isValidPdfFile(file: File): Promise<boolean> {
  const isPdfMime = file.type === "application/pdf";
  const hasPdfExt = file.name.toLowerCase().endsWith(".pdf");
  if (!isPdfMime && !hasPdfExt) {
    return false;
  }

  // Verify the PDF magic header (%PDF) so non-PDF files renamed to .pdf are rejected.
  const headerBuffer = await file.slice(0, 4).arrayBuffer();
  const header = new TextDecoder().decode(headerBuffer);
  return header === "%PDF";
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

  const [resumePath, setResumePath] = useState<string | null>(
    initialProfile?.resume_path || null,
  );
  const [resumeFilename, setResumeFilename] = useState<string | null>(
    initialProfile?.resume_filename || null,
  );
  const [resumeUpdatedAt, setResumeUpdatedAt] = useState<string | null>(
    initialProfile?.resume_updated_at || null,
  );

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

  async function handleResumeUpload(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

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
      setSuccess("Resume uploaded privately to your account.");
      router.refresh();
    } catch {
      setError("Failed to upload resume. Please try again.");
    } finally {
      setUploadingResume(false);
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
          signedError?.message || "Could not generate a private link for your PDF.",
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

      {/* Profile Details Card */}
      <Card>
        <CardHeader>
          <CardTitle>Personal &amp; academic details</CardTitle>
          <CardDescription>
            Keep your details current so interviewers have context during live
            practice sessions.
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
                <Label htmlFor="profile-college">College / University</Label>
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

            <div className="space-y-2.5">
              <Label htmlFor="profile-skill-input">Skills</Label>
              <div className="flex gap-2">
                <Input
                  id="profile-skill-input"
                  type="text"
                  placeholder="Type a skill (e.g., Next.js) and press Enter"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={handleSkillKeyDown}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => addSkill(skillInput)}
                >
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </div>

              {skills.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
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

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-xs text-muted-foreground">
                  Quick add:
                </span>
                {SUGGESTED_SKILLS.filter(
                  (item) =>
                    !skills.some((s) => s.toLowerCase() === item.toLowerCase()),
                ).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => addSkill(item)}
                    className="rounded-md border border-border bg-background px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
                  >
                    + {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={saving} className="w-full sm:w-auto">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving ? "Saving..." : "Save profile"}
              </Button>
            </div>
          </CardContent>
        </form>
      </Card>

      {/* Private Resume Card */}
      <Card>
        <CardHeader>
          <CardTitle>Private PDF resume</CardTitle>
          <CardDescription>
            Stored in a private bucket accessible only to your authenticated
            account (PDF only, max 5 MB).
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {resumePath ? (
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4 sm:flex-row sm:items-center">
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
                      ? `Uploaded ${new Date(resumeUpdatedAt).toLocaleString()}`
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
          ) : (
            <div className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
              No resume uploaded yet.
            </div>
          )}

          <div>
            <Label
              htmlFor="resume-upload"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
            >
              {uploadingResume ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {uploadingResume
                ? "Uploading PDF..."
                : resumePath
                  ? "Replace resume PDF"
                  : "Upload resume PDF"}
            </Label>
            <input
              id="resume-upload"
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleResumeUpload}
              disabled={uploadingResume}
              className="sr-only"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
