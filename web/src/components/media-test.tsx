"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Lock,
  Mic,
  MicOff,
  RefreshCw,
  Video,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface MediaTestStatus {
  cameraChecked: boolean;
  micChecked: boolean;
}

interface MediaTestProps {
  onStatusChange: (status: MediaTestStatus) => void;
}

interface DeviceOption {
  deviceId: string;
  label: string;
}

const METER_SEGMENTS = 12;

export function MediaTest({ onStatusChange }: MediaTestProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const micDetectedRef = useRef(false);

  const [testing, setTesting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraReady, setCameraReady] = useState(false);
  const [micReady, setMicReady] = useState(false);
  const [micDetected, setMicDetected] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [cameras, setCameras] = useState<DeviceOption[]>([]);
  const [microphones, setMicrophones] = useState<DeviceOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [selectedMicId, setSelectedMicId] = useState<string>("");

  const cleanupAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      if (audioContextRef.current.state !== "closed") {
        void audioContextRef.current.close();
      }
      audioContextRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopMediaTest = useCallback(() => {
    cleanupAudioMeter();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTesting(false);
  }, [cleanupAudioMeter]);

  useEffect(() => {
    return () => {
      stopMediaTest();
    };
  }, [stopMediaTest]);

  useEffect(() => {
    onStatusChange({
      cameraChecked: cameraReady,
      micChecked: micReady && micDetected,
    });
  }, [cameraReady, micReady, micDetected, onStatusChange]);

  const refreshDeviceList = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const devices = await navigator.mediaDevices.enumerateDevices();

    const videoInputs = devices
      .filter((d) => d.kind === "videoinput")
      .map((d, index) => ({
        deviceId: d.deviceId,
        label: d.label || `Camera ${index + 1}`,
      }));

    const audioInputs = devices
      .filter((d) => d.kind === "audioinput")
      .map((d, index) => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${index + 1}`,
      }));

    setCameras(videoInputs);
    setMicrophones(audioInputs);

    if (videoInputs.length > 0) {
      setSelectedCameraId((prev) =>
        videoInputs.some((c) => c.deviceId === prev)
          ? prev
          : videoInputs[0].deviceId,
      );
    }
    if (audioInputs.length > 0) {
      setSelectedMicId((prev) =>
        audioInputs.some((m) => m.deviceId === prev)
          ? prev
          : audioInputs[0].deviceId,
      );
    }
  }, []);

  const startAudioMeter = useCallback(
    (stream: MediaStream) => {
      cleanupAudioMeter();
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) return;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const context = new AudioCtx();
      audioContextRef.current = context;

      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const sampleVolume = () => {
        if (!audioContextRef.current) return;
        analyser.getByteTimeDomainData(dataArray);

        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i += 1) {
          const normalized = (dataArray[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);
        const percentage = Math.min(100, Math.round(rms * 320));
        setMicLevel(percentage);

        if (percentage >= 6 && !micDetectedRef.current) {
          micDetectedRef.current = true;
          setMicDetected(true);
        }

        rafRef.current = requestAnimationFrame(sampleVolume);
      };

      rafRef.current = requestAnimationFrame(sampleVolume);
    },
    [cleanupAudioMeter],
  );

  const startMediaTest = useCallback(
    async (camId?: string, micId?: string) => {
      setError(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          "Your browser does not support camera and microphone access here. Use Chrome, Edge, or Safari on localhost or HTTPS.",
        );
        return;
      }

      stopMediaTest();
      setStarting(true);

      const videoConstraint: boolean | MediaTrackConstraints = camId
        ? { deviceId: { exact: camId } }
        : true;
      const audioConstraint: boolean | MediaTrackConstraints = micId
        ? { deviceId: { exact: micId } }
        : true;

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: audioConstraint,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: audioConstraint,
          });
        }

        streamRef.current = stream;

        const hasVideo = stream.getVideoTracks().length > 0;
        const hasAudio = stream.getAudioTracks().length > 0;

        setCameraReady(hasVideo);
        setMicReady(hasAudio);
        setCameraEnabled(hasVideo);
        setMicEnabled(hasAudio);
        setTesting(true);

        if (videoRef.current) {
          videoRef.current.srcObject = hasVideo ? stream : null;
        }

        if (hasAudio) {
          startAudioMeter(stream);
        }

        if (!hasVideo && hasAudio) {
          setError(
            "No camera detected — microphone test is active. Plug in a webcam if you plan to use video.",
          );
        }

        await refreshDeviceList();
      } catch (err) {
        const mediaError = err as DOMException;
        if (mediaError?.name === "NotAllowedError") {
          setError(
            "Camera and microphone permission was denied. Allow access in your browser address bar and try again.",
          );
        } else if (mediaError?.name === "NotFoundError") {
          setError(
            "No camera or microphone was found on this device. Connect a headset or webcam and retry.",
          );
        } else if (mediaError?.name === "NotReadableError") {
          setError(
            "Your camera or microphone is already in use by another application.",
          );
        } else {
          setError(
            "Could not start camera and microphone test. Check browser permissions and try again.",
          );
        }
      } finally {
        setStarting(false);
      }
    },
    [refreshDeviceList, startAudioMeter, stopMediaTest],
  );

  function toggleCamera() {
    if (!streamRef.current) return;
    const next = !cameraEnabled;
    streamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    setCameraEnabled(next);
  }

  function toggleMic() {
    if (!streamRef.current) return;
    const next = !micEnabled;
    streamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    setMicEnabled(next);
  }

  async function handleCameraChange(deviceId: string) {
    setSelectedCameraId(deviceId);
    if (testing) {
      await startMediaTest(deviceId, selectedMicId || undefined);
    }
  }

  async function handleMicChange(deviceId: string) {
    setSelectedMicId(deviceId);
    if (testing) {
      await startMediaTest(selectedCameraId || undefined, deviceId);
    }
  }

  const activeLevel = testing && micEnabled ? micLevel : 0;
  const activeSegments = Math.round((activeLevel / 100) * METER_SEGMENTS);

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid items-stretch gap-5 lg:grid-cols-12">
        {/* Video preview */}
        <div className="flex lg:col-span-7">
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-slate-950 shadow-inner lg:aspect-auto lg:min-h-[260px]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />

            {(!testing || !cameraReady || !cameraEnabled) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-900/95 px-4 text-center text-slate-200">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-slate-300">
                  <Video className="h-6 w-6" />
                </span>
                <p className="text-sm font-medium">
                  {!testing
                    ? "Camera preview is off"
                    : !cameraReady
                      ? "No camera detected"
                      : "Camera paused"}
                </p>
                <p className="max-w-xs text-xs leading-relaxed text-slate-400">
                  Click &ldquo;Start camera &amp; mic test&rdquo; to preview
                  yourself locally. Video is never saved.
                </p>
              </div>
            )}

            <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
              {testing ? (
                <Badge
                  variant={cameraReady && cameraEnabled ? "success" : "secondary"}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      cameraReady && cameraEnabled
                        ? "bg-emerald-500 animate-pulse"
                        : "bg-slate-400",
                    )}
                  />
                  {cameraReady && cameraEnabled ? "Local Live" : "Camera Off"}
                </Badge>
              ) : (
                <span />
              )}

              <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-xs">
                <Lock className="h-3 w-3" />
                Never saved
              </span>
            </div>
          </div>
        </div>

        {/* Mic equalizer & device controls */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-muted/25 p-4 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground">
                Device status
              </span>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant={cameraReady ? "success" : "outline"}>
                  {cameraReady ? "Cam OK" : "Cam untested"}
                </Badge>
                <Badge
                  variant={
                    micReady && micDetected
                      ? "success"
                      : micReady
                        ? "warning"
                        : "outline"
                  }
                >
                  {micReady && micDetected
                    ? "Mic OK"
                    : micReady
                      ? "Speak now"
                      : "Mic untested"}
                </Badge>
              </div>
            </div>

            {/* Segmented mic meter */}
            <div className="space-y-2 rounded-lg border border-border bg-card p-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Microphone input</span>
                <span className="font-medium text-foreground">
                  {testing ? (micEnabled ? `${activeLevel}%` : "Muted") : "Off"}
                </span>
              </div>
              <div
                className="grid grid-cols-12 gap-1"
                role="progressbar"
                aria-valuenow={activeLevel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Microphone volume meter"
              >
                {Array.from({ length: METER_SEGMENTS }).map((_, idx) => {
                  const lit = idx < activeSegments;
                  const barColor =
                    idx >= 10
                      ? "bg-amber-500"
                      : lit
                        ? "bg-emerald-500"
                        : "bg-secondary";
                  return (
                    <span
                      key={idx}
                      className={cn(
                        "h-3 rounded-xs transition-colors duration-75",
                        barColor,
                      )}
                    />
                  );
                })}
              </div>
              {micDetected ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Audio signal detected cleanly.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Start the test and speak a sentence to confirm your mic works.
                </p>
              )}
            </div>

            {cameras.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="select-camera" className="text-xs">
                  Camera
                </Label>
                <Select
                  value={selectedCameraId}
                  onValueChange={handleCameraChange}
                >
                  <SelectTrigger id="select-camera" className="h-9 text-xs">
                    <SelectValue placeholder="Choose camera" />
                  </SelectTrigger>
                  <SelectContent>
                    {cameras.map((cam) => (
                      <SelectItem key={cam.deviceId} value={cam.deviceId}>
                        {cam.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {microphones.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="select-mic" className="text-xs">
                  Microphone
                </Label>
                <Select value={selectedMicId} onValueChange={handleMicChange}>
                  <SelectTrigger id="select-mic" className="h-9 text-xs">
                    <SelectValue placeholder="Choose microphone" />
                  </SelectTrigger>
                  <SelectContent>
                    {microphones.map((mic) => (
                      <SelectItem key={mic.deviceId} value={mic.deviceId}>
                        {mic.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {!testing ? (
              <Button
                type="button"
                onClick={() =>
                  startMediaTest(
                    selectedCameraId || undefined,
                    selectedMicId || undefined,
                  )
                }
                disabled={starting}
                className="w-full"
              >
                <RefreshCw
                  className={cn("h-4 w-4", starting && "animate-spin")}
                />
                {starting ? "Starting devices..." : "Start camera & mic test"}
              </Button>
            ) : (
              <>
                {cameraReady && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={toggleCamera}
                    className="flex-1"
                  >
                    {cameraEnabled ? (
                      <Camera className="h-4 w-4" />
                    ) : (
                      <CameraOff className="h-4 w-4" />
                    )}
                    {cameraEnabled ? "Pause cam" : "Resume cam"}
                  </Button>
                )}
                {micReady && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={toggleMic}
                    className="flex-1"
                  >
                    {micEnabled ? (
                      <Mic className="h-4 w-4" />
                    ) : (
                      <MicOff className="h-4 w-4" />
                    )}
                    {micEnabled ? "Mute mic" : "Unmute mic"}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={stopMediaTest}
                  className="w-full"
                >
                  Stop test
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
