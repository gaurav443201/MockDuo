"use client";

import { useState } from "react";
import { TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface ProgressPoint {
  sessionId: string;
  domain: string;
  level: string;
  sessionMode: "peer" | "ai";
  score: number;
  createdAt: string;
}

export function ProgressChart({ points }: { points: ProgressPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Readiness Progress Graph
          </CardTitle>
          <CardDescription>
            Complete your first interview to track readiness scores over time.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
            Your score history curve will appear here once you finish an
            interview.
          </div>
        </CardContent>
      </Card>
    );
  }

  const sorted = [...points].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  const width = 640;
  const height = 220;
  const padLeft = 40;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const coords = sorted.map((p, idx) => {
    const x =
      sorted.length === 1
        ? padLeft + innerW / 2
        : padLeft + (idx / (sorted.length - 1)) * innerW;
    const clampedScore = Math.min(100, Math.max(0, p.score));
    const y = padTop + (1 - clampedScore / 100) * innerH;
    return { ...p, x, y, index: idx };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const y75 = padTop + (1 - 75 / 100) * innerH;
  const y50 = padTop + (1 - 50 / 100) * innerH;

  const hovered = hoveredIdx !== null ? coords[hoveredIdx] : null;
  const latest = coords[coords.length - 1];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              Readiness Progress Graph
            </CardTitle>
            <CardDescription className="mt-1">
              Last {sorted.length} completed interview(s) &middot; Latest:{" "}
              <strong>{latest.score}%</strong>
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Badge variant="outline" className="gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary" />
              Human Peer
            </Badge>
            <Badge variant="outline" className="gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              AI Interview
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-2">
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-52 w-full min-w-[360px]"
            role="img"
            aria-label="Interview readiness score progress chart"
          >
            {/* Horizontal gridlines */}
            {[0, 25, 50, 75, 100].map((val) => {
              const y = padTop + (1 - val / 100) * innerH;
              return (
                <g key={val}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray={val === 50 || val === 75 ? "4 4" : undefined}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {val}%
                  </text>
                </g>
              );
            })}

            {/* Threshold labels */}
            <text
              x={width - padRight}
              y={y75 - 4}
              textAnchor="end"
              fontSize="9"
              fill="#059669"
            >
              Interview Ready (75%)
            </text>
            <text
              x={width - padRight}
              y={y50 - 4}
              textAnchor="end"
              fontSize="9"
              fill="#d97706"
            >
              Almost Ready (50%)
            </text>

            {/* Connecting trend polyline */}
            {coords.length > 1 && (
              <polyline
                fill="none"
                stroke="#4338ca"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polyline}
              />
            )}

            {/* Interactive data points */}
            {coords.map((pt) => {
              const isAi = pt.sessionMode === "ai";
              const isHovered = hoveredIdx === pt.index;
              return (
                <g key={pt.sessionId}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 6.5 : 4.5}
                    fill={isAi ? "#059669" : "#4338ca"}
                    stroke="#ffffff"
                    strokeWidth="2"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setHoveredIdx(pt.index)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                  <text
                    x={pt.x}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#64748b"
                  >
                    {new Date(pt.createdAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="min-h-[24px] text-xs text-muted-foreground">
          {hovered ? (
            <span className="font-medium text-foreground">
              {new Date(hovered.createdAt).toLocaleDateString()} &middot;{" "}
              {hovered.domain} ({hovered.level},{" "}
              {hovered.sessionMode === "ai" ? "AI" : "Human"}) &middot;{" "}
              <strong>{hovered.score}%</strong>
            </span>
          ) : (
            <span>Hover over any dot to view session details.</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
