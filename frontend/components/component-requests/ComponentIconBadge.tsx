"use client";

import React from "react";
import {
  Award,
  BookOpen,
  Briefcase,
  Code2,
  Compass,
  Cpu,
  Globe,
  GraduationCap,
  HeartPulse,
  Layers,
  Lightbulb,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";

interface ComponentIconProps {
  slug?: string | null;
  className?: string;
}

export const ComponentIcon: React.FC<ComponentIconProps> = ({
  slug,
  className = "w-4 h-4",
}) => {
  const s = (slug || "").toLowerCase();

  if (s.includes("internship")) return <Briefcase className={className} />;
  if (s.includes("nptel")) return <BookOpen className={className} />;
  if (s.includes("club") || s.includes("cell")) return <Users className={className} />;
  if (s.includes("online-certifications") || s.includes("certif")) return <Award className={className} />;
  if (s.includes("sports") || s.includes("games")) return <Trophy className={className} />;
  if (s.includes("skillrack")) return <Code2 className={className} />;
  if (s.includes("academics") || s.includes("gpa")) return <GraduationCap className={className} />;
  if (s.includes("amcat")) return <TrendingUp className={className} />;
  if (s.includes("innovation") || s.includes("eco-system")) return <Lightbulb className={className} />;
  if (s.includes("sail") || s.includes("ai")) return <Cpu className={className} />;
  if (s.includes("fit-india")) return <HeartPulse className={className} />;
  if (s.includes("sdg") && !s.includes("scouts")) return <Globe className={className} />;
  if (s.includes("scouts")) return <Compass className={className} />;
  if (s.includes("gate")) return <GraduationCap className={className} />;

  return <Layers className={className} />;
};
