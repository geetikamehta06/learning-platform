import { notFound } from "next/navigation";
import { getProblem, toPublicProblem } from "@/lib/db";
import Workspace from "./workspace";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ blind?: string }>;

export default async function SolvePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: SearchParams }) {
  const { slug } = await params;
  const { blind } = await searchParams;
  const problem = await getProblem(slug);
  if (!problem) notFound();
  return <Workspace problem={toPublicProblem(problem, { blind: blind === "1" })} blindMode={blind === "1"} />;
}
